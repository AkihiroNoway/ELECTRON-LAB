import type { Netlist } from '../circuit/netlist';
import { hasAcSource, isDynamic, type CircuitDocument, type Diagnostic, type ElementState, type SimulationResult, type SolutionQuality } from '../circuit/types';
import { operatingPoint } from '../dc/operatingPoint';
import { describeState, prepare, simulateDc } from '../dc/simulate';
import {
  checkCurrentSources, checkVoltageLoops, findIslands, REJECT_RELATIVE_ERROR, REJECT_RESIDUAL, type NetElement, type NetSolution,
} from '../dc/solveNetlist';
import { add, angle, complex, conjugate, magnitude, multiply, polar, scale, solveComplex, subtract, type Complex } from '../solver/complex';
import { evaluateDevice, regionOf } from '../nonlinear/devices';
import { circuitAt, type TransientResult, type TransientSample } from '../transient/simulateTransient';

/** 部品の電圧と電流のフェーザ。大きさは最大値で、符号は受動符号規約に従う。 */
export interface ElementPhasor {
  v: Complex | null;
  i: Complex;
  /** 3端子の部品とオペアンプの、制御側の組(ElementStateのcontrolと同じ)。 */
  control?: { v: Complex; i: Complex };
}

/** 1つの周波数の成分。フェーザXは、時間関数 Im(X e^{jωt}) を表す。 */
export interface Tone {
  frequency: number;
  nodes: Array<Complex | null>;
  elements: Record<string, ElementPhasor>;
}

export interface AcResult {
  status: 'ok' | 'error';
  diagnostics: Diagnostic[];
  terminalNode: Record<string, number>;
  /** 周波数の低い順。 */
  tones: Tone[];
  /** 直流成分。直流電源がなければ、すべて0とする。 */
  dc: { nodes: Array<number | null>; elements: Record<string, { v: number | null; i: number; control?: { v: number; i: number } }> };
  /** 位相の基準にする交流電源の部品ID。 */
  reference: string | null;
  quality: SolutionQuality | null;
}

type Element = Netlist['elements'][number];

/**
 * 正弦波を加えて十分に時間がたった後の状態を、フェーザで求める。ReactやDOMには依存しない。
 * 周波数の異なる電源と直流電源がある場合は、成分ごとに解いて重ね合わせる。
 */
