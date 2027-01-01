import { COULOMB, EPSILON_0, MU_0 } from './constants';

export interface Vec {
  x: number;
  y: number;
}

/** 図の平面に置いた物体。valueは、電荷では電気量[C]、導線では手前向きを正とする電流[A]。 */
export interface Body extends Vec {
  id: string;
  label: string;
  value: number;
}

/** これより近い点は、物体の位置とみなす[m]。 */
const CONTACT = 1e-9;

/** 点電荷が作る電場[V/m]。電荷の位置では決まらないためnullを返す。 */
export function electricField(charges: readonly Body[], p: Vec): Vec | null {
  const e = { x: 0, y: 0 };
  for (const q of charges) {
    const [dx, dy] = [p.x - q.x, p.y - q.y];
    const r = Math.hypot(dx, dy);
    if (r < CONTACT) return null;
    const k = (COULOMB * q.value) / r ** 3;
    e.x += k * dx;
    e.y += k * dy;
  }
  return e;
}

/** 無限遠を0とする電位[V]。 */
export function electricPotential(charges: readonly Body[], p: Vec): number | null {
  let v = 0;
  for (const q of charges) {
    const r = Math.hypot(p.x - q.x, p.y - q.y);
    if (r < CONTACT) return null;
    v += (COULOMB * q.value) / r;
  }
  return v;
}

/** 紙面に垂直な、無限に長い直線電流が作る磁場[T]。 */
export function magneticField(wires: readonly Body[], p: Vec): Vec | null {
  const b = { x: 0, y: 0 };
  for (const w of wires) {
    const [dx, dy] = [p.x - w.x, p.y - w.y];
    const r2 = dx * dx + dy * dy;
    if (r2 < CONTACT ** 2) return null;
    const k = (MU_0 * w.value) / (2 * Math.PI * r2);
    b.x -= k * dy;
    b.y += k * dx;
  }
  return b;
}

/** 磁力線を描くための、ベクトルポテンシャルの紙面に垂直な成分[T·m]。等高線が磁力線になる。 */
export function vectorPotential(wires: readonly Body[], p: Vec): number | null {
  let a = 0;
  for (const w of wires) {
    const r = Math.hypot(p.x - w.x, p.y - w.y);
    if (r < CONTACT) return null;
    a -= ((MU_0 * w.value) / (2 * Math.PI)) * Math.log(r);
  }
  return a;
}

const others = (bodies: readonly Body[], id: string) => bodies.filter((b) => b.id !== id);

/** ほかの電荷から受ける力[N]。 */
export function forceOnCharge(charges: readonly Body[], id: string): Vec | null {
  const own = charges.find((c) => c.id === id);
  const e = own && electricField(others(charges, id), own);
  return e ? { x: own.value * e.x, y: own.value * e.y } : null;
}

/** ほかの導線から受ける、長さ1 mあたりの力[N/m]。 */
export function forceOnWire(wires: readonly Body[], id: string): Vec | null {
  const own = wires.find((w) => w.id === id);
  const b = own && magneticField(others(wires, id), own);
  return b ? { x: -own.value * b.y, y: own.value * b.x } : null;
}

/** 球面や円周が物体に近すぎると、数値積分の精度が保てない。半径に対する距離の下限。 */
const SURFACE_GAP = 0.1;
const inaccurate = (bodies: readonly Body[], center: Vec, radius: number) =>
  !(radius > 0) || bodies.some((b) => Math.abs(Math.hypot(b.x - center.x, b.y - center.y) / radius - 1) < SURFACE_GAP);

/** 打ち消し合って0になるはずの合計に残る、丸め誤差を0とみなす基準。各項の大きさに対する比。 */
const ROUNDING = 1e-10;
const settle = (sum: number, scale: number) => (Math.abs(sum) < ROUNDING * scale ? 0 : sum);

/** ガウス・ルジャンドル求積の点と重み(区間は-1～1)。 */
function gaussLegendre(n: number): Array<{ x: number; w: number }> {
  return Array.from({ length: n }, (_, i) => {
    let x = Math.cos((Math.PI * (i + 0.75)) / (n + 0.5));
    for (let step = 0; ; step++) {
      let [p, previous] = [x, 1];
      for (let k = 2; k <= n; k++) [p, previous] = [((2 * k - 1) * x * p - (k - 1) * previous) / k, p];
      const slope = (n * (x * p - previous)) / (x * x - 1);
      // 最後のくり返しでは、点を動かさずに重みだけを求める。
      if (step === 6) return { x, w: 2 / ((1 - x * x) * slope * slope) };
      x -= p / slope;
    }
  });
}

const POLAR = gaussLegendre(160);
const AZIMUTH = 320;

/**
 * 中心が紙面上にある球面を貫く電束(E・dSの合計)[V·m]。
 * ガウスの法則を使わず、球面上の電場を数値積分して求める。物体が球面に近いときはnull。
 */
export function electricFlux(charges: readonly Body[], center: Vec, radius: number): number | null {
  if (inaccurate(charges, center, radius)) return null;
  let sum = 0;
  // 球面をz軸(紙面に垂直)について輪切りにして足す。
  for (const { x: z, w } of POLAR) {
    const ring = Math.sqrt(1 - z * z);
    for (let k = 0; k < AZIMUTH; k++) {
      const a = (2 * Math.PI * (k + 0.5)) / AZIMUTH;
      const n = { x: ring * Math.cos(a), y: ring * Math.sin(a), z };
      for (const q of charges) {
        const d = { x: center.x + radius * n.x - q.x, y: center.y + radius * n.y - q.y, z: radius * n.z };
        const r = Math.hypot(d.x, d.y, d.z);
        sum += ((COULOMB * q.value * (d.x * n.x + d.y * n.y + d.z * n.z)) / r ** 3) * w;
      }
    }
  }
  return settle((sum * radius ** 2 * 2 * Math.PI) / AZIMUTH, charges.reduce((s, q) => s + Math.abs(q.value), 0) / EPSILON_0);
}

/** 円周に沿った磁場の合計(B・dl、反時計回り)[T·m]。アンペールの法則を使わずに数値積分する。 */
export function circulation(wires: readonly Body[], center: Vec, radius: number): number | null {
  if (inaccurate(wires, center, radius)) return null;
  const N = 720;
  let sum = 0;
  for (let k = 0; k < N; k++) {
    const a = (2 * Math.PI * k) / N;
    const b = magneticField(wires, { x: center.x + radius * Math.cos(a), y: center.y + radius * Math.sin(a) })!;
    sum += -b.x * Math.sin(a) + b.y * Math.cos(a);
  }
  return settle((sum * 2 * Math.PI * radius) / N, MU_0 * wires.reduce((s, w) => s + Math.abs(w.value), 0));
}

/** 円の内側にある物体の値の合計。 */
export const enclosed = (bodies: readonly Body[], center: Vec, radius: number): number =>
  bodies.filter((b) => Math.hypot(b.x - center.x, b.y - center.y) < radius).reduce((s, b) => s + b.value, 0);

export const fluxByGauss = (charge: number): number => charge / EPSILON_0;
export const circulationByAmpere = (current: number): number => MU_0 * current;
