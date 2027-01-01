import type { Amplifier, StaticElement, StaticNetlist } from '../circuit/netlist';
import type { Diagnostic, ElementState, SolutionQuality } from '../circuit/types';
import { evaluateDevice, limitDevice, terminalChange } from '../nonlinear/devices';
import { solveLinear } from '../solver/linear';

export interface NetSolution {
  status: 'ok' | 'error';
  diagnostics: Diagnostic[];
  nodeVoltages: Array<number | null>;
  elements: Record<string, ElementState>;
  /** 導通しているLED。 */
  conducting?: ReadonlySet<string>;
  /** 電流の通り道でつながった節点のまとまり。 */
  islandOf: number[];
  /** まとまりごとの基準に対する電位。接地されていない部分でも値を持つ。 */
  localVoltages: number[];
  quality: SolutionQuality | null;
}

/** LEDの導通状態を決めた後の、線形な回路。 */
export type NetElement = Exclude<StaticElement, { type: 'D' }>;
export type LinearNetlist = Omit<StaticNetlist, 'elements'> & { elements: NetElement[] };

type Branch = Extract<NetElement, { type: 'V' }>;

/** 条件数 * 計算機イプシロンが、結果に含まれ得る相対誤差の目安になる。 */
export const WARN_RELATIVE_ERROR = 1e-6;
export const REJECT_RELATIVE_ERROR = 1e-2;
export const REJECT_RESIDUAL = 1e-6;

interface Assembled {
  local: Float64Array;
  branchCurrent: Map<string, number>;
  conditionEstimate: number;
}
type Attempt = ({ ok: true } & Assembled) | { ok: false; reason: 'singular' | 'diverged'; ids: string[] };

/** 非線形素子の端子の電位。第1端子、(制御端子)、第2端子の順。 */
const nodesOf = (e: Extract<NetElement, { type: 'N' }>): number[] => (e.control === null ? [e.n1, e.n2] : [e.n1, e.control, e.n2]);

/** ニュートン法の反復回数の上限と、収束とみなす電圧の変化。 */
const MAX_ITERATIONS = 60;
const VOLTAGE_TOLERANCE = 1e-10;
const RELATIVE_TOLERANCE = 1e-9;

type AmpRegion = 'linear' | 'swing+' | 'swing-' | 'low' | 'high';
function ampRegion(e: Amplifier, vd: number): AmpRegion {
  const step = e.gain * (vd + e.offset);
  const inner = Math.max(-e.swing, Math.min(e.swing, step));
  if (e.base + inner >= e.high) return 'high';
  if (e.base + inner <= e.low) return 'low';
  return step > e.swing ? 'swing+' : step < -e.swing ? 'swing-' : 'linear';
}

/**
 * 与えた初期値からニュートン法で解く。非線形素子がなければ、1回の線形計算で終わる。
 * 素子の接線から求めた電圧が、接線を引いた点の電圧と一致したときだけ、収束とみなす。
 */
