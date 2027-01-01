import type { Unit } from '../units/si';
import { LIGHT_SPEED } from './constants';
import { generatorEmf, gyroPeriod, gyroRadius, kineticEnergy, magnetEmf, magnetFlux, particleAt, peakMagnetEmf, planeWave, type Generator, type MovingMagnet, type Particle } from './motion';
import { junctionState, type Junction } from '../semiconductor/junction';
import { circulation, electricField, electricFlux, electricPotential, enclosed, forceOnCharge, forceOnWire, magneticField, type Body } from './static';

/** 場の実験の種類。 */
export type FieldKind = 'charges' | 'wires' | 'particle' | 'magnet' | 'generator' | 'wave' | 'junction';

/** 保存と判定の対象となる、場の実験の条件。値はすべてSI基本単位(角度は度、粒子の電荷と質量はeとu)で持つ。 */
export interface FieldScene {
  schemaVersion: 1;
  id: string;
  name: string;
  kind: FieldKind;
  params: Record<string, number>;
  bodies: Body[];
  /** 変更できない設定。paramsのキー、物体のID、または増減を禁じる'bodies'。 */
  locked: string[];
}

export interface ParamSpec {
  key: string;
  label: string;
  unit: Unit;
  min: number;
  max: number;
  default: number;
  slider: { min: number; max: number; step?: number; log?: boolean };
}

interface KindSpec {
  title: string;
  params: ParamSpec[];
  /** 置ける物体の、値の名前と範囲。 */
  body: { name: string; prefix: string; unit: Unit; max: number; slider: number; default: number } | null;
  /** 仕様書11.7の信頼性表示。 */
  classification: string;
  equations: string[];
  assumptions: string;
  ignored: string;
  picture: string;
}

const length = (key: string, label: string, value: number, max: number): ParamSpec => ({ key, label, unit: 'm', min: -max, max, default: value, slider: { min: -max, max, step: 0.01 } });

/** 図に表示する範囲[m]。物体と測定点は、この中に置く。 */
export const STAGE = { x0: -0.5, y0: -0.3, x1: 0.5, y1: 0.3 };
export const MAX_BODIES = 8;

