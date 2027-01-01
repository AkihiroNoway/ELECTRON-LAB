import { waveAt, type Netlist, type StaticElement } from '../circuit/netlist';
import type { CircuitComponent, CircuitDocument, Diagnostic, ElementState, SimulationResult, SolutionQuality } from '../circuit/types';
import { describeState, prepare } from '../dc/simulate';
import { operatingPoint } from '../dc/operatingPoint';
import { ampAfter, type NetSolution } from '../dc/solveNetlist';
import { solveWithLeds } from '../dc/solveWithLeds';
import { isUnstable } from '../nonlinear/stability';

/** 表示する時間を回路に指定していないときの長さ[s]。 */
export const DEFAULT_DURATION = 0.05;
/** 計算する時間。指定がなければ、交流の回路では最も低い周波数の3周期、ほかの回路では既定値にする。 */
export function durationOf(doc: CircuitDocument): number {
  if (doc.transient) return doc.transient.duration;
  const frequencies = doc.components.filter((c) => c.enabled && c.kind === 'acsource').map((c) => c.params.frequency as number);
  return frequencies.length > 0 ? 3 / Math.min(...frequencies) : DEFAULT_DURATION;
}

export const MIN_DURATION = 1e-9;
export const MAX_DURATION = 1e5;

/**
 * 2段のSDIRK法(L安定、2次精度)。各段は「刻みGAMMA*hの後退オイラー法」と同じ形になり、
 * コンデンサとコイルを、抵抗と電圧源の直列に置き換えた回路として解ける。
 */
const GAMMA = 1 - Math.SQRT1_2;
const CARRY = (1 - GAMMA) / GAMMA;

/** 1歩ごとの誤差の目安。状態量の最大値に対する比。 */
const STEP_TOLERANCE = 2e-4;
/** 波形を滑らかに描くための、1歩の上限(全体の長さに対する比)。 */
const MAX_STEP_RATIO = 1 / 200;
const FIRST_STEP_RATIO = 1e-6;
/** LEDの状態が変わる時刻は、この刻みまで絞り込む。 */
const EVENT_STEP_RATIO = 1e-6;
/** 切替え直後の値を求めるための、ごく短い時間。 */
const INSTANT_RATIO = 1e-9;
const JUMP_TOLERANCE = 1e-6;
const MAX_STEPS = 20000;
/** 正弦波の1周期を、少なくともこの歩数に分ける。 */
const STEPS_PER_PERIOD = 100;

export interface TransientSample {
  t: number;
  nodeVoltages: Array<number | null>;
  elements: Record<string, ElementState>;
}

export interface TransientResult {
  status: 'ok' | 'error';
  diagnostics: Diagnostic[];
  duration: number;
  terminalNode: Record<string, number>;
  /** 時刻順の計算結果。スイッチの切替え時刻には、直前と直後の2件がある。 */
  samples: TransientSample[];
  /** スイッチを切り替えた時刻。 */
  events: number[];
  quality: SolutionQuality | null;
}

type Storage = Extract<Netlist['elements'][number], { type: 'C' | 'L' | 'A' }>;
/** コンデンサの電圧、コイルの電流、オペアンプの出力の電圧。 */
type State = Map<string, number>;

const switchTimeOf = (c: CircuitComponent): number | null =>
  c.kind === 'switch' && c.enabled && c.params.scheduled === true ? (c.params.switchTime as number) : null;

/** 時刻tの直後のスイッチの状態を反映した回路。 */
export const circuitAt = (doc: CircuitDocument, t: number): CircuitDocument => ({
  ...doc,
  components: doc.components.map((c) => {
    const at = switchTimeOf(c);
    return at !== null && t >= at ? { ...c, params: { ...c.params, closed: !c.params.closed } } : c;
  }),
});

const isStorage = (e: Netlist['elements'][number]): e is Storage => e.type === 'C' || e.type === 'L' || (e.type === 'A' && !e.ideal);

/** 刻みhの後退オイラー法で、stateから進んだ時刻atの回路を解く。 */
function solveStage(netlist: Netlist, state: State, h: number, at: number, previous?: NetSolution): NetSolution {
  const elements = netlist.elements.map((e): StaticElement => {
    if (e.type === 'C') return { id: e.id, type: 'V', n1: e.n1, n2: e.n2, emf: state.get(e.id)!, rs: h / e.capacitance };
    if (e.type === 'L') {
      const k = e.inductance / h;
      return { id: e.id, type: 'V', n1: e.n1, n2: e.n2, emf: -k * state.get(e.id)!, rs: k + e.rs };
    }
    if (e.type === 'A' && !e.ideal) return ampAfter(e, state.get(e.id)!, h);
    if (e.type === 'V' && e.wave) return { ...e, emf: waveAt(e.wave, at) };
    return e;
  });
  return solveWithLeds({ ...netlist, elements }, previous);
}

