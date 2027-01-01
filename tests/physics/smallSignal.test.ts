import { describe, expect, it } from 'vitest';
import { part } from '../../src/content/presets';
import { effectiveState, settledSample, simulateAc } from '../../src/engine/ac/simulateAc';
import { createDocument } from '../../src/engine/circuit/build';
import type { CircuitDocument } from '../../src/engine/circuit/types';
import { simulateDc } from '../../src/engine/dc/simulate';
import { eigenvalues } from '../../src/engine/nonlinear/stability';
import { add, complex, conjugate, magnitude, multiply, scale, subtract, type Complex } from '../../src/engine/solver/complex';
import { simulateTransient } from '../../src/engine/transient/simulateTransient';

const VT = 0.0258649;
const codes = (x: { diagnostics: Array<{ code: string }> }) => x.diagnostics.map((d) => d.code);
const close = (actual: Complex, expected: Complex, tolerance = 1e-6) =>
  expect(magnitude(subtract(actual, expected)) / magnitude(expected)).toBeLessThan(tolerance);

const divide = (a: Complex, b: Complex) => scale(multiply(a, conjugate(b)), 1 / (b.re ** 2 + b.im ** 2));

/** ベースにバイアス電源と交流電源を直列に加えたエミッタ接地回路。 */
const emitter = (amplitude: number) => createDocument('e', 'e', [
  part('vsource', 'VB', 0, 0, 90, { params: { voltage: 2.65 } }), part('acsource', 'VS', 0, -100, 90, { params: { amplitude, frequency: 1000 } }),
  part('resistor', 'RB', 100, 0, 0, { params: { resistance: 200e3 } }), part('npn', 'Q1', 200, 0, 0), part('resistor', 'RC', 200, -100, 90, { params: { resistance: 1e3 } }),
  part('vsource', 'VC', 300, 0, 90, { params: { voltage: 10 } }), part('ground', 'G', 0, 100, 0),
], [['VB.p', 'VS.n'], ['VS.p', 'RB.a'], ['RB.b', 'Q1.b'], ['Q1.e', 'G.g'], ['Q1.c', 'RC.b'], ['RC.a', 'VC.p'], ['VC.n', 'G.g'], ['VB.n', 'G.g']]);

const inverting = (amplitude: number, frequency: number, params = {}, swapped = false): CircuitDocument => createDocument('a', 'a', [
  part('acsource', 'V1', 0, 0, 90, { params: { amplitude, frequency } }), part('resistor', 'R1', 100, 0, 0, { params: { resistance: 1e3 } }),
  part('resistor', 'R2', 200, -100, 0, { params: { resistance: 1e4 } }), part('opamp', 'U1', 200, 0, 0, { params }), part('ground', 'G', 0, 100, 0),
], [['V1.p', 'R1.a'], ['R1.b', swapped ? 'U1.p' : 'U1.m'], ['R1.b', 'R2.a'], ['R2.b', 'U1.o'], [swapped ? 'U1.m' : 'U1.p', 'G.g'], ['V1.n', 'G.g']]);

/** ウィーンブリッジ回路。増幅率は 1 + Rf/10 kΩ。 */
const wien = (rf: number, params = {}) => createDocument('w', 'w', [
  part('opamp', 'U1', 200, 0, 0, { params }), part('resistor', 'Rf', 200, -100, 0, { params: { resistance: rf } }), part('resistor', 'Rg', 100, -100, 0, { params: { resistance: 1e4 } }),
  part('resistor', 'R1', 200, 100, 0, { params: { resistance: 1e4 } }), part('capacitor', 'C1', 300, 100, 0, { params: { capacitance: 1e-8 } }),
  part('resistor', 'R2', 100, 100, 90, { params: { resistance: 1e4 } }), part('capacitor', 'C2', 0, 100, 90, { params: { capacitance: 1e-8, initialVoltage: 0.1 } }), part('ground', 'G', 0, 200, 0),
], [['Rg.a', 'G.g'], ['Rg.b', 'U1.m'], ['Rf.a', 'U1.m'], ['Rf.b', 'U1.o'], ['C1.b', 'U1.o'], ['C1.a', 'R1.b'], ['R1.a', 'U1.p'], ['R2.a', 'U1.p'], ['R2.b', 'G.g'], ['C2.a', 'U1.p'], ['C2.b', 'G.g']]);