function iterate(netlist: LinearNetlist, islandOf: number[], start: ArrayLike<number> | null): Attempt {
  const { nodeCount, elements, ground } = netlist;
  const groundIsland = ground === null ? null : islandOf[ground]!;
  const local = new Float64Array(nodeCount);
  const branchCurrent = new Map<string, number>();
  let conditionEstimate = 1;

  // 電流の通り道でつながっていない部分どうしは独立に解く。
  for (const island of new Set(islandOf)) {
    const nodes = islandOf.flatMap((value, node) => (value === island ? [node] : []));
    const inside = elements.filter((e) => e.type !== 'OPEN' && islandOf[e.n1] === island && islandOf[e.n2] === island);
    if (inside.length === 0) continue;
    const ids = inside.map((e) => e.id);

    const reference = island === groundIsland ? ground! : nodes[0]!;
    const index = new Map<number, number>();
    for (const node of nodes) if (node !== reference) index.set(node, index.size);
    const branches = inside.filter((e): e is Branch | Amplifier => e.type === 'V' || e.type === 'A');
    const devices = inside.filter((e): e is Extract<NetElement, { type: 'N' }> => e.type === 'N');
    const amps = inside.filter((e): e is Amplifier => e.type === 'A' && !e.ideal);
    const size = index.size + branches.length;
    const base = Array.from({ length: size }, () => new Float64Array(size));
    const baseRhs = new Float64Array(size);
    const addTo = (matrix: Float64Array[], row: number | undefined, col: number | undefined, value: number) => {
      if (row !== undefined && col !== undefined) matrix[row]![col]! += value;
    };

    for (const e of inside) {
      const a = index.get(e.n1);
      const b = index.get(e.n2);
      if (e.type === 'G') {
        const g = 1 / e.resistance;
        addTo(base, a, a, g);
        addTo(base, b, b, g);
        addTo(base, a, b, -g);
        addTo(base, b, a, -g);
      } else if (e.type === 'I') {
        if (a !== undefined) baseRhs[a]! -= e.current;
        if (b !== undefined) baseRhs[b]! += e.current;
      }
    }
    branches.forEach((e, k) => {
      const row = index.size + k;
      const a = index.get(e.n1);
      const b = index.get(e.n2);
      addTo(base, a, row, 1);
      addTo(base, b, row, -1);
      if (e.type === 'V') {
        addTo(base, row, a, 1);
        addTo(base, row, b, -1);
        addTo(base, row, row, -e.rs);
        baseRhs[row] = e.emf;
      } else if (e.ideal) {
        addTo(base, row, index.get(e.plus), 1);
        addTo(base, row, index.get(e.minus), -1);
      }
    });

    const at = (x: ArrayLike<number> | null, node: number): number => (x === null || node === reference ? 0 : (x[index.get(node)!] ?? 0));
    const first = start === null ? null : Float64Array.from(index.keys(), (node) => start[node]! - start[reference]!);
    let points = devices.map((e) => nodesOf(e).map((n) => at(first, n)));
    let regions = amps.map((e) => ampRegion(e, at(first, e.plus) - at(first, e.minus)));

    const build = () => {
      const matrix = base.map((row) => Float64Array.from(row));
      const rhs = Float64Array.from(baseRhs);
      devices.forEach((e, k) => {
        const nodes = nodesOf(e).map((n) => index.get(n));
        const { i, g } = e.small ? { i: nodes.map(() => 0), g: e.small } : evaluateDevice(e.device, points[k]!);
        nodes.forEach((row, r) => {
          if (row === undefined) return;
          let constant = i[r]!;
          nodes.forEach((col, c) => {
            addTo(matrix, row, col, g[r]![c]!);
            if (!e.small) constant -= g[r]![c]! * points[k]![c]!;
          });
          rhs[row]! -= constant;
        });
      });
      amps.forEach((e, k) => {
        const row = index.size + branches.indexOf(e);
        const region = regions[k]!;
        addTo(matrix, row, index.get(e.n1), 1);
        addTo(matrix, row, index.get(e.n2), -1);
        if (region === 'linear') {
          addTo(matrix, row, index.get(e.plus), -e.gain);
          addTo(matrix, row, index.get(e.minus), e.gain);
          rhs[row] = e.base + e.gain * e.offset;
        } else rhs[row] = region === 'high' ? e.high : region === 'low' ? e.low : e.base + (region === 'swing+' ? e.swing : -e.swing);
      });
      return { matrix, rhs };
    };

    const nonlinear = devices.some((e) => !e.small) || amps.length > 0;
    let system = build();
    let solved = solveLinear(system.matrix, system.rhs, { condition: !nonlinear });
    if (!solved.ok) return { ok: false, reason: 'singular', ids };
    if (nonlinear) {
      let converged = false;
      for (let round = 0; round < MAX_ITERATIONS && !converged; round++) {
        const x: Float64Array = solved.x;
        const largest = x.subarray(0, index.size).reduce((max, v) => Math.max(max, Math.abs(v)), 0);
        const next = devices.map((e) => nodesOf(e).map((n) => at(x, n)));
        const nextRegions = amps.map((e) => ampRegion(e, at(x, e.plus) - at(x, e.minus)));
        converged = devices.every((e, k) => e.small || terminalChange(next[k]!, points[k]!) <= VOLTAGE_TOLERANCE + RELATIVE_TOLERANCE * largest)
          && nextRegions.every((r, k) => r === regions[k]);
        points = devices.map((e, k) => (e.small ? next[k]! : limitDevice(e.device, next[k]!, points[k]!)));
        regions = nextRegions;
        system = build();
        solved = solveLinear(system.matrix, system.rhs, { condition: converged });
        if (!solved.ok) return { ok: false, reason: 'singular', ids };
      }
      if (!converged) return { ok: false, reason: 'diverged', ids };
    }
    conditionEstimate = Math.max(conditionEstimate, solved.conditionEstimate);
    for (const [node, i] of index) local[node] = solved.x[i]!;
    for (const [k, e] of branches.entries()) branchCurrent.set(e.id, solved.x[index.size + k]!);
  }
  return { ok: true, local, branchCurrent, conditionEstimate };
}