export const FIELD_KINDS: Record<FieldKind, KindSpec> = {
  charges: {
    title: '点電荷と電場',
    params: [
      length('probeX', '測定点 x', 0.1, 0.5),
      length('probeY', '測定点 y', 0.1, 0.3),
      { key: 'radius', label: '球面の半径', unit: 'm', min: 0.01, max: 0.5, default: 0.05, slider: { min: 0.02, max: 0.3, step: 0.01 } },
    ],
    body: { name: '電荷', prefix: 'q', unit: 'C', max: 1e-3, slider: 1e-8, default: 1e-9 },
    classification: '電場、電位、力は解析解(重ね合わせ)。電束、電気力線、等電位線は数値計算。',
    equations: ['\\vec E = \\sum_k \\frac{1}{4\\pi\\varepsilon_0}\\frac{q_k}{r_k^2}\\hat r_k', 'V = \\sum_k \\frac{1}{4\\pi\\varepsilon_0}\\frac{q_k}{r_k}'],
    assumptions: '電荷は大きさのない点で、真空中に固定されている。電位の基準は無限遠とする。',
    ignored: '電荷を支える物体、導体や誘電体の影響、放電。',
    picture: '図は、電荷を含む平面で空間を切った断面である。電気力線の本数は電気量に比例させているが、断面上の線の間隔は電場の強さに比例しない。小さな矢印は向きを表し、濃いほど電場が強い。正確な強さは数値で読む。',
  },
  wires: {
    title: '直線電流と磁場',
    params: [
      length('probeX', '測定点 x', 0.1, 0.5),
      length('probeY', '測定点 y', 0.1, 0.3),
      { key: 'radius', label: '円周の半径', unit: 'm', min: 0.01, max: 0.5, default: 0.05, slider: { min: 0.02, max: 0.3, step: 0.01 } },
    ],
    body: { name: '電流', prefix: 'I', unit: 'A', max: 1e4, slider: 50, default: 10 },
    classification: '磁場と力は解析解(重ね合わせ)。円周に沿った合計と磁力線は数値計算。',
    equations: ['B = \\frac{\\mu_0 I}{2\\pi r}', '\\frac{F}{\\ell} = \\frac{\\mu_0 I_1 I_2}{2\\pi d}'],
    assumptions: '導線は紙面に垂直で、無限に長く、太さがない。電流は時間によらず一定とする。手前向きの電流を正とする。',
    ignored: '導線の太さ、電流を戻す導線、磁性体の影響。',
    picture: '磁力線は、となり合う線の間の磁束が等しくなるように選んでいるため、間隔が狭いほど磁場が強い。小さな矢印は向きを表し、濃いほど磁場が強い。',
  },
  particle: {
    title: '電場と磁場の中の荷電粒子',
    params: [
      { key: 'charge', label: '粒子の電荷', unit: 'e', min: -20, max: 20, default: 1, slider: { min: -3, max: 3, step: 1 } },
      { key: 'mass', label: '粒子の質量', unit: 'u', min: 5e-4, max: 300, default: 1.007276, slider: { min: 5e-4, max: 100, log: true } },
      { key: 'speed', label: '初速', unit: 'm/s', min: 1, max: 3e7, default: 1e6, slider: { min: 1e4, max: 1e7, log: true } },
      { key: 'angle', label: '初速の向き', unit: '°', min: -360, max: 360, default: 0, slider: { min: -180, max: 180, step: 5 } },
      { key: 'b', label: '磁場(手前向きが正)', unit: 'T', min: -20, max: 20, default: 0.1, slider: { min: -0.5, max: 0.5, step: 0.01 } },
      { key: 'e', label: '電場(上向きが正)', unit: 'V/m', min: -1e7, max: 1e7, default: 0, slider: { min: -2e5, max: 2e5, step: 1e3 } },
      { key: 'duration', label: '観察する時間', unit: 's', min: 1e-12, max: 1, default: 1e-6, slider: { min: 1e-9, max: 1e-4, log: true } },
    ],
    body: null,
    classification: '運動方程式の解析解。',
    equations: ['m\\frac{d\\vec v}{dt} = q(\\vec E + \\vec v \\times \\vec B)', 'r = \\frac{mv}{|q|B}'],
    assumptions: '電場と磁場は一様で、時間によらない。粒子は真空中を紙面に沿って動く。',
    ignored: '重力、空気との衝突、粒子が出す電磁波、相対性理論の効果。速さが光速の10 %のとき、半径の誤差は約0.5 %になる。',
    picture: '図の縮尺は軌道に合わせて自動で変わる。×は奥向き、・は手前向きの磁場を表し、記号の数は強さを表さない。',
  },
  magnet: {
    title: 'コイルを通り抜ける磁石',
    params: [
      { key: 'moment', label: '磁気モーメント', unit: 'A·m²', min: -100, max: 100, default: 1, slider: { min: -3, max: 3, step: 0.1 } },
      { key: 'speed', label: '磁石の速さ', unit: 'm/s', min: 1e-3, max: 100, default: 0.5, slider: { min: 0.1, max: 5, step: 0.1 } },
      { key: 'turns', label: 'コイルの巻数', unit: '', min: 1, max: 1e5, default: 200, slider: { min: 10, max: 1000, step: 10 } },
      { key: 'radius', label: 'コイルの半径', unit: 'm', min: 5e-3, max: 0.1, default: 0.05, slider: { min: 0.01, max: 0.1, step: 0.005 } },
    ],
    body: null,
    classification: '理想化した物理モデル(磁気双極子)の解析解。',
    equations: ['\\Phi = \\frac{\\mu_0 m a^2}{2(a^2+z^2)^{3/2}}', 'e = -N\\frac{d\\Phi}{dt}'],
    assumptions: '磁石は大きさのない磁気双極子とみなし、コイルの中心軸に沿って一定の速さで動く。コイルは薄く、電流は流れない(開放)。',
    ignored: '磁石の長さ、コイルの厚み、コイルに電流が流れたときの磁石への反作用。実物の磁石がコイルと同じくらい大きい場合、値は大きく異なる。',
    picture: '磁石の大きさは見やすく描いたもので、計算には使っていない。',
  },
  generator: {
    title: '回転するコイル(発電機)',
    params: [
      { key: 'turns', label: 'コイルの巻数', unit: '', min: 1, max: 1e5, default: 100, slider: { min: 10, max: 500, step: 10 } },
      { key: 'b', label: '磁場', unit: 'T', min: 0, max: 20, default: 0.2, slider: { min: 0, max: 1, step: 0.01 } },
      { key: 'area', label: 'コイルの面積', unit: 'm²', min: 1e-6, max: 10, default: 0.01, slider: { min: 0.001, max: 0.05, step: 0.001 } },
      { key: 'frequency', label: '1秒あたりの回転数', unit: 'Hz', min: 1e-3, max: 1e4, default: 50, slider: { min: 1, max: 100, step: 1 } },
    ],
    body: null,
    classification: '理想化した物理モデルの解析解。',
    equations: ['\\Phi = BA\\cos\\omega t', 'e = -N\\frac{d\\Phi}{dt} = NBA\\omega\\sin\\omega t'],
    assumptions: '一様な磁場の中で、コイルが一定の速さで回る。端子は開放で、電流は流れない。時刻0でコイルの面が磁場に垂直とする。',
    ignored: 'コイルの抵抗とインダクタンス、負荷をつないだときに回転を妨げる力、鉄心。',
    picture: 'コイルは真横から見た線で表す。太い矢印は磁場の向きである。',
  },
  wave: {
    title: '平面電磁波',
    params: [
      { key: 'frequency', label: '周波数', unit: 'Hz', min: 1, max: 1e18, default: 1e9, slider: { min: 1e8, max: 1e10, log: true } },
      { key: 'amplitude', label: '電場の振幅', unit: 'V/m', min: 0, max: 1e6, default: 10, slider: { min: 0, max: 100, step: 1 } },
      { key: 'permittivity', label: '媒質の比誘電率', unit: '', min: 1, max: 100, default: 1, slider: { min: 1, max: 10, step: 0.1 } },
    ],
    body: null,
    classification: '理想化した物理モデルの解析解。動きは、実際よりはるかに遅くした概念説明用の表示。',
    equations: ['v = \\frac{1}{\\sqrt{\\varepsilon\\mu}} = \\frac{c}{\\sqrt{\\varepsilon_r}}', 'B_0 = \\frac{E_0}{v}', 'S = \\frac{1}{2}\\varepsilon v E_0^2'],
    assumptions: '損失のない一様な媒質を、一方向へ進む平面波。比誘電率は周波数によらず、比透磁率は1とする。',
    ignored: 'アンテナの近くの場、反射、吸収、分散。',
    picture: '横軸は進む向きの位置で、1 mの範囲を表示する。波長が3 cmより短いか、10 mより長いときは、2波長分を表示する。磁場は電場と進む向きの両方に垂直だが、見やすいように同じ平面に別の線で描く。縦の高さは、振幅を一定の高さにそろえている。',
  },
  junction: {
    title: 'PN接合(シリコン)',
    params: [
      { key: 'acceptors', label: 'p型の不純物密度', unit: 'm⁻³', min: 1e19, max: 1e25, default: 1e22, slider: { min: 1e20, max: 1e24, log: true } },
      { key: 'donors', label: 'n型の不純物密度', unit: 'm⁻³', min: 1e19, max: 1e25, default: 1e22, slider: { min: 1e20, max: 1e24, log: true } },
      { key: 'bias', label: '加える電圧(p側が正)', unit: 'V', min: -100, max: 1, default: 0, slider: { min: -10, max: 0.6, step: 0.05 } },
      { key: 'temperature', label: '温度', unit: '℃', min: -50, max: 200, default: 27, slider: { min: -50, max: 150, step: 1 } },
    ],
    body: null,
    classification: '理想化した物理モデル(空乏近似)の解析解。',
    equations: ['V_{bi} = \\frac{kT}{q}\\ln\\frac{N_A N_D}{n_i^2}', 'W = \\sqrt{\\frac{2\\varepsilon(V_{bi}-V)}{q}\\left(\\frac{1}{N_A}+\\frac{1}{N_D}\\right)}', 'p_n = \\frac{n_i^2}{N_D}e^{qV/kT}'],
    assumptions: '不純物密度は、接合面を境に階段状に変わる。空乏層にはキャリアがなく、外側は電気的に中性とする。シリコンの禁制帯の幅は1.12 eV、比誘電率は11.7、真性キャリア密度は300 Kで1×10¹⁶ m⁻³とする。',
    ignored: '空乏層の端でキャリア密度がなめらかに変わること、高濃度での禁制帯の幅の変化、降伏、大きな電流での電圧降下。拡散電位に近い順方向電圧では、空乏近似の誤差が大きい。',
    picture: '上は接合の断面で、色の付いた部分が空乏層である。四角の中の+と-は動けないイオン、丸は動けるキャリアを表し、数は密度に比例しない。下は電子のエネルギーの図(バンド図)で、上に行くほど電子のエネルギーが高い。横の縮尺は空乏層の幅に合わせて段階的に変わるため、目盛りの長さで比べる。',
  },
};

