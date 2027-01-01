import { compileCircuit, steadyState, type StaticElement, type StaticNetlist } from '../circuit/netlist';
import type { CircuitDocument } from '../circuit/types';
import { solveWithLeds } from '../dc/solveWithLeds';
import { evaluateDevice, type Device } from './devices';

export interface CurvePoint {
  x: number;
  y: number;
}
export interface Characteristic {
  device: Device;
  /** 端子間の電圧と電流の関係。トランジスタでは、制御側の条件を変えた最大3本。currentは今の条件の曲線。 */
  curves: Array<{ control: number | null; current: boolean; points: CurvePoint[] }>;
  /** 直流の負荷線。素子以外の回路が許す、電圧と電流の組。 */
  load: CurvePoint[];
}

const SAMPLES = 120;
const LOAD_SAMPLES = 24;

/** 増えるだけの関数fが0になる点を、二分法で求める。 */
function rootOf(f: (x: number) => number, lo: number, hi: number): number {
  for (let k = 0; k < 100; k++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/** ベース電流ibが決まっているときの、コレクタ電流。電圧と電流は、素子の種類の向き(PNPなら負)で表す。 */
function collectorCurrent(d: Extract<Device, { kind: 'bjt' }>, vce: number, ib: number): number {
  const vbe = rootOf((v) => d.sign * (evaluateDevice(d, [vce, d.sign * v, 0]).i[1]! - ib), -1, 2);
  return evaluateDevice(d, [vce, d.sign * vbe, 0]).i[0]!;
}

/**
 * 素子の特性曲線と直流の負荷線を求める。指数関数モデルとMOSFETだけが対象で、それ以外はnullを返す。
 * 負荷線は、素子を電流源に置き換えて電流を変えたときの端子電圧である。
 * トランジスタでは、ベース電流を今の値に保つ。
 */
export function characteristicOf(doc: CircuitDocument, id: string, point: { v: number; i: number; control?: { v: number; i: number } } | null): Characteristic | null {
  const compiled = compileCircuit(doc);
  if (!compiled.netlist) return null;
  const netlist = steadyState(compiled.netlist);
  const element = netlist.elements.find((e) => e.id === id);
  if (element?.type !== 'N') return null;
  const d = element.device;
  const load = loadLine(netlist, element, point?.control?.i ?? 0);
  const reachV = Math.max(...load.map((p) => Math.abs(p.x)), Math.abs(point?.v ?? 0));
  const reachI = Math.max(...load.map((p) => Math.abs(p.y)), Math.abs(point?.i ?? 0));

  if (d.kind === 'diode') {
    const top = Math.max(reachI, 1e-3) * 1.2;
    const current = (v: number) => evaluateDevice(d, [v, 0]).i[0]!;
    const hi = rootOf((v) => current(v) - top, 0, 10);
    const negative = Math.min(0, point?.v ?? 0, ...load.map((p) => p.x));
    const lo = rootOf((v) => current(v) + top, Math.min(-1, negative * 1.1), 0);
    return { device: d, load, curves: [{ control: null, current: true, points: Array.from({ length: SAMPLES + 1 }, (_, k) => lo + ((hi - lo) * k) / SAMPLES).map((x) => ({ x, y: current(x) })) }] };
  }

  const end = d.sign * Math.max(reachV * 1.1, 2);
  const grid = Array.from({ length: SAMPLES + 1 }, (_, k) => end * (k / SAMPLES) ** 2);
  const own = d.kind === 'bjt' ? d.sign * (point?.control?.i ?? 0) : d.sign * (point?.control?.v ?? 0);
  // 今の条件を中央に置き、前後の条件と比べる。遮断しているときは、標準の条件だけを示す。
  const family = d.kind === 'bjt'
    ? own > 1e-9 ? [own / 2, own, own * 1.5] : [1e-5, 2e-5, 3e-5]
    : own > d.threshold ? [own - (own - d.threshold) / 3, own, own + (own - d.threshold) / 3] : [d.threshold + 0.5, d.threshold + 1, d.threshold + 1.5];
  return {
    device: d, load,
    curves: family.map((c) => ({
      control: d.sign * c, current: c === own,
      points: grid.map((x) => ({ x, y: d.kind === 'bjt' ? collectorCurrent(d, x, d.sign * c) : evaluateDevice(d, [x, d.sign * c, 0]).i[0]! })),
    })),
  };
}

function loadLine(netlist: StaticNetlist, element: Extract<StaticElement, { type: 'N' }>, controlCurrent: number): CurvePoint[] {
  const { id, n1, n2, control } = element;
  const solve = (own: StaticElement) => {
    const extra: StaticElement[] = control === null ? [] : [{ id: `${id}:control`, type: 'I', n1: control, n2, current: controlCurrent }];
    const solution = solveWithLeds({ ...netlist, elements: [...netlist.elements.flatMap((e) => (e.id === id ? [own] : [e])), ...extra] });
    return solution.status === 'ok' ? solution.elements[id]! : null;
  };
  // 短絡したときの電流と、外したときの電圧の間を調べる。
  const shorted = solve({ id, type: 'V', n1, n2, emf: 0, rs: 0 })?.i;
  if (shorted === null || shorted === undefined) return [];
  const points: CurvePoint[] = [];
  for (let k = 0; k <= LOAD_SAMPLES; k++) {
    const current = (shorted * k) / LOAD_SAMPLES;
    const v = solve({ id, type: 'I', n1, n2, current })?.v;
    if (v === null || v === undefined || !Number.isFinite(v)) return [];
    points.push({ x: v, y: current });
  }
  return points.every((p) => Math.abs(p.x) < 1e-9 && Math.abs(p.y) < 1e-12) ? [] : points;
}