const readState = (storage: Storage[], solution: NetSolution): State =>
  new Map(storage.map((e) => [e.id, solution.elements[e.id]![e.type === 'L' ? 'i' : 'v']!]));

const sameSet = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((x) => b.has(x));

/**
 * 時刻0からdurationまでの時間変化を計算する。ReactやDOMには依存しない。
 * stepを指定すると、刻みを固定する(精度の検証用)。指定しなければ、誤差の目安に合わせて刻みを変える。
 */
export function simulateTransient(
  doc: CircuitDocument,
  { duration = durationOf(doc), step }: { duration?: number; step?: number } = {},
): TransientResult {
  const first = prepare(circuitAt(doc, 0));
  const diagnostics = [...first.diagnostics];
  const samples: TransientSample[] = [];
  let quality: SolutionQuality | null = null;
  const events = [...new Set(doc.components.map(switchTimeOf).filter((t): t is number => t !== null && t > 0 && t < duration))].sort((a, b) => a - b);

  const finish = (failure: Diagnostic[] = []): TransientResult => {
    for (const d of failure) if (d.severity === 'error' || !diagnostics.some((x) => x.code === d.code)) diagnostics.push(d);
    const failed = diagnostics.some((d) => d.severity === 'error');
    return {
      status: failed ? 'error' : 'ok',
      diagnostics,
      duration,
      terminalNode: first.netlist.terminalNode,
      samples: failed ? [] : samples,
      events,
      quality: failed ? null : quality,
    };
  };
  if (diagnostics.some((d) => d.severity === 'error')) return finish();

  const warn = (found: Diagnostic[]) => {
    for (const d of found) {
      if (d.severity === 'warning' && !diagnostics.some((x) => x.code === d.code && x.componentIds.join() === d.componentIds.join())) diagnostics.push(d);
    }
  };
  const late = doc.components.filter((c) => (switchTimeOf(c) ?? 0) >= duration);
  if (late.length > 0) {
    warn([{
      code: 'SWITCH_NOT_OPERATED',
      severity: 'warning',
      message: `${late.map((c) => c.label).join('、')}の切替えの時刻が、計算する時間より後にあります。`,
      advice: '計算する時間を長くするか、切替えの時刻を早くしてください。',
      componentIds: late.map((c) => c.id),
    }]);
  }

  const fastest = first.netlist.elements.reduce((max, e) => (e.type === 'V' && e.wave ? Math.max(max, e.wave.frequency) : max), 0);
  if (fastest * duration * STEPS_PER_PERIOD > MAX_STEPS) {
    return finish([{
      code: 'TOO_MANY_STEPS',
      severity: 'error',
      message: `計算する時間に${Math.round(fastest * duration)}周期が含まれ、波形を計算できません。`,
      advice: `計算する時間を、交流電源の${MAX_STEPS / STEPS_PER_PERIOD}周期分以下に短くしてください。`,
      componentIds: [],
    }]);
  }

  const storage = first.netlist.elements.filter(isStorage);
  let state: State = new Map(storage.map((e) => [e.id, e.type === 'C' ? e.voltage : e.type === 'L' ? e.current : 0]));
  if (doc.transient?.fromSteady) {
    const steady = operatingPoint(first.netlist);
    if (steady.status === 'error') return finish(steady.diagnostics);
    state = new Map(storage.map((e) => [e.id, e.type === 'C' ? (steady.elements[e.id]!.v ?? e.voltage) : readState([e], steady).get(e.id)!]));
  }
  const largest = { C: 0, L: 0, A: 0 };
  let steps = 0;

  const accept = (t: number, solution: NetSolution) => {
    samples.push({ t, nodeVoltages: solution.nodeVoltages, elements: solution.elements });
    const q = solution.quality!;
    quality = {
      maxRelativeKclResidual: Math.max(quality?.maxRelativeKclResidual ?? 0, q.maxRelativeKclResidual),
      relativePowerResidual: Math.max(quality?.relativePowerResidual ?? 0, q.relativePowerResidual),
      conditionEstimate: Math.max(quality?.conditionEstimate ?? 0, q.conditionEstimate),
    };
  };

  const boundaries = [0, ...events, duration];
  for (let k = 0; k + 1 < boundaries.length; k++) {
    const start = boundaries[k]!;
    const end = boundaries[k + 1]!;
    const current = circuitAt(doc, start);
    const { netlist } = k === 0 ? first : prepare(current);

    // 切替え直後の値。蓄えたエネルギーは瞬時には変わらないので、状態量は引き継ぐ。
    // 交流電源の値もわずかに進める。止めたままでは、電圧の傾きで決まるコンデンサの電流が0になってしまう。
    const brief = duration * INSTANT_RATIO;
    const instant = solveStage(netlist, state, brief, start + brief);
    if (instant.status === 'error') return finish(instant.diagnostics);
    const ideal = netlist.elements.filter((e) => e.type === 'A' && e.ideal).map((e) => e.id);
    if (ideal.length > 0 && isUnstable(netlist, instant, { fastOnly: true })) {
      return finish([{
        code: 'AMP_NO_FEEDBACK', severity: 'error', message: '理想オペアンプのモデルが成り立たない回路です。',
        advice: '出力が+入力へ強く戻っており、2つの入力の電位は等しくなりません。+入力と-入力の配線を確認するか、非理想のモデルに切り替えてください。', componentIds: ideal,
      }]);
    }
    const jumped = findJump(netlist, storage, state, instant, brief, start);
    if (jumped) return finish([jumpError(jumped, labelsOf(doc))]);
    accept(start, extrapolate(instant, solveStage(netlist, state, 2 * brief, start + 2 * brief, instant)));
    warn(instant.diagnostics);
    warn(describeState(current, netlist, instant));
    let latest = instant;

    const longest = step ?? Math.min(duration * MAX_STEP_RATIO, fastest > 0 ? 1 / (fastest * STEPS_PER_PERIOD) : Infinity);
    let h = step ?? duration * FIRST_STEP_RATIO;
    let t = start;
    while (t < end) {
      if (++steps > MAX_STEPS) {
        return finish([{
          code: 'TOO_MANY_STEPS',
          severity: 'error',
          message: '計算する時間に比べて変化が速すぎるため、計算を中止しました。',
          advice: '計算する時間を短くするか、静電容量やインダクタンスを大きくしてください。',
          componentIds: [],
        }]);
      }
      h = Math.min(h, longest);
      // 端数の刻みが残らないよう、終わりの近くでは残りを1歩または2歩で進む。
      const left = end - t;
      const last = h >= left * (1 - 1e-9);
      if (last) h = left;
      else if (step === undefined && h > left / 2) h = left / 2;

      const attempt = advance(netlist, storage, state, t, h, latest);
      if ('error' in attempt) {
        // 収束しないときは、変化を小さくして解き直す。
        if (step === undefined && h > duration * 1e-12 && attempt.error.some((d) => d.code === 'NOT_CONVERGED')) {
          h /= 8;
          continue;
        }
        return finish(attempt.error);
      }
      const { solution, next, estimate } = attempt;
      const switched = attempt.switched || !sameSet(solution.conducting!, latest.conducting!);
      const eventStep = duration * EVENT_STEP_RATIO;
      if (step === undefined) {
        if (switched && h > eventStep) {
          h = Math.max(h / 8, eventStep);
          continue;
        }
        if (!switched) {
          let error = 0;
          for (const e of storage) {
            const size = Math.max(largest[e.type], Math.abs(next.get(e.id)!), e.type === 'L' ? 1e-12 : 1e-9);
            error = Math.max(error, Math.abs(estimate.get(e.id)!) / (STEP_TOLERANCE * size));
          }
          const factor = Math.min(4, Math.max(0.1, 0.9 / Math.sqrt(Math.max(error, 1e-12))));
          if (error > 1 && h > duration * 1e-13) {
            h *= factor;
            continue;
          }
          t = last ? end : t + h;
          h *= factor;
        } else t = last ? end : t + h;
      } else t = last ? end : t + h;

      state = next;
      latest = solution;
      for (const e of storage) largest[e.type] = Math.max(largest[e.type], Math.abs(next.get(e.id)!));
      accept(t, solution);
      warn(describeState(current, netlist, solution));
      if (step !== undefined) h = step;
    }
  }
  return finish();
}

