import { describe, expect, it } from 'vitest';
import { createComponent } from '../../src/engine/circuit/build';
import { terminalKey, type CircuitDocument } from '../../src/engine/circuit/types';
import { simulateDc } from '../../src/engine/dc/simulate';
import { absorbedEnergy, crossingTime, sampleAt, simulateTransient, snapshot, type TransientResult } from '../../src/engine/transient/simulateTransient';
import { formatSI } from '../../src/engine/units/si';
import { AM, C, circuit, G, L, OM, R, timedSwitch, V, VM } from '../helpers';

/** 1歩ごとの誤差の目安(2e-4)を、全体の誤差の上限としても要求する。 */
const TOLERANCE = 2e-4;

const rc = (r: number, c: number, v = 5, v0 = 0) =>
  circuit([V('V1', v), R('R1', r), C('C1', c, v0), G()], [['V1.p', 'R1.a'], ['R1.b', 'C1.a'], ['C1.b', 'V1.n'], ['V1.n', 'G.g']]);
const rl = (r: number, l: number, v = 5) =>
  circuit([V('V1', v), R('R1', r), L('L1', l), G()], [['V1.p', 'R1.a'], ['R1.b', 'L1.a'], ['L1.b', 'V1.n'], ['V1.n', 'G.g']]);
const rlc = (r: number, l: number, c: number, v = 1) =>
  circuit(
    [V('V1', v), R('R1', r), L('L1', l), C('C1', c), G()],
    [['V1.p', 'R1.a'], ['R1.b', 'L1.a'], ['L1.b', 'C1.a'], ['C1.b', 'V1.n'], ['V1.n', 'G.g']],
  );

