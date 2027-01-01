import { COMPONENT_LIBRARY, numParam, validateParam } from './library';
import { REFERENCE_TEMPERATURE, saturationCurrent, thermalVoltage, type Device } from '../nonlinear/devices';
import { UnionFind } from './unionFind';
import { terminalKey, type CircuitComponent, type CircuitDocument, type Diagnostic } from './types';

/** 正弦波 amplitude * sin(2π * frequency * t + phase)。phaseはラジアン。 */
export interface SineWave {
  amplitude: number;
  frequency: number;
  phase: number;
}

export const waveAt = (w: SineWave, t: number): number => w.amplitude * Math.sin(2 * Math.PI * w.frequency * t + w.phase);

/**
 * 解析用の素子。n1が第1端子、n2が第2端子。
 * - G: コンダクタンスとしてスタンプする抵抗
 * - V: 電流未知数を持つ枝。v1 - v2 = emf + rs * i。waveがあれば交流電源で、emfは時刻とともに変わる
 * - I: 独立電流源。第1端子へ流れ込む電流がcurrent
 * - D: 定電圧降下モデルのLED。導通時は v1 - v2 = vf + rd * i (i >= 0)、非導通時は i = 0 (v1 - v2 <= vf)
 * - C: コンデンサ。電流は C dv/dt。voltageは時刻0の電圧
 * - L: コイル。電圧は L di/dt + rs * i。currentは時刻0の電流
 * - N: 非線形素子。3端子ではn1がコレクタかドレイン、controlがベースかゲート、n2がエミッタかソース。smallがあれば、動作点の近くで線形にした小信号の素子
 * - A: オペアンプ。n1が出力、n2が基準。出力は clip(base + clip(gain * (v+ - v- + offset), ±swing), low, high)。idealなら v+ = v-
 * - OPEN: 電流が流れない枝(開いたスイッチ、理想電圧計など)
 */
export type NetElement =
  | { id: string; type: 'G'; n1: number; n2: number; resistance: number }
  | { id: string; type: 'V'; n1: number; n2: number; emf: number; rs: number; wave?: SineWave }
  | { id: string; type: 'I'; n1: number; n2: number; current: number }
  | { id: string; type: 'D'; n1: number; n2: number; vf: number; rd: number }
  | { id: string; type: 'C'; n1: number; n2: number; capacitance: number; voltage: number }
  | { id: string; type: 'L'; n1: number; n2: number; inductance: number; rs: number; current: number }
  | { id: string; type: 'N'; n1: number; n2: number; control: number | null; device: Device; small?: number[][] }
  | Amplifier
  | { id: string; type: 'OPEN'; n1: number; n2: number };

export interface Amplifier {
  id: string;
  type: 'A';
  n1: number;
  n2: number;
  plus: number;
  minus: number;
  ideal: boolean;
  gain: number;
  offset: number;
  low: number;
  high: number;
  /** 利得帯域幅積[Hz]とスルーレート[V/s]。時間変化と交流の計算で使う。 */
  gbw: number;
  slew: number;
  /** 時間変化の計算で、1歩前の出力から決まる値。定常状態では0と無限大になる。 */
  base: number;
  swing: number;
}

/** ある瞬間の、エネルギーを蓄える部品を置き換えた後の素子。 */
export type StaticElement = Exclude<NetElement, { type: 'C' | 'L' }>;
export type StaticNetlist = Omit<Netlist, 'elements'> & { elements: StaticElement[] };

export interface Netlist {
  nodeCount: number;
  /** 基準節点の番号。接地がなければnull。 */
  ground: number | null;
  elements: NetElement[];
  terminalNode: Record<string, number>;
}

export interface CompileResult {
  netlist: Netlist;
  diagnostics: Diagnostic[];
}

/**
 * この値より小さい抵抗は、コンダクタンスではなく電流未知数を持つ枝として扱う。
 * 大きな電位どうしの引き算による桁落ちを避け、微小な電圧降下でも電流を正確に求めるため。
 */
export const BRANCH_RESISTANCE_LIMIT = 1;

