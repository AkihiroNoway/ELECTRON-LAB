/**
 * 非線形素子のモデル。端子の電位から、各端子へ流れ込む電流とその微分を求める。
 * どのモデルも、遮断中にわずかに流れる漏れ電流を、大きな抵抗として含む。
 */

/** ボルツマン定数を電気素量で割った値[V/K](CODATA 2022)。 */
const BOLTZMANN_OVER_CHARGE = 8.617333262e-5;
const KELVIN = 273.15;
/** 部品定数を定義する温度[℃]。 */
export const REFERENCE_TEMPERATURE = 27;
/** シリコンの禁制帯幅[eV]。 */
const SILICON_GAP = 1.12;
/** トランジスタの接合の漏れ電流を表す抵抗[Ω]。 */
const JUNCTION_LEAK = 1e11;
/** ダイオードとMOSFETの漏れ電流を表す抵抗[Ω]。 */
export const LEAK_RESISTANCE = 1e9;
/** ツェナーダイオードの降伏電圧を定義する電流[A]と、降伏の鋭さ[V]。 */
export const ZENER_TEST_CURRENT = 5e-3;
const ZENER_SLOPE = 0.05;

export type Device =
  /** 端子: アノード、カソード。zenerは降伏電圧。 */
  | { kind: 'diode'; is: number; nvt: number; zener: number | null }
  /** 端子: コレクタ、ベース、エミッタ。signはNPNで1、PNPで-1。earlyは0で無視する。 */
  | { kind: 'bjt'; sign: 1 | -1; is: number; vt: number; betaF: number; betaR: number; early: number }
  /** 端子: ドレイン、ゲート、ソース。signはNチャネルで1、Pチャネルで-1。 */
  | { kind: 'mosfet'; sign: 1 | -1; threshold: number; k: number; lambda: number };

/** 熱電圧 kT/q [V]。 */
export const thermalVoltage = (celsius: number): number => BOLTZMANN_OVER_CHARGE * (celsius + KELVIN);

/**
 * 27 ℃、電流currentのときの順方向電圧から、温度celsiusでの飽和電流を求める。
 * 飽和電流は T^(3/n) exp(-Eg/(n kT)) に比例して増える。
 */
export function saturationCurrent(voltage: number, current: number, n: number, celsius: number): number {
  const base = current / Math.expm1(voltage / (n * thermalVoltage(REFERENCE_TEMPERATURE)));
  const ratio = (celsius + KELVIN) / (REFERENCE_TEMPERATURE + KELVIN);
  return base * ratio ** (3 / n) * Math.exp(((ratio - 1) * SILICON_GAP) / (n * thermalVoltage(celsius)));
}

/** これを超える指数は、反復の途中で桁あふれしないよう接線で延ばす。収束した解では使われない。 */
const MAX_EXPONENT = 300;

/** is * (exp(v / nvt) - 1) と、その微分。 */
function junction(is: number, nvt: number, v: number): { i: number; g: number } {
  const x = v / nvt;
  if (x > MAX_EXPONENT) {
    const e = Math.exp(MAX_EXPONENT);
    return { i: is * (e * (1 + x - MAX_EXPONENT) - 1), g: (is * e) / nvt };
  }
  return { i: is * Math.expm1(x), g: (is * Math.exp(x)) / nvt };
}

export interface Linearized {
  /** 各端子へ流れ込む電流。 */
  i: number[];
  /** g[k][j] = ∂i[k]/∂v[j]。 */
  g: number[][];
}

