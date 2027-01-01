import { describe, expect, it } from 'vitest';
import { ATOMIC_MASS, ELECTRON_MASS_U, ELEMENTARY_CHARGE, EPSILON_0, LIGHT_SPEED, MU_0 } from '../../src/engine/electromagnetism/constants';
import { contourLines, fieldLines } from '../../src/engine/electromagnetism/contours';
import {
  generatorEmf, generatorFlux, gyroPeriod, gyroRadius, kineticEnergy, magnetEmf, magnetFlux, particleAt, peakMagnetEmf, planeWave, type Particle,
} from '../../src/engine/electromagnetism/motion';
import { circulation, electricField, electricFlux, electricPotential, forceOnCharge, forceOnWire, magneticField, vectorPotential, type Body } from '../../src/engine/electromagnetism/static';
import { formatSI, parseQuantity } from '../../src/engine/units/si';
import { seeded } from '../helpers';

const body = (id: string, x: number, y: number, value: number): Body => ({ id, label: id, x, y, value });
const near = (a: number | null | undefined, b: number, tolerance: number) => {
  expect(a).not.toBeNull();
  expect(Math.abs(a! - b)).toBeLessThanOrEqual(tolerance * Math.abs(b));
};

describe('電場と電位', () => {
  it('1 nCの電荷から1 mで、約8.988 V/mと8.988 V', () => {
    const q = [body('q', 0, 0, 1e-9)];
    near(electricField(q, { x: 1, y: 0 })!.x, 8.98755, 1e-6);
    near(electricPotential(q, { x: 0, y: -1 }), 8.98755, 1e-6);
  });

  it('3-4-5の配置で、力は逆二乗則に従い、作用と反作用がつり合う', () => {
    const q = [body('a', 0, 0, 2e-9), body('b', 0.03, 0.04, -5e-9)];
    const fa = forceOnCharge(q, 'a')!;
    const fb = forceOnCharge(q, 'b')!;
    near(Math.hypot(fa.x, fa.y), (8.9875517862e9 * 1e-17) / 0.0025, 1e-9);
    near(fa.x / fa.y, 0.75, 1e-12);
    expect(fa.x).toBeGreaterThan(0);
    near(fa.x, -fb.x, 1e-12);
  });

  it('双極子の垂直二等分線上では、電位が0で電場は0でない', () => {
    const q = [body('a', -0.1, 0, 1e-9), body('b', 0.1, 0, -1e-9)];
    expect(electricPotential(q, { x: 0, y: 0.2 })).toBe(0);
    expect(electricField(q, { x: 0, y: 0.2 })!.x).toBeGreaterThan(0);
  });

  it('電荷の位置では値を出さない', () => {
    expect(electricField([body('a', 0, 0, 1e-9)], { x: 0, y: 0 })).toBeNull();
    expect(electricPotential([body('a', 0, 0, 1e-9)], { x: 0, y: 0 })).toBeNull();
  });

  it('電場を道に沿って足すと、道によらず電位差になる', () => {
    const random = seeded(3);
    const q = Array.from({ length: 4 }, (_, k) => body(`q${k}`, random() - 0.5, -0.2 - random(), (random() - 0.5) * 1e-8));
    const along = (path: (s: number) => { x: number; y: number }) => {
      const N = 4000;
      let sum = 0;
      for (let k = 0; k < N; k++) {
        const [a, b] = [path(k / N), path((k + 1) / N)];
        const e = electricField(q, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })!;
        sum += e.x * (b.x - a.x) + e.y * (b.y - a.y);
      }
      return sum;
    };
    const drop = electricPotential(q, { x: -0.5, y: 0.1 })! - electricPotential(q, { x: 0.5, y: 0.1 })!;
    near(along((s) => ({ x: s - 0.5, y: 0.1 })), drop, 1e-5);
    near(along((s) => ({ x: s - 0.5, y: 0.1 + 0.4 * Math.sin(Math.PI * s) })), drop, 1e-5);
  });

  it('球面を貫く電束は、内部の電荷だけで決まる', () => {
    const q = [body('a', 0.05, 0.02, 3e-9), body('b', -0.06, 0, -1e-9), body('c', 0.3, 0.1, 8e-9)];
    near(electricFlux(q, { x: 0, y: 0 }, 0.15), 2e-9 / EPSILON_0, 1e-9);
    expect(electricFlux([q[2]!], { x: 0, y: 0 }, 0.15)).toBe(0);
    // 球面に最も近づけられる条件でも、精度を保つ。
    near(electricFlux([body('d', 0.134, 0, 1e-9)], { x: 0, y: 0 }, 0.15), 1e-9 / EPSILON_0, 1e-9);
    expect(electricFlux(q, { x: 0, y: 0 }, 0.32)).toBeNull();
  });
});

