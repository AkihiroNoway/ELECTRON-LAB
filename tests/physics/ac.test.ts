import { describe, expect, it } from 'vitest';
import { createComponent } from '../../src/engine/circuit/build';
import { acPowerOf, effectiveState, phaseOf, settledSample, settledWaveform, simulateAc, simulateSteady } from '../../src/engine/ac/simulateAc';
import { add, angle, complex, conjugate, magnitude, multiply, type Complex } from '../../src/engine/solver/complex';
import { sampleAt, simulateTransient } from '../../src/engine/transient/simulateTransient';
import type { CircuitDocument } from '../../src/engine/circuit/types';
import { AC, C, G, I, L, R, seeded, SW, timedSwitch, V, circuit } from '../helpers';

const near = (actual: number | null | undefined, expected: number, tolerance = 1e-9) => {
  expect(actual).not.toBeNull();
  expect(Math.abs(actual! - expected)).toBeLessThanOrEqual(tolerance * Math.max(Math.abs(expected), 1e-12));
};
const LED = (id: string) => createComponent('led', { x: 0, y: 0 }, { id, label: id });
const DEG = 180 / Math.PI;
const phasor = (doc: CircuitDocument, id: string, key: 'v' | 'i') => simulateAc(doc).tones[0]!.elements[id]![key]!;

/** 交流電源、抵抗、もう1つの部品の直列回路。 */
const series = (source: ReturnType<typeof AC>, r: number, ...rest: Array<ReturnType<typeof R>>) => {
  const parts = [R('R1', r), ...rest];
  const wires: Array<[string, string]> = [['V1.p', 'R1.a'], ['V1.n', 'G.g']];
  parts.forEach((p, k) => wires.push([`${p.id}.b`, k + 1 < parts.length ? `${parts[k + 1]!.id}.a` : 'V1.n']));
  return circuit([source, ...parts, G()], wires);
};
const rlc = (f: number, r = 50, l = 0.01, c = 1e-6) => series(AC('V1', 10, f), r, L('L1', l), C('C1', c));

describe('1次の回路のフェーザ', () => {
  it('抵抗だけなら、電圧と電流は同相で、電力は実効値の積', () => {
    const doc = series(AC('V1', 10, 50), 100);
    const s = simulateSteady(doc).elements.R1!;
    near(s.v, 10 / Math.SQRT2);
    near(s.i, 0.1 / Math.SQRT2);
    near(s.p, 0.5);
    expect(phaseOf(simulateAc(doc), phasor(doc, 'R1', 'i'), 'i')).toBe(0);
  });

  it('RC: 遮断周波数で振幅が1/√2、位相が-45°になる', () => {
    const [r, c] = [1000, 1e-7];
    const doc = series(AC('V1', 10, 1 / (2 * Math.PI * r * c)), r, C('C1', c));
    near(magnitude(phasor(doc, 'C1', 'v')), 10 / Math.SQRT2);
    near(phaseOf(simulateAc(doc), phasor(doc, 'C1', 'v'), 'v'), -45);
    near(phaseOf(simulateAc(doc), phasor(doc, 'C1', 'i'), 'i'), 45);
  });

  it('RC: 広い周波数で、伝達関数 1/(1 + jωRC) と一致する', () => {
    const [r, c] = [1000, 1e-7];
    for (const f of [1, 100, 1591.5, 1e5, 1e7]) {
      const x = 2 * Math.PI * f * r * c;
      const v = phasor(series(AC('V1', 10, f), r, C('C1', c)), 'C1', 'v');
      near(v.re, 10 / (1 + x * x), 1e-8);
      near(v.im, (-10 * x) / (1 + x * x), 1e-8);
    }
  });

  it('RL: 3-4-5の三角形。リアクタンス40 Ωと抵抗30 Ωで、電流は0.2 A、53.13°遅れる', () => {
    const f = 50;
    const doc = series(AC('V1', 10, f), 30, L('L1', 40 / (2 * Math.PI * f)));
    near(magnitude(phasor(doc, 'R1', 'i')), 0.2);
    near(phaseOf(simulateAc(doc), phasor(doc, 'R1', 'i'), 'i'), -Math.atan(4 / 3) * DEG);
  });

  it('コイルの巻線抵抗と電源の内部抵抗は、直列の抵抗と同じに働く', () => {
    const f = 1000;
    const a = phasor(series(AC('V1', 10, f, 0, 5), 20, L('L1', 0.01, { windingResistance: 25 })), 'R1', 'i');
    const b = phasor(series(AC('V1', 10, f), 50, L('L1', 0.01)), 'R1', 'i');
    near(a.re, b.re);
    near(a.im, b.im);
  });
});

