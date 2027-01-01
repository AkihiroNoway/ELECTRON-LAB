import type { Check, Quantity, Question, StepOf } from '../content/schema';
import { paramUnit } from '../engine/circuit/library';
import { compileCircuit } from '../engine/circuit/netlist';
import { acPowerOf, finalCircuit, phaseOf, simulateAc, simulateSteady, type AcResult } from '../engine/ac/simulateAc';
import { hasAcSource, isBlind, isDynamic, METER_KINDS, terminalKey, type CircuitDocument, type SimulationResult } from '../engine/circuit/types';
import { equivalentResistance } from '../engine/dc/equivalent';
import { measureOne, measureScene, withParams, type FieldScene } from '../engine/electromagnetism/scene';
import { crossingTime, sampleAt, simulateTransient, type TransientResult, type TransientSample } from '../engine/transient/simulateTransient';
import { magnitude, scale } from '../engine/solver/complex';
import { formatSI, type Unit } from '../engine/units/si';

export interface Override {
  component: string;
  param: string;
  value: number | boolean;
}

/** 部品定数を一時的に置き換えた回路を返す。元の回路は変更しない。 */
export function applyOverrides(doc: CircuitDocument, overrides: Override[]): CircuitDocument {
  if (overrides.length === 0) return doc;
  return {
    ...doc,
    components: doc.components.map((c) => {
      const own = overrides.filter((o) => o.component === c.id);
      return own.length === 0
        ? c
        : { ...c, params: { ...c.params, ...Object.fromEntries(own.map((o) => [o.param, o.value])) } };
    }),
  };
}

function namedNode(doc: CircuitDocument, terminalNode: Record<string, number>, name: string): number | null {
  const target =
    name === 'GND'
      ? doc.components.find((c) => c.kind === 'ground' && c.enabled)
      : doc.components.find((c) => c.kind === 'port' && c.enabled && c.params.name === name);
  if (!target) return null;
  return terminalNode[terminalKey(target.id, target.kind === 'ground' ? 'g' : 't')] ?? null;
}

const transientCache = new WeakMap<CircuitDocument, TransientResult>();

/** 同じ回路の時間変化を、判定する量ごとに計算し直さないようにする。 */
export function transientOf(doc: CircuitDocument): TransientResult {
  let run = transientCache.get(doc);
  if (!run) transientCache.set(doc, (run = simulateTransient(doc)));
  return run;
}

const acCache = new WeakMap<CircuitDocument, AcResult>();

/** 交流の定常状態のフェーザ。 */
export function acOf(doc: CircuitDocument): AcResult {
  let ac = acCache.get(doc);
  if (!ac) acCache.set(doc, (ac = simulateAc(finalCircuit(doc))));
  return ac;
}

const waveform = (run: TransientResult, read: (s: TransientSample) => number | null | undefined) =>
  run.samples.flatMap((s) => {
    const y = read(s);
    return y === null || y === undefined ? [] : [{ x: s.t, y }];
  });

/** くり返しの周期。上向きに中央の値を横切る時刻が2回に満たなければ、求めない。 */
export function periodOf(wave: Array<{ x: number; y: number }>): number | null {
  if (wave.length < 3) return null;
  const top = wave.reduce((m, p) => Math.max(m, p.y), -Infinity);
  const bottom = wave.reduce((m, p) => Math.min(m, p.y), Infinity);
  const middle = (top + bottom) / 2;
  // 計算の誤差だけで揺れている一定の値を、振動とみなさない。
  if (top - bottom <= 1e-6 * Math.max(Math.abs(top), Math.abs(bottom))) return null;
  const times: number[] = [];
  // 小さな揺れを数えないよう、いったん中央より下の4分の1まで下がった後の横切りだけを使う。
  let armed = false;
  for (let k = 1; k < wave.length; k++) {
    const [a, b] = [wave[k - 1]!, wave[k]!];
    if (a.y < middle - (top - bottom) / 4) armed = true;
    if (armed && a.y < middle && b.y >= middle) {
      times.push(a.x + ((middle - a.y) / (b.y - a.y)) * (b.x - a.x));
      armed = false;
    }
  }
  return times.length < 2 ? null : (times[times.length - 1]! - times[0]!) / (times.length - 1);
}

