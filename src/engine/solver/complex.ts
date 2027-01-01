import { solveLinear, type LinearSolveResult } from './linear';

/** 複素数。フェーザ、インピーダンス、複素電力に使う。 */
export interface Complex {
  re: number;
  im: number;
}

export const complex = (re: number, im = 0): Complex => ({ re, im });
export const polar = (magnitude: number, angle: number): Complex => ({ re: magnitude * Math.cos(angle), im: magnitude * Math.sin(angle) });
export const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
export const subtract = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
export const multiply = (a: Complex, b: Complex): Complex => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
export const conjugate = (a: Complex): Complex => ({ re: a.re, im: -a.im });
export const scale = (a: Complex, k: number): Complex => ({ re: a.re * k, im: a.im * k });
export const magnitude = (a: Complex): number => Math.hypot(a.re, a.im);
/** 偏角[rad]。-πより大きくπ以下。 */
export const angle = (a: Complex): number => Math.atan2(a.im, a.re);

export type ComplexSolveResult = { ok: true; x: Complex[]; conditionEstimate: number } | Extract<LinearSolveResult, { ok: false }>;

/**
 * 複素数の連立方程式を、実部と虚部に分けた2倍の大きさの実数の連立方程式として解く。
 * ピボット選択、反復改良、条件数の推定を、直流と同じ処理に任せられる。
 */
export function solveComplex(matrix: Complex[][], rhs: Complex[]): ComplexSolveResult {
  const n = rhs.length;
  const real = Array.from({ length: 2 * n }, () => new Float64Array(2 * n));
  const b = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) {
    b[i] = rhs[i]!.re;
    b[n + i] = rhs[i]!.im;
    for (let j = 0; j < n; j++) {
      const { re, im } = matrix[i]![j]!;
      real[i]![j] = re;
      real[i]![n + j] = -im;
      real[n + i]![j] = im;
      real[n + i]![n + j] = re;
    }
  }
  const solved = solveLinear(real, b);
  if (!solved.ok) return solved;
  return { ok: true, x: Array.from({ length: n }, (_, i) => complex(solved.x[i]!, solved.x[n + i]!)), conditionEstimate: solved.conditionEstimate };
}