/** 独立電源の大きさをk倍にした回路。 */
const scaled = (elements: NetElement[], k: number): NetElement[] =>
  elements.map((e) => (e.type === 'V' ? { ...e, emf: k * e.emf } : e.type === 'I' ? { ...e, current: k * e.current } : e.type === 'A' ? { ...e, offset: k * e.offset, base: k * e.base } : e));

/**
 * 直接には収束しない回路を、解きやすい回路から少しずつ近づけて解く。最後は必ず元の回路を解く。
 * 1. 電源を0から少しずつ上げる。
 * 2. オペアンプの出力が0 Vから時間とともに変わる様子をたどる。
 */
function approach(netlist: LinearNetlist, islandOf: number[]): Attempt | null {
  let start: Float64Array | null = null;
  let level = 0;
  let step = 0.1;
  while (level < 1 && step > 1e-4) {
    const next: number = Math.min(1, level + step);
    const tried = iterate({ ...netlist, elements: scaled(netlist.elements, next) }, islandOf, start);
    if (tried.ok) {
      [start, level, step] = [tried.local, next, step * 2];
      if (level === 1) return tried;
    } else step /= 4;
  }
  return settleAmps(netlist, islandOf, new Map());
}

/** オペアンプの出力をinitialから始め、十分に時間がたって落ち着いた状態を求める。 */
function settleAmps(netlist: LinearNetlist, islandOf: number[], initial: ReadonlyMap<string, number>): Attempt | null {
  const amps = netlist.elements.filter((e): e is Amplifier => e.type === 'A' && !e.ideal);
  if (amps.length === 0) return null;
  const outputs = new Map(amps.map((e) => [e.id, initial.get(e.id) ?? 0]));
  let start: ArrayLike<number> | null = null;
  const fastest = Math.max(...amps.map((e) => e.gbw));
  const slowest = Math.min(...amps.map((e) => e.gbw / e.gain));
  for (let h = 0.01 / fastest; h < 1e4 / slowest; h *= 1.5) {
    const elements = netlist.elements.map((e) => (e.type === 'A' && !e.ideal ? { ...ampAfter(e, outputs.get(e.id)!, h), swing: Infinity } : e));
    const tried = iterate({ ...netlist, elements }, islandOf, start);
    if (!tried.ok) return null;
    start = tried.local;
    for (const e of amps) outputs.set(e.id, tried.local[e.n1]! - tried.local[e.n2]!);
  }
  const final = iterate(netlist, islandOf, start);
  return final.ok ? final : null;
}

/** 出力がoutputだったオペアンプの、時間h後の特性(1次遅れを後退オイラー法で離散化したもの)。 */
export function ampAfter(e: Amplifier, output: number, h: number): Amplifier {
  const omega = 2 * Math.PI * e.gbw;
  const decay = 1 + (h * omega) / e.gain;
  return { ...e, base: output / decay, gain: (h * omega) / decay, swing: (h * e.slew) / decay };
}

export interface SolveOptions {
  /** 反復を始める電位。時間変化の計算では、直前の時刻の電位を使う。 */
  start?: ArrayLike<number> | undefined;
  /** オペアンプの出力を、この値から始めて落ち着かせる。 */
  outputs?: ReadonlyMap<string, number>;
}