export function evaluateDevice(d: Device, v: readonly number[]): Linearized {
  if (d.kind === 'diode') {
    const x = v[0]! - v[1]!;
    const forward = junction(d.is, d.nvt, x);
    let i = forward.i + x / LEAK_RESISTANCE;
    let g = forward.g + 1 / LEAK_RESISTANCE;
    if (d.zener !== null) {
      // 電圧0で電流が0になるよう、定数の項を引いておく。
      const reverse = junction(ZENER_TEST_CURRENT, ZENER_SLOPE, -x - d.zener);
      i -= reverse.i - ZENER_TEST_CURRENT * Math.expm1(-d.zener / ZENER_SLOPE);
      g += reverse.g;
    }
    return { i: [i, -i], g: [[g, -g], [-g, g]] };
  }
  if (d.kind === 'bjt') {
    // エバース・モル(輸送形)。PNPは電圧と電流の符号を反転して、NPNと同じ式で計算する。
    const s = d.sign;
    const be = s * (v[1]! - v[2]!);
    const bc = s * (v[1]! - v[0]!);
    const f = junction(d.is, d.vt, be);
    const r = junction(d.is, d.vt, bc);
    const early = d.early > 0 ? 1 - bc / d.early : 1;
    const dEarly = d.early > 0 ? -1 / d.early : 0;
    const leak = 1 / JUNCTION_LEAK;
    const transport = (f.i - r.i) * early;
    const ic = transport - r.i / d.betaR - bc * leak;
    const ib = f.i / d.betaF + r.i / d.betaR + (be + bc) * leak;
    // beとbcによる微分から、端子の電位による微分を作る。
    const cBe = f.g * early;
    const cBc = -r.g * early + (f.i - r.i) * dEarly - r.g / d.betaR - leak;
    const bBe = f.g / d.betaF + leak;
    const bBc = r.g / d.betaR + leak;
    const c = [-cBc, cBe + cBc, -cBe];
    const b = [-bBc, bBe + bBc, -bBe];
    return { i: [s * ic, s * ib, -s * (ic + ib)], g: [c, b, c.map((x, j) => -(x + b[j]!))] };
  }
  // ドレインとソースは対称なので、電位の高い方をドレインとみなして計算する。
  const s = d.sign;
  const forward = s * (v[0]! - v[2]!) >= 0;
  const [hi, lo] = forward ? [0, 2] : [2, 0];
  const ds = s * (v[hi]! - v[lo]!);
  const gs = s * (v[1]! - v[lo]!);
  const over = gs - d.threshold;
  let id = 0;
  let gm = 0;
  let gds = 0;
  if (over > 0) {
    const slope = 1 + d.lambda * ds;
    const shape = ds < over ? over * ds - (ds * ds) / 2 : (over * over) / 2;
    id = d.k * shape * slope;
    gm = d.k * (ds < over ? ds : over) * slope;
    gds = d.k * (ds < over ? over - ds : 0) * slope + d.k * shape * d.lambda;
  }
  id += ds / LEAK_RESISTANCE;
  gds += 1 / LEAK_RESISTANCE;
  const i = [0, 0, 0];
  i[hi] = s * id;
  i[lo] = -s * id;
  const row = [0, 0, 0];
  row[hi] = gds;
  row[1] = gm;
  row[lo] = -gds - gm;
  const g = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  g[hi] = row;
  g[lo] = row.map((x) => -x);
  return { i, g };
}

/**
 * PN接合の電圧が1回の反復で大きく増えると、指数関数が発散する。増加を対数で抑える。
 * SPICEで使われてきた方法と同じ考え方による。
 */
function limitJunction(next: number, old: number, nvt: number, critical: number): number {
  if (next <= critical || Math.abs(next - old) <= 2 * nvt) return next;
  if (old <= 0) return nvt * Math.log(next / nvt);
  const x = 1 + (next - old) / nvt;
  return x > 0 ? old + nvt * Math.log(x) : critical;
}

const criticalVoltage = (is: number, nvt: number) => nvt * Math.log(nvt / (Math.SQRT2 * is));

/** 次に線形化する点。電圧の変化を抑えなくてよい場合は、nextと同じ端子間電圧になる。 */
export function limitDevice(d: Device, next: readonly number[], old: readonly number[]): number[] {
  if (d.kind === 'diode') {
    const [x, before] = [next[0]! - next[1]!, old[0]! - old[1]!];
    let limited = limitJunction(x, before, d.nvt, criticalVoltage(d.is, d.nvt));
    if (d.zener !== null && x < 0) limited = -d.zener - limitJunction(-x - d.zener, -before - d.zener, ZENER_SLOPE, 0);
    return [limited, 0];
  }
  if (d.kind === 'bjt') {
    const critical = criticalVoltage(d.is, d.vt);
    const at = (a: number) => limitJunction(d.sign * (next[1]! - next[a]!), d.sign * (old[1]! - old[a]!), d.vt, critical);
    return [-d.sign * at(0), 0, -d.sign * at(2)];
  }
  return [next[0]! - next[2]!, next[1]! - next[2]!, 0];
}

/** 端子間の電圧の、最も大きな差。 */
export const terminalChange = (a: readonly number[], b: readonly number[]): number => {
  const last = a.length - 1;
  let max = 0;
  for (let k = 0; k < last; k++) max = Math.max(max, Math.abs(a[k]! - a[last]! - (b[k]! - b[last]!)));
  return max;
};

export type Region = '遮断' | '順方向' | '逆方向' | '降伏' | '活性領域' | '飽和領域' | '逆活性領域' | '線形領域';

/** 動作領域。vは第1端子と最後の端子の間、controlは制御端子(ベース、ゲート)と最後の端子の間の電圧。 */
export function regionOf(d: Device, v: number, control: number): Region {
  if (d.kind === 'diode') {
    if (d.zener !== null && v < -d.zener + 4 * ZENER_SLOPE) return '降伏';
    return v > 0 ? '順方向' : '逆方向';
  }
  const s = d.sign;
  if (d.kind === 'bjt') {
    // 接合が1 μAを流す電圧を、導通の目安にする。
    const on = d.vt * Math.log1p(1e-6 / d.is);
    const [f, r] = [s * control > on, s * (control - v) > on];
    return f && r ? '飽和領域' : f ? '活性領域' : r ? '逆活性領域' : '遮断';
  }
  const ds = Math.abs(v);
  const gs = s * (s * v >= 0 ? control : control - v);
  return gs <= d.threshold ? '遮断' : ds < gs - d.threshold ? '線形領域' : '飽和領域';
}