export const defaultScene = (kind: FieldKind): Record<string, number> => Object.fromEntries(FIELD_KINDS[kind].params.map((p) => [p.key, p.default]));

const probe = (s: FieldScene) => ({ x: s.params.probeX!, y: s.params.probeY! });
export const particleOf = (s: FieldScene): Particle => s.params as unknown as Particle;
export const magnetOf = (s: FieldScene): MovingMagnet => s.params as unknown as MovingMagnet;
export const generatorOf = (s: FieldScene): Generator => s.params as unknown as Generator;
export const junctionOf = (s: FieldScene): Junction => s.params as unknown as Junction;
export const waveOf = (s: FieldScene) => planeWave(s.params.frequency!, s.params.amplitude!, s.params.permittivity!);

/** 磁石は、コイルの手前からこの距離だけ離れて出発し、同じ距離まで通り過ぎる[m]。 */
export const magnetStart = (s: FieldScene): number => 5 * s.params.radius!;
export const magnetPosition = (s: FieldScene, t: number): number => -magnetStart(s) + s.params.speed! * t;

/** 時間とともに変わる実験で、1回に再生する時間[s]。時間によらない実験ではnull。 */
export function sceneDuration(s: FieldScene): number | null {
  switch (s.kind) {
    case 'particle': return s.params.duration!;
    case 'magnet': return (2 * magnetStart(s)) / s.params.speed!;
    case 'generator': return 2 / s.params.frequency!;
    case 'wave': return 2 / s.params.frequency!;
    default: return null;
  }
}