describe('直線電流の磁場', () => {
  it('10 Aから5 cmで40 μT、右ねじの向き', () => {
    const b = magneticField([body('w', 0, 0, 10)], { x: 0.05, y: 0 })!;
    near(b.y, 4e-5, 1e-6);
    expect(Math.abs(b.x)).toBeLessThan(1e-20);
  });

  it('1 m離れた同じ向きの1 Aどうしは、1 mあたり2e-7 Nで引き合う', () => {
    const w = [body('a', 0, 0, 1), body('b', 1, 0, 1)];
    near(forceOnWire(w, 'a')!.x, 2e-7, 1e-6);
    near(forceOnWire(w, 'b')!.x, -2e-7, 1e-6);
    near(forceOnWire([w[0]!, { ...w[1]!, value: -1 }], 'b')!.x, 2e-7, 1e-6);
  });

  it('円周に沿った合計は、内側の電流だけで決まる', () => {
    const w = [body('a', 0.03, 0.01, 4), body('b', -0.05, 0, -1), body('c', 0.3, 0, 20)];
    near(circulation(w, { x: 0, y: 0 }, 0.12), MU_0 * 3, 1e-9);
  });

  it('ベクトルポテンシャルの傾きが、磁場に一致する', () => {
    const w = [body('a', 0.03, 0.01, 4), body('b', -0.05, 0, -1)];
    const [p, h] = [{ x: 0.1, y: 0.07 }, 1e-5];
    const b = magneticField(w, p)!;
    near((vectorPotential(w, { ...p, y: p.y + h })! - vectorPotential(w, { ...p, y: p.y - h })!) / (2 * h), b.x, 1e-6);
    near(-(vectorPotential(w, { ...p, x: p.x + h })! - vectorPotential(w, { ...p, x: p.x - h })!) / (2 * h), b.y, 1e-6);
  });

  it('長い導線を短く分けて、ビオ・サバールの法則で足した値に近い', () => {
    // 長さ±200 mの導線を、距離0.1 mから見る。
    const [N, L, r] = [400000, 200, 0.1];
    let sum = 0;
    for (let k = 0; k < N; k++) {
      const z = -L + ((k + 0.5) * 2 * L) / N;
      sum += (((MU_0 * 5) / (4 * Math.PI)) * r * ((2 * L) / N)) / (r * r + z * z) ** 1.5;
    }
    near(magneticField([body('w', 0, 0, 5)], { x: r, y: 0 })!.y, sum, 1e-5);
  });
});