describe('小信号の近似', () => {
  it('ダイオードの交流に対する抵抗は、nVT/I になる', () => {
    const doc = createDocument('d', 'd', [
      part('vsource', 'VB', 0, 0, 90, { params: { voltage: 1.6 } }), part('acsource', 'VS', 0, -100, 90, { params: { amplitude: 0.01, frequency: 50 } }),
      part('resistor', 'R1', 100, 0, 0, { params: { resistance: 1e3 } }), part('diode', 'D1', 200, 0, 90), part('ground', 'G', 0, 100, 0),
    ], [['VB.p', 'VS.n'], ['VS.p', 'R1.a'], ['R1.b', 'D1.a'], ['D1.k', 'G.g'], ['VB.n', 'G.g']]);
    const x = simulateAc(doc);
    expect(codes(x)).toEqual([]);
    const { v, i } = x.tones[0]!.elements.D1!;
    close(divide(v!, i), complex(VT / 1e-3), 1e-5);
  });

  it('エミッタ接地: 増幅率が -βRC/(RB + βVT/IC) になる', () => {
    const x = simulateAc(emitter(0.1));
    expect(x.status).toBe('ok');
    const q = x.tones[0]!.elements.Q1!;
    close(q.v!, complex((-0.1 * 100 * 1e3) / (200e3 + (100 * VT) / 1e-3)), 1e-4);
    // 交流の電力の収支(1周期の平均)。
    const s = effectiveState(x, emitter(0.1));
    const total = Object.values(s.elements).reduce((sum, e) => sum + (e.p ?? 0), 0);
    expect(Math.abs(total)).toBeLessThan(1e-9 * s.elements.VC!.p! * -1 + 1e-12);
  });

  it('信号が小さければ時間ごとの計算と一致し、大きければ警告する', () => {
    const small: CircuitDocument = { ...emitter(0.02), transient: { duration: 1e-3, fromSteady: true } };
    const run = simulateTransient(small);
    const x = simulateAc(small);
    for (const k of [10, 40, 70]) {
      const s = run.samples[Math.floor((run.samples.length * k) / 100)]!;
      // ベース電流の変化は0.1 μA。2次のひずみは増幅した変化(10 mV)の1%に満たない。
      expect(Math.abs(s.elements.Q1!.v! - settledSample(x, s.t).elements.Q1!.v!)).toBeLessThan(1e-4);
    }
    expect(codes(simulateAc(emitter(1.9)))).toContain('AC_LARGE_SIGNAL');
  });

  it('非理想のオペアンプ: 増幅率の周波数特性が、有限の利得帯域幅積から求めた式と一致する', () => {
    for (const f of [10, 1e4, 1e5, 1e6]) {
      const x = simulateAc(inverting(0.01, f));
      const inverse = complex(1e-5, f / 1e6);
      close(x.tones[0]!.elements.U1!.v!, divide(complex(-0.1), add(complex(1), scale(inverse, 11))));
    }
    close(simulateAc(inverting(0.01, 1e6, { ideal: true })).tones[0]!.elements.U1!.v!, complex(-0.1));
  });

  it('出力が範囲を超える振幅では、正弦波として表さない', () => {
    expect(codes(simulateAc(inverting(1.1, 50)))).toEqual([]);
    const over = simulateAc(inverting(1.3, 50));
    expect(over.status).toBe('error');
    expect(codes(over)).toContain('AMP_SATURATED');
  });
});