export function simulateAc(doc: CircuitDocument): AcResult {
  const { netlist, diagnostics } = prepare(doc);
  const reference = netlist.elements.find((e) => e.type === 'V' && e.wave)?.id ?? null;
  const fail = (extra: Diagnostic[] = []): AcResult => ({
    status: 'error',
    diagnostics: [...diagnostics, ...extra],
    terminalNode: netlist.terminalNode,
    tones: [],
    dc: { nodes: [], elements: {} },
    reference,
    quality: null,
  });
  if (diagnostics.some((d) => d.severity === 'error')) return fail();

  const leds = netlist.elements.filter((e) => e.type === 'D');
  if (leds.length > 0) {
    return fail([{
      code: 'AC_NONLINEAR',
      severity: 'error',
      message: '定電圧降下モデルのLEDかダイオードがある回路では、交流の定常状態を計算できません。',
      advice: '電流と電圧が比例しないため、正弦波の大きさと位相だけでは表せません。「定常状態」を外すと、波形を計算できます。指数関数モデルに切り替えると、小さな信号に対する近似を計算できます。',
      componentIds: leds.map((e) => e.id),
    }]);
  }

  const quality: SolutionQuality = { maxRelativeKclResidual: 0, relativePowerResidual: 0, conditionEstimate: 1 };
  const worsen = (q: SolutionQuality) => {
    for (const key of Object.keys(quality) as Array<keyof SolutionQuality>) quality[key] = Math.max(quality[key], q[key]);
  };

  // 直流成分。直流電源がなければ、回路の損失で直流分が消えた後とみなして0とする。
  const dc: AcResult['dc'] = {
    nodes: Array.from({ length: netlist.nodeCount }, () => 0),
    elements: Object.fromEntries(netlist.elements.map((e) => [e.id, { v: 0, i: 0 }])),
  };
  const active = netlist.elements.some((e) => e.type === 'N' || e.type === 'A');
  let point: NetSolution | null = null;
  const biased = active || netlist.elements.some((e) => (e.type === 'V' && !e.wave && e.emf !== 0) || (e.type === 'I' && e.current !== 0));
  if (biased) {
    const solved = operatingPoint(netlist);
    if (solved.status === 'error') return fail(solved.diagnostics);
    point = solved;
    diagnostics.push(...solved.diagnostics);
    dc.nodes = solved.nodeVoltages;
    dc.elements = Object.fromEntries(Object.entries(solved.elements).map(([id, s]) => [id, { v: s.v, i: s.i ?? 0, ...(s.control ? { control: { v: s.control.v ?? 0, i: s.control.i } } : {}) }]));
    worsen(solved.quality!);
  }

  const frequencies = [...new Set(netlist.elements.flatMap((e) => (e.type === 'V' && e.wave ? [e.wave.frequency] : [])))].sort((a, b) => a - b);
  const tones: Tone[] = [];
  let islandOf: number[] = [];
  for (const frequency of frequencies) {
    const solved = solveTone(netlist, frequency, point);
    if ('error' in solved) return fail(solved.error);
    tones.push(solved.tone);
    islandOf = solved.islandOf;
    worsen(solved.quality);
  }

  const result: AcResult = { status: 'ok', diagnostics, terminalNode: netlist.terminalNode, tones, dc, reference, quality };
  const state: NetSolution = { status: 'ok', diagnostics: [], nodeVoltages: [], elements: effectiveValues(result), islandOf, localVoltages: [], quality };
  diagnostics.push(...describeState(doc, netlist, state), ...checkAmplitude(netlist, result));
  if (diagnostics.some((d) => d.severity === 'error')) return { ...fail(), diagnostics };
  return result;
}

const ZERO = complex(0);

/** 信号の振幅が、特性を直線とみなせる範囲の目安に対してこの比を超えたら警告する。波形のひずみが約1割になる。 */
const LINEAR_RATIO = 0.4;

/** 小信号の近似が成り立つ大きさの信号かを調べる。 */
function checkAmplitude(netlist: Netlist, ac: AcResult): Diagnostic[] {
  const peak = (id: string, pick: (x: ElementPhasor) => Complex | null) => ac.tones.reduce((sum, t) => sum + magnitude(pick(t.elements[id]!) ?? ZERO), 0);
  const large: string[] = [];
  const saturated: string[] = [];
  for (const e of netlist.elements) {
    const dc = ac.dc.elements[e.id];
    if (!dc) continue;
    const main = peak(e.id, (x) => x.v);
    if (e.type === 'A') {
      const edge = 1e-9 * (e.high - e.low);
      if (e.ideal) continue;
      // 飽和したままの出力は、入力の差が十分に小さくなると動き出す。その大きさの信号では、飽和した状態を保てない。
      const input = peak(e.id, (x) => x.control?.v ?? null);
      const [top, bottom] = [dc.v! >= e.high - edge, dc.v! <= e.low + edge];
      const leaves = (top && dc.control!.v - input < e.high / e.gain - e.offset) || (bottom && dc.control!.v + input > e.low / e.gain - e.offset);
      if ((main > 0 && (dc.v! + main > e.high + edge || dc.v! - main < e.low - edge)) || leaves) saturated.push(e.id);
    } else if (e.type === 'N') {
      const d = e.device;
      if (d.kind === 'diode') {
        // 逆方向で電流が流れていないダイオードは、順方向に入らない限り直線とみなせる。
        const reach = d.nvt * Math.log1p(1e-7 / d.is);
        if (main > LINEAR_RATIO * d.nvt && dc.v! + main > reach) large.push(e.id);
        continue;
      }
      const control = peak(e.id, (x) => x.control!.v);
      const region = regionOf(d, dc.v!, dc.control!.v);
      if (region === '遮断') continue;
      const scaleOf = d.kind === 'bjt' ? d.vt : Math.abs(dc.control!.v) - d.threshold;
      if (control > LINEAR_RATIO * scaleOf || regionOf(d, dc.v! - Math.sign(dc.v!) * main, dc.control!.v + d.sign * control) !== region) large.push(e.id);
    }
  }
  return [
    ...(saturated.length > 0 ? [{
      code: 'AMP_SATURATED' as const, severity: 'error' as const, message: 'オペアンプの出力が、出せる電圧の範囲を超えます。',
      advice: '波形の上か下が切り取られるため、正弦波の大きさと位相では表せません。入力か増幅率を小さくするか、「定常状態」を外して波形を調べてください。', componentIds: saturated,
    }] : []),
    ...(large.length > 0 ? [{
      code: 'AC_LARGE_SIGNAL' as const, severity: 'warning' as const, message: '信号が大きく、小信号の近似が成り立ちません。',
      advice: '表示は、特性を動作点の接線で置き換えた近似値です。実際の波形はひずみます。信号を小さくするか、「定常状態」を外して波形を調べてください。', componentIds: large,
    }] : []),
  ];
}

