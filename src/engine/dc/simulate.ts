import { compileCircuit } from '../circuit/netlist';
import {
  terminalKey,
  type CircuitDocument,
  type Diagnostic,
  type OhmReading,
  type SimulationResult,
} from '../circuit/types';
import { equivalentResistance } from './equivalent';
import { solveWithLeds } from './solveWithLeds';

/** 回路図データの直流定常状態を解析する。ReactやDOMには依存しない。 */
export function simulateDc(doc: CircuitDocument): SimulationResult {
  const { netlist, diagnostics } = compileCircuit(doc);
  const all: Diagnostic[] = [...diagnostics];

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
    return finish({});
  }

  const kindOf = new Map(doc.components.map((c) => [c.id, c.kind]));
  const sources = netlist.elements.filter((e) => ['vsource', 'isource'].includes(kindOf.get(e.id) ?? ''));
  if (sources.length > 0 && netlist.ground === null) {
    all.push({
      code: 'MISSING_GROUND',
      severity: 'error',
      message: '基準電位(接地)が接続されていません。',
      advice:
        '電位は基準があって初めて数値になります。回路の1点(通常は電源の負極側)に接地を配線してください。',
      componentIds: [],
    });
  }
  if (all.some((d) => d.severity === 'error')) return finish({});

  const solution = solveWithLeds(netlist);
  all.push(...solution.diagnostics);
  if (solution.status === 'error') return finish({});

  const groundIsland = netlist.ground === null ? null : solution.islandOf[netlist.ground]!;
  if (groundIsland !== null) {
    const floating = netlist.elements.filter(
      (e) => solution.islandOf[e.n1] !== groundIsland && solution.islandOf[e.n2] !== groundIsland,
    );
    if (floating.length > 0) {
      all.push({
        code: 'FLOATING_NODES',
        severity: 'warning',
        message: '基準電位とつながっていない部分があります(浮遊節点)。',
        advice:
          'その部分の電位は決まりません。部品両端の電圧と電流は計算できます。意図しない場合は、配線やスイッチの状態を確認してください。',
        componentIds: floating.map((e) => e.id),
      });
    }
  }

  const ohmReadings: Record<string, OhmReading> = {};
  for (const c of doc.components) {
    const state = solution.elements[c.id];
    if (!state) continue;
    if (c.kind === 'voltmeter' && state.v === null) {
      all.push({
        code: 'METER_UNDEFINED',
        severity: 'warning',
        message: `${c.label}の2端子は互いにつながっていない回路にあり、電位差が決まりません。`,
        advice: '測定したい部品の両端に、電圧計を並列に接続してください。',
        componentIds: [c.id],
      });
    }
    if (c.kind === 'led' && state.i !== null && state.i > (c.params.ratedCurrent as number) * (1 + 1e-9)) {
      all.push({
        code: 'LED_OVER_CURRENT',
        severity: 'warning',
        message: `${c.label}の電流が定格電流を超えています。`,
        advice: '現実のLEDは発熱で劣化または破損します。直列の抵抗を大きくして、電流を減らしてください。',
        componentIds: [c.id],
      });
    }
    if (c.kind === 'ohmmeter') {
      const a = netlist.terminalNode[terminalKey(c.id, 'p')]!;
      const b = netlist.terminalNode[terminalKey(c.id, 'n')]!;
      const measured = new Set([solution.islandOf[a], solution.islandOf[b]]);
      const powered = sources.filter((e) => measured.has(solution.islandOf[e.n1]) || measured.has(solution.islandOf[e.n2]));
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