const run = (doc: CircuitDocument, duration: number, step?: number): TransientResult => {
  const result = simulateTransient(doc, step === undefined ? { duration } : { duration, step });
  expect(result.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  return result;
};
const worst = (r: TransientResult, id: string, key: 'v' | 'i', exact: (t: number) => number) =>
  Math.max(...r.samples.map((s) => Math.abs(s.elements[id]![key]! - exact(s.t))));

describe('1次の回路と解析解', () => {
  it.each([[1e4, 1e-4], [47, 1e-9], [1e6, 1e-3]])('RC充電: R = %d、C = %d', (r, c) => {
    const tau = r * c;
    const result = run(rc(r, c), 5 * tau);
    expect(worst(result, 'C1', 'v', (t) => 5 * (1 - Math.exp(-t / tau)))).toBeLessThan(5 * TOLERANCE);
    expect(worst(result, 'C1', 'i', (t) => (5 / r) * Math.exp(-t / tau))).toBeLessThan((5 / r) * TOLERANCE);
  });

  it('RC放電: 初期電圧から指数関数で減る', () => {
    const result = run(rc(1000, 1e-6, 0, 8), 5e-3);
    expect(worst(result, 'C1', 'v', (t) => 8 * Math.exp(-t / 1e-3))).toBeLessThan(8 * TOLERANCE);
  });

  it('RL: 電流が V/R に近づき、コイルの電圧は指数関数で減る', () => {
    const result = run(rl(100, 0.01), 5e-4);
    expect(worst(result, 'L1', 'i', (t) => 0.05 * (1 - Math.exp(-t / 1e-4)))).toBeLessThan(0.05 * TOLERANCE);
    expect(worst(result, 'L1', 'v', (t) => 5 * Math.exp(-t / 1e-4))).toBeLessThan(5 * TOLERANCE);
  });

  it('時刻0の直後は、空のコンデンサが短絡、コイルが開放と同じに見える', () => {
    const c = sampleAt(run(rc(1000, 1e-6), 5e-3), 0)!.elements;
    expect(formatSI(c.C1!.v, 'V')).toBe('0 V');
    expect(c.C1!.i).toBeCloseTo(0.005, 12);
    const l = sampleAt(run(rl(100, 0.01), 5e-4), 0)!.elements;
    expect(formatSI(l.L1!.i, 'A')).toBe('0 A');
    expect(l.L1!.v).toBeCloseTo(5, 5);
  });

  it('63.2 %に達する時刻が時定数と一致する', () => {
    const result = run(rc(2e4, 1e-4), 10);
    const wave = result.samples.map((s) => ({ x: s.t, y: s.elements.C1!.v! }));
    expect(crossingTime(wave, 5 * (1 - Math.exp(-1)))! / 2).toBeCloseTo(1, 3);
    expect(crossingTime(wave, 6)).toBeNull();
  });
});

describe('RLC直列回路', () => {
  const [l, c] = [0.01, 1e-6]; // 固有角周波数 10^4 rad/s、臨界抵抗 200 Ω
  const w0 = 1e4;

  it('減衰振動', () => {
    const a = 50 / (2 * l);
    const wd = Math.sqrt(w0 ** 2 - a ** 2);
    const exact = (t: number) => 1 - Math.exp(-a * t) * (Math.cos(wd * t) + (a / wd) * Math.sin(wd * t));
    const result = run(rlc(50, l, c), 3e-3);
    // 位相のずれが累積するため、振動では1周期あたりの目安で比べる。
    expect(worst(result, 'C1', 'v', exact)).toBeLessThan(TOLERANCE * ((3e-3 * wd) / (2 * Math.PI)));
  });

  it('臨界制動', () => {
    const result = run(rlc(200, l, c), 1e-3);
    expect(worst(result, 'C1', 'v', (t) => 1 - (1 + w0 * t) * Math.exp(-w0 * t))).toBeLessThan(TOLERANCE);
    expect(Math.max(...result.samples.map((s) => s.elements.C1!.v!))).toBeLessThanOrEqual(1 + TOLERANCE);
  });

  it('過制動', () => {
    const a = 1000 / (2 * l);
    const s = Math.sqrt(a ** 2 - w0 ** 2);
    const [p, q] = [-a + s, -a - s];
    const result = run(rlc(1000, l, c), 5e-3);
    expect(worst(result, 'C1', 'v', (t) => 1 - (q * Math.exp(p * t) - p * Math.exp(q * t)) / (q - p))).toBeLessThan(TOLERANCE);
  });

  it('抵抗のないLC回路は、20周期後もエネルギーの損失が0.1 %未満', () => {
    const doc = circuit([C('C1', c, 5), L('L1', l), G()], [['C1.a', 'L1.a'], ['C1.b', 'L1.b'], ['L1.b', 'G.g']]);
    const result = run(doc, (2 * Math.PI * 20) / w0);
    const energy = (k: number) => {
      const e = result.samples[k]!.elements;
      return 0.5 * c * e.C1!.v! ** 2 + 0.5 * l * e.L1!.i! ** 2;
    };
    const ratio = energy(result.samples.length - 1) / energy(0);
    expect(ratio).toBeGreaterThan(0.999);
    expect(ratio).toBeLessThanOrEqual(1 + 1e-9);
  });
});

describe('数値計算の性質', () => {
  it('刻みを半分にすると誤差が約1/4になる(2次精度)', () => {
    const exact = (t: number) => 5 * (1 - Math.exp(-t / 1e-3));
    const errors = [50, 100, 200].map((n) => worst(run(rc(1000, 1e-6), 5e-3, 5e-3 / n), 'C1', 'v', exact));
    for (const k of [0, 1]) {
      const order = Math.log2(errors[k]! / errors[k + 1]!);
      expect(order).toBeGreaterThan(1.8);
      expect(order).toBeLessThan(2.2);
    }
  });

  it('供給したエネルギーが、熱と蓄えたエネルギーの合計に等しい', () => {
    const result = run(rlc(50, 0.01, 1e-6), 1e-3);
    const end = result.samples[result.samples.length - 1]!.elements;
    const stored = 0.5 * 1e-6 * end.C1!.v! ** 2 + 0.5 * 0.01 * end.L1!.i! ** 2;
    const supplied = -absorbedEnergy(result, 'V1')!;
    expect(Math.abs(supplied - absorbedEnergy(result, 'R1')! - stored) / supplied).toBeLessThan(1e-3);
  });

  it('RC充電では、供給エネルギーの半分が熱になる(抵抗値によらない)', () => {
    for (const r of [100, 10000]) {
      const result = run(rc(r, 1e-6), 12 * r * 1e-6);
      expect(absorbedEnergy(result, 'R1')! / (0.5 * 1e-6 * 25)).toBeCloseTo(1, 2);
      expect(-absorbedEnergy(result, 'V1')! / (1e-6 * 25)).toBeCloseTo(1, 2);
    }
  });

  it('全時刻で電流則と電力の収支が成り立つ', () => {
    const { quality } = run(rlc(50, 0.01, 1e-6), 1e-3);
    expect(quality!.maxRelativeKclResidual).toBeLessThan(1e-8);
    expect(quality!.relativePowerResidual).toBeLessThan(1e-8);
  });

  it('時間が十分にたつと、直流の定常状態に一致する', () => {
    const doc = circuit(
      [V('V1', 12), R('R1', 1000), R('R2', 2000), C('C1', 1e-6), L('L1', 0.1, { windingResistance: 20 }), G()],
      [['V1.p', 'R1.a'], ['R1.b', 'C1.a'], ['R1.b', 'R2.a'], ['R2.b', 'L1.a'], ['L1.b', 'V1.n'], ['C1.b', 'V1.n'], ['V1.n', 'G.g']],
    );
    const end = run(doc, 0.02).samples.at(-1)!.elements;
    const dc = simulateDc(doc).elements;
    expect(dc.L1!.i).toBeCloseTo(12 / 3020, 12);
    expect(dc.C1!.i).toBe(0);
    expect(end.L1!.i! / dc.L1!.i!).toBeCloseTo(1, 6);
    expect(end.C1!.v! / dc.C1!.v!).toBeCloseTo(1, 6);
  });

  it('時間に比べて変化が速すぎる場合は、計算を打ち切って理由を示す', () => {
    const doc = circuit([C('C1', 1e-9, 5), L('L1', 1e-6), G()], [['C1.a', 'L1.a'], ['C1.b', 'L1.b'], ['L1.b', 'G.g']]);
    const result = simulateTransient(doc, { duration: 1 });
    expect(result.status).toBe('error');
    expect(result.samples).toEqual([]);
    expect(result.diagnostics.map((d) => d.code)).toContain('TOO_MANY_STEPS');
  });
});

describe('スイッチの切替え', () => {
  it('切替えの前後で、コンデンサの電圧は変わらず、電流は変わる', () => {
    // S1が開くと、充電したC1がR2を通して放電する。
    const doc = circuit(
      [V('V1', 10), timedSwitch('S1', true, 0.01), R('R1', 100), R('R2', 1000), C('C1', 1e-5), G()],
      [['V1.p', 'S1.a'], ['S1.b', 'R1.a'], ['R1.b', 'C1.a'], ['C1.a', 'R2.a'], ['C1.b', 'V1.n'], ['R2.b', 'V1.n'], ['V1.n', 'G.g']],
    );
    const result = run(doc, 0.03);
    expect(result.events).toEqual([0.01]);
    const pair = result.samples.filter((s) => s.t === 0.01);
    expect(pair).toHaveLength(2);
    const [before, after] = pair.map((s) => s.elements.C1!) as unknown as [{ v: number; i: number }, { v: number; i: number }];
    expect(after.v / before.v).toBeCloseTo(1, 6);
    expect(after.i).toBeCloseTo(-before.v / 1000, 6);
    expect(sampleAt(result, 0.01)!.elements.C1!.i).toBe(after.i);
    expect(sampleAt(result, 0.02)!.elements.C1!.v! / (before.v * Math.exp(-1))).toBeCloseTo(1, 3);
  });

  it('コイルに流れる電流の行き場がなくなる回路は、エラーにする', () => {
    const doc = circuit(
      [V('V1', 5), R('R1', 100), timedSwitch('S1', true, 1e-3), L('L1', 0.01), G()],
      [['V1.p', 'R1.a'], ['R1.b', 'S1.a'], ['S1.b', 'L1.a'], ['L1.b', 'V1.n'], ['V1.n', 'G.g']],
    );
    const result = simulateTransient(doc, { duration: 2e-3 });
    expect(result.status).toBe('error');
    expect(result.diagnostics.map((d) => [d.code, d.componentIds])).toContainEqual(['INDUCTOR_JUMP', ['L1']]);
  });

  it('還流の経路があれば、コイルの電流は直線的に減って0で止まる', () => {
    const led = createComponent('led', { x: 0, y: 0 }, { id: 'D1', label: 'D1', params: { ratedCurrent: 1 } });
    const doc = circuit(
      [V('V1', 5), R('R1', 100), timedSwitch('S1', true, 1e-3), L('L1', 0.01), led, G()],
      [['V1.p', 'R1.a'], ['R1.b', 'S1.a'], ['S1.b', 'L1.a'], ['L1.b', 'V1.n'], ['V1.n', 'G.g'], ['D1.k', 'L1.a'], ['D1.a', 'L1.b']],
    );
    const result = run(doc, 2e-3);
    // di/dt = -2 V / 10 mH = -200 A/s。50 mAは0.25 msで0になる。
    expect(sampleAt(result, 1.1e-3)!.elements.L1!.i).toBeCloseTo(0.05 - 200 * 1e-4, 4);
    expect(sampleAt(result, 1.3e-3)!.elements.L1!.i).toBeCloseTo(0, 6);
    expect(Math.min(...result.samples.map((s) => s.elements.L1!.v!))).toBeGreaterThan(-2.001);
  });

  it('切替えの時刻が計算する時間より後なら、注意を出す', () => {
    const doc = circuit(
      [V('V1', 5), timedSwitch('S1', true, 1), R('R1', 100), C('C1', 1e-6), G()],
      [['V1.p', 'S1.a'], ['S1.b', 'R1.a'], ['R1.b', 'C1.a'], ['C1.b', 'V1.n'], ['V1.n', 'G.g']],
    );
    expect(run(doc, 1e-3).diagnostics.map((d) => d.code)).toEqual(['SWITCH_NOT_OPERATED']);
  });
});

describe('瞬時の変化が必要な回路と、特別な接続', () => {
  it('理想電圧源に直結した空のコンデンサは、エラーにする', () => {
    const doc = circuit([V('V1', 5), C('C1', 1e-6), G()], [['V1.p', 'C1.a'], ['C1.b', 'V1.n'], ['V1.n', 'G.g']]);
    const result = simulateTransient(doc);
    expect(result.diagnostics.map((d) => d.code)).toEqual(['CAPACITOR_JUMP']);
    // 電圧がそろっていれば、矛盾はない。
    const matched = circuit([V('V1', 5), C('C1', 1e-6, 5), G()], [['V1.p', 'C1.a'], ['C1.b', 'V1.n'], ['V1.n', 'G.g']]);
    expect(run(matched, 1e-3).samples.at(-1)!.elements.C1!.i).toBeCloseTo(0, 9);
  });

  it('並列のコンデンサには、静電容量に比例して電流が分かれる', () => {
    const doc = circuit(
      [V('V1', 5), R('R1', 1000), C('C1', 1e-6), C('C2', 3e-6), G()],
      [['V1.p', 'R1.a'], ['R1.b', 'C1.a'], ['C1.a', 'C2.a'], ['C1.b', 'V1.n'], ['C2.b', 'V1.n'], ['V1.n', 'G.g']],
    );
    const result = run(doc, 2e-2);
    for (const t of [0, 1e-3, 5e-3]) {
      const e = sampleAt(result, t)!.elements;
      expect(e.C2!.i! / e.C1!.i!).toBeCloseTo(3, 6);
    }
    expect(worst(result, 'C1', 'v', (t) => 5 * (1 - Math.exp(-t / 4e-3)))).toBeLessThan(5 * TOLERANCE);
  });

  it('直列のコンデンサは、電圧が静電容量に反比例して分かれる', () => {
    const doc = circuit(
      [V('V1', 8), R('R1', 1000), C('C1', 1e-6), C('C2', 3e-6), G()],
      [['V1.p', 'R1.a'], ['R1.b', 'C1.a'], ['C1.b', 'C2.a'], ['C2.b', 'V1.n'], ['V1.n', 'G.g']],
    );
    const end = run(doc, 1e-2).samples.at(-1)!.elements;
    expect(end.C1!.v).toBeCloseTo(6, 3);
    expect(end.C2!.v).toBeCloseTo(2, 3);
  });

  it('LEDの両端のコンデンサは、順方向電圧で止まる', () => {
    const led = createComponent('led', { x: 0, y: 0 }, { id: 'D1', label: 'D1' });
    const doc = circuit(
      [V('V1', 5), R('R1', 1000), C('C1', 1e-6), led, G()],
      [['V1.p', 'R1.a'], ['R1.b', 'C1.a'], ['C1.b', 'V1.n'], ['V1.n', 'G.g'], ['D1.a', 'C1.a'], ['D1.k', 'C1.b']],
    );
    const result = run(doc, 3e-3);
    const on = -1e-3 * Math.log(1 - 2 / 5);
    expect(sampleAt(result, on * 0.98)!.elements.D1!.i).toBe(0);
    expect(sampleAt(result, on * 1.02)!.elements.D1!.i).toBeCloseTo(0.003, 6);
    expect(Math.max(...result.samples.map((s) => s.elements.C1!.v!))).toBeLessThan(2 + 1e-6);
  });
});

describe('画面と記録に渡す値', () => {
  it('時刻を指定した状態を、直流解析と同じ形で返す', () => {
    const doc = circuit(
      [V('V1', 5), AM('A1'), R('R1', 1000), C('C1', 1e-6), VM('VM1'), OM('OM1'), G()],
      [['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.b', 'C1.a'], ['C1.b', 'V1.n'], ['V1.n', 'G.g'], ['VM1.p', 'C1.a'], ['VM1.n', 'C1.b'], ['OM1.p', 'C1.a'], ['OM1.n', 'C1.b']],
    );
    const result = run(doc, 5e-3);
    const state = snapshot(result, doc, 1e-3);
    expect(state.status).toBe('ok');
    expect(state.elements.VM1!.v).toBeCloseTo(5 * (1 - Math.exp(-1)), 3);
    expect(state.elements.A1!.i).toBeCloseTo(0.005 * Math.exp(-1), 6);
    expect(state.nodeVoltages[state.terminalNode[terminalKey('C1', 'a')]!]).toBeCloseTo(state.elements.VM1!.v!, 12);
    expect(state.ohmReadings.OM1!.status).toBe('invalid');
  });
});