/** 1つの周波数について、コンデンサとコイルをインピーダンスに置き換え、節点解析で解く。 */
function solveTone(netlist: Netlist, frequency: number, point: NetSolution | null): { error: Diagnostic[] } | { tone: Tone; islandOf: number[]; quality: SolutionQuality } {
  const { nodeCount, ground } = netlist;
  const omega = 2 * Math.PI * frequency;
  const emfOf = (e: Extract<Element, { type: 'V' }>): Complex => (e.wave?.frequency === frequency ? polar(e.wave.amplitude, e.wave.phase) : ZERO);

  // 接続の検査は、電流が通るかどうかだけを問うので、直流と同じ処理を使う。
  const shape = (part: 're' | 'im'): NetElement[] => netlist.elements.flatMap((e): NetElement[] => {
    switch (e.type) {
      case 'C': return [{ id: e.id, type: 'G', n1: e.n1, n2: e.n2, resistance: 1 }];
      case 'L': return [{ id: e.id, type: 'G', n1: e.n1, n2: e.n2, resistance: 1 }];
      case 'V': return [{ id: e.id, type: 'V', n1: e.n1, n2: e.n2, emf: emfOf(e)[part], rs: e.rs }];
      // 直流電流源は、交流に対して開放と同じになる。
      case 'I': return [{ id: e.id, type: 'OPEN', n1: e.n1, n2: e.n2 }];
      case 'D': return [];
      default: return [e];
    }
  });
  const elements = shape('re');
  const [byReal, byImaginary] = [checkVoltageLoops(nodeCount, elements), checkVoltageLoops(nodeCount, shape('im'))];
  const structural = [
    ...byReal.map((d, k) => (d.code === 'INDETERMINATE_LOOP' ? (byImaginary[k] ?? d) : d)),
    ...checkCurrentSources(elements, []),
  ];
  if (structural.length > 0) return { error: structural };

  const islandOf = findIslands(nodeCount, elements);
  const groundIsland = ground === null ? null : islandOf[ground]!;
  const local: Complex[] = Array.from({ length: nodeCount }, () => ZERO);
  const nodes: Array<Complex | null> = Array.from({ length: nodeCount }, () => null);
  const currents = new Map<string, Complex>();
  let conditionEstimate = 1;
  const undetermined = (ids: string[]): { error: Diagnostic[] } => ({
    error: [{
      code: 'AC_RESONANCE',
      severity: 'error',
      message: `${Number(frequency.toPrecision(4))} Hzでは、電圧と電流を1つに決められません。`,
      advice: '損失のないコイルとコンデンサが共振すると、理論上は値が無限大になります。抵抗を入れるか、コイルの巻線抵抗を設定するか、周波数を少し変えてください。',
      componentIds: ids,
    }],
  });

  type Branch = { id: string; n1: number; n2: number; emf: Complex; z: Complex };
  const branchOf = (e: Element): Branch | null =>
    e.type === 'V' ? { ...e, emf: emfOf(e), z: complex(e.rs) }
      : e.type === 'L' ? { ...e, emf: ZERO, z: complex(e.rs, omega * e.inductance) } : null;
  const admittanceOf = (e: Element): Complex | null =>
    e.type === 'G' ? complex(1 / e.resistance) : e.type === 'C' ? complex(0, omega * e.capacitance) : null;

  const nodesOf = (e: Extract<Element, { type: 'N' }>): number[] => (e.control === null ? [e.n1, e.n2] : [e.n1, e.control, e.n2]);
  /** 動作点での微分。わずかな変化に対しては、素子を線形とみなせる。 */
  const slopes = new Map(netlist.elements.flatMap((e) => (e.type === 'N' ? [[e.id, evaluateDevice(e.device, nodesOf(e).map((n) => point!.localVoltages[n]!)).g] as const] : [])));
  /** 1/利得。出力が上限か下限に達していれば、信号に反応しないのでnullとする。 */
  const inverseGain = (e: Extract<Element, { type: 'A' }>): Complex | null => {
    if (e.ideal) return ZERO;
    const output = point!.localVoltages[e.n1]! - point!.localVoltages[e.n2]!;
    return output >= e.high || output <= e.low ? null : complex(1 / e.gain, frequency / e.gbw);
  };

  for (const island of new Set(islandOf)) {
    const members = islandOf.flatMap((value, node) => (value === island ? [node] : []));
    const inside = netlist.elements.filter((e) => islandOf[e.n1] === island && islandOf[e.n2] === island);
    const branches = inside.map(branchOf).filter((b) => b !== null);
    const reference = island === groundIsland ? ground! : members[0]!;
    const index = new Map<number, number>();
    for (const node of members) if (node !== reference) index.set(node, index.size);
    const amps = inside.filter((e): e is Extract<Element, { type: 'A' }> => e.type === 'A');
    const size = index.size + branches.length + amps.length;
    const matrix = Array.from({ length: size }, () => Array.from({ length: size }, () => ZERO));
    const rhs: Complex[] = Array.from({ length: size }, () => ZERO);
    const stamp = (row: number | undefined, col: number | undefined, value: Complex) => {
      if (row !== undefined && col !== undefined) matrix[row]![col] = add(matrix[row]![col]!, value);
    };
    for (const e of inside) {
      if (e.type === 'N') {
        const own = nodesOf(e).map((n) => index.get(n));
        slopes.get(e.id)!.forEach((row, r) => row.forEach((g, c) => stamp(own[r], own[c], complex(g))));
      }
      const y = admittanceOf(e);
      if (!y) continue;
      const [a, b] = [index.get(e.n1), index.get(e.n2)];
      stamp(a, a, y);
      stamp(b, b, y);
      stamp(a, b, scale(y, -1));
      stamp(b, a, scale(y, -1));
    }
    branches.forEach((e, k) => {
      const row = index.size + k;
      const [a, b] = [index.get(e.n1), index.get(e.n2)];
      stamp(a, row, complex(1));
      stamp(b, row, complex(-1));
      stamp(row, a, complex(1));
      stamp(row, b, complex(-1));
      stamp(row, row, scale(e.z, -1));
      rhs[row] = e.emf;
    });
    amps.forEach((e, k) => {
      const row = index.size + branches.length + k;
      const [out, base] = [index.get(e.n1), index.get(e.n2)];
      stamp(out, row, complex(1));
      stamp(base, row, complex(-1));
      const inverse = inverseGain(e);
      // (v+ - v-) = vo / A。利得を割る側に置くと、理想の場合も同じ形になる。
      if (inverse) {
        stamp(row, index.get(e.plus), complex(1));
        stamp(row, index.get(e.minus), complex(-1));
      }
      stamp(row, out, inverse ? scale(inverse, -1) : complex(1));
      stamp(row, base, inverse ?? complex(-1));
    });
    const solved = solveComplex(matrix, rhs);
    if (!solved.ok || solved.conditionEstimate * Number.EPSILON > REJECT_RELATIVE_ERROR) return undetermined(inside.map((e) => e.id));
    conditionEstimate = Math.max(conditionEstimate, solved.conditionEstimate);
    for (const [node, i] of index) local[node] = solved.x[i]!;
    [...branches, ...amps].forEach((e, k) => currents.set(e.id, solved.x[index.size + k]!));
    if (island === groundIsland) for (const node of members) nodes[node] = local[node]!;
  }

  const phasors: Record<string, ElementPhasor> = {};
  for (const e of netlist.elements) {
    const v = e.n1 === e.n2 || islandOf[e.n1] === islandOf[e.n2] ? subtract(local[e.n1]!, local[e.n2]!) : null;
    if (e.type === 'N') {
      const volts = nodesOf(e).map((n) => local[n]!);
      const own = slopes.get(e.id)!.map((row) => row.reduce((sum, g, k) => add(sum, scale(volts[k]!, g)), ZERO));
      phasors[e.id] = { v, i: own[0]!, ...(e.control === null ? {} : { control: { v: subtract(volts[1]!, volts[2]!), i: own[1]! } }) };
      continue;
    }
    if (e.type === 'A') {
      phasors[e.id] = { v, i: currents.get(e.id)!, control: { v: subtract(local[e.plus]!, local[e.minus]!), i: ZERO } };
      continue;
    }
    const y = admittanceOf(e);
    phasors[e.id] = { v, i: y && v ? multiply(v, y) : (currents.get(e.id) ?? ZERO) };
  }

  // 解とは独立に、電流則と複素電力の収支を確かめる。
  const net = Array.from({ length: nodeCount }, () => ZERO);
  const gross = new Float64Array(nodeCount);
  /** 電流がほぼ0の回路で、丸め誤差どうしの比を取らないための基準。 */
  let strongest = 0;
  let power = ZERO;
  let grossPower = 0;
  for (const e of netlist.elements) {
    const { v, i, control } = phasors[e.id]!;
    const out = control ? add(i, control.i) : i;
    net[e.n1] = add(net[e.n1]!, i);
    net[e.n2] = subtract(net[e.n2]!, out);
    gross[e.n1]! += magnitude(i);
    gross[e.n2]! += magnitude(out);
    if (e.type === 'N' && e.control !== null) {
      net[e.control] = add(net[e.control]!, control!.i);
      gross[e.control]! += magnitude(control!.i);
    }
    const z = branchOf(e)?.z;
    strongest = Math.max(strongest, z && magnitude(z) > 0 ? 1 / magnitude(z) : magnitude(admittanceOf(e) ?? ZERO));
    if (!v) continue;
    const s = add(multiply(v, conjugate(i)), control ? multiply(control.v, conjugate(control.i)) : ZERO);
    power = add(power, s);
    grossPower += magnitude(s);
  }
  const highest = local.reduce((max, v) => Math.max(max, magnitude(v)), 0);
  const floor = 1e-8 * highest * strongest;
  const powerScale = grossPower + floor * highest;
  const quality: SolutionQuality = {
    maxRelativeKclResidual: net.reduce((max, i, n) => (gross[n]! + floor > 0 ? Math.max(max, magnitude(i) / (gross[n]! + floor)) : max), 0),
    relativePowerResidual: powerScale > 0 ? magnitude(power) / powerScale : 0,
    conditionEstimate,
  };
  if (quality.maxRelativeKclResidual > REJECT_RESIDUAL || quality.relativePowerResidual > REJECT_RESIDUAL) {
    return undetermined(netlist.elements.map((e) => e.id));
  }
  return { tone: { frequency, nodes, elements: phasors }, islandOf, quality };
}

