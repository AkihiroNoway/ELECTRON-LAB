import { solveLinear } from '../solver/linear';
import { COMPONENT_LIBRARY } from './library';
import { terminalKey, type CircuitDocument, type ComponentKind, type ElementState, type SimulationResult } from './types';

/** 各端子から部品へ流れ込む電流。端子の並びは部品の定義と同じ。 */
export function terminalCurrents(kind: ComponentKind, state: ElementState | undefined): number[] {
  const count = COMPONENT_LIBRARY[kind].terminals.length;
  const i = state?.i ?? 0;
  if (count === 2) return [i, -i];
  // オペアンプの出力電流は、図にない電源端子から供給され、接地へ戻るものとして扱う。
  if (kind === 'opamp') return [i, 0, 0];
  if (count === 3) return [i, state?.control?.i ?? 0, -i - (state?.control?.i ?? 0)];
  return Array.from({ length: count }, () => 0);
}

/**
 * 各配線を流れる電流(fromからtoの向きを正)を求める。
 * 導線の抵抗は0なので、導線だけの閉路があると配分は一意に決まらない。
 * その場合は、すべての導線の抵抗が等しいと仮定した配分になる(表示専用)。
 */
export function computeWireCurrents(doc: CircuitDocument, sim: SimulationResult): Record<string, number> {
  const result: Record<string, number> = {};
  if (sim.status !== 'ok') return result;

  // 端子から導線側へ流れ出る電流。
  const injection = new Map<string, number>();
  const groundTerminals = new Set<string>();
  for (const c of doc.components) {
    const terminals = COMPONENT_LIBRARY[c.kind].terminals;
    terminalCurrents(c.kind, sim.elements[c.id]).forEach((i, k) => injection.set(terminalKey(c.id, terminals[k]!.id), -i));
    if (c.kind === 'ground') groundTerminals.add(terminalKey(c.id, 'g'));
  }

  const wires = doc.wires
    .map((w) => ({
      id: w.id,
      a: terminalKey(w.from.component, w.from.terminal),
      b: terminalKey(w.to.component, w.to.terminal),
    }))
    .filter((w) => w.a !== w.b);
  const neighbours = new Map<string, Array<{ to: string; wire: (typeof wires)[number] }>>();
  for (const w of wires) {
    for (const [from, to] of [[w.a, w.b], [w.b, w.a]] as const) {
      if (!neighbours.has(from)) neighbours.set(from, []);
      neighbours.get(from)!.push({ to, wire: w });
    }
  }

  const seen = new Set<string>();
  for (const start of neighbours.keys()) {
    if (seen.has(start)) continue;
    const group = [start];
    seen.add(start);
    for (let k = 0; k < group.length; k++) {
      for (const { to } of neighbours.get(group[k]!)!) {
        if (!seen.has(to)) {
          seen.add(to);
          group.push(to);
        }
      }
    }

    const current = group.map((t) => injection.get(t) ?? 0);
    // 離れた場所の接地どうしは、接地を通して電流が行き来する。
    const imbalance = current.reduce((sum, i) => sum + i, 0);
    const groundIndex = group.findIndex((t) => groundTerminals.has(t));
    if (groundIndex >= 0) current[groundIndex]! -= imbalance;

    const index = new Map(group.map((t, i) => [t, i]));
    const n = group.length - 1; // 最後の端子を基準にする。
    const matrix = Array.from({ length: n }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) {
      for (const { to } of neighbours.get(group[i]!)!) {
        matrix[i]![i]! += 1;
        const j = index.get(to)!;
        if (j < n) matrix[i]![j]! -= 1;
      }
    }
    const solved = solveLinear(matrix, Float64Array.from(current.slice(0, n)));
    if (!solved.ok) continue;
    const level = (t: string) => {
      const i = index.get(t)!;
      return i < n ? solved.x[i]! : 0;
    };
    for (const t of group) {
      for (const { wire } of neighbours.get(t)!) if (wire.a === t) result[wire.id] = level(wire.a) - level(wire.b);
    }
  }
  return result;
}
