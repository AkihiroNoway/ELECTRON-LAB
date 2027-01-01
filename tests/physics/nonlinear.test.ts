import { describe, expect, it } from 'vitest';
import { createDocument } from '../../src/engine/circuit/build';
import { transistorDevice } from '../../src/engine/circuit/netlist';
import type { CircuitDocument } from '../../src/engine/circuit/types';
import { simulateDc } from '../../src/engine/dc/simulate';
import { evaluateDevice, limitDevice, regionOf, type Device } from '../../src/engine/nonlinear/devices';
import { crossingTime, simulateTransient } from '../../src/engine/transient/simulateTransient';
import { part } from '../../src/content/presets';

const at = (doc: CircuitDocument, name: string) => {
  const sim = simulateDc(doc);
  expect(sim.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  return { ...sim.elements[name]!, sim };
};
/** 単調に増えるfの零点を、二分法で求める。 */
const bisect = (f: (x: number) => number, lo: number, hi: number) => {
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
};
/** 8.617333262e-5 eV/K × 300.15 K。 */
const VT = 0.0258649;

const diodeLoop = (voltage: number, resistance: number, params = {}, kind: 'diode' | 'zener' | 'led' = 'diode') => createDocument('d', 'd', [
  part('vsource', 'V1', 0, 0, 90, { params: { voltage } }), part('resistor', 'R1', 100, 0, 0, { params: { resistance } }),
  part(kind, 'D1', 200, 0, 90, { params }), part('ground', 'G', 0, 100, 0),
], [['V1.p', 'R1.a'], ['R1.b', 'D1.a'], ['D1.k', 'V1.n'], ['V1.n', 'G.g']]);

describe('ダイオードの指数関数モデル', () => {
  it('1 mAで設定した電圧になり、電流が10倍になると約59.6 mV増える', () => {
    const one = at(diodeLoop(0.6 + 1e-3 * 1e3, 1e3), 'D1');
    expect(one.i!).toBeCloseTo(1e-3, 8);
    expect(one.v!).toBeCloseTo(0.6, 6);
    const ten = at(diodeLoop(0.6 + 0.05956 + 10e-3 * 1e3, 1e3), 'D1');
    expect(ten.v! - one.v!).toBeCloseTo(VT * Math.log(10), 5);
  });
  it('二分法で求めた解と、広い範囲の電源電圧で一致する', () => {
    const is = 1e-3 / Math.expm1(0.6 / VT);
    for (const e of [-1000, -5, -0.1, 0.1, 0.5, 0.7, 5, 100, 1000]) {
      const v = bisect((x) => is * Math.expm1(Math.min(x / VT, 300)) + x / 1e9 - (e - x) / 1000, Math.min(e, 0), Math.max(e, 0));
      const got = at(diodeLoop(e, 1000), 'D1');
      expect(got.v!).toBeCloseTo(v, Math.abs(e) > 10 ? 3 : 5);
    }
  });
  it('電流が一定なら、温度が1 ℃上がると電圧が約2 mV下がる', () => {
    const v = (temperature: number) => {
      const doc = createDocument('t', 't', [part('isource', 'I1', 0, 0, 90, { params: { current: 1e-3 } }), part('diode', 'D1', 100, 0, 90, { params: { temperature } }), part('ground', 'G', 0, 100, 0)],
        [['I1.p', 'D1.a'], ['D1.k', 'I1.n'], ['I1.n', 'G.g']]);
      return at(doc, 'D1').v!;
    };
    // dV/dT = -(Eg + 3VT - V)/T = -(1.12 + 0.0776 - 0.6)/300.15
    expect(v(27.5) - v(26.5)).toBeCloseTo(-0.5976 / 300.15, 5);
  });
  it('ツェナーダイオードは、逆方向5 mAで降伏電圧になる', () => {
    const d = at(diodeLoop(-(5.1 + 5e-3 * 1000), 1000, { zenerVoltage: 5.1 }, 'zener'), 'D1');
    expect(d.v!).toBeCloseTo(-5.1, 5);
    expect(d.i!).toBeCloseTo(-5e-3, 7);
  });
  it('LEDの指数関数モデルは、定格電流で順方向電圧になる', () => {
    const d = at(diodeLoop(2 + 0.02 * 150, 150, { exponential: true }, 'led'), 'D1');
    expect(d.v!).toBeCloseTo(2, 6);
  });
  it('並列の同じダイオードにも、電流が等しく分かれる', () => {
    const doc = diodeLoop(5, 1000);
    doc.components.push(part('diode', 'D2', 300, 0, 90));
    doc.wires.push({ id: 'x', from: { component: 'D2', terminal: 'a' }, to: { component: 'D1', terminal: 'a' } }, { id: 'y', from: { component: 'D2', terminal: 'k' }, to: { component: 'D1', terminal: 'k' } });
    const { sim } = at(doc, 'D1');
    expect(sim.elements.D2!.i!).toBeCloseTo(sim.elements.D1!.i!, 10);
  });
});

/** ベースとコレクタに別の電源をつないだ回路。 */
const bjtBench = (kind: 'npn' | 'pnp', vbb: number, rb: number, vcc: number, rc: number, params = {}) => createDocument('q', 'q', [
  part('vsource', 'VB', 0, 0, 90, { params: { voltage: vbb } }), part('resistor', 'RB', 100, 0, 0, { params: { resistance: rb } }), part(kind, 'Q1', 200, 0, 0, { params }),
  part('resistor', 'RC', 200, -100, 90, { params: { resistance: rc } }), part('vsource', 'VC', 300, 0, 90, { params: { voltage: vcc } }), part('ground', 'G', 0, 100, 0),
], [['VB.p', 'RB.a'], ['RB.b', 'Q1.b'], ['Q1.e', 'G.g'], ['Q1.c', 'RC.b'], ['RC.a', 'VC.p'], ['VC.n', 'G.g'], ['VB.n', 'G.g']]);
const mosBench = (kind: 'nmos' | 'pmos', vg: number, vdd: number, rd: number, params = {}) => createDocument('m', 'm', [
  part('vsource', 'VG', 0, 0, 90, { params: { voltage: vg } }), part(kind, 'M1', 200, 0, 0, { params }), part('resistor', 'RD', 200, -100, 90, { params: { resistance: rd } }),
  part('vsource', 'VD', 300, 0, 90, { params: { voltage: vdd } }), part('ground', 'G', 0, 100, 0),
], [['VG.p', 'M1.g'], ['M1.s', 'G.g'], ['M1.d', 'RD.b'], ['RD.a', 'VD.p'], ['VD.n', 'G.g'], ['VG.n', 'G.g']]);

describe('トランジスタ', () => {
  it('活性領域では、コレクタ電流がベース電流のβ倍になる', () => {
    const { i, control, v } = at(bjtBench('npn', 2.65, 200e3, 10, 1e3), 'Q1');
    // ベース・コレクタ間の電圧8.35 Vによる漏れ電流83.5 pAは、ベース電流を減らす向きに流れる。
    expect(control!.i).toBeCloseTo(i! / 100 + (0.65 - 8.35) / 1e11, 11);
    // VBE = 0.65 V(1 mA)なので、IB = (2.65 - 0.65)/200 kΩ = 10 μA、IC = 1 mA、VCE = 9 V。
    expect(i!).toBeCloseTo(1e-3, 7);
    expect(v!).toBeCloseTo(9, 3);
  });
  it('ベース電流が十分なら飽和し、コレクタ・エミッタ間の電圧が0.2 V未満になる', () => {
    const { v, i, control } = at(bjtBench('npn', 5, 10e3, 5, 1e3), 'Q1');
    expect(v!).toBeGreaterThan(0);
    expect(v!).toBeLessThan(0.2);
    expect(i! / control!.i).toBeLessThan(15);
  });
  it('PNPは、電圧と電流の符号がすべて逆になる', () => {
    const n = at(bjtBench('npn', 2.65, 200e3, 10, 1e3), 'Q1');
    const p = at(bjtBench('pnp', -2.65, 200e3, -10, 1e3), 'Q1');
    expect(p.i!).toBeCloseTo(-n.i!, 10);
    expect(p.control!.v!).toBeCloseTo(-n.control!.v!, 8);
    expect(p.p!).toBeCloseTo(n.p!, 8);
  });
  it('MOSFET: 飽和領域と線形領域が、手計算と一致する', () => {
    // K = 20 mA/V²、VGS - VT = 1 V: ID = 10 mA。VDS = 10 - 1 = 9 V。
    const sat = at(mosBench('nmos', 3, 10, 100), 'M1');
    expect(sat.i!).toBeCloseTo(10e-3, 7);
    expect(sat.v!).toBeCloseTo(9, 5);
    // VGS - VT = 3 V、RD = 1 kΩ、VDD = 5 V: 0.02(3V - V²/2) = (5 - V)/1000 → 10V² - 61V + 5 = 0
    const lin = at(mosBench('nmos', 5, 5, 1000), 'M1');
    expect(lin.v!).toBeCloseTo((61 - Math.sqrt(61 ** 2 - 200)) / 20, 5);
    const p = at(mosBench('pmos', -3, -10, 100), 'M1');
    expect(p.i!).toBeCloseTo(-10e-3, 7);
    expect(at(mosBench('nmos', 1, 10, 100), 'M1').i!).toBeCloseTo(1e-8, 12);
  });
  it('どの素子も、微分が数値微分と一致し、端子電流の合計が0になる', () => {
    const q = transistorDevice(part('npn', 'Q', 0, 0, 0, { params: { earlyVoltage: 50 } }));
    const m = transistorDevice(part('pmos', 'M', 0, 0, 0, { params: { lambda: 0.05 } }));
    const z: Device = { kind: 'diode', is: 1e-13, nvt: VT, zener: 5.1 };
    const cases: Array<[Device, number[]]> = [[q, [5, 0.65, 0]], [q, [0.1, 0.7, 0]], [q, [0, 0.6, 0.5]], [m, [-5, -3, 0]], [m, [-0.3, -4, 0]], [m, [2, -3, 0]], [z, [0.55, 0]], [z, [-5.1, 0]]];
    for (const [d, v] of cases) {
      const here = evaluateDevice(d, v);
      expect(Math.abs(here.i.reduce((s, x) => s + x, 0))).toBeLessThan(1e-15);
      const largest = Math.max(...here.g.flat().map(Math.abs));
      v.forEach((_, j) => {
        const shift = (h: number) => evaluateDevice(d, v.map((x, k) => (k === j ? x + h : x))).i;
        const [a, b] = [shift(1e-6), shift(-1e-6)];
        here.g.forEach((row, k) => expect(Math.abs((a[k]! - b[k]!) / 2e-6 - row[j]!) / largest).toBeLessThan(1e-6));
      });
      // 変化が小さければ、電圧を抑えない。
      const limited = limitDevice(d, v, v);
      expect(limited[0]! - limited[limited.length - 1]!).toBeCloseTo(v[0]! - v[v.length - 1]!, 12);
    }
  });
  it('動作領域を区別する', () => {
    const q = transistorDevice(part('npn', 'Q', 0, 0, 0));
    const m = transistorDevice(part('nmos', 'M', 0, 0, 0));
    expect([regionOf(q, 5, 0.65), regionOf(q, 0.1, 0.7), regionOf(q, 5, 0.2)]).toEqual(['活性領域', '飽和領域', '遮断']);
    expect([regionOf(m, 5, 3), regionOf(m, 0.5, 3), regionOf(m, 5, 1)]).toEqual(['飽和領域', '線形領域', '遮断']);
  });
});

const amp = (ideal: boolean, vin: number, params = {}, swapped = false) => createDocument('a', 'a', [
  part('vsource', 'V1', 0, 0, 90, { params: { voltage: vin } }), part('resistor', 'R1', 100, 0, 0, { params: { resistance: 1e3 } }),
  part('resistor', 'R2', 200, -100, 0, { params: { resistance: 1e4 } }), part('opamp', 'U1', 200, 0, 0, { params: { ideal, ...params } }), part('ground', 'G', 0, 100, 0),
], [['V1.p', 'R1.a'], ['R1.b', swapped ? 'U1.p' : 'U1.m'], ['R1.b', 'R2.a'], ['R2.b', 'U1.o'], [swapped ? 'U1.m' : 'U1.p', 'G.g'], ['V1.n', 'G.g']]);

describe('オペアンプ', () => {
  it('反転増幅: 理想では-10倍、非理想では有限の利得の分だけ小さい', () => {
    expect(at(amp(true, 0.5), 'U1').v!).toBeCloseTo(-5, 9);
    // -Aβ'/(1+Aβ): A = 1000、β = 1/11 → -10/(1 + 11/1000)
    expect(at(amp(false, 0.5, { gain: 1000 }), 'U1').v!).toBeCloseTo(-5 / 1.011, 9);
  });
  it('出力は範囲を超えない', () => {
    const { v, control } = at(amp(false, 3), 'U1');
    expect(v!).toBe(-12);
    expect(control!.v!).toBeLessThan(-0.1);
  });
  it('電力収支: 負荷で消費する電力は、オペアンプと電源が供給する', () => {
    const { sim } = at(amp(true, 0.5), 'U1');
    expect(Object.values(sim.elements).reduce((s, e) => s + e.p!, 0)).toBeCloseTo(0, 12);
  });
});

describe('非線形回路の時間変化', () => {
  const rectifier = (c: number | null) => createDocument('r', 'r', [
    part('acsource', 'V1', 0, 0, 90, { params: { amplitude: 10, frequency: 50 } }), part('diode', 'D1', 100, 0, 0), part('resistor', 'R1', 200, 0, 90, { params: { resistance: 1e3 } }),
    part('ground', 'G', 0, 100, 0), ...(c ? [part('capacitor', 'C1', 300, 0, 90, { params: { capacitance: c } })] : []),
  ], [['V1.p', 'D1.a'], ['D1.k', 'R1.a'], ['R1.b', 'V1.n'], ['V1.n', 'G.g'], ...(c ? [['C1.a', 'R1.a'], ['C1.b', 'R1.b']] as Array<[string, string]> : [])]);
  it('半波整流: 各時刻が、その瞬間の電圧を直流で加えた解と一致する', () => {
    const run = simulateTransient(rectifier(null), { duration: 0.02 });
    expect(run.status).toBe('ok');
    for (const s of run.samples.filter((_, k) => k % 20 === 5)) {
      const v = diodeLoop(s.elements.V1!.v!, 1e3);
      expect(s.elements.D1!.v!).toBeCloseTo(at(v, 'D1').v!, 7);
    }
  });
  it('平滑: リップルが、放電時間から見積もった範囲に入り、電荷の収支が合う', () => {
    const run = simulateTransient(rectifier(1e-4), { duration: 0.2 });
    const fine = simulateTransient(rectifier(1e-4), { duration: 0.2, step: 2e-5 });
    expect(run.status).toBe('ok');
    const last = run.samples.filter((s) => s.t >= 0.18).map((s) => s.elements.R1!.v!);
    const [hi, lo] = [Math.max(...last), Math.min(...last)];
    expect(hi).toBeCloseTo(Math.max(...fine.samples.filter((s) => s.t >= 0.18).map((s) => s.elements.R1!.v!)), 2);
    expect(hi).toBeGreaterThan(9);
    expect(hi).toBeLessThan(9.5);
    // 放電だけが続いたとした上限は Vp T/(RC)。
    expect(hi - lo).toBeLessThan((hi * 0.02) / 0.1);
    expect(hi - lo).toBeGreaterThan(0.7 * ((hi * 0.02) / 0.1));
    const q = (id: string) => fine.samples.slice(1).reduce((s, x, k) => s + ((x.elements[id]!.i! + fine.samples[k]!.elements[id]!.i!) / 2) * (x.t - fine.samples[k]!.t), 0);
    expect(q('D1')).toBeCloseTo(q('R1') + 1e-4 * fine.samples[fine.samples.length - 1]!.elements.R1!.v!, 6);
  });
  it('オペアンプ: 積分回路の傾きと、スルーレートによる制限', () => {
    const doc = amp(false, 1, {});
    doc.components[2] = part('capacitor', 'R2', 200, -100, 0, { params: { capacitance: 1e-6 } });
    const run = simulateTransient(doc, { duration: 5e-3 });
    expect(run.status).toBe('ok');
    // 傾き -Vin/(RC) = -1000 V/s。
    expect(run.samples[run.samples.length - 1]!.elements.U1!.v!).toBeCloseTo(-5, 2);
    const fast = simulateTransient(amp(false, 1), { duration: 1e-4 });
    const points = fast.samples.map((s) => ({ x: s.t, y: s.elements.U1!.v! }));
    // -10 Vまで進む間、0.5 V/μsを超えない。-1 Vから-5 Vまでは約8 μsかかる。
    expect(crossingTime(points, -5)! - crossingTime(points, -1)!).toBeCloseTo(8e-6, 7);
  });
  it('弛張発振器の周期が 2RC ln((1+β)/(1-β)) に近い', () => {
    const doc = createDocument('o', 'o', [
      part('opamp', 'U1', 200, 0, 0, { params: { slewRate: 1e8, bandwidth: 1e8 } }), part('resistor', 'R', 200, -100, 0, { params: { resistance: 1e4 } }), part('capacitor', 'C', 100, 0, 90, { params: { capacitance: 1e-8, initialVoltage: 0.1 } }),
      part('resistor', 'Ra', 200, 100, 0, { params: { resistance: 1e4 } }), part('resistor', 'Rb', 100, 100, 90, { params: { resistance: 1e4 } }), part('ground', 'G', 0, 200, 0),
    ], [['U1.m', 'C.a'], ['C.b', 'G.g'], ['R.a', 'U1.m'], ['R.b', 'U1.o'], ['Ra.b', 'U1.o'], ['Ra.a', 'U1.p'], ['Rb.a', 'U1.p'], ['Rb.b', 'G.g']]);
    const run = simulateTransient(doc, { duration: 1e-3 });
    const rises = run.samples.flatMap((s, k) => (k > 0 && run.samples[k - 1]!.elements.U1!.v! < 0 && s.elements.U1!.v! >= 0 ? [s.t] : []));
    expect((rises[3]! - rises[1]!) / 2).toBeCloseTo(2e-4 * Math.log(3), 6);
  });
});