describe('荷電粒子の運動', () => {
  const proton: Particle = { charge: 1, mass: 1.00727646658, speed: 1e6, angle: 0, b: 0.1, e: 0 };

  it('陽子(1e6 m/s、0.1 T)の半径は約10.44 cm、周期は約0.656 μs', () => {
    near(gyroRadius(proton), 0.1044, 1e-3);
    near(gyroPeriod(proton), 6.56e-7, 1e-3);
  });

  it('1周すると元の位置へ戻り、速さは変わらず、半周で直径だけ離れる', () => {
    const T = gyroPeriod(proton)!;
    const r = gyroRadius(proton)!;
    const end = particleAt(proton, T).position;
    expect(Math.hypot(end.x, end.y)).toBeLessThan(1e-12);
    // 手前向きの磁場では、正の粒子は時計回りに曲がる。
    near(particleAt(proton, T / 2).position.y, -2 * r, 1e-12);
    for (const f of [0.1, 0.37, 0.8]) {
      const v = particleAt(proton, f * T).velocity;
      near(Math.hypot(v.x, v.y), 1e6, 1e-12);
    }
  });

  it('運動方程式を数値的に解いた軌道と一致する(電場と磁場の両方)', () => {
    const p: Particle = { charge: -1, mass: ELECTRON_MASS_U, speed: 2e6, angle: 30, b: 1e-3, e: 500 };
    const k = (-ELEMENTARY_CHARGE) / (ELECTRON_MASS_U * ATOMIC_MASS);
    const f = (s: number[]) => [s[2]!, s[3]!, k * s[3]! * p.b, k * (p.e - s[2]! * p.b)];
    let s = [0, 0, 2e6 * Math.cos(Math.PI / 6), 1e6];
    const [T, N] = [5e-8, 4000];
    const h = T / N;
    const add = (a: number[], b: number[], w: number) => a.map((x, i) => x + w * b[i]!);
    for (let n = 0; n < N; n++) {
      const a = f(s), b = f(add(s, a, h / 2)), c = f(add(s, b, h / 2)), d = f(add(s, c, h));
      s = s.map((x, i) => x + (h * (a[i]! + 2 * b[i]! + 2 * c[i]! + d[i]!)) / 6);
    }
    const end = particleAt(p, T);
    near(end.position.x, s[0]!, 1e-9);
    near(end.position.y, s[1]!, 1e-9);
    near(end.velocity.x, s[2]!, 1e-9);
  });

  it('電場だけなら放物線で、E = vBなら直進する', () => {
    const falling = particleAt({ ...proton, b: 0, e: 1000 }, 1e-7).position;
    near(falling.y, (0.5 * ELEMENTARY_CHARGE * 1000 * 1e-14) / (proton.mass * ATOMIC_MASS), 1e-9);
    const straight = particleAt({ ...proton, e: 1e5 }, 1e-6).position;
    near(straight.x, 1, 1e-12);
    expect(Math.abs(straight.y)).toBeLessThan(1e-12);
  });

  it('磁場の影響が小さいときの展開式と、通常の式がつながる', () => {
    const at = (t: number) => particleAt({ ...proton, e: 2e4, angle: 40 }, t).position;
    const t = 1e-5 / (((ELEMENTARY_CHARGE * 0.1) / (proton.mass * ATOMIC_MASS)));
    const [a, b] = [at(t * (1 - 1e-9)), at(t * (1 + 1e-9))];
    near(a.x, b.x, 1e-8);
    near(a.y, b.y, 1e-8);
  });

  it('1 eVの電子の速さは約5.931e5 m/s', () => {
    near(kineticEnergy({ charge: -1, mass: ELECTRON_MASS_U, speed: 0, angle: 0, b: 0, e: 0 }, 5.931e5), 1, 1e-3);
  });
});

describe('電磁誘導', () => {
  const m = { radius: 0.05, turns: 200, moment: 1 };
  it('起電力は、磁束の変化率を数値微分した値の-N倍', () => {
    for (const z of [-0.1, -0.025, 0.01, 0.07]) {
      const h = 1e-6;
      near(magnetEmf(m, z, 0.5), (-200 * 0.5 * (magnetFlux(m, z + h) - magnetFlux(m, z - h))) / (2 * h), 1e-6);
    }
  });

  it('中心での磁束は μ0 m/(2a)。起電力は速さに比例し、通過の前後で逆符号になる', () => {
    near(magnetFlux(m, 0), MU_0 / 0.1, 1e-12);
    near(magnetEmf(m, 0.03, 1), -magnetEmf(m, -0.03, 1), 1e-12);
    near(peakMagnetEmf(m, 2), 2 * peakMagnetEmf(m, 1), 1e-12);
    const scan = Math.max(...Array.from({ length: 2001 }, (_, k) => Math.abs(magnetEmf(m, -0.2 + k * 2e-4, 1))));
    near(peakMagnetEmf(m, 1), scan, 1e-6);
  });

  it('通過の前後で、起電力を時間について足すと0になる(磁束が元に戻る)', () => {
    let sum = 0;
    for (let k = 0; k < 2000; k++) sum += magnetEmf(m, -0.3 + (k + 0.5) * 3e-4, 1) * 3e-4;
    expect(Math.abs(sum)).toBeLessThan(1e-12);
  });

  it('発電機: 100巻、0.2 T、0.01 m²、50 Hzで振幅62.83 V', () => {
    const g = { turns: 100, b: 0.2, area: 0.01, frequency: 50 };
    near(generatorEmf(g, 0.005), 20 * Math.PI, 1e-12);
    const h = 1e-7;
    near(generatorEmf(g, 0.002), (-100 * (generatorFlux(g, 0.002 + h) - generatorFlux(g, 0.002 - h))) / (2 * h), 1e-6);
  });
});