/** 修正節点解析(MNA)で直流動作点を求める。非線形素子はニュートン法で扱う。 */
export function solveNetlist(netlist: LinearNetlist, { start, outputs }: SolveOptions = {}): NetSolution {
  const { nodeCount, elements, ground } = netlist;
  const islandOf = findIslands(nodeCount, elements);
  const diagnostics: Diagnostic[] = [];
  const states: Record<string, ElementState> = {};

  const fail = (extra: Diagnostic[]): NetSolution => ({
    status: 'error',
    diagnostics: [...diagnostics, ...extra],
    nodeVoltages: Array.from({ length: nodeCount }, () => null),
    elements: {},
    islandOf,
    localVoltages: [],
    quality: null,
  });

  const structural = [
    ...checkVoltageLoops(nodeCount, elements), ...checkCurrentSources(elements, islandOf),
    ...checkAmpOutputs(nodeCount, elements), ...checkControls(elements, islandOf),
  ];
  if (structural.length > 0) return fail(structural);

  const nonlinear = elements.some((e) => e.type === 'N' || e.type === 'A');
  let solved: Attempt | null = outputs ? settleAmps(netlist, islandOf, outputs) : iterate(netlist, islandOf, start ?? null);
  if (nonlinear && !outputs && !solved?.ok) solved = approach(netlist, islandOf) ?? solved;
  if (!solved?.ok) {
    const ideal = elements.filter((e) => e.type === 'A' && e.ideal).map((e) => e.id);
    if (solved === null || solved.reason === 'diverged') {
      return fail([{
        code: 'NOT_CONVERGED', severity: 'error', message: '計算が収束しませんでした。',
        advice: '値は表示しません。電源電圧や部品定数が極端でないか、半導体に電流を制限する抵抗があるかを確認してください。学習者の操作の誤りとは限りません。',
        componentIds: elements.filter((e) => e.type === 'N' || e.type === 'A').map((e) => e.id),
      }]);
    }
    return fail([ideal.length > 0
      ? {
          code: 'AMP_NO_FEEDBACK', severity: 'error', message: '理想オペアンプの出力を1つに決められません。',
          advice: '出力から-入力へ戻る経路(負帰還)を作ってください。比較器として使う場合は、非理想のモデルに切り替えてください。', componentIds: ideal,
        }
      : {
          code: 'SINGULAR_MATRIX', severity: 'error', message: '連立方程式の解を1つに決められませんでした。',
          advice: '理想電源や理想測定器の接続、極端に異なる部品定数を見直してください。', componentIds: solved.ids,
        }]);
  }
  const { local: localVoltage, branchCurrent, conditionEstimate } = solved;
  const groundIsland = ground === null ? null : islandOf[ground]!;
  const nodeVoltages = islandOf.map((island, node) => (island === groundIsland ? localVoltage[node]! : null));

  for (const e of elements) {
    const comparable = e.n1 === e.n2 || islandOf[e.n1] === islandOf[e.n2];
    const v = comparable ? localVoltage[e.n1]! - localVoltage[e.n2]! : null;
    if (e.type === 'N') {
      const volts = nodesOf(e).map((n) => localVoltage[n]!);
      // 接線ではなく、素子の特性式そのものから電流を求める。電流則の検査が、収束の検査を兼ねる。
      const currents = e.small ? e.small.map((row) => row.reduce((sum, g, k) => sum + g * volts[k]!, 0)) : evaluateDevice(e.device, volts).i;
      const control = e.control === null ? undefined : { v: volts[1]! - volts[2]!, i: currents[1]! };
      states[e.id] = { v, i: currents[0]!, p: v! * currents[0]! + (control ? control.v * control.i : 0), ...(control ? { control } : {}) };
      continue;
    }
    if (e.type === 'A') {
      const i = branchCurrent.get(e.id)!;
      states[e.id] = { v, i, p: v! * i, control: { v: localVoltage[e.plus]! - localVoltage[e.minus]!, i: 0 } };
      continue;
    }
    const i =
      e.type === 'G' ? v! / e.resistance : e.type === 'V' ? branchCurrent.get(e.id)! : e.type === 'I' ? e.current : 0;
    // 電流が0なら、電位差が定まらない場合でも電力は0である。
    states[e.id] = { v, i, p: i === 0 ? 0 : v! * i };
  }

  const quality = { ...checkBalance(nodeCount, elements, states, localVoltage), conditionEstimate };
  const expectedError = conditionEstimate * Number.EPSILON;
  if (
    expectedError > REJECT_RELATIVE_ERROR ||
    quality.maxRelativeKclResidual > REJECT_RESIDUAL ||
    quality.relativePowerResidual > REJECT_RESIDUAL
  ) {
    return fail([
      {
        code: 'NUMERICAL_ERROR',
        severity: 'error',
        message: '計算誤差が大きく、信頼できる結果を得られませんでした。',
        advice: '桁が大きく異なる部品定数の組合せを見直してください。学習者の操作の誤りとは限りません。',
        componentIds: [],
      },
    ]);
  }
  if (expectedError > WARN_RELATIVE_ERROR) {
    diagnostics.push({
      code: 'ILL_CONDITIONED',
      severity: 'warning',
      message: '部品定数の桁の差が大きく、数値誤差が通常より大きくなる可能性があります。',
      advice: '有効数字を控えめに読み取ってください。',
      componentIds: [],
    });
  }

  return { status: 'ok', diagnostics, nodeVoltages, elements: states, islandOf, localVoltages: [...localVoltage], quality };
}