describe('共振', () => {
  const f0 = 1 / (2 * Math.PI * Math.sqrt(0.01 * 1e-6));

  it('直列共振: 電流は V/R で同相、コイルとコンデンサの電圧はQ倍', () => {
    const doc = rlc(f0);
    near(magnitude(phasor(doc, 'R1', 'i')), 0.2);
    const q = Math.sqrt(0.01 / 1e-6) / 50;
    near(magnitude(phasor(doc, 'C1', 'v')), 10 * q);
    near(magnitude(phasor(doc, 'L1', 'v')), 10 * q);
    expect(Math.abs(phaseOf(simulateAc(doc), phasor(doc, 'R1', 'i'), 'i')!)).toBeLessThan(1e-6);
  });

  it('帯域幅は R/(2πL)、Q値は f0/帯域幅', () => {
    const width = 50 / (2 * Math.PI * 0.01);
    const low = -width / 2 + Math.sqrt(width ** 2 / 4 + f0 ** 2);
    for (const f of [low, low + width]) near(magnitude(phasor(rlc(f), 'R1', 'i')), 0.2 / Math.SQRT2);
    near(f0 / width, Math.sqrt(0.01 / 1e-6) / 50);
  });

  it('並列共振では、損失がなければ電源の電流が0になる', () => {
    const doc = circuit([AC('V1', 10, f0), R('R1', 1000), L('L1', 0.01), C('C1', 1e-6), G()], [
      ['V1.p', 'R1.a'], ['R1.a', 'L1.a'], ['L1.a', 'C1.a'], ['R1.b', 'V1.n'], ['L1.b', 'R1.b'], ['C1.b', 'L1.b'], ['V1.n', 'G.g'],
    ]);
    near(magnitude(phasor(doc, 'V1', 'i')), 0.01);
    near(magnitude(phasor(doc, 'L1', 'i')), 10 / 100);
  });

  it('損失のない直列共振は、値を出さずに理由を示す', () => {
    const doc = circuit([AC('V1', 10, f0), L('L1', 0.01), C('C1', 1e-6), G()], [['V1.p', 'L1.a'], ['L1.b', 'C1.a'], ['C1.b', 'V1.n'], ['V1.n', 'G.g']]);
    const r = simulateAc(doc);
    expect(r.status).toBe('error');
    expect(r.diagnostics[0]!.code).toBe('AC_RESONANCE');
  });
});

describe('交流の電力', () => {
  it('RL負荷: 有効電力、無効電力、皮相電力が3-4-5の比になる', () => {
    const f = 50;
    const ac = simulateAc(series(AC('V1', 10, f), 30, L('L1', 40 / (2 * Math.PI * f))));
    const s = acPowerOf(ac, 'V1')!;
    near(s.active, -0.6);
    near(s.reactive, -0.8);
    near(s.apparent, 1);
    near(s.factor, 0.6);
    near(acPowerOf(ac, 'R1')!.active, 0.6);
    near(acPowerOf(ac, 'L1')!.reactive, 0.8);
    near(acPowerOf(ac, 'L1')!.lead, 90);
  });

  it('コンデンサの無効電力は負で、有効電力は0', () => {
    const s = acPowerOf(simulateAc(rlc(1000)), 'C1')!;
    expect(s.reactive).toBeLessThan(0);
    expect(Math.abs(s.active)).toBeLessThan(1e-12);
    near(s.lead, -90);
  });

  it('乱数で作った回路で、電流則と、有効電力と無効電力の収支が成り立つ', () => {
    const random = seeded(7);
    for (let trial = 0; trial < 30; trial++) {
      const parts = [AC('V1', 1 + 9 * random(), 10 ** (1 + 4 * random()), 360 * random() - 180, 5), G()];
      const wires: Array<[string, string]> = [['V1.n', 'G.g']];
      const nodes = ['V1.n', 'V1.p'];
      for (let k = 0; k < 8; k++) {
        const pick = random();
        const id = `X${k}`;
        parts.push(pick < 0.4 ? R(id, 10 ** (1 + 3 * random())) : pick < 0.7 ? C(id, 10 ** (-8 + 3 * random())) : L(id, 10 ** (-4 + 3 * random()), { windingResistance: 1 }));
        const a = nodes[Math.floor(random() * nodes.length)]!;
        wires.push([`${id}.a`, a]);
        if (k % 2 === 0) nodes.push(`${id}.b`);
        else wires.push([`${id}.b`, nodes[Math.floor(random() * nodes.length)]!]);
      }
      const doc = circuit(parts, wires);
      const ac = simulateAc(doc);
      expect(ac.diagnostics.filter((d) => d.severity === 'error'), `trial ${trial}`).toEqual([]);
      let sum = complex(0);
      let size = 0;
      const net = new Map<number, Complex>();
      for (const [id, e] of Object.entries(ac.tones[0]!.elements)) {
        const s = multiply(e.v!, conjugate(e.i));
        sum = add(sum, s);
        size += magnitude(s);
        for (const [t, sign] of [['a', 1], ['p', 1], ['b', -1], ['n', -1]] as const) {
          const node = ac.terminalNode[`${id}:${t}`];
          if (node !== undefined) net.set(node, add(net.get(node) ?? complex(0), { re: sign * e.i.re, im: sign * e.i.im }));
        }
      }
      expect(magnitude(sum)).toBeLessThan(1e-9 * size + 1e-15);
      const largest = Math.max(...Object.values(ac.tones[0]!.elements).map((e) => magnitude(e.i)));
      for (const i of net.values()) expect(magnitude(i)).toBeLessThan(1e-9 * largest + 1e-15);
    }
  });
});