function resistive(id: string, n1: number, n2: number, resistance: number): NetElement {
  return resistance < BRANCH_RESISTANCE_LIMIT
    ? { id, type: 'V', n1, n2, emf: 0, rs: resistance }
    : { id, type: 'G', n1, n2, resistance };
}

/** 故障による値のずれを反映した、実際の部品。 */
const actualComponent = (c: CircuitComponent): CircuitComponent =>
  c.fault?.type === 'value' ? { ...c, params: { ...c.params, [c.fault.param]: c.fault.value } } : c;

/** 部品の順方向電圧は、この電流[A]、27 ℃での値とする。 */
export const JUNCTION_TEST_CURRENT = 1e-3;

function diodeDevice(c: CircuitComponent, zener: number | null): Device {
  const [n, temperature] = [numParam(c, 'ideality'), numParam(c, 'temperature')];
  return { kind: 'diode', is: saturationCurrent(numParam(c, 'forwardVoltage'), JUNCTION_TEST_CURRENT, n, temperature), nvt: n * thermalVoltage(temperature), zener };
}

/** トランジスタの部品定数から、計算に使うモデルを作る。 */
export function transistorDevice(c: CircuitComponent): Device {
  if (c.kind === 'npn' || c.kind === 'pnp') {
    const temperature = numParam(c, 'temperature');
    return {
      kind: 'bjt', sign: c.kind === 'npn' ? 1 : -1, is: saturationCurrent(numParam(c, 'baseVoltage'), JUNCTION_TEST_CURRENT, 1, temperature),
      vt: thermalVoltage(temperature), betaF: numParam(c, 'beta'), betaR: 1, early: numParam(c, 'earlyVoltage'),
    };
  }
  return { kind: 'mosfet', sign: c.kind === 'nmos' ? 1 : -1, threshold: numParam(c, 'threshold'), k: numParam(c, 'transconductance'), lambda: numParam(c, 'lambda') };
}

/** ダイオード、トランジスタなどの、電圧に対してなめらかに変わる素子のモデル。該当しない部品と、定電圧降下モデルではnull。 */
export function elementDevice(c: CircuitComponent): Device | null {
  switch (c.kind) {
    case 'led': {
      if (!c.params.exponential) return null;
      const nvt = 2 * thermalVoltage(REFERENCE_TEMPERATURE);
      return { kind: 'diode', is: numParam(c, 'ratedCurrent') / Math.expm1(numParam(c, 'forwardVoltage') / nvt), nvt, zener: null };
    }
    case 'diode': return c.params.exponential ? diodeDevice(c, null) : null;
    case 'zener': return diodeDevice(c, numParam(c, 'zenerVoltage'));
    case 'npn': case 'pnp': case 'nmos': case 'pmos': return transistorDevice(c);
    default: return null;
  }
}

