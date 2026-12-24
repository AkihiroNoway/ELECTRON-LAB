import type { Netlist } from '../circuit/netlist';
import { solveNetlist } from './solveNetlist';

export type EquivalentResistance = { status: 'value'; ohms: number } | { status: 'open' };

/**
 * 独立電源を0にしたときの、2節点間の等価抵抗を求める。
 * 電圧源は短絡(内部抵抗だけを残す)、電流源は開放し、1 Aの試験電流を流したときの電圧から求める。
 */
export function equivalentResistance(netlist: Netlist, a: number, b: number): EquivalentResistance {
  // 抵抗0の枝は節点をまとめて消去する。並列になっていても等価抵抗は一意に決まるため。
  const merged = Array.from({ length: netlist.nodeCount }, (_, i) => i);
  const find = (i: number): number => (merged[i] === i ? i : (merged[i] = find(merged[i]!)));
  for (const e of netlist.elements) {
    if (e.type === 'V' && e.rs === 0) merged[find(e.n2)] = find(e.n1);
  }

  const elements: Netlist['elements'] = [];
  for (const e of netlist.elements) {
    const n1 = find(e.n1);
    const n2 = find(e.n2);
    if (n1 === n2) continue;
    if (e.type === 'G') elements.push({ ...e, n1, n2 });
    else if (e.type === 'V') elements.push({ ...e, n1, n2, emf: 0 });
  }

  const na = find(a);
  const nb = find(b);
  if (na === nb) return { status: 'value', ohms: 0 };

  const solution = solveNetlist({
    nodeCount: netlist.nodeCount,
    ground: nb,
    terminalNode: {},
    elements: [...elements, { id: '__test__', type: 'I', n1: na, n2: nb, current: -1 }],
  });
  if (solution.status === 'error') return { status: 'open' };
  return { status: 'value', ohms: solution.nodeVoltages[na]! };
}