const highest = (values: number[]): number | null => (values.length === 0 ? null : values.reduce((a, b) => Math.max(a, b)));

/** 解析結果から指定した量を取り出す。求められない場合はnull。 */
export function measureQuantity(doc: CircuitDocument, sim: SimulationResult, q: Quantity): number | null {
  switch (q.kind) {
    case 'resistanceBetween': {
      const { netlist } = compileCircuit(doc);
      const a = namedNode(doc, netlist.terminalNode, q.a);
      const b = namedNode(doc, netlist.terminalNode, q.b);
      if (a === null || b === null) return null;
      const r = equivalentResistance(netlist, a, b);
      return r.status === 'value' ? r.ohms : null;
    }
    case 'portVoltage': {
      const node = namedNode(doc, sim.terminalNode, q.port);
      return node === null ? null : (sim.nodeVoltages[node] ?? null);
    }
    case 'portVoltageAt':
    case 'portReaches':
    case 'portHighest':
    case 'portLowest':
    case 'portPeriod':
    case 'portPeak': {
      const run = transientOf(doc);
      const node = namedNode(doc, run.terminalNode, q.port);
      if (node === null || run.status !== 'ok') return null;
      if (q.kind === 'portVoltageAt') return q.time > run.duration ? null : (sampleAt(run, q.time)?.nodeVoltages[node] ?? null);
      const wave = waveform(run, (s) => s.nodeVoltages[node]);
      if (q.kind === 'portHighest' || q.kind === 'portLowest') {
        const late = wave.flatMap((p) => (p.x >= q.from ? [p.y] : []));
        return late.length === 0 ? null : late.reduce((a, b) => (q.kind === 'portHighest' ? Math.max(a, b) : Math.min(a, b)));
      }
      if (q.kind === 'portPeriod') return periodOf(wave.filter((p) => p.x >= run.duration / 2));
      return q.kind === 'portReaches' ? crossingTime(wave, q.level) : highest(wave.map((p) => p.y));
    }
    case 'elementCurrentAt':
    case 'currentReaches':
    case 'currentPeak': {
      const run = transientOf(doc);
      if (run.status !== 'ok') return null;
      if (q.kind === 'elementCurrentAt') return q.time > run.duration ? null : (sampleAt(run, q.time)?.elements[q.component]?.i ?? null);
      const wave = waveform(run, (s) => s.elements[q.component]?.i);
      return q.kind === 'currentReaches' ? crossingTime(wave, q.level) : highest(wave.map((p) => Math.abs(p.y)));
    }
    case 'voltagePhase': {
      const ac = acOf(doc);
      return phaseOf(ac, ac.tones[0]?.elements[q.component]?.v ?? null, 'v');
    }
    case 'currentPhase': {
      const ac = acOf(doc);
      const i = ac.tones[0]?.elements[q.component]?.i;
      return i ? phaseOf(ac, isSource(doc, q.component) ? scale(i, -1) : i, 'i') : null;
    }
    case 'portPhase':
    case 'portGain': {
      const ac = acOf(doc);
      const node = namedNode(doc, ac.terminalNode, q.port);
      const [tone] = ac.tones;
      const x = node === null ? null : (tone?.nodes[node] ?? null);
      if (q.kind === 'portPhase') return phaseOf(ac, x, 'v');
      const input = ac.reference === null ? null : tone?.elements[ac.reference]?.v;
      if (ac.tones.length !== 1 || !x || !input || magnitude(x) === 0 || magnitude(input) === 0) return null;
      return 20 * Math.log10(magnitude(x) / magnitude(input));
    }
    case 'reactivePower': {
      const reactive = acPowerOf(acOf(doc), q.component)?.reactive;
      return isSource(doc, q.component) ? negate(reactive) : (reactive ?? null);
    }
    case 'apparentPower':
      return acPowerOf(acOf(doc), q.component)?.apparent ?? null;
    case 'powerFactor':
      return acPowerOf(acOf(doc), q.component)?.factor ?? null;
    case 'sourceCurrent':
      // 実効値には向きがない。
      if (hasAcSource(doc)) return sim.elements[q.component]?.i ?? null;
      return negate(sim.elements[q.component]?.i);
    case 'sourcePower':
      return negate(sim.elements[q.component]?.p);
    case 'elementVoltage':
      return sim.elements[q.component]?.v ?? null;
    case 'elementCurrent':
      return sim.elements[q.component]?.i ?? null;
    case 'elementPower':
      return sim.elements[q.component]?.p ?? null;
  }
}

