import { compileCircuit, steadyState, type Netlist } from '../circuit/netlist';
import {
  terminalKey,
  type CircuitDocument,
  type Diagnostic,
  type OhmReading,
  type SimulationResult,
} from '../circuit/types';
import { equivalentResistance } from './equivalent';
import type { NetSolution } from './solveNetlist';
import { solveWithLeds } from './solveWithLeds';

/** 解析を始める前に、回路として成り立っているかを調べる。 */
export function prepare(doc: CircuitDocument): { netlist: Netlist; diagnostics: Diagnostic[]; sourceIds: Set<string> } {
  const { netlist, diagnostics } = compileCircuit(doc);
  const all: Diagnostic[] = [...diagnostics];
  const kindOf = new Map(doc.components.map((c) => [c.id, c.kind]));
  const sourceIds = new Set(netlist.elements.map((e) => e.id).filter((id) => ['vsource', 'isource', 'acsource'].includes(kindOf.get(id) ?? '')));

  if (netlist.elements.length === 0) {
    if (!all.some((d) => d.severity === 'error')) {
      const hasParts = doc.components.length > 0;
      all.push({
        code: 'EMPTY_CIRCUIT',
        severity: 'error',
        message: hasParts ? '配線された部品がありません。' : '部品がありません。',
        advice: hasParts
          ? '端子から端子へドラッグして配線してください。'
          : '左の部品ライブラリから、電源、抵抗、接地を配置してください。',
        componentIds: [],
      });
    }
  } else if (sourceIds.size > 0 && netlist.ground === null) {
    all.push({
      code: 'MISSING_GROUND',
      severity: 'error',
      message: '基準電位(接地)が接続されていません。',
      advice:
        '電位は基準があって初めて数値になります。回路の1点(通常は電源の負極側)に接地を配線してください。',
      componentIds: [],
    });
  }
  return { netlist, diagnostics: all, sourceIds };
}

/** 解けた回路について、値の解釈に注意が必要な点を挙げる。 */
export function describeState(doc: CircuitDocument, netlist: Netlist, solution: NetSolution): Diagnostic[] {
  const found: Diagnostic[] = [];
  const groundIsland = netlist.ground === null ? null : solution.islandOf[netlist.ground]!;
  if (groundIsland !== null) {
    const floating = netlist.elements.filter(
      (e) => solution.islandOf[e.n1] !== groundIsland && solution.islandOf[e.n2] !== groundIsland,
    );
    if (floating.length > 0) {
      found.push({
        code: 'FLOATING_NODES',
        severity: 'warning',
        message: '基準電位とつながっていない部分があります(浮遊節点)。',
        advice:
          'その部分の電位は決まりません。部品両端の電圧と電流は計算できます。意図しない場合は、配線やスイッチの状態を確認してください。',
        componentIds: floating.map((e) => e.id),
      });
    }
  }
  for (const c of doc.components) {
    const state = solution.elements[c.id];
    if (!state) continue;
    if (c.kind === 'voltmeter' && state.v === null) {
      found.push({
        code: 'METER_UNDEFINED',
        severity: 'warning',
        message: `${c.label}の2端子は互いにつながっていない回路にあり、電位差が決まりません。`,
        advice: '測定したい部品の両端に、電圧計を並列に接続してください。',
        componentIds: [c.id],
      });
    }
    if (c.kind === 'led' && state.i !== null && state.i > (c.params.ratedCurrent as number) * (1 + 1e-9)) {
      found.push({
        code: 'LED_OVER_CURRENT',
        severity: 'warning',
        message: `${c.label}の電流が定格電流を超えています。`,
        advice: '現実のLEDは発熱で劣化または破損します。直列の抵抗を大きくして、電流を減らしてください。',
        componentIds: [c.id],
      });
    }
  }
  return found;
}

/**
 * 回路図データの直流定常状態を解析する。ReactやDOMには依存しない。
 * コンデンサは開放、コイルは巻線抵抗だけの導線として扱う(十分に時間がたった後の状態)。
 */
export function simulateDc(doc: CircuitDocument): SimulationResult {
  const { netlist, diagnostics: all, sourceIds } = prepare(doc);

  const finish = (partial: Partial<SimulationResult>): SimulationResult => ({
    status: all.some((d) => d.severity === 'error') ? 'error' : 'ok',
    diagnostics: all,
    terminalNode: netlist.terminalNode,
    nodeVoltages: Array.from({ length: netlist.nodeCount }, () => null),
    elements: {},
    ohmReadings: {},
    quality: null,
    ...partial,
  });
  if (all.some((d) => d.severity === 'error')) return finish({});

  const solution = solveWithLeds(steadyState(netlist));
  all.push(...solution.diagnostics);
  if (solution.status === 'error') return finish({});
  all.push(...describeState(doc, netlist, solution));

  const ohmReadings: Record<string, OhmReading> = {};
  for (const c of doc.components) {
    if (c.kind === 'ohmmeter' && solution.elements[c.id]) {
      const a = netlist.terminalNode[terminalKey(c.id, 'p')]!;
      const b = netlist.terminalNode[terminalKey(c.id, 'n')]!;
      const measured = new Set([solution.islandOf[a], solution.islandOf[b]]);
      const powered = netlist.elements.filter((e) => sourceIds.has(e.id) && (measured.has(solution.islandOf[e.n1]) || measured.has(solution.islandOf[e.n2])));
      if (powered.length > 0) {
        ohmReadings[c.id] = { status: 'invalid', reason: '電源がつながっています' };
        all.push({
          code: 'OHMMETER_POWERED',
          severity: 'warning',
          message: `${c.label}は、電源につながった回路の抵抗を測定できません。`,
          advice: '抵抗計は自分で電流を流して測ります。電源を外すか無効にしてから測定してください。',
          componentIds: [c.id, ...powered.map((e) => e.id)],
        });
      } else {
        ohmReadings[c.id] = equivalentResistance(netlist, a, b);
      }
    }
  }

  return finish({
    nodeVoltages: solution.nodeVoltages,
    elements: solution.elements,
    ohmReadings,
    quality: solution.quality,
  });
}