describe('電磁波', () => {
  it('光速は 1/√(ε0 μ0) と一致し、屈折率2の媒質では波長が半分になる', () => {
    near(1 / Math.sqrt(EPSILON_0 * MU_0), LIGHT_SPEED, 1e-9);
    near(planeWave(1e9, 1, 1).wavelength, 0.299792458, 1e-12);
    near(planeWave(1e9, 1, 4).wavelength, 0.149896229, 1e-12);
  });

  it('電場と磁場のエネルギー密度は等しく、強度は密度と速さの積になる', () => {
    const w = planeWave(1e9, 100, 2.25);
    const electric = (2.25 * EPSILON_0 * 100 ** 2) / 4;
    near(w.magnetic ** 2 / (4 * MU_0), electric, 1e-9);
    near(w.intensity, 2 * electric * w.speed, 1e-12);
  });
});

describe('線の描画', () => {
  const box = { x0: -0.5, y0: -0.3, x1: 0.5, y1: 0.3 };
  it('等電位線の点は、指定した電位の近くにあり、点電荷では円になる', () => {
    const q = [body('a', 0.003, 0.002, 1e-9)];
    const [line] = contourLines((p) => electricPotential(q, p), box, [60], 200);
    // 1本の閉じた線につながる。
    expect(line!.lines).toHaveLength(1);
    expect(line!.lines[0]!.length).toBeGreaterThan(50);
    expect(line!.lines[0]!.at(-1)).toEqual(line!.lines[0]![0]);
    for (const p of line!.lines[0]!) near(Math.hypot(p.x - 0.003, p.y - 0.002), 8.98755 / 60, 2e-3);
  });

  it('双極子の電気力線は、正電荷から出て、画面の外へ出たもの以外は負電荷で終わる', () => {
    const q = [body('a', -0.1, 0, 1e-9), body('b', 0.1, 0, -1e-9)];
    const lines = fieldLines(q, box);
    expect(lines).toHaveLength(16);
    const ended = lines.filter((l) => Math.hypot(l.at(-1)!.x - 0.1, l.at(-1)!.y) < 0.013);
    expect(ended.length).toBeGreaterThanOrEqual(12);
    for (const l of lines) for (let k = 1; k < l.length; k += 20) expect(electricPotential(q, l[k]!)!).toBeLessThan(electricPotential(q, l[k - 1]!)!);
  });
});

describe('電磁気学の単位', () => {
  it('長さのcmを読み、ミリの接頭語と区別する', () => {
    expect(parseQuantity('5 cm', 'm')).toEqual({ ok: true, value: 0.05 });
    expect(parseQuantity('5m', 'm')).toEqual({ ok: true, value: 5 });
    expect(parseQuantity('5 mm', 'm')).toEqual({ ok: true, value: 0.005 });
    expect(parseQuantity('5m', 'V')).toEqual({ ok: true, value: 0.005 });
    expect(parseQuantity('5u', 'F')).toEqual({ ok: true, value: 5 * 1e-6 });
    expect(parseQuantity('5 kV/m', 'V/m')).toEqual({ ok: true, value: 5000 });
    expect(parseQuantity('5 V', 'V/m').ok).toBe(false);
    expect(formatSI(4e-5, 'T')).toBe('40 μT');
  });
});