export function findIslands(nodeCount: number, elements: NetElement[]): number[] {
  const island = Array.from({ length: nodeCount }, (_, i) => i);
  const find = (i: number): number => {
    while (island[i] !== i) {
      island[i] = island[island[i]!]!;
      i = island[i]!;
    }
    return i;
  };
  for (const e of elements) {
    if (e.type === 'G' || e.type === 'V' || e.type === 'N' || e.type === 'A') island[find(e.n2)] = find(e.n1);
    // ゲートは絶縁されているので、電流の通り道にならない。
    if (e.type === 'N' && e.control !== null && e.device.kind === 'bjt') island[find(e.control)] = find(e.n1);
  }
  return island.map((_, i) => find(i));
}

/** 抵抗を含まない電圧枝だけの閉路を探し、短絡・矛盾・不定を区別する。 */
export function checkVoltageLoops(nodeCount: number, elements: NetElement[]): Diagnostic[] {
  const adjacency: Array<Array<{ to: number; drop: number; element: Branch }>> = Array.from(
    { length: nodeCount },
    () => [],
  );
  const diagnostics: Diagnostic[] = [];

  for (const e of elements) {
    if (e.type !== 'V' || e.rs !== 0) continue;
    const path = findPath(adjacency, e.n1, e.n2);
    if (path === null) {
      adjacency[e.n1]!.push({ to: e.n2, drop: e.emf, element: e });
      adjacency[e.n2]!.push({ to: e.n1, drop: -e.emf, element: e });
      continue;
    }

    const loop = [e, ...path.elements];
    const componentIds = loop.map((b) => b.id);
    const mismatch = Math.abs(path.drop - e.emf);
    const scale = Math.max(...loop.map((b) => Math.abs(b.emf)));
    const activeSources = loop.filter((b) => b.emf !== 0).length;

    if (mismatch <= 1e-12 * scale) {
      diagnostics.push({
        code: 'INDETERMINATE_LOOP',
        severity: 'error',
        message: '抵抗0の経路が並列になっており、電流の分かれ方を1つに決められません。',
        advice: '並列になった理想電流計、閉じたスイッチ、理想電源のいずれかを外すか、内部抵抗を設定してください。',
        componentIds,
      });
    } else if (activeSources <= 1) {
      diagnostics.push({
        code: 'SHORTED_SOURCE',
        severity: 'error',
        message: '理想電圧源が短絡しています。',
        advice:
          '電源の両端が抵抗を通らずにつながっています。電流計を並列に入れていないか、導線だけの経路がないかを確認してください。現実の回路では大電流による発熱や発火の危険があります。',
        componentIds,
      });
    } else {
      diagnostics.push({
        code: 'CONFLICTING_SOURCES',
        severity: 'error',
        message: '電圧の異なる理想電圧源が、抵抗を挟まずに並列につながっています。',
        advice: '同じ2点間の電圧を2通りに決めることはできません。電圧をそろえるか、内部抵抗を設定してください。',
        componentIds,
      });
    }
  }
  return diagnostics;
}

function findPath(
  adjacency: Array<Array<{ to: number; drop: number; element: Branch }>>,
  from: number,
  to: number,
): { drop: number; elements: Branch[] } | null {
  const visited = new Set([from]);
  const queue: Array<{ node: number; drop: number; elements: Branch[] }> = [{ node: from, drop: 0, elements: [] }];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.node === to) return { drop: current.drop, elements: current.elements };
    for (const edge of adjacency[current.node]!) {
      if (visited.has(edge.to)) continue;
      visited.add(edge.to);
      queue.push({
        node: edge.to,
        drop: current.drop + edge.drop,
        elements: [...current.elements, edge.element],
      });
    }
  }
  return null;
}

/** 理想電流源の電流に戻り道があるかを調べる。 */
export function checkCurrentSources(elements: NetElement[], islandOf: number[]): Diagnostic[] {
  return elements
    .filter((e) => e.type === 'I' && e.current !== 0 && islandOf[e.n1] !== islandOf[e.n2])
    .map((e) => ({
      code: 'CURRENT_SOURCE_OPEN' as const,
      severity: 'error' as const,
      message: '電流源の電流に戻り道がありません。',
      advice: '理想電流源は開放できません。両端の間に、抵抗を通って電流が戻る経路を作ってください。',
      componentIds: [e.id],
    }));
}