/** 実効値。周波数の異なる成分と直流成分は、2乗の和の平方根で合わせる。 */
const effective = (dc: number | null, tones: Array<Complex | null>): number | null =>
  dc === null || tones.some((x) => x === null) ? null : Math.sqrt(tones.reduce((sum, x) => sum + magnitude(x!) ** 2 / 2, dc * dc));

/** 部品ごとの実効値と平均電力。 */
function effectiveValues(ac: AcResult): Record<string, ElementState> {
  return Object.fromEntries(Object.entries(ac.dc.elements).map(([id, dc]): [string, ElementState] => {
    const own = ac.tones.map((t) => t.elements[id]!);
    const v = effective(dc.v, own.map((x) => x.v));
    const i = effective(dc.i, own.map((x) => x.i));
    const average = (a: number, b: number, pairs: Array<[Complex, Complex]>) => pairs.reduce((sum, [x, y]) => sum + multiply(x, conjugate(y)).re / 2, a * b);
    const main = i === 0 ? 0 : v === null ? null : average(dc.v!, dc.i, own.map((x) => [x.v!, x.i]));
    if (!dc.control) return [id, { v, i, p: main }];
    const pairs = own.map((x): [Complex, Complex] => [x.control!.v, x.control!.i]);
    const control = { v: effective(dc.control.v, pairs.map((x) => x[0])), i: effective(dc.control.i, pairs.map((x) => x[1]))! };
    return [id, { v, i, p: main === null ? null : main + average(dc.control.v, dc.control.i, pairs), control }];
  }));
}