const isSource = (doc: CircuitDocument, id: string): boolean =>
  doc.components.some((c) => c.id === id && ['vsource', 'isource', 'acsource'].includes(c.kind));

/** 電源は、受動符号規約の符号を反転して「供給」を正で表す。 */
const negate = (value: number | null | undefined): number | null =>
  value === null || value === undefined ? null : value === 0 ? 0 : -value;

export interface CheckResult {
  label: string;
  passed: boolean;
  actual: string;
  required: string;
}

export interface DesignResult {
  passed: boolean;
  conditions: Array<{ label: string; circuitError: string | null; checks: CheckResult[] }>;
  metrics: Array<{ label: string; value: string }>;
}

/** 上限・下限ちょうどの設計を、丸め誤差で不合格にしないための余裕。 */
const LIMIT_SLACK = 1e-9;

function runCheck(check: Check, doc: CircuitDocument, sim: SimulationResult): CheckResult {
  if (check.type === 'partCount') {
    const count = doc.components.filter((c) => c.kind === check.kind && c.enabled).length;
    const { min = 0, max = Number.POSITIVE_INFINITY } = check;
    return {
      label: check.label,
      passed: count >= min && count <= max,
      actual: `${count}個`,
      required: min === max ? `${min}個` : Number.isFinite(max) ? `${min}～${max}個` : `${min}個以上`,
    };
  }
  if (check.type === 'allParams') {
    const values = doc.components
      .filter((c) => c.kind === check.kind && c.enabled)
      .map((c) => c.params[check.param] as number);
    // 「0.47 μ」の換算で生じる丸め誤差を、別の値とみなさない。
    const wrong = values.filter((v) => !check.allowed.some((a) => Math.abs(v - a) <= 1e-9 * a));
    return {
      label: check.label,
      passed: wrong.length === 0,
      actual: wrong.length === 0 ? 'すべて条件どおり' : `条件外が${wrong.length}個`,
      required: check.allowed.map((v) => formatSI(v, paramUnit(check.kind, check.param) ?? '')).join('、'),
    };
  }

  const value = measureQuantity(doc, sim, check.quantity);
  return judgeValue(check, value);
}

/** 値が、目標値と許容誤差、または上限と下限を満たすかを判定する。 */
function judgeValue(
  check: { label: string; unit: Unit; target?: number | undefined; tolerance?: number | undefined; min?: number | undefined; max?: number | undefined },
  value: number | null,
): CheckResult {
  const unit = check.unit;
  const slack = (limit: number) => Math.abs(limit) * LIMIT_SLACK;
  let passed = value !== null && Number.isFinite(value);
  const required: string[] = [];
  if (check.target !== undefined) {
    const tolerance = check.tolerance ?? 0.01;
    required.push(`${formatSI(check.target, unit)} ±${Number((tolerance * 100).toPrecision(3))} %`);
    passed &&= Math.abs(value! - check.target) <= tolerance * Math.abs(check.target) + slack(check.target);
  }
  if (check.min !== undefined) {
    required.push(`${formatSI(check.min, unit)}以上`);
    passed &&= value! >= check.min - slack(check.min);
  }
  if (check.max !== undefined) {
    required.push(`${formatSI(check.max, unit)}以下`);
    passed &&= value! <= check.max + slack(check.max);
  }
  return { label: check.label, passed, actual: formatSI(value, unit), required: required.join('、') };
}