/** オペアンプの出力が、電圧の決まった節点に直結されていないかを調べる。 */
function checkAmpOutputs(nodeCount: number, elements: NetElement[]): Diagnostic[] {
  const rigid = Array.from({ length: nodeCount }, (_, i) => i);
  const find = (i: number): number => (rigid[i] === i ? i : (rigid[i] = find(rigid[i]!)));
  for (const e of elements) if (e.type === 'V' && e.rs === 0) rigid[find(e.n2)] = find(e.n1);
  const found: Diagnostic[] = [];
  for (const e of elements) {
    if (e.type !== 'A') continue;
    if (find(e.n1) === find(e.n2)) {
      found.push({
        code: 'AMP_OUTPUT_TIED', severity: 'error', message: 'オペアンプの出力が、接地、電圧源、またはほかのオペアンプの出力に直結されています。',
        advice: '出力の電圧を2通りに決めることはできません。配線を見直すか、間に抵抗を入れてください。', componentIds: [e.id],
      });
    } else rigid[find(e.n1)] = find(e.n2);
  }
  return found;
}

/** ゲートやオペアンプの入力の電位が、回路のほかの部分から決まるかを調べる。 */
function checkControls(elements: NetElement[], islandOf: number[]): Diagnostic[] {
  return elements.flatMap((e): Diagnostic[] => {
    const floating = e.type === 'A' ? islandOf[e.plus] !== islandOf[e.n2] || islandOf[e.minus] !== islandOf[e.n2]
      : e.type === 'N' && e.control !== null && islandOf[e.control] !== islandOf[e.n1];
    return floating
      ? [{
          code: 'CONTROL_FLOATING', severity: 'error', message: e.type === 'A' ? 'オペアンプの入力端子の電位が決まりません。' : 'MOSFETのゲートの電位が決まりません。',
          advice: 'この端子には電流がほとんど流れないため、直流の通り道がないと電位が定まりません。抵抗を通して、接地か電源につないでください。', componentIds: [e.id],
        }]
      : [];
  });
}

/** 電流がほぼ0の回路で丸め誤差どうしの比を取らないための、相対的な下限。 */
const BALANCE_FLOOR = 1e-8;

/** 解とは独立に、部品の電流からKCLと電力収支を確かめる。 */
function checkBalance(
  nodeCount: number,
  elements: NetElement[],
  states: Record<string, ElementState>,
  localVoltage: Float64Array,
): Omit<SolutionQuality, 'conditionEstimate'> {
  const net = new Float64Array(nodeCount);
  const gross = new Float64Array(nodeCount);
  const conductance = new Float64Array(nodeCount);
  const maxVoltage = localVoltage.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  let totalConductance = 0;
  let power = 0;
  let grossPower = 0;
  for (const e of elements) {
    const { i, p } = states[e.id]!;
    if (i === null || p === null) continue;
    const control = states[e.id]!.control?.i ?? 0;
    net[e.n1]! += i;
    net[e.n2]! -= i + control;
    gross[e.n1]! += Math.abs(i);
    gross[e.n2]! += Math.abs(i + control);
    if (e.type === 'N' && e.control !== null) {
      net[e.control]! += control;
      gross[e.control]! += Math.abs(control);
    }
    if (e.type === 'G') {
      conductance[e.n1]! += 1 / e.resistance;
      conductance[e.n2]! += 1 / e.resistance;
      totalConductance += 1 / e.resistance;
    }
    power += p;
    grossPower += Math.abs(p);
  }
  const currentFloor = BALANCE_FLOOR * maxVoltage * conductance.reduce((max, g) => Math.max(max, g), 0);
  let maxRelativeKclResidual = 0;
  for (let n = 0; n < nodeCount; n++) {
    const scale = gross[n]! + currentFloor;
    if (scale > 0) maxRelativeKclResidual = Math.max(maxRelativeKclResidual, Math.abs(net[n]!) / scale);
  }
  const powerScale = grossPower + BALANCE_FLOOR * maxVoltage ** 2 * totalConductance;
  return { maxRelativeKclResidual, relativePowerResidual: powerScale > 0 ? Math.abs(power) / powerScale : 0 };
}