describe('動作点の安定性', () => {
  it('固有値: 実数と複素数が混じる行列で、固有方程式の根と一致する', () => {
    // 特性方程式 (x - 2)(x² - 2x + 5) = 0 の同伴行列。根は 2、1 ± 2i。
    const found = eigenvalues([[4, -9, 10], [1, 0, 0], [0, 1, 0]]).sort((a, b) => a.im - b.im || a.re - b.re);
    [complex(1, -2), complex(2), complex(1, 2)].forEach((x, k) => expect(magnitude(subtract(found[k]!, x))).toBeLessThan(1e-10));
    expect(eigenvalues([[0, 0], [0, 0]]).every((x) => magnitude(x) === 0)).toBe(true);
  });

  it('負帰還は落ち着き、+入力と-入力が逆なら落ち着かない', () => {
    const dc = (ideal: boolean, swapped: boolean, vin = 0.5) => {
      const doc = inverting(1, 50, { ideal }, swapped);
      doc.components[0] = part('vsource', 'V1', 0, 0, 90, { params: { voltage: vin } });
      return simulateDc(doc);
    };
    expect(codes(dc(true, false))).toEqual([]);
    expect(codes(dc(false, false))).toEqual([]);
    expect(codes(dc(true, true))).toContain('UNSTABLE');
    const two = dc(false, true);
    expect(two.status).toBe('ok');
    expect(codes(two)).toContain('MULTIPLE_STATES');
    expect(Math.abs(two.elements.U1!.v!)).toBe(12);
    // しきい値は ±12 V × R1/R2 = ±1.2 V。それを超えれば、1つに決まる。
    expect(codes(dc(false, true, 1.1))).toContain('MULTIPLE_STATES');
    expect(codes(dc(false, true, 1.3))).toEqual([]);
    expect(dc(false, true, 1.3).elements.U1!.v!).toBe(12);
    expect(simulateTransient(inverting(1, 50, { ideal: true }, true), { duration: 1e-3 }).status).toBe('error');
    expect(simulateTransient(inverting(1, 50, { ideal: true }), { duration: 1e-3 }).status).toBe('ok');
  });

  it('ウィーンブリッジ: 増幅率3を境に発振し、周波数は 1/(2πRC) になる', () => {
    expect(codes(simulateDc(wien(19e3)))).toEqual([]);
    expect(codes(simulateDc(wien(21e3)))).toContain('UNSTABLE');
    expect(codes(simulateDc(wien(19e3, { ideal: true })))).toEqual([]);
    expect(codes(simulateDc(wien(21e3, { ideal: true })))).toContain('UNSTABLE');
    const run = simulateTransient(wien(20.2e3, { ideal: true }), { duration: 0.01 });
    expect(run.status).toBe('ok');
    const rises = run.samples.flatMap((s, k) => {
      const [a, b] = [run.samples[k - 1]?.elements.U1!.v ?? 1, s.elements.U1!.v!];
      return a < 0 && b >= 0 ? [s.t - (b / (b - a)) * (s.t - run.samples[k - 1]!.t)] : [];
    });
    expect((rises[rises.length - 1]! - rises[1]!) / (rises.length - 2)).toBeCloseTo(2 * Math.PI * 1e-4, 6);
  });
});

describe('飽和したオペアンプ', () => {
  /** 基準電圧1 Vと、正弦波を比べるコンパレータ。 */
  const comparator = (amplitude: number) => createDocument('c', 'c', [
    part('acsource', 'VS', 0, 0, 90, { params: { amplitude, frequency: 100 } }), part('vsource', 'VR', 100, 0, 90, { params: { voltage: 1 } }),
    part('opamp', 'U1', 200, 0, 0), part('resistor', 'RL', 300, 0, 90, { params: { resistance: 1e4 } }), part('ground', 'G', 0, 100, 0),
  ], [['VR.p', 'U1.p'], ['VS.p', 'U1.m'], ['U1.o', 'RL.a'], ['RL.b', 'G.g'], ['VS.n', 'G.g'], ['VR.n', 'G.g']]);

  it('入力の差が残る大きさの信号では一定の出力とし、差を打ち消す大きさなら計算できないと示す', () => {
    const steady = simulateAc(comparator(0.9));
    expect(codes(steady)).not.toContain('AMP_SATURATED');
    expect(magnitude(steady.tones[0]!.elements.U1!.v!)).toBe(0);
    expect(codes(simulateAc(comparator(1.1)))).toContain('AMP_SATURATED');
    // 時間変化の計算でも、同じ大きさの信号で出力が反転する。最初の、出力が立ち上がる間は除く。
    const lowest = (a: number) => Math.min(...simulateTransient({ ...comparator(a), transient: { duration: 0.01 } }).samples.filter((s) => s.t > 1e-3).map((s) => s.elements.U1!.v!));
    expect(lowest(0.9)).toBeGreaterThan(11);
    expect(lowest(1.1)).toBeLessThan(-11);
  });
});
