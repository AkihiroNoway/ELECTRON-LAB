import { steadyState, type Netlist } from '../circuit/netlist';
import { solveNetlist, type NetElement } from './solveNetlist';

export type EquivalentResistance = { status: 'value'; ohms: number } | { status: 'open' } | { status: 'invalid'; reason: string };

/**
 * 独立電源を0にしたときの、2節点間の等価抵抗を求める。
 * 電圧源は短絡(内部抵抗だけを残す)、電流源は開放し、1 Aの試験電流を流したときの電圧から求める。
 * コンデンサは開放、コイルは巻線抵抗とみなす(直流で十分に時間がたった後の値)。
 * LEDは電圧と電流が比例しないため、つながっている場合は1つの抵抗値で表せない。
 */
export function equivalentResistance(source: Netlist, a: number, b: number): EquivalentResistance {
  const netlist = steadyState(source);
  // 抵抗0の枝は節点をまとめて消去する。並列になっていても等価抵抗は一意に決まるため。
  const merged = Array.from({ length: netlist.nodeCount }, (_, i) => i);
  const find = (i: number): number => (merged[i] === i ? i : (merged[i] = find(merged[i]!)));
  for (const e of netlist.elements) {
    if (e.type === 'V' && e.rs === 0) merged[find(e.n2)] = find(e.n1);
  }

  // 測定する2点から電流が届く範囲にLEDがあるかを調べる。
  const reachable = new Set([find(a), find(b)]);
  for (let size = 0; size !== reachable.size; ) {
    size = reachable.size;
    for (const e of netlist.elements) {
      const [n1, n2] = [find(e.n1), find(e.n2)];
      if (e.type === 'D' && n1 !== n2 && (reachable.has(n1) || reachable.has(n2))) {
        return { status: 'invalid', reason: 'LEDかダイオードがつながっています' };
      }
      const touches = [e.n1, e.n2, ...(e.type === 'N' && e.control !== null ? [e.control] : e.type === 'A' ? [e.plus, e.minus] : [])];
      if ((e.type === 'N' || e.type === 'A') && touches.some((n) => reachable.has(find(n)))) {
        return { status: 'invalid', reason: '半導体かオペアンプがつながっています' };
      }
      if ((e.type === 'G' || e.type === 'V') && (reachable.has(n1) || reachable.has(n2))) reachable.add(n1).add(n2);
    }
  }

  const elements: NetElement[] = [];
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