/** 模範回路との一致ではなく、すべての試験条件で要求仕様を満たすかを判定する。 */
export function evaluateDesign(step: StepOf<'design'>, doc: CircuitDocument): DesignResult {
  const conditions = step.conditions.map((condition) => {
    const tested = applyOverrides(doc, condition.overrides);
    const sim = simulateSteady(tested);
    const error = (isDynamic(tested) && !hasAcSource(tested) ? transientOf(tested) : sim).diagnostics.find((d) => d.severity === 'error');
    // 配線前の抵抗だけの課題では、未配線を回路の異常ではなく未完成として扱う。
    const circuitError = error ? `${error.message} ${error.advice}` : null;
    return {
      label: condition.label,
      circuitError,
      checks: condition.checks.map((check) => runCheck(check, tested, sim)),
    };
  });
  const sim = simulateSteady(doc);
  return {
    passed: conditions.every((c) => c.circuitError === null && c.checks.every((r) => r.passed)),
    conditions,
    metrics: step.metrics.map((m) => ({ label: m.label, value: formatSI(measureQuantity(doc, sim, m.quantity), m.unit) })),
  };
}

/** 場の実験の設計を、すべての試験条件で判定する。 */
export function evaluateFieldDesign(step: StepOf<'fieldDesign'>, scene: FieldScene): DesignResult {
  const conditions = step.conditions.map((c) => {
    const tested = withParams(scene, c.set);
    return { label: c.label, circuitError: null, checks: c.checks.map((check) => judgeValue(check, measureOne(tested, check.measure))) };
  });
  return { passed: conditions.every((c) => c.checks.every((r) => r.passed)), conditions, metrics: [] };
}

/** 記録1行分の測定データ。 */
export interface MeasurementRow {
  id: string;
  at: number;
  /** ミッションIDまたは'lab'。 */
  context: string;
  stepId: string | null;
  /** "V1.voltage"の形式をキーとする実験条件。 */
  params: Record<string, number | boolean>;
  /** 実効値の記録(params['t.rms']がtrue)では、phaseに基準の電源から見た位相[°]を持つ。 */
  readings: Record<string, { label: string; kind: string; v: number | null; i: number | null; p: number | null; phase?: number | null | undefined }>;
  ohms: Record<string, number | null>;
  /** 場の実験の種類と、測った量。回路の記録にはない。 */
  scene?: FieldScene['kind'] | undefined;
  values?: Record<string, { label: string; unit: Unit; value: number | null }> | undefined;
}

const sameValue = (a: number | boolean | undefined, b: number): boolean =>
  typeof a === 'number' && Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(b), 1e-12);

/** 0でない値を示している測定器の数。つなぎ忘れた測定器だけの記録を区別するために使う。 */
const activeMeters = (row: MeasurementRow): number =>
  Object.values(row.readings).filter((r) =>
    r.kind === 'ammeter' ? r.i !== null && Math.abs(r.i) > 1e-12 : r.kind === 'voltmeter' && r.v !== null && Math.abs(r.v) > 1e-12,
  ).length;

export function evaluateObserve(
  step: StepOf<'observe'>,
  rows: MeasurementRow[],
): Array<{ label: string; have: number; need: number; done: boolean }> {
  return step.records.map((rule) => {
    const matching = rows.filter((row) =>
      activeMeters(row) >= rule.minMeters &&
      rule.where.every((w) => {
        const value = row.params[`${w.component}.${w.param}`];
        return typeof value === 'number' && sameValue(value, w.value) !== w.not;
      }),
    );
    const distinct: number[] = [];
    for (const row of matching) {
      const value = row.params[`${rule.component}.${rule.param}`];
      if (typeof value === 'number' && !distinct.some((d) => sameValue(d, value))) distinct.push(value);
    }
    return { label: rule.label, have: distinct.length, need: rule.distinct, done: distinct.length >= rule.distinct };
  });
}

export type ErrorType = 'prefix' | 'sign' | 'concept' | 'calculation';

export interface AnswerResult {
  correct: boolean;
  feedback: string;
  errorType: ErrorType | null;
  misconception: string | null;
}