/** 電圧と電流を実効値、電力を1周期の平均で表した状態。直流解析と同じ形で返す。 */
export function effectiveState(ac: AcResult, doc: CircuitDocument): SimulationResult {
  return {
    status: ac.status,
    diagnostics: ac.diagnostics,
    terminalNode: ac.terminalNode,
    nodeVoltages: ac.dc.nodes.map((v, n) => effective(v, ac.tones.map((t) => t.nodes[n]!))),
    elements: effectiveValues(ac),
    ohmReadings: Object.fromEntries(
      doc.components.filter((c) => c.kind === 'ohmmeter').map((c) => [c.id, { status: 'invalid' as const, reason: '値が時間とともに変わる回路です' }]),
    ),
    quality: ac.quality,
  };
}

/** スイッチの切替えが終わった後の回路。 */
export const finalCircuit = (doc: CircuitDocument): CircuitDocument => (isDynamic(doc) ? circuitAt(doc, Number.POSITIVE_INFINITY) : doc);

/** 十分に時間がたった後の状態。交流電源があれば実効値、なければ直流の値になる。 */
export function simulateSteady(doc: CircuitDocument): SimulationResult {
  const last = finalCircuit(doc);
  return hasAcSource(last) ? effectiveState(simulateAc(last), last) : simulateDc(last);
}

