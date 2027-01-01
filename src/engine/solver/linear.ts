/**
 * 密行列の線形方程式ソルバー。
 * 行と列の平衡化 + 部分ピボット選択付きLU分解 + 反復改良1回。
 * 教育用回路の規模(数百未知数まで)を対象とし、疎行列化は行わない。
 */

export type LinearSolveResult =
  | { ok: true; x: Float64Array; conditionEstimate: number }
  | { ok: false; reason: 'singular' | 'invalid' };

/** この未知数数までは逆行列から条件数を直接求め、超える場合は試験ベクトルで下限を推定する。 */
const EXACT_CONDITION_LIMIT = 120;

export function solveLinear(matrix: ReadonlyArray<Float64Array>, rhs: Float64Array, { condition = true }: { condition?: boolean } = {}): LinearSolveResult {
  const n = rhs.length;
  if (n === 0) return { ok: true, x: new Float64Array(0), conditionEstimate: 1 };

  const rowScale = new Float64Array(n);
  const colScale = new Float64Array(n);
  const scaled = matrix.map((row) => Float64Array.from(row));

  for (let i = 0; i < n; i++) {
    let max = 0;
    for (const value of scaled[i]!) {
      if (!Number.isFinite(value)) return { ok: false, reason: 'invalid' };
      max = Math.max(max, Math.abs(value));
    }
    if (!Number.isFinite(rhs[i]!)) return { ok: false, reason: 'invalid' };
    if (max === 0) return { ok: false, reason: 'singular' };
    rowScale[i] = 1 / max;
    for (let j = 0; j < n; j++) scaled[i]![j]! *= rowScale[i]!;
  }
  for (let j = 0; j < n; j++) {
    let max = 0;
    for (let i = 0; i < n; i++) max = Math.max(max, Math.abs(scaled[i]![j]!));
    if (max === 0) return { ok: false, reason: 'singular' };
    colScale[j] = 1 / max;
    for (let i = 0; i < n; i++) scaled[i]![j]! *= colScale[j]!;
  }

  const lu = scaled.map((row) => Float64Array.from(row));
  const perm = Array.from({ length: n }, (_, i) => i);
  // 平衡化後の要素は1以下なので、丸め誤差の大きさと直接比較できる。
  const pivotLimit = Number.EPSILON * n;

  for (let k = 0; k < n; k++) {
    let pivotRow = k;
    for (let i = k + 1; i < n; i++) {
      if (Math.abs(lu[i]![k]!) > Math.abs(lu[pivotRow]![k]!)) pivotRow = i;
    }
    if (Math.abs(lu[pivotRow]![k]!) <= pivotLimit) return { ok: false, reason: 'singular' };
    if (pivotRow !== k) {
      [lu[k], lu[pivotRow]] = [lu[pivotRow]!, lu[k]!];
      [perm[k], perm[pivotRow]] = [perm[pivotRow]!, perm[k]!];
    }
    const pivot = lu[k]!;
    for (let i = k + 1; i < n; i++) {
      const row = lu[i]!;
      if (row[k] === 0) continue;
      const factor = row[k]! / pivot[k]!;
      row[k] = factor;
      for (let j = k + 1; j < n; j++) row[j]! -= factor * pivot[j]!;
    }
  }

  const substitute = (b: Float64Array): Float64Array => {
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sum = b[perm[i]!]!;
      for (let j = 0; j < i; j++) sum -= lu[i]![j]! * y[j]!;
      y[i] = sum;
    }
    for (let i = n - 1; i >= 0; i--) {
      let sum = y[i]!;
      for (let j = i + 1; j < n; j++) sum -= lu[i]![j]! * y[j]!;
      y[i] = sum / lu[i]![i]!;
    }
    return y;
  };

  const b = rhs.map((value, i) => value * rowScale[i]!);
  const y = substitute(b);
  const residual = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sum = b[i]!;
    for (let j = 0; j < n; j++) sum -= scaled[i]![j]! * y[j]!;
    residual[i] = sum;
  }
  const correction = substitute(residual);
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = (y[i]! + correction[i]!) * colScale[i]!;
    if (!Number.isFinite(x[i]!)) return { ok: false, reason: 'singular' };
  }

  return { ok: true, x, conditionEstimate: condition ? estimateCondition(scaled, substitute) : 1 };
}

/** 1ノルムの条件数。 */
function estimateCondition(a: Float64Array[], solve: (b: Float64Array) => Float64Array): number {
  const n = a.length;
  let normA = 0;
  for (let j = 0; j < n; j++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Math.abs(a[i]![j]!);
    normA = Math.max(normA, sum);
  }
  const norm1 = (v: Float64Array) => v.reduce((s, x) => s + Math.abs(x), 0);
  let normInverse = 0;
  const probes = n <= EXACT_CONDITION_LIMIT ? n : 8;
  for (let p = 0; p < probes; p++) {
    const e = new Float64Array(n);
    e[probes === n ? p : Math.floor((p * n) / probes)] = 1;
    normInverse = Math.max(normInverse, norm1(solve(e)));
  }
  return normA * normInverse;
}
