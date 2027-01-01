import type { StaticElement, StaticNetlist } from '../circuit/netlist';
import type { Diagnostic, ElementState, SolutionQuality } from '../circuit/types';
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

/** 修正節点解析(MNA)で直流動作点を求める。 */
export function solveNetlist(netlist: LinearNetlist): NetSolution {
  const { nodeCount, elements, ground } = netlist;
  const islandOf = findIslands(nodeCount, elements);
  const diagnostics: Diagnostic[] = [];
  const nodeVoltages: Array<number | null> = Array.from({ length: nodeCount }, () => null);
  const states: Record<string, ElementState> = {};

  const fail = (extra: Diagnostic[]): NetSolution => ({
    status: 'error',
    diagnostics: [...diagnostics, ...extra],
    nodeVoltages: nodeVoltages.map(() => null),
    elements: {},
    islandOf,
    localVoltages: [],
    quality: null,
  });

  const structural = [...checkVoltageLoops(nodeCount, elements), ...checkCurrentSources(elements, islandOf)];
  if (structural.length > 0) return fail(structural);

  const groundIsland = ground === null ? null : islandOf[ground]!;
  const localVoltage = new Float64Array(nodeCount);
  const branchCurrent = new Map<string, number>();
  let conditionEstimate = 1;

  // 電流の通り道でつながっていない部分どうしは独立に解く。
  const islands = [...new Set(islandOf)];
  for (const island of islands) {
    const nodes = islandOf.flatMap((value, node) => (value === island ? [node] : []));
    const inside = elements.filter((e) => e.type !== 'OPEN' && islandOf[e.n1] === island && islandOf[e.n2] === island);
    if (inside.length === 0) {
      if (island === groundIsland) nodeVoltages[ground!] = 0;
      continue;
    }

    const reference = island === groundIsland ? ground! : nodes[0]!;
    const index = new Map<number, number>();
    for (const node of nodes) if (node !== reference) index.set(node, index.size);
    const branches = inside.filter((e): e is Branch => e.type === 'V');
    const size = index.size + branches.length;
    const matrix = Array.from({ length: size }, () => new Float64Array(size));
    const rhs = new Float64Array(size);

    const add = (row: number | undefined, col: number | undefined, value: number) => {
      if (row !== undefined && col !== undefined) matrix[row]![col]! += value;
    };

    for (const e of inside) {
      const a = index.get(e.n1);
      const b = index.get(e.n2);
      if (e.type === 'G') {
        const g = 1 / e.resistance;
        add(a, a, g);
        add(b, b, g);
        add(a, b, -g);
        add(b, a, -g);
      } else if (e.type === 'I') {
        if (a !== undefined) rhs[a]! -= e.current;
        if (b !== undefined) rhs[b]! += e.current;
      }
    }
    branches.forEach((e, k) => {
      const row = index.size + k;
      const a = index.get(e.n1);
      const b = index.get(e.n2);
      add(a, row, 1);
      add(b, row, -1);
      add(row, a, 1);
      add(row, b, -1);
      add(row, row, -e.rs);
      rhs[row] = e.emf;
    });

    const solved = solveLinear(matrix, rhs);
    if (!solved.ok) {
      return fail([
        {
          code: 'SINGULAR_MATRIX',
          severity: 'error',
          message: '連立方程式の解を1つに決められませんでした。',
          advice: '理想電源や理想測定器の接続、極端に異なる部品定数を見直してください。',
          componentIds: inside.map((e) => e.id),
        },
      ]);
    }
    conditionEstimate = Math.max(conditionEstimate, solved.conditionEstimate);

    for (const [node, i] of index) localVoltage[node] = solved.x[i]!;
    localVoltage[reference] = 0;
    branches.forEach((e, k) => branchCurrent.set(e.id, solved.x[index.size + k]!));
    if (island === groundIsland) for (const node of nodes) nodeVoltages[node] = localVoltage[node]!;
  }

  for (const e of elements) {
    const comparable = e.n1 === e.n2 || islandOf[e.n1] === islandOf[e.n2];
    const v = comparable ? localVoltage[e.n1]! - localVoltage[e.n2]! : null;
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
    if (e.type === 'G' || e.type === 'V') island[find(e.n2)] = find(e.n1);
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
    net[e.n1]! += i;
    net[e.n2]! -= i;
    gross[e.n1]! += Math.abs(i);
    gross[e.n2]! += Math.abs(i);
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