const SAMPLES_PER_PERIOD = 100;
const MAX_SAMPLES = 20000;

/** 定常状態の波形。時間変化の計算結果と同じ形にして、波形表示と共用する。 */
export function settledWaveform(ac: AcResult, duration: number): TransientResult {
  const fastest = ac.tones[ac.tones.length - 1]?.frequency ?? 0;
  const count = Math.max(400, Math.ceil(fastest * duration * SAMPLES_PER_PERIOD));
  const base = { duration, terminalNode: ac.terminalNode, events: [] };
  if (ac.status === 'error') return { ...base, status: 'error', diagnostics: ac.diagnostics, samples: [], quality: null };
  if (count > MAX_SAMPLES) {
    return {
      ...base, status: 'error', samples: [], quality: null,
      diagnostics: [...ac.diagnostics, {
        code: 'TOO_MANY_STEPS', severity: 'error', message: '計算する時間に含まれる周期が多すぎて、波形を描けません。',
        advice: `計算する時間を、交流電源の${MAX_SAMPLES / SAMPLES_PER_PERIOD}周期分以下に短くしてください。`, componentIds: [],
      }],
    };
  }
  const samples = Array.from({ length: count + 1 }, (_, k) => settledSample(ac, (duration * k) / count));
  return { ...base, status: 'ok', diagnostics: ac.diagnostics, samples, quality: ac.quality };
}