/** 数値解答を判定し、誤答の種類に応じた助言を返す。 */
export function evaluateAnswer(q: Question, value: number): AnswerResult {
  const close = (target: number, tolerance: number) => Math.abs(value - target) <= tolerance * Math.abs(target) + 1e-15;
  if (close(q.expected, q.tolerance)) return { correct: true, feedback: '正解です。', errorType: null, misconception: null };

  const pitfall = q.pitfalls.find((p) => close(p.value, 0.01));
  if (pitfall) {
    return { correct: false, feedback: pitfall.feedback, errorType: 'concept', misconception: pitfall.misconception ?? null };
  }
  for (const power of [3, -3, 6, -6]) {
    if (close(q.expected * 10 ** power, q.tolerance)) {
      return {
        correct: false,
        feedback: '数字の並びは合っていますが、桁が違います。k(10の3乗)やm(10の-3乗)などの接頭語を見直しましょう。',
        errorType: 'prefix',
        misconception: null,
      };
    }
  }
  if (close(-q.expected, q.tolerance)) {
    return { correct: false, feedback: '大きさは合っていますが、符号が逆です。基準の向きを確認しましょう。', errorType: 'sign', misconception: null };
  }
  return {
    correct: false,
    feedback: '値が一致しません。使う法則、代入した値、単位の順に見直しましょう。',
    errorType: 'calculation',
    misconception: null,
  };
}

/** 予測値と比べるためのシミュレーション値。 */
export function simulateQuestion(q: Question): number | null {
  if (q.field) return measureOne(withParams(q.field.scene, q.field.set), q.field.measure);
  if (!q.simulate) return null;
  const doc = applyOverrides(q.simulate.circuit, q.simulate.overrides);
  return measureQuantity(doc, simulateSteady(doc), q.simulate.quantity);
}

/** 場の実験の条件と測定値から、測定記録を1行作る。 */
export function createFieldRow(id: string, at: number, context: string, stepId: string | null, scene: FieldScene, time: number | null): MeasurementRow {
  const params: MeasurementRow['params'] = Object.fromEntries(Object.entries(scene.params).map(([k, v]) => [`scene.${k}`, v]));
  if (time !== null) params['t.time'] = time;
  for (const b of scene.bodies) for (const k of ['x', 'y', 'value'] as const) params[`${b.label}.${k}`] = b[k];
  const values = Object.fromEntries(measureScene(scene, time ?? 0).map(({ key, label, unit, value }) => [key, { label, unit, value: value !== null && Number.isFinite(value) ? value : null }]));
  return { id, at, context, stepId, params, readings: {}, ohms: {}, scene: scene.kind, values };
}

/**
 * 現在の回路と解析結果から、測定記録を1行作る。
 * 値を伏せた部品や故障のある回路では、測定器の指示と、見えている設定値だけを残す。
 */
export function createRow(
  id: string,
  at: number,
  context: string,
  stepId: string | null,
  doc: CircuitDocument,
  sim: SimulationResult,
  /** 時間変化のある回路で、記録した時刻[s]。 */
  time: number | null = null,
  /** 交流の定常状態を実効値で記録するときの、フェーザ。 */
  ac: AcResult | null = null,
): MeasurementRow {
  const row: MeasurementRow = { id, at, context, stepId, params: {}, readings: {}, ohms: {} };
  const blind = isBlind(doc);
  if (time !== null) row.params['t.time'] = time;
  if (ac) row.params['t.rms'] = true;
  for (const c of doc.components) {
    if (!c.enabled) continue;
    if (!c.hidden) for (const [key, value] of Object.entries(c.params)) {
      if (typeof value !== 'string' && !(c.kind === 'switch' && key !== 'closed' && !c.params.scheduled)) row.params[`${c.label}.${key}`] = value;
    }
    const state = sim.elements[c.id];
    if (state && (!blind || METER_KINDS.includes(c.kind))) row.readings[c.label] = { label: c.label, kind: c.kind, v: state.v, i: state.i, p: state.p };
    const phasor = ac?.tones[0]?.elements[c.id];
    if (ac && phasor && row.readings[c.label] && ['ammeter', 'voltmeter'].includes(c.kind)) {
      row.readings[c.label]!.phase = c.kind === 'ammeter' ? phaseOf(ac, phasor.i, 'i') : phaseOf(ac, phasor.v, 'v');
    }
    const ohm = sim.ohmReadings[c.id];
    if (ohm) row.ohms[c.label] = ohm.status === 'value' ? ohm.ohms : null;
  }
  return row;
}
