import { describe, expect, it } from 'vitest';
import type { CircuitDocument } from '../../src/engine/circuit/types';
import { simulateDc } from '../../src/engine/dc/simulate';
import { circuit, divider, G, R, seeded, V } from '../helpers';

/** ランダムな連結抵抗回路網。節点を接続点の代わりに抵抗の端子で表す。 */
function randomNetwork(seed: number, nodes: number): CircuitDocument {
  const rand = seeded(seed);
  const parts = [V('V1', 1 + 20 * rand()), G()];
  const wires: Array<[string, string]> = [['V1.n', 'G.g']];
  const anchor: string[] = ['V1.n', 'V1.p'];
  let count = 0;
  const resistor = (a: string, b: string | null) => {
    const id = `R${++count}`;
    parts.push(R(id, 10 ** (1 + 4 * rand())));
    wires.push([`${id}.a`, a]);
    if (b) wires.push([`${id}.b`, b]);
    return id;
  };
  for (let n = 2; n < nodes; n++) {
    const id = resistor(anchor[Math.floor(rand() * anchor.length)]!, null);
    anchor.push(`${id}.b`);
  }
  for (let k = 0; k < nodes * 2; k++) {
    resistor(anchor[Math.floor(rand() * nodes)]!, anchor[Math.floor(rand() * nodes)]!);
  }
  return circuit(parts, wires);
}

const relativeGap = (a: number, b: number, scale: number) => Math.abs(a - b) / scale;

describe('不変条件', () => {
  it('ランダムな回路網30例で、KCL・KVL・電力収支が成り立つ', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const doc = randomNetwork(seed, 12);
      const r = simulateDc(doc);
      expect(r.diagnostics.filter((d) => d.severity === 'error'), `seed ${seed}`).toEqual([]);

      // KCL: 端子電流を節点ごとに独立に集計する。
      const sum = new Map<number, number>();
      let power = 0;
      let supplied = 0;
      for (const [id, e] of Object.entries(r.elements)) {
        const [t1, t2] = id.startsWith('V') ? ['p', 'n'] : ['a', 'b'];
        const n1 = r.terminalNode[`${id}:${t1}`]!;
        const n2 = r.terminalNode[`${id}:${t2}`]!;
        sum.set(n1, (sum.get(n1) ?? 0) + e.i!);
        sum.set(n2, (sum.get(n2) ?? 0) - e.i!);
        // KVL: 部品電圧が節点電位の差に等しければ、任意の閉路の総和は0になる。
        expect(Math.abs(r.nodeVoltages[n1]! - r.nodeVoltages[n2]! - e.v!)).toBeLessThan(1e-10);
        power += e.p!;
        if (e.p! < 0) supplied -= e.p!;
      }
      // 電源に電流が流れない例(片側にだけ部品がつながる場合)も含むため、
      // 相対1e-9に加えて、倍精度の丸め誤差に相当する絶対誤差1 fA(1e-15 A)を許容する。
      const total = Math.abs(r.elements.V1!.i!) + 1e-6;
      for (const s of sum.values()) expect(Math.abs(s) / total).toBeLessThan(1e-9);
      expect(Math.abs(power) / (supplied + 1e-6)).toBeLessThan(1e-9);
    }
  });

  it('部品を移動・回転しても結果は完全に一致する', () => {
    const doc = randomNetwork(7, 10);
    const moved = structuredClone(doc);
    moved.components.forEach((c, i) => {
      c.x = 1000 - 37 * i;
      c.y = 53 * i;
      c.rotation = 270;
    });
    expect(simulateDc(moved)).toEqual(simulateDc(doc));
  });

  it('部品と配線の順序(節点番号)を変えても物理的な結果は変わらない', () => {
    const doc = randomNetwork(11, 10);
    const base = simulateDc(doc);
    const shuffled = structuredClone(doc);
    shuffled.components.reverse();
    shuffled.wires.reverse();
    const r = simulateDc(shuffled);
    const total = Math.abs(base.elements.V1!.i!);
    for (const id of Object.keys(base.elements)) {
      expect(relativeGap(r.elements[id]!.i!, base.elements[id]!.i!, total)).toBeLessThan(1e-10);
      expect(Math.abs(r.elements[id]!.v! - base.elements[id]!.v!)).toBeLessThan(1e-9);
    }
  });

  it('基準電位の場所を変えても、部品の電圧と電流は変わらない', () => {
    const doc = randomNetwork(5, 10);
    const base = simulateDc(doc);
    const other = structuredClone(doc);
    other.wires = other.wires.map((w) =>
      w.to.component === 'G' ? { ...w, from: { component: 'V1', terminal: 'p' } } : w,
    );
    const r = simulateDc(other);
    expect(r.nodeVoltages[r.terminalNode['V1:n']!]).toBeCloseTo(-base.elements.V1!.v!, 9);
    for (const id of Object.keys(base.elements)) {
      expect(Math.abs(r.elements[id]!.v! - base.elements[id]!.v!)).toBeLessThan(1e-9);
    }
  });

  it('同じ抵抗n本の直列は n*R、並列は R/n の1本に置き換えられる', () => {
    const load = (parts: CircuitDocument) => simulateDc(parts).elements.V1!.i!;
    const one = (r: number) =>
      load(circuit([V('V1', 12), R('R1', r), G()], [['V1.p', 'R1.a'], ['R1.b', 'V1.n'], ['V1.n', 'G.g']]));
    const series = load(
      circuit(
        [V('V1', 12), R('R1', 330), R('R2', 330), R('R3', 330), G()],
        [['V1.p', 'R1.a'], ['R1.b', 'R2.a'], ['R2.b', 'R3.a'], ['R3.b', 'V1.n'], ['V1.n', 'G.g']],
      ),
    );
    const parallel = load(
      circuit(
        [V('V1', 12), R('R1', 330), R('R2', 330), R('R3', 330), G()],
        [['V1.p', 'R1.a'], ['V1.p', 'R2.a'], ['V1.p', 'R3.a'], ['R1.b', 'V1.n'], ['R2.b', 'V1.n'], ['R3.b', 'V1.n'], ['V1.n', 'G.g']],
      ),
    );
    expect(series).toBeCloseTo(one(990), 12);
    expect(parallel).toBeCloseTo(one(110), 12);
  });

  it('線形性: 電源電圧をk倍すると、電流はk倍、電力はk^2倍になる', () => {
    const a = simulateDc(divider(5, 3000, 2000)).elements.R1!;
    const b = simulateDc(divider(15, 3000, 2000)).elements.R1!;
    expect(b.i! / a.i!).toBeCloseTo(3, 10);
    expect(b.p! / a.p!).toBeCloseTo(9, 10);
  });
});