/** 定常状態の、時刻tの瞬時値。 */
export function settledSample(ac: AcResult, t: number): TransientSample {
  const turn = ac.tones.map((tone) => {
    const a = 2 * Math.PI * tone.frequency * t;
    return { cos: Math.cos(a), sin: Math.sin(a) };
  });
  const at = (dc: number | null, parts: Array<Complex | null>): number | null =>
    dc === null || parts.some((x) => x === null) ? null : parts.reduce((sum, x, k) => sum + x!.re * turn[k]!.sin + x!.im * turn[k]!.cos, dc);
  const elements: Record<string, ElementState> = {};
  for (const [id, dc] of Object.entries(ac.dc.elements)) {
    const v = at(dc.v, ac.tones.map((x) => x.elements[id]!.v));
    const i = at(dc.i, ac.tones.map((x) => x.elements[id]!.i));
    const control = dc.control ? { v: at(dc.control.v, ac.tones.map((x) => x.elements[id]!.control!.v)), i: at(dc.control.i, ac.tones.map((x) => x.elements[id]!.control!.i))! } : undefined;
    elements[id] = { v, i, p: v === null || i === null ? null : v * i + (control ? control.v! * control.i : 0), ...(control ? { control } : {}) };
  }
  return { t, nodeVoltages: ac.dc.nodes.map((v, n) => at(v, ac.tones.map((x) => x.nodes[n]!))), elements };
}

/** これより小さい成分は、計算誤差と区別できないため位相を求めない。 */
const PHASE_FLOOR = 1e-9;

const degrees = (radians: number): number => {
  const d = (radians * 180) / Math.PI;
  // 丸め誤差で-180°と180°が入れ替わらないようにする。
  const wrapped = d - 360 * Math.round(d / 360);
  return wrapped <= -180 + 1e-9 ? 180 : wrapped;
};

/** 基準の電源から見た位相[°]。正は進み、負は遅れ。単一の周波数の回路だけで求める。 */
export function phaseOf(ac: AcResult, x: Complex | null, kind: 'v' | 'i'): number | null {
  const tone = ac.tones[0];
  const source = ac.reference === null ? null : tone?.elements[ac.reference];
  if (ac.status !== 'ok' || ac.tones.length !== 1 || !tone || !source?.v || !x) return null;
  const largest = Object.values(tone.elements).reduce((max, e) => Math.max(max, magnitude(e[kind] ?? ZERO)), 0);
  if (magnitude(x) <= PHASE_FLOOR * largest || largest === 0) return null;
  return degrees(angle(x) - angle(source.v));
}

export interface AcPower {
  /** 有効電力[W]。 */
  active: number;
  /** 無効電力[var]。誘導性(電流が遅れる)で正、容量性で負。 */
  reactive: number;
  /** 皮相電力[VA]。 */
  apparent: number;
  /** 力率。皮相電力が0なら求まらない。 */
  factor: number | null;
  /** 電流から見た電圧の位相[°]。インピーダンスの偏角に等しい。 */
  lead: number | null;
}

/** 部品が受け取る交流の電力。単一の周波数で、直流成分のない回路だけで求める。 */
export function acPowerOf(ac: AcResult, id: string): AcPower | null {
  const e = ac.tones[0]?.elements[id];
  const dc = ac.dc.elements[id];
  if (ac.status !== 'ok' || ac.tones.length !== 1 || !e?.v || !dc || dc.v !== 0 || dc.i !== 0) return null;
  const s = scale(multiply(e.v, conjugate(e.i)), 0.5);
  const apparent = magnitude(s);
  return { active: s.re, reactive: s.im, apparent, factor: apparent > 0 ? Math.abs(s.re) / apparent : null, lead: apparent > 0 ? degrees(angle(s)) : null };
}