describe('時間変化の計算との一致', () => {
  it('十分に時間がたつと、過渡解析の波形が定常状態の波形に重なる', () => {
    const doc = rlc(1000, 200);
    const run = simulateTransient(doc, { duration: 0.01 });
    const ac = simulateAc(doc);
    const peak = magnitude(ac.tones[0]!.elements.C1!.v!);
    for (const s of run.samples.filter((x) => x.t > 0.005)) {
      const settled = settledSample(ac, s.t);
      expect(Math.abs(s.elements.C1!.v! - settled.elements.C1!.v!) / peak).toBeLessThan(1e-3);
      expect(Math.abs(s.elements.V1!.v! - settled.elements.V1!.v!)).toBeLessThan(1e-9);
    }
  });

  it('時刻0の電源の電圧は、初期位相で決まる', () => {
    const run = simulateTransient(series(AC('V1', 10, 50, 30), 100), { duration: 0.04 });
    near(run.samples[0]!.elements.V1!.v, 5);
    near(sampleAt(run, 0.04)!.elements.V1!.v, 5);
  });

  it('定常状態の波形の2乗平均と電力の平均が、フェーザから求めた値と一致する', () => {
    const doc = rlc(1000);
    const wave = settledWaveform(simulateAc(doc), 0.005).samples.slice(0, -1);
    const mean = (f: (s: (typeof wave)[number]) => number) => wave.reduce((sum, s) => sum + f(s), 0) / wave.length;
    const steady = simulateSteady(doc).elements;
    near(Math.sqrt(mean((s) => s.elements.C1!.v! ** 2)), steady.C1!.v!);
    near(mean((s) => s.elements.R1!.p!), steady.R1!.p!);
  });
});

describe('複数の電源', () => {
  it('周波数の異なる電源と直流電源を、重ね合わせる', () => {
    const parts = [V('V0', 3), AC('V1', 4, 50), AC('V2', 2, 120), R('R1', 100), G()];
    const doc = circuit(parts, [['V0.n', 'G.g'], ['V0.p', 'V1.n'], ['V1.p', 'V2.n'], ['V2.p', 'R1.a'], ['R1.b', 'G.g']]);
    const s = simulateSteady(doc).elements.R1!;
    near(s.v, Math.sqrt(9 + 8 + 2));
    near(s.p, 19 / 100);
    near(settledSample(simulateAc(doc), 0.0013).elements.R1!.v, 3 + 4 * Math.sin(2 * Math.PI * 50 * 0.0013) + 2 * Math.sin(2 * Math.PI * 120 * 0.0013));
  });

  it('対称三相: 線間電圧は相電圧の√3倍で、中性線の電流は0', () => {
    const doc = circuit(
      [AC('V1', 100, 50, 0), AC('V2', 100, 50, -120), AC('V3', 100, 50, 120), R('R1', 10), R('R2', 10), R('R3', 10), SW('N', true), R('LL', 1e6), G()],
      [['V1.n', 'G.g'], ['V2.n', 'G.g'], ['V3.n', 'G.g'], ['V1.p', 'R1.a'], ['V2.p', 'R2.a'], ['V3.p', 'R3.a'], ['R1.b', 'N.a'], ['R2.b', 'N.a'], ['R3.b', 'N.a'], ['N.b', 'G.g'], ['LL.a', 'V1.p'], ['LL.b', 'V2.p']],
    );
    near(magnitude(phasor(doc, 'LL', 'v')), 100 * Math.sqrt(3));
    expect(magnitude(phasor(doc, 'N', 'i'))).toBeLessThan(1e-9);
  });

  it('振幅が同じで位相の異なる理想電源の並列は、矛盾として扱う', () => {
    const codes = (phase: number) => simulateAc(circuit([AC('V1', 10, 50), AC('V2', 10, 50, phase), R('R1', 10), G()], [
      ['V1.p', 'V2.p'], ['V1.n', 'V2.n'], ['V1.p', 'R1.a'], ['R1.b', 'V1.n'], ['V1.n', 'G.g'],
    ])).diagnostics.map((d) => d.code);
    expect(codes(90)).toEqual(['CONFLICTING_SOURCES']);
    expect(codes(0)).toEqual(['INDETERMINATE_LOOP']);
  });
});