export interface FieldMeasure {
  key: string;
  label: string;
  unit: Unit;
  /** 値が決まらないときはnull。 */
  value: number | null;
  /** 時刻によって変わる値か。 */
  varies?: boolean;
  /** 値が決まらない理由。 */
  reason?: string;
}

const size = (v: { x: number; y: number } | null) => (v ? Math.hypot(v.x, v.y) : null);

/** 実験から読み取れる量の一覧。tは、時間とともに変わる実験での時刻。 */
export function measureScene(s: FieldScene, t = 0): FieldMeasure[] {
  const at = probe(s);
  const onBody = '測定点が物体の位置にあり、大きさのない点では値が決まりません。';
  switch (s.kind) {
    case 'charges': {
      const e = electricField(s.bodies, at);
      return [
        { key: 'E', label: '測定点の電場の大きさ', unit: 'V/m', value: size(e), reason: onBody },
        { key: 'Ex', label: '電場の右向き成分', unit: 'V/m', value: e?.x ?? null },
        { key: 'Ey', label: '電場の上向き成分', unit: 'V/m', value: e?.y ?? null },
        { key: 'V', label: '測定点の電位', unit: 'V', value: electricPotential(s.bodies, at), reason: onBody },
        ...s.bodies.map((b): FieldMeasure => ({ key: `F:${b.id}`, label: `${b.label}が受ける力の大きさ`, unit: 'N', value: size(forceOnCharge(s.bodies, b.id)) })),
        { key: 'flux', label: '球面を貫く電束', unit: 'V·m', value: electricFlux(s.bodies, at, s.params.radius!), reason: '球面が電荷に近すぎて、合計を精度よく求められません。半径を変えてください。' },
        { key: 'inside', label: '球面の内側の電気量', unit: 'C', value: enclosed(s.bodies, at, s.params.radius!) },
      ];
    }
    case 'wires': {
      const b = magneticField(s.bodies, at);
      return [
        { key: 'B', label: '測定点の磁場の大きさ', unit: 'T', value: size(b), reason: onBody },
        { key: 'Bx', label: '磁場の右向き成分', unit: 'T', value: b?.x ?? null },
        { key: 'By', label: '磁場の上向き成分', unit: 'T', value: b?.y ?? null },
        ...s.bodies.map((w): FieldMeasure => ({ key: `F:${w.id}`, label: `${w.label}が1 mあたりに受ける力`, unit: 'N/m', value: size(forceOnWire(s.bodies, w.id)) })),
        { key: 'circulation', label: '円周に沿った磁場の合計', unit: 'T·m', value: circulation(s.bodies, at, s.params.radius!), reason: '円周が導線に近すぎて、合計を精度よく求められません。半径を変えてください。' },
        { key: 'inside', label: '円の内側の電流', unit: 'A', value: enclosed(s.bodies, at, s.params.radius!) },
      ];
    }
    case 'particle': {
      const p = particleOf(s);
      const { position, velocity } = particleAt(p, t);
      const r = gyroRadius(p);
      const speed = Math.hypot(velocity.x, velocity.y);
      const straight = p.e === 0 ? '磁場か電荷が0なので、円を描きません。' : '電場があるため、軌道は円になりません。';
      return [
        { key: 'r', label: '円運動の半径', unit: 'm', value: r, reason: straight },
        { key: 'landing', label: '半周した点までの距離(直径)', unit: 'm', value: r === null ? null : 2 * r, reason: straight },
        { key: 'T', label: '1周の時間', unit: 's', value: gyroPeriod(p) },
        { key: 'speed', label: '現在の速さ', unit: 'm/s', value: speed, varies: true },
        { key: 'energy', label: '現在の運動エネルギー', unit: 'eV', value: kineticEnergy(p, speed), varies: true },
        { key: 'x', label: '現在の位置 x', unit: 'm', value: position.x, varies: true },
        { key: 'y', label: '現在の位置 y', unit: 'm', value: position.y, varies: true },
      ];
    }
    case 'magnet': {
      const m = magnetOf(s);
      const z = magnetPosition(s, t);
      return [
        { key: 'peak', label: '起電力の最大値', unit: 'V', value: peakMagnetEmf(m, s.params.speed!) },
        { key: 'maxFlux', label: '1巻を貫く磁束の最大値', unit: 'Wb', value: Math.abs(magnetFlux(m, 0)) },
        { key: 'z', label: '現在の磁石の位置', unit: 'm', value: z, varies: true },
        { key: 'flux', label: '現在の磁束', unit: 'Wb', value: magnetFlux(m, z), varies: true },
        { key: 'emf', label: '現在の起電力', unit: 'V', value: magnetEmf(m, z, s.params.speed!), varies: true },
      ];
    }
    case 'generator': {
      const g = generatorOf(s);
      const peak = g.turns * g.b * g.area * 2 * Math.PI * g.frequency;
      return [
        { key: 'peak', label: '起電力の最大値', unit: 'V', value: peak },
        { key: 'rms', label: '起電力の実効値', unit: 'V', value: peak / Math.SQRT2 },
        { key: 'maxFlux', label: '1巻を貫く磁束の最大値', unit: 'Wb', value: g.b * g.area },
        { key: 'emf', label: '現在の起電力', unit: 'V', value: generatorEmf(g, t), varies: true },
      ];
    }
    case 'wave': {
      const w = waveOf(s);
      return [
        { key: 'speed', label: '進む速さ', unit: 'm/s', value: w.speed },
        { key: 'wavelength', label: '波長', unit: 'm', value: w.wavelength },
        { key: 'magnetic', label: '磁場の振幅', unit: 'T', value: w.magnetic },
        { key: 'intensity', label: '単位面積を通る平均の電力', unit: 'W/m²', value: w.intensity },
      ];
    }
    case 'junction': {
      const j = junctionState(junctionOf(s));
      const reason = '加えた電圧が拡散電位以上か、不純物が少なすぎるため、このモデルでは空乏層がありません。';
      return [
        { key: 'builtIn', label: '拡散電位', unit: 'V', value: junctionState({ ...junctionOf(s), bias: -1 })?.builtIn ?? null },
        { key: 'barrier', label: '空乏層の両端の電位差', unit: 'V', value: j?.barrier ?? null, reason },
        { key: 'width', label: '空乏層の幅', unit: 'm', value: j?.width ?? null },
        { key: 'pSide', label: 'p側に広がる幅', unit: 'm', value: j?.pSide ?? null },
        { key: 'nSide', label: 'n側に広がる幅', unit: 'm', value: j?.nSide ?? null },
        { key: 'field', label: '接合面の電場の大きさ', unit: 'V/m', value: j?.field ?? null },
        { key: 'capacitance', label: '単位面積あたりの接合容量', unit: 'F/m²', value: j?.capacitance ?? null },
        { key: 'holes', label: 'n型側の空乏層の端の正孔密度', unit: 'm⁻³', value: j?.holes ?? null },
        { key: 'electrons', label: 'p型側の空乏層の端の電子密度', unit: 'm⁻³', value: j?.electrons ?? null },
      ];
    }
  }
}