type Advance =
  | { error: Diagnostic[] }
  | { solution: NetSolution; next: State; estimate: State; switched: boolean };

/** 1歩進む。途中でLEDの状態が変わる場合は、後退オイラー法の1歩に置き換える。 */
function advance(netlist: Netlist, storage: Storage[], state: State, t: number, h: number, previous: NetSolution): Advance {
  const conducting = previous.conducting!;
  const one = solveStage(netlist, state, GAMMA * h, t + GAMMA * h, previous);
  if (one.status === 'error') return { error: one.diagnostics };
  const x1 = readState(storage, one);
  const carried: State = new Map(storage.map((e) => [e.id, state.get(e.id)! + CARRY * (x1.get(e.id)! - state.get(e.id)!)]));
  const two = solveStage(netlist, carried, GAMMA * h, t + h, one);
  if (two.status === 'ok' && sameSet(one.conducting!, conducting) && sameSet(two.conducting!, conducting)) {
    const next = readState(storage, two);
    // 1次精度の解との差を、誤差の目安にする。
    const estimate: State = new Map(
      storage.map((e) => [e.id, next.get(e.id)! - state.get(e.id)! - (x1.get(e.id)! - state.get(e.id)!) / GAMMA]),
    );
    return { solution: two, next, estimate, switched: false };
  }
  const euler = solveStage(netlist, state, h, t + h, { ...previous, conducting: undefined });
  if (euler.status === 'error') return { error: euler.diagnostics };
  return { solution: euler, next: readState(storage, euler), estimate: new Map(storage.map((e) => [e.id, 0])), switched: true };
}

