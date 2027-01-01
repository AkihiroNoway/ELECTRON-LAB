import type { Netlist } from '../circuit/netlist';
import { ampAfter, solveNetlist, type NetElement, type NetSolution } from '../dc/solveNetlist';
import { add, complex, conjugate, magnitude, multiply, scale, subtract, type Complex } from '../solver/complex';
import { evaluateDevice } from './devices';

/** 理想オペアンプの安定性を調べるときに、実物の代わりに仮定する利得と利得帯域幅積[Hz]。 */
const ASSUMED = { gain: 1e6, gbw: 1e6 };
/** 調べる時間の幅[s]。速い変化と遅い変化の両方を、倍精度で見分けられる中間の値。 */
const PROBE = 1e-4;
const FAST_PROBE = 1e-9;

/**
 * 動作点がわずかにずれたとき、ずれが時間とともに大きくなるかを調べる。
 * 動作点の近くで線形にした回路を後退オイラー法で1歩進める行列の固有値μを求める。
 * 固有モードの増大率λとは μ = 1/(1 - hλ) の関係があり、Re λ > 0 なら不安定である。
 * fastOnlyでは、コンデンサの電圧とコイルの電流を固定し、オペアンプだけの速い変化を調べる。
 */
export function isUnstable(netlist: Netlist, point: NetSolution, { fastOnly = false }: { fastOnly?: boolean } = {}): boolean {
  const h = fastOnly ? FAST_PROBE : PROBE;
  const states: string[] = [];
  const make = (excited: string | null): NetElement[] => netlist.elements.flatMap((e): NetElement[] => {
    const { id, n1, n2 } = e;
    const own = excited === id ? 1 : 0;
    switch (e.type) {
      case 'V': return [{ id, type: 'V', n1, n2, emf: 0, rs: e.rs }];
      case 'I': return [{ id, type: 'OPEN', n1, n2 }];
      case 'D': return [point.conducting?.has(id) ? { id, type: 'V', n1, n2, emf: 0, rs: e.rd } : { id, type: 'OPEN', n1, n2 }];
      case 'C': return [{ id, type: 'V', n1, n2, emf: own, rs: h / e.capacitance }];
      case 'L': return [{ id, type: 'V', n1, n2, emf: (-e.inductance / h) * own, rs: e.inductance / h + e.rs }];
      case 'N': {
        const nodes = e.control === null ? [n1, n2] : [n1, e.control, n2];
        return [{ ...e, small: evaluateDevice(e.device, nodes.map((n) => point.localVoltages[n]!)).g }];
      }
      case 'A': {
        const output = point.localVoltages[n1]! - point.localVoltages[n2]!;
        // 出力が上限か下限に達していれば、わずかなずれには反応しない。
        if (!e.ideal && (output >= e.high || output <= e.low)) return [{ id, type: 'V', n1, n2, emf: 0, rs: 0 }];
        const free = { ...e, ...(e.ideal ? ASSUMED : {}), ideal: false, offset: 0, slew: Infinity, low: -Infinity, high: Infinity };
        return [ampAfter(free, own, h)];
      }
      default: return [e];
    }
  });
  const still = make(null);
  for (const e of netlist.elements) {
    if (e.type === 'A' ? still.some((x) => x.id === e.id && x.type === 'A') : !fastOnly && (e.type === 'C' || e.type === 'L')) states.push(e.id);
  }
  if (states.length === 0) return false;
  const typeOf = new Map(netlist.elements.map((e) => [e.id, e.type]));
  const columns: number[][] = [];
  for (const id of states) {
    const solved = solveNetlist({ ...netlist, elements: make(id) });
    if (solved.status === 'error') return false;
    columns.push(states.map((s) => solved.elements[s]![typeOf.get(s) === 'L' ? 'i' : 'v']!));
  }
  const map = states.map((_, r) => columns.map((c) => c[r]!));
  return eigenvalues(map).some((mu) => {
    const size = magnitude(mu);
    return size > 1e-10 && mu.re / (size * size) < 1 - 1e-7;
  });
}

/** 実行列の固有値。複素数のQR法(ウィルキンソンのシフト)で求める。小さな行列だけを対象とする。 */
export function eigenvalues(matrix: number[][]): Complex[] {
  const a = matrix.map((row) => row.map((x) => complex(x)));
  const found: Complex[] = [];
  let n = a.length;
  let rounds = 0;
  while (n > 0) {
    if (n === 1) {
      found.push(a[0]![0]!);
      break;
    }
    const size = a.slice(0, n).reduce((max, row) => Math.max(max, ...row.slice(0, n).map(magnitude)), 0);
    const last = a[n - 1]!.slice(0, n - 1).reduce((sum, x) => sum + magnitude(x), 0);
    if (last <= 1e-15 * size || rounds > 300) {
      found.push(a[n - 1]![n - 1]!);
      n--;
      rounds = 0;
      continue;
    }
    rounds++;
    // 右下の2×2行列の固有値のうち、角の要素に近い方を引いてから分解する。
    const [p, q, r, s] = [a[n - 2]![n - 2]!, a[n - 2]![n - 1]!, a[n - 1]![n - 2]!, a[n - 1]![n - 1]!];
    const half = scale(subtract(p, s), 0.5);
    const inside = add(multiply(half, half), multiply(q, r));
    const length = magnitude(inside);
    const root = complex(Math.sqrt((length + inside.re) / 2), Math.sign(inside.im || 1) * Math.sqrt(Math.max(0, (length - inside.re) / 2)));
    const middle = add(s, half);
    const pair = [add(middle, root), subtract(middle, root)];
    const near = magnitude(subtract(pair[0]!, s)) < magnitude(subtract(pair[1]!, s)) ? pair[0]! : pair[1]!;
    const shift = rounds % 11 === 10 ? add(near, complex(size * 0.3, size * 0.2)) : near;
    for (let k = 0; k < n; k++) a[k]![k] = subtract(a[k]![k]!, shift);
    // グラム・シュミットの直交化で A = QR とし、RQを作る。
    const qs: Complex[][] = [];
    const rr = Array.from({ length: n }, () => Array.from({ length: n }, () => complex(0)));
    for (let j = 0; j < n; j++) {
      let v = Array.from({ length: n }, (_, k) => a[k]![j]!);
      for (let pass = 0; pass < 2; pass++) {
        for (let m = 0; m < j; m++) {
          const c = qs[m]!.reduce((sum, x, k) => add(sum, multiply(conjugate(x), v[k]!)), complex(0));
          rr[m]![j] = add(rr[m]![j]!, c);
          v = v.map((x, k) => subtract(x, multiply(c, qs[m]![k]!)));
        }
      }
      const norm = Math.sqrt(v.reduce((sum, x) => sum + x.re * x.re + x.im * x.im, 0));
      rr[j]![j] = complex(norm);
      qs.push(norm > 1e-300 ? v.map((x) => scale(x, 1 / norm)) : v.map(() => complex(0)));
    }
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        let sum = complex(0);
        for (let m = 0; m < n; m++) sum = add(sum, multiply(rr[i]![m]!, qs[j]![m]!));
        a[i]![j] = sum;
      }
    }
    for (let k = 0; k < n; k++) a[k]![k] = add(a[k]![k]!, shift);
  }
  return found;
}