/** 回路図データを、表示位置に依存しない解析用ネットリストへ変換する。 */
export function compileCircuit(doc: CircuitDocument): CompileResult {
  const diagnostics: Diagnostic[] = [];
  const terminals = new UnionFind();
  const labelOf = new Map(doc.components.map((c) => [c.id, c.label]));

  for (const c of doc.components) {
    for (const t of COMPONENT_LIBRARY[c.kind].terminals) terminals.add(terminalKey(c.id, t.id));
  }

  const wiredTerminals = new Set<string>();
  for (const wire of doc.wires) {
    const a = terminalKey(wire.from.component, wire.from.terminal);
    const b = terminalKey(wire.to.component, wire.to.terminal);
    if (!terminals.has(a) || !terminals.has(b)) {
      diagnostics.push({
        code: 'BROKEN_REFERENCE',
        severity: 'error',
        message: '存在しない端子につながる配線があります。',
        advice: 'その配線を削除して、つなぎ直してください。',
        componentIds: [wire.from.component, wire.to.component].filter((id) => labelOf.has(id)),
      });
      continue;
    }
    terminals.union(a, b);
    if (a !== b) {
      wiredTerminals.add(a);
      wiredTerminals.add(b);
    }
  }

  const isWired = (id: string, terminal: string) => wiredTerminals.has(terminalKey(id, terminal));
  const grounds = doc.components.filter((c) => c.kind === 'ground' && c.enabled && isWired(c.id, 'g'));
  for (const g of grounds.slice(1)) {
    terminals.union(terminalKey(grounds[0]!.id, 'g'), terminalKey(g.id, 'g'));
  }

  // 節点番号を割り当てる。接地があれば0番とする。
  const nodeOfRoot = new Map<string, number>();
  const nodeOf = (key: string): number => {
    const root = terminals.find(key);
    let node = nodeOfRoot.get(root);
    if (node === undefined) {
      node = nodeOfRoot.size;
      nodeOfRoot.set(root, node);
    }
    return node;
  };
  const ground = grounds.length > 0 ? nodeOf(terminalKey(grounds[0]!.id, 'g')) : null;
  const terminalNode: Record<string, number> = {};
  for (const c of doc.components) {
    for (const t of COMPONENT_LIBRARY[c.kind].terminals) {
      const key = terminalKey(c.id, t.id);
      terminalNode[key] = nodeOf(key);
    }
  }

  const elements: NetElement[] = [];
  const portNames = new Map<string, string>();

  for (const shown of doc.components) {
    const c = actualComponent(shown);
    if (!c.enabled || c.kind === 'junction' || c.kind === 'ground') continue;
    const spec = COMPONENT_LIBRARY[c.kind];

    const problems = spec.params
      .map((p) => validateParam(p, c.params[p.key]))
      .filter((message): message is string => message !== null);
    if (problems.length > 0) {
      diagnostics.push({
        code: 'INVALID_PARAMETER',
        severity: 'error',
        message: `${c.label}の値が不正です。${problems.join(' ')}`,
        advice: '部品を選択し、設定欄で範囲内の値を入力してください。',
        componentIds: [c.id],
      });
      continue;
    }

    if (c.kind === 'port') {
      const name = String(c.params.name);
      const other = portNames.get(name);
      if (other !== undefined) {
        diagnostics.push({
          code: 'DUPLICATE_PORT',
          severity: 'warning',
          message: `測定点ラベル「${name}」が複数あります。`,
          advice: '同じ名前でも電気的には接続されません。名前を変えて区別してください。',
          componentIds: [other, c.id],
        });
      }
      portNames.set(name, c.id);
      continue;
    }

    const t1 = spec.terminals[0]!;
    const t2 = spec.terminals[spec.terminals.length - 1]!;
    const open = spec.terminals.filter((t) => !isWired(c.id, t.id));
    if (open.length === spec.terminals.length) {
      diagnostics.push({
        code: 'UNWIRED_COMPONENT',
        severity: 'warning',
        message: `${c.label}はどこにも配線されていません。`,
        advice: '計算には含めていません。使う場合は端子を配線してください。',
        componentIds: [c.id],
      });
      continue;
    }
    if (open.length > 0) {
      diagnostics.push({
        code: 'UNCONNECTED_TERMINAL',
        severity: 'warning',
        message: `${c.label}の${open.map((t) => t.label).join('、')}が未接続です。`,
        advice: spec.terminals.length === 2
          ? '片側だけの接続では電流の戻り道がありません。白抜きの端子を配線してください。'
          : 'すべての端子を配線しないと、意図した動作になりません。白抜きの端子を配線してください。',
        componentIds: [c.id],
      });
    }

    const n1 = terminalNode[terminalKey(c.id, t1.id)]!;
    const n2 = terminalNode[terminalKey(c.id, t2.id)]!;
    if (c.fault?.type === 'open') {
      elements.push({ id: c.id, type: 'OPEN', n1, n2 });
      continue;
    }
    switch (c.kind) {
      case 'resistor':
        elements.push(resistive(c.id, n1, n2, numParam(c, 'resistance')));
        break;
      case 'vsource':
        elements.push({
          id: c.id,
          type: 'V',
          n1,
          n2,
          emf: numParam(c, 'voltage'),
          rs: numParam(c, 'internalResistance'),
        });
        break;
      case 'acsource': {
        const wave = { amplitude: numParam(c, 'amplitude'), frequency: numParam(c, 'frequency'), phase: (numParam(c, 'phase') * Math.PI) / 180 };
        elements.push({ id: c.id, type: 'V', n1, n2, emf: waveAt(wave, 0), rs: numParam(c, 'internalResistance'), wave });
        break;
      }
      case 'isource':
        elements.push({ id: c.id, type: 'I', n1, n2, current: -numParam(c, 'current') });
        break;
      case 'switch':
        elements.push(
          c.params.closed ? { id: c.id, type: 'V', n1, n2, emf: 0, rs: 0 } : { id: c.id, type: 'OPEN', n1, n2 },
        );
        break;
      case 'led':
      case 'diode':
      case 'zener': {
        const device = elementDevice(c);
        elements.push(device
          ? { id: c.id, type: 'N', n1, n2, control: null, device }
          : { id: c.id, type: 'D', n1, n2, vf: numParam(c, 'forwardVoltage'), rd: c.kind === 'led' ? numParam(c, 'onResistance') : 0 });
        break;
      }
      case 'npn':
      case 'pnp':
      case 'nmos':
      case 'pmos':
        elements.push({ id: c.id, type: 'N', n1, n2, control: terminalNode[terminalKey(c.id, spec.terminals[1]!.id)]!, device: transistorDevice(c) });
        break;
      case 'opamp':
        elements.push({
          id: c.id, type: 'A', n1, n2: ground ?? n1,
          plus: terminalNode[terminalKey(c.id, 'p')]!, minus: terminalNode[terminalKey(c.id, 'm')]!,
          ideal: c.params.ideal === true, gain: numParam(c, 'gain'), offset: c.params.ideal ? 0 : numParam(c, 'offsetVoltage'),
          low: numParam(c, 'lowLimit'), high: numParam(c, 'highLimit'), gbw: numParam(c, 'bandwidth'), slew: numParam(c, 'slewRate'),
          base: 0, swing: Infinity,
        });
        break;
      case 'capacitor':
        elements.push({ id: c.id, type: 'C', n1, n2, capacitance: numParam(c, 'capacitance'), voltage: numParam(c, 'initialVoltage') });
        break;
      case 'inductor':
        elements.push({
          id: c.id, type: 'L', n1, n2,
          inductance: numParam(c, 'inductance'), rs: numParam(c, 'windingResistance'), current: numParam(c, 'initialCurrent'),
        });
        break;
      case 'ammeter':
        elements.push({ id: c.id, type: 'V', n1, n2, emf: 0, rs: c.params.ideal ? 0 : numParam(c, 'internalResistance') });
        break;
      case 'voltmeter':
        elements.push(
          c.params.ideal ? { id: c.id, type: 'OPEN', n1, n2 } : resistive(c.id, n1, n2, numParam(c, 'internalResistance')),
        );
        break;
      case 'ohmmeter':
        elements.push({ id: c.id, type: 'OPEN', n1, n2 });
        break;
    }
  }

  return { netlist: { nodeCount: nodeOfRoot.size, ground, elements, terminalNode }, diagnostics };
}

/** 直流の定常状態。コンデンサは電流が流れない枝、コイルは巻線抵抗だけの枝、交流電源は平均値の0 Vになる。 */
export const steadyState = (netlist: Netlist): StaticNetlist => ({
  ...netlist,
  elements: netlist.elements.map((e): StaticElement => {
    if (e.type === 'C') return { id: e.id, type: 'OPEN', n1: e.n1, n2: e.n2 };
    if (e.type === 'L') return { id: e.id, type: 'V', n1: e.n1, n2: e.n2, emf: 0, rs: e.rs };
    if (e.type === 'V' && e.wave) return { id: e.id, type: 'V', n1: e.n1, n2: e.n2, emf: 0, rs: e.rs };
    return e;
  }),
});