/**
 * 切替え直後に、コンデンサの電圧かコイルの電流が不連続に変わらなければ成り立たない回路を見つける。
 * 時定数がごく短いだけの回路と区別するため、時間をさらに短くしても変化が残るかを調べる。
 */
function findJump(netlist: Netlist, storage: Storage[], state: State, instant: NetSolution, h: number, at: number): Extract<Storage, { type: 'C' | 'L' }> | null {
  const change = (solution: NetSolution) => {
    const after = readState(storage, solution);
    return new Map(storage.map((e) => [e.id, Math.abs(after.get(e.id)! - state.get(e.id)!)]));
  };
  const first = change(instant);
  const all = Object.values(instant.elements);
  const scale = {
    C: Math.max(1e-9, ...all.map((s) => Math.abs(s.v ?? 0)), ...storage.map((e) => (e.type === 'C' ? Math.abs(state.get(e.id)!) : 0))),
    L: Math.max(1e-12, ...all.map((s) => Math.abs(s.i ?? 0)), ...storage.map((e) => (e.type === 'L' ? Math.abs(state.get(e.id)!) : 0))),
  };
  const suspects = storage.filter((e): e is Extract<Storage, { type: 'C' | 'L' }> => e.type !== 'A' && first.get(e.id)! > JUMP_TOLERANCE * scale[e.type]);
  if (suspects.length === 0) return null;
  const shorter = solveStage(netlist, state, h * 1e-6, at + h * 1e-6);
  if (shorter.status === 'error') return suspects[0]!;
  const second = change(shorter);
  // 連続な変化は時間に比例して小さくなる。不連続な変化は、時間を短くしても残る。
  return suspects.find((e) => second.get(e.id)! > 0.5 * first.get(e.id)!) ?? null;
}

/** ごく短い時間h後と2h後の値から、直後(時間0)の値を求める。空のコンデンサの電圧が、ちょうど0に見えるようにする。 */
function extrapolate(one: NetSolution, two: NetSolution): NetSolution {
  if (two.status === 'error' || !sameSet(one.conducting!, two.conducting!)) return one;
  const back = (a: number | null, b: number | null | undefined) => {
    if (a === null || b === null || b === undefined) return a;
    const value = 2 * a - b;
    // hの間の変化よりはるかに小さい値は、外挿の誤差と区別できないため0とする。
    return Math.abs(value) < 1e-6 * Math.abs(a) ? 0 : value;
  };
  const elements: Record<string, ElementState> = {};
  for (const [id, s] of Object.entries(one.elements)) {
    const v = back(s.v, two.elements[id]!.v);
    const i = back(s.i, two.elements[id]!.i);
    const [c, d] = [s.control, two.elements[id]!.control];
    const control = c && d ? { v: back(c.v, d.v), i: 2 * c.i - d.i } : undefined;
    elements[id] = { v, i, p: v === null || i === null ? s.p : v * i + (control ? (control.v ?? 0) * control.i : 0), ...(control ? { control } : {}) };
  }
  return { ...one, elements, nodeVoltages: one.nodeVoltages.map((v, n) => back(v, two.nodeVoltages[n])) };
}