/** 1つの量を取り出す。有限でない値は、求まらないものとして扱う。 */
export function measureOne(s: FieldScene, key: string, t = 0): number | null {
  const value = measureScene(s, t).find((m) => m.key === key)?.value ?? null;
  return value !== null && Number.isFinite(value) ? value : null;
}

/** モデルの適用範囲を超えた条件についての注意。 */
export function sceneWarnings(s: FieldScene): string[] {
  const warnings: string[] = [];
  if (s.kind === 'charges' || s.kind === 'wires') {
    const name = FIELD_KINDS[s.kind].body!.name;
    if (s.bodies.length === 0) warnings.push(`${name}が置かれていません。`);
    if (s.bodies.some((a, i) => s.bodies.some((b, k) => k > i && Math.hypot(a.x - b.x, a.y - b.y) < 1e-9))) {
      warnings.push(`同じ位置に重なった${name}があり、その間の力は決まりません。`);
    }
  }
  if (s.kind === 'junction') {
    const j = junctionState(junctionOf(s));
    if (!j) warnings.push('加えた電圧が拡散電位以上か、不純物が少なすぎるため、空乏層を計算できません。');
    else {
      if (j.barrier < 6 * j.vt) warnings.push('加えた電圧が拡散電位に近く、空乏近似の誤差が大きい条件です。');
      if (j.field > 3e7) warnings.push('電場が強く、実際のシリコンでは降伏するおそれがある条件です。');
    }
  }
  if (s.kind === 'particle') {
    const d = sceneDuration(s)!;
    const fastest = Math.max(...Array.from({ length: 41 }, (_, k) => { const v = particleAt(particleOf(s), (d * k) / 40).velocity; return Math.hypot(v.x, v.y); }));
    if (fastest > 0.1 * LIGHT_SPEED) warnings.push('速さが光速の10 %を超えます。相対性理論の効果を無視したこのモデルでは、正しい値になりません。');
  }
  return warnings;
}

/** 条件を一時的に置き換えた実験。物体の値は「ID.value」の形で指定する。 */
export function withParams(s: FieldScene, set: Record<string, number>): FieldScene {
  const params = { ...s.params };
  let bodies = s.bodies;
  for (const [key, value] of Object.entries(set)) {
    const [id, field] = key.split('.');
    if (field) bodies = bodies.map((b) => (b.id === id ? { ...b, [field]: value } : b));
    else params[key] = value;
  }
  return { ...s, params, bodies };
}