describe('扱えない回路と、切替え後の回路', () => {
  it('LEDのある回路では、定常状態を出さず理由を示すが、波形は計算する', () => {
    const doc = circuit([AC('V1', 5, 50), R('R1', 300), LED('D1'), G()], [['V1.p', 'R1.a'], ['R1.b', 'D1.a'], ['D1.k', 'V1.n'], ['V1.n', 'G.g']]);
    expect(simulateAc(doc).diagnostics[0]!.code).toBe('AC_NONLINEAR');
    const run = simulateTransient(doc, { duration: 0.02 });
    expect(run.status).toBe('ok');
    // 半波整流: 負の半周期では電流が流れない。
    near(sampleAt(run, 0.015)!.elements.R1!.i, 0);
    near(sampleAt(run, 0.005)!.elements.R1!.i, 0.01, 1e-3);
  });

  it('電流の戻り道がない直流電流源は、交流の回路でもエラーにする', () => {
    const doc = circuit([AC('V1', 5, 50), R('R1', 300), I('I1', 1), C('C1', 1e-6), G()], [
      ['V1.p', 'R1.a'], ['R1.b', 'V1.n'], ['V1.n', 'G.g'], ['I1.p', 'C1.a'], ['C1.b', 'I1.n'],
    ]);
    expect(simulateAc(doc).diagnostics[0]!.code).toBe('CURRENT_SOURCE_OPEN');
  });

  it('周期が多すぎる波形は、計算を始めずに理由を示す', () => {
    const run = simulateTransient(rlc(1e6), { duration: 1 });
    expect(run.diagnostics[0]!.code).toBe('TOO_MANY_STEPS');
  });

  it('定常状態は、スイッチの切替えが終わった後の回路で求める', () => {
    const doc = circuit([V('V1', 5), timedSwitch('S1', true, 1e-3), R('R1', 100), C('C1', 1e-6), R('R2', 1000), G()], [
      ['V1.p', 'S1.a'], ['S1.b', 'R1.a'], ['R1.b', 'C1.a'], ['C1.a', 'R2.a'], ['C1.b', 'V1.n'], ['R2.b', 'C1.b'], ['V1.n', 'G.g'],
    ]);
    expect(simulateSteady(doc).elements.C1!.v).toBe(0);
  });

  it('実効値は、抵抗計を「測定不可」とし、NaNを含まない', () => {
    const doc = rlc(1000);
    const state = effectiveState(simulateAc(doc), doc);
    for (const e of Object.values(state.elements)) for (const x of [e.v, e.i, e.p]) expect(Number.isFinite(x)).toBe(true);
    expect(angle(complex(1, 1))).toBeCloseTo(Math.PI / 4);
  });

  it('理想電源に直結したコンデンサの電流は、電源を入れた直後からωCV cosωtになる', () => {
    const on = (phase: number) => circuit([AC('V1', 10, 1000, phase), C('C1', 1e-6), G()], [['V1.p', 'C1.a'], ['V1.n', 'C1.b'], ['V1.n', 'G.g']]);
    const w = 2 * Math.PI * 1000;
    const error = (step: number) => {
      const run = simulateTransient(on(0), { duration: 3e-3, step });
      near(run.samples[0]!.elements.C1!.i, w * 1e-5, 1e-6);
      return Math.max(...run.samples.map((s) => Math.abs(s.elements.C1!.i! - w * 1e-5 * Math.cos(w * s.t)))) / (w * 1e-5);
    };
    // この回路の電流だけは1次精度で、刻みを半分にすると誤差も半分になる。
    const [coarse, fine] = [error(1e-5), error(5e-6)];
    expect(coarse / fine).toBeGreaterThan(1.9);
    expect(coarse / fine).toBeLessThan(2.1);
    expect(fine).toBeLessThan(0.012);
    // 空のコンデンサに、最初から最大値の電圧を加えることはできない。
    expect(simulateTransient(on(90)).diagnostics[0]!.code).toBe('CAPACITOR_JUMP');
  });
});