const labelsOf = (doc: CircuitDocument) => new Map(doc.components.map((c) => [c.id, c.label]));

function jumpError(e: Storage, labels: Map<string, string>): Diagnostic {
  const label = labels.get(e.id) ?? e.id;
  return e.type === 'C'
    ? {
        code: 'CAPACITOR_JUMP',
        severity: 'error',
        message: `${label}の電圧が、瞬時に変わらなければ成り立たない回路です。`,
        advice: 'コンデンサの電圧を瞬時に変えるには、無限に大きな電流が必要です。抵抗を直列に入れるか、時刻0の電圧をそろえてください。',
        componentIds: [e.id],
      }
    : {
        code: 'INDUCTOR_JUMP',
        severity: 'error',
        message: `${label}の電流の行き場がありません。`,
        advice: 'コイルの電流を瞬時に止めるには、無限に大きな電圧が必要です。現実には火花が出たり、部品が壊れたりします。抵抗などを並列に入れて、電流の通り道を作ってください。',
        componentIds: [e.id],
      };
}

const lerp = (a: number | null, b: number | null, w: number): number | null => (a === null || b === null ? null : a + (b - a) * w);

/** 時刻tの値。計算した点の間は直線で補う。スイッチの切替え時刻では、直後の値を返す。 */
export function sampleAt(run: TransientResult, t: number): TransientSample | null {
  const { samples } = run;
  if (samples.length === 0) return null;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (samples[mid]!.t <= t) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo]!;
  const b = samples[lo + 1];
  if (!b || t <= a.t) return a;
  const w = (t - a.t) / (b.t - a.t);
  const elements: Record<string, ElementState> = {};
  for (const [id, x] of Object.entries(a.elements)) {
    const y = b.elements[id]!;
    const control = x.control && y.control ? { control: { v: lerp(x.control.v, y.control.v, w), i: lerp(x.control.i, y.control.i, w)! } } : {};
    elements[id] = { v: lerp(x.v, y.v, w), i: lerp(x.i, y.i, w), p: lerp(x.p, y.p, w), ...control };
  }
  return { t, nodeVoltages: a.nodeVoltages.map((v, n) => lerp(v, b.nodeVoltages[n]!, w)), elements };
}

/** 時刻tの状態を、直流解析と同じ形で返す。画面の部品表示と測定記録に使う。 */
export function snapshot(run: TransientResult, doc: CircuitDocument, t: number): SimulationResult {
  const sample = sampleAt(run, t);
  return {
    status: run.status,
    diagnostics: run.diagnostics,
    terminalNode: run.terminalNode,
    nodeVoltages: sample?.nodeVoltages ?? [],
    elements: sample?.elements ?? {},
    ohmReadings: Object.fromEntries(
      doc.components.filter((c) => c.kind === 'ohmmeter').map((c) => [c.id, { status: 'invalid' as const, reason: '値が時間とともに変わる回路です' }]),
    ),
    quality: run.quality,
  };
}

/** ある量の波形から、levelに最初に達する時刻を求める。達しなければnull。 */
export function crossingTime(points: Array<{ x: number; y: number }>, level: number): number | null {
  const first = points[0];
  if (!first) return null;
  if (first.y === level) return first.x;
  for (let k = 1; k < points.length; k++) {
    const [a, b] = [points[k - 1]!, points[k]!];
    if ((a.y - level) * (b.y - level) <= 0 && a.y !== b.y) return a.x + ((level - a.y) / (b.y - a.y)) * (b.x - a.x);
  }
  return null;
}

/** 部品が受け取ったエネルギーの、時刻0からの合計(台形則)。負の値は供給を表す。 */
export function absorbedEnergy(run: TransientResult, id: string): number | null {
  let sum = 0;
  for (let k = 1; k < run.samples.length; k++) {
    const [a, b] = [run.samples[k - 1]!, run.samples[k]!];
    const [p, q] = [a.elements[id]?.p, b.elements[id]?.p];
    if (p == null || q == null) return null;
    sum += ((p + q) / 2) * (b.t - a.t);
  }
  return sum;
}
