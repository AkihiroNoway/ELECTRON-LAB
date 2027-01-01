import { ELEMENTARY_CHARGE, EPSILON_0 } from '../electromagnetism/constants';
import { thermalVoltage } from '../nonlinear/devices';

/** シリコンの禁制帯の幅[eV]。温度による変化は無視する。 */
export const GAP = 1.12;
/** シリコンの真性キャリア密度(300 K)[m⁻³]。文献によって1.0～1.5×10¹⁶の幅がある。 */
const INTRINSIC_300 = 1e16;
const SILICON = 11.7 * EPSILON_0;

export interface Junction {
  /** p型のアクセプタ密度[m⁻³]。 */
  acceptors: number;
  /** n型のドナー密度[m⁻³]。 */
  donors: number;
  /** p側を正とする、外から加えた電圧[V]。 */
  bias: number;
  /** 温度[℃]。 */
  temperature: number;
}

export function intrinsicDensity(celsius: number): number {
  const t = celsius + 273.15;
  const gapInThermal = (at: number) => GAP / (2 * thermalVoltage(at - 273.15));
  return INTRINSIC_300 * (t / 300) ** 1.5 * Math.exp(gapInThermal(300) - gapInThermal(t));
}

export interface JunctionState {
  ni: number;
  vt: number;
  /** 拡散電位[V]。 */
  builtIn: number;
  /** 空乏層の両端の電位差[V]。 */
  barrier: number;
  /** 空乏層の幅と、p側・n側の内訳[m]。 */
  width: number;
  pSide: number;
  nSide: number;
  /** 接合面での電場の大きさ[V/m]。 */
  field: number;
  /** 単位面積あたりの接合容量[F/m²]。 */
  capacitance: number;
  /** 空乏層の端での少数キャリア密度(n型の正孔、p型の電子)[m⁻³]。 */
  holes: number;
  electrons: number;
}

/** 段階接合の空乏近似。外から加えた電圧が拡散電位以上なら、空乏層がなくなるためnull。 */
export function junctionState({ acceptors, donors, bias, temperature }: Junction): JunctionState | null {
  const vt = thermalVoltage(temperature);
  const ni = intrinsicDensity(temperature);
  const builtIn = vt * Math.log((acceptors / ni) * (donors / ni));
  const barrier = builtIn - bias;
  if (!(builtIn > 0) || !(barrier > 0)) return null;
  const width = Math.sqrt(((2 * SILICON * barrier) / ELEMENTARY_CHARGE) * (1 / acceptors + 1 / donors));
  const boost = Math.exp(bias / vt);
  return {
    ni, vt, builtIn, barrier, width,
    pSide: (width * donors) / (acceptors + donors),
    nSide: (width * acceptors) / (acceptors + donors),
    field: (2 * barrier) / width,
    capacitance: SILICON / width,
    holes: ((ni * ni) / donors) * boost,
    electrons: ((ni * ni) / acceptors) * boost,
  };
}

/** 接合面からの位置x(n側が正)[m]での電位。p側の空乏層の外を0とする。 */
export function potentialAt(j: Junction, s: JunctionState, x: number): number {
  const k = ELEMENTARY_CHARGE / (2 * SILICON);
  if (x <= -s.pSide) return 0;
  if (x >= s.nSide) return s.barrier;
  return x < 0 ? k * j.acceptors * (x + s.pSide) ** 2 : s.barrier - k * j.donors * (s.nSide - x) ** 2;
}
