import { ATOMIC_MASS, ELEMENTARY_CHARGE, LIGHT_SPEED, MU_0, EPSILON_0 } from './constants';
import type { Vec } from './static';

export interface Particle {
  /** 電気素量を単位とする電荷。 */
  charge: number;
  /** 質量[u]。 */
  mass: number;
  speed: number;
  /** 初速の向き[°]。右向きを0、反時計回りを正とする。 */
  angle: number;
  /** 紙面に垂直な磁場[T]。手前向きが正。 */
  b: number;
  /** 紙面の上向きの電場[V/m]。 */
  e: number;
}

const ratio = (p: Particle) => (p.charge * ELEMENTARY_CHARGE) / (p.mass * ATOMIC_MASS);

/** 一様な電場と磁場の中の、時刻tの位置と速度。運動方程式の解析解(速さは光速より十分小さいとする)。 */
export function particleAt(p: Particle, t: number): { position: Vec; velocity: Vec } {
  const a = (p.angle * Math.PI) / 180;
  const v0 = { x: p.speed * Math.cos(a), y: p.speed * Math.sin(a) };
  const w = ratio(p) * p.b;
  const push = ratio(p) * p.e;
  const turn = w * t;
  if (Math.abs(turn) < 1e-5) {
    // 磁場の影響がごく小さい間は、桁落ちを避けるため展開式を使う。
    const acc = { x: w * v0.y, y: push - w * v0.x };
    return {
      position: { x: v0.x * t + (acc.x * t * t) / 2 + (w * push * t ** 3) / 6, y: v0.y * t + (acc.y * t * t) / 2 },
      velocity: { x: v0.x + acc.x * t + (w * push * t * t) / 2, y: v0.y + acc.y * t },
    };
  }
  // 電場と磁場の両方に垂直な向きへ一定の速さで流れながら、円運動をする。
  const drift = p.e / p.b;
  const u = { x: v0.x - drift, y: v0.y };
  const [s, c, vers] = [Math.sin(turn), Math.cos(turn), 2 * Math.sin(turn / 2) ** 2];
  return {
    position: { x: drift * t + (u.x * s + u.y * vers) / w, y: (-u.x * vers + u.y * s) / w },
    velocity: { x: drift + u.x * c + u.y * s, y: -u.x * s + u.y * c },
  };
}

/** 電場がないときの、円運動の半径[m]。磁場か電荷が0なら直進するためnull。 */
export const gyroRadius = (p: Particle): number | null => {
  const w = ratio(p) * p.b;
  return w === 0 || p.e !== 0 ? null : p.speed / Math.abs(w);
};

export const gyroPeriod = (p: Particle): number | null => {
  const w = ratio(p) * p.b;
  return w === 0 ? null : (2 * Math.PI) / Math.abs(w);
};

/** 運動エネルギー[eV]。 */
export const kineticEnergy = (p: Particle, speed: number): number => (p.mass * ATOMIC_MASS * speed ** 2) / (2 * ELEMENTARY_CHARGE);

export interface MovingMagnet {
  /** コイルの半径[m]と巻数。 */
  radius: number;
  turns: number;
  /** 磁石の磁気モーメント[A·m²]。コイルの側をN極とする。 */
  moment: number;
}

/** コイルの中心軸上、中心からzの位置にある小さな磁石が、1巻を貫く磁束[Wb]。磁石を磁気双極子とみなした解析解。 */
export const magnetFlux = (m: MovingMagnet, z: number): number =>
  (MU_0 * m.moment * m.radius ** 2) / (2 * (m.radius ** 2 + z ** 2) ** 1.5);

/** 磁石が速さvで+z向きに動くときの誘導起電力[V]。e = -N dΦ/dt。 */
export const magnetEmf = (m: MovingMagnet, z: number, v: number): number =>
  (m.turns * v * 3 * MU_0 * m.moment * m.radius ** 2 * z) / (2 * (m.radius ** 2 + z ** 2) ** 2.5);

/** 誘導起電力の大きさの最大値。中心から半径の半分だけ離れた位置で生じる。 */
export const peakMagnetEmf = (m: MovingMagnet, v: number): number => Math.abs(magnetEmf(m, m.radius / 2, v));

export interface Generator {
  turns: number;
  b: number;
  area: number;
  frequency: number;
}
/** コイル面が磁場に垂直な瞬間を時刻0とする、1巻を貫く磁束[Wb]。 */
export const generatorFlux = (g: Generator, t: number): number => g.b * g.area * Math.cos(2 * Math.PI * g.frequency * t);
export const generatorEmf = (g: Generator, t: number): number =>
  g.turns * g.b * g.area * 2 * Math.PI * g.frequency * Math.sin(2 * Math.PI * g.frequency * t);

/** 損失のない一様な媒質を進む平面波。 */
export function planeWave(frequency: number, amplitude: number, permittivity: number) {
  const speed = LIGHT_SPEED / Math.sqrt(permittivity);
  return {
    speed,
    wavelength: speed / frequency,
    magnetic: amplitude / speed,
    /** 1周期で平均した、単位面積を通る電力[W/m²]。 */
    intensity: (permittivity * EPSILON_0 * speed * amplitude ** 2) / 2,
  };
}
