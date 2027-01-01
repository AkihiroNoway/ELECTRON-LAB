import type { Unit } from '../units/si';
import type { CircuitComponent, ComponentKind, ParamValue } from './types';

export interface TerminalSpec {
  id: string;
  label: string;
  /** 回転前の相対位置(px)。グリッド幅20の整数倍。 */
  dx: number;
  dy: number;
}

export interface NumberParamSpec {
  type: 'number';
  key: string;
  label: string;
  unit: Unit;
  default: number;
  min: number;
  max: number;
  /** スライダーで扱う範囲。直接入力ではmin～maxまで指定できる。 */
  slider: { min: number; max: number; scale: 'linear' | 'log'; step?: number };
}

export interface BooleanParamSpec {
  type: 'boolean';
  key: string;
  label: string;
  default: boolean;
  onLabel: string;
  offLabel: string;
}

export interface TextParamSpec {
  type: 'text';
  key: string;
  label: string;
  default: string;
}

export type ParamSpec = NumberParamSpec | BooleanParamSpec | TextParamSpec;

export interface ComponentSpec {
  kind: ComponentKind;
  nameJa: string;
  nameEn: string;
  prefix: string;
  category: '基本部品' | '電源' | '半導体' | 'アナログ' | '測定器' | '補助';
  terminals: TerminalSpec[];
  defaultRotation: 0 | 90 | 180 | 270;
  params: ParamSpec[];
  principle: string;
  /** LaTeX形式。 */
  mathModel: string;
  purpose: string;
  validRange: string;
  simplification: string;
  misconception: string;
  relatedWorlds: string[];
}

const TWO_TERMINALS = (a: string, b: string, la: string, lb: string): TerminalSpec[] => [
  { id: a, label: la, dx: -40, dy: 0 },
  { id: b, label: lb, dx: 40, dy: 0 },
];

const IDEAL_PARAM = (label: string): BooleanParamSpec => ({
  type: 'boolean',
  key: 'ideal',
  label,
  default: true,
  onLabel: '理想',
  offLabel: '非理想(内部抵抗あり)',
});

export const COMPONENT_LIBRARY: Record<ComponentKind, ComponentSpec> = {
  resistor: {
    kind: 'resistor',
    nameJa: '抵抗',
    nameEn: 'Resistor',
    prefix: 'R',
    category: '基本部品',
    terminals: TWO_TERMINALS('a', 'b', '端子1', '端子2'),
    defaultRotation: 0,
    params: [
      {
        type: 'number',
        key: 'resistance',
        label: '抵抗値',
        unit: 'Ω',
        default: 1000,
        min: 1e-3,
        max: 1e9,
        slider: { min: 10, max: 1e5, scale: 'log' },
      },
    ],
    principle: '電荷が材料中を移動するときにエネルギーを失い、熱へ変わる。両端の電圧と電流が比例する。',
    mathModel: 'v = R\\,i,\\qquad p = R\\,i^2 = \\frac{v^2}{R}',
    purpose: '電流の制限、電圧の分割、電流から電圧への変換。',
    validRange: '1 mΩ～1 GΩ。温度が一定で、電圧と電流が比例する範囲。',
    simplification: '温度による抵抗変化、定格電力、公差、寄生容量、寄生インダクタンスを無視する。',
    misconception: '抵抗は電流を消費しない。流れ込む電流と流れ出る電流は等しく、減るのは電位とエネルギーである。',
    relatedWorlds: ['W01', 'W02'],
  },
  vsource: {
    kind: 'vsource',
    nameJa: '直流電圧源',
    nameEn: 'DC voltage source',
    prefix: 'V',
    category: '電源',
    terminals: TWO_TERMINALS('p', 'n', '正極', '負極'),
    defaultRotation: 90,
    params: [
      {
        type: 'number',
        key: 'voltage',
        label: '起電力',
        unit: 'V',
        default: 5,
        min: -1000,
        max: 1000,
        slider: { min: 0, max: 20, scale: 'linear', step: 0.5 },
      },
      {
        type: 'number',
        key: 'internalResistance',
        label: '内部抵抗',
        unit: 'Ω',
        default: 0,
        min: 0,
        max: 1e6,
        slider: { min: 0, max: 100, scale: 'linear', step: 1 },
      },
    ],
    principle: '両端の電位差を起電力で決まる値に保つ。流れる電流は接続した回路で決まる。',
    mathModel: 'v = E + r\\,i\\quad(\\text{供給時は } i<0)',
    purpose: '回路へエネルギーを供給する。',
    validRange: '-1000 V～1000 V、内部抵抗0 Ω～1 MΩ。',
    simplification: '最大電流、残量による電圧低下、保護回路を無視する。内部抵抗0 Ωは理想電圧源である。',
    misconception: '電池が常に一定の電流を供給するわけではない。電流は負荷の抵抗によって変わる。',
    relatedWorlds: ['W02'],
  },
  acsource: {
    kind: 'acsource',
    nameJa: '交流電圧源',
    nameEn: 'AC voltage source',
    prefix: 'V',
    category: '電源',
    terminals: TWO_TERMINALS('p', 'n', '端子1', '端子2'),
    defaultRotation: 90,
    params: [
      {
        type: 'number', key: 'amplitude', label: '振幅(最大値)', unit: 'V', default: 10, min: 0, max: 1000,
        slider: { min: 0, max: 20, scale: 'linear', step: 0.5 },
      },
      {
        type: 'number', key: 'frequency', label: '周波数', unit: 'Hz', default: 1000, min: 1e-3, max: 1e9,
        slider: { min: 10, max: 1e5, scale: 'log' },
      },
      {
        type: 'number', key: 'phase', label: '初期位相', unit: '°', default: 0, min: -360, max: 360,
        slider: { min: -180, max: 180, scale: 'linear', step: 5 },
      },
      {
        type: 'number', key: 'internalResistance', label: '内部抵抗', unit: 'Ω', default: 0, min: 0, max: 1e6,
        slider: { min: 0, max: 100, scale: 'linear', step: 1 },
      },
    ],
    principle: '両端の電位差を、正弦波の形で周期的に変える。1周期の平均は0 Vである。',
    mathModel: 'v = V_m\\sin(2\\pi f t + \\theta) + r\\,i,\\qquad V_{\\mathrm{rms}} = \\frac{V_m}{\\sqrt{2}}',
    purpose: '交流回路の実験、周波数による応答の違いの測定。',
    validRange: '振幅0 V～1000 V、1 mHz～1 GHz。回路の寸法が波長より十分小さい範囲。',
    simplification: '波形のひずみ、最大電流、周波数の揺らぎを無視する。',
    misconception: '「100 V」は最大値ではなく実効値を指すことが多い。この部品では最大値を設定する。実効値は最大値の約0.707倍である。',
    relatedWorlds: ['W04'],
  },
  isource: {
    kind: 'isource',
    nameJa: '直流電流源',
    nameEn: 'DC current source',
    prefix: 'I',
    category: '電源',
    terminals: TWO_TERMINALS('p', 'n', '流出端子', '流入端子'),
    defaultRotation: 90,
    params: [
      {
        type: 'number',
        key: 'current',
        label: '電流',
        unit: 'A',
        default: 0.01,
        min: -100,
        max: 100,
        slider: { min: 0, max: 0.05, scale: 'linear', step: 0.001 },
      },
    ],
    principle: '流れる電流を設定値に保つ。両端の電圧は接続した回路で決まる。',
    mathModel: 'i = -I_s',
    purpose: '一定電流の供給、重ね合わせの原理やノートン等価回路の実験。',
    validRange: '-100 A～100 A。',
    simplification: '出力できる電圧の上限と内部抵抗(並列)を無視する。',
    misconception: '開放した理想電流源は動作を決められない。必ず電流の戻り道が必要である。',
    relatedWorlds: ['W02'],
  },
  switch: {
    kind: 'switch',
    nameJa: 'スイッチ',
    nameEn: 'Switch',
    prefix: 'S',
    category: '基本部品',
    terminals: TWO_TERMINALS('a', 'b', '端子1', '端子2'),
    defaultRotation: 0,
    params: [
      { type: 'boolean', key: 'closed', label: '状態(時刻0)', default: true, onLabel: '閉(導通)', offLabel: '開(遮断)' },
      {
        type: 'boolean', key: 'scheduled', label: '途中での切替え', default: false,
        onLabel: '指定した時刻に1回切り替える', offLabel: '切り替えない',
      },
      {
        type: 'number', key: 'switchTime', label: '切替えの時刻', unit: 's', default: 0.01, min: 1e-12, max: 1e5,
        slider: { min: 1e-3, max: 10, scale: 'log' },
      },
    ],
    principle: '接点を機械的に開閉し、電流の経路をつなぐ、または断つ。',
    mathModel: '\\text{閉: } v = 0,\\qquad \\text{開: } i = 0',
    purpose: '回路の動作と停止、条件の切替。',
    validRange: '直流定常状態と、時間変化の計算。切替えは瞬時に終わるとみなす。',
    simplification: '接触抵抗、チャタリング、アークを無視する。',
    misconception: '開いたスイッチの両端にも電圧は現れる。電圧があっても経路がなければ電流は流れない。',
    relatedWorlds: ['W02', 'W15'],
  },
  capacitor: {
    kind: 'capacitor',
    nameJa: 'コンデンサ',
    nameEn: 'Capacitor',
    prefix: 'C',
    category: '基本部品',
    terminals: TWO_TERMINALS('a', 'b', '端子1', '端子2'),
    defaultRotation: 90,
    params: [
      {
        type: 'number', key: 'capacitance', label: '静電容量', unit: 'F', default: 1e-5, min: 1e-12, max: 10,
        slider: { min: 1e-9, max: 1e-3, scale: 'log' },
      },
      {
        type: 'number', key: 'initialVoltage', label: '時刻0の電圧', unit: 'V', default: 0, min: -1000, max: 1000,
        slider: { min: 0, max: 20, scale: 'linear', step: 0.5 },
      },
    ],
    principle: '向かい合う導体に正負の電荷をため、その間の電場にエネルギーを蓄える。電圧は、たまった電荷に比例する。',
    mathModel: 'q = C\\,v,\\qquad i = C\\frac{dv}{dt},\\qquad W = \\tfrac{1}{2}C\\,v^2',
    purpose: '時間の遅れを作る、電圧の変動を抑える、直流を遮って変化だけを通す。',
    validRange: '1 pF～10 F。電圧が耐圧以下で、静電容量が電圧によらない範囲。',
    simplification: '等価直列抵抗、漏れ電流、耐圧、極性、電圧や温度による容量変化、公差を無視する。',
    misconception: '電流は端子の間の絶縁体を通り抜けるのではない。一方の極板に入った分と同じ電荷が、他方から出ていく。電圧が変わっている間だけ電流が流れる。',
    relatedWorlds: ['W03', 'W04'],
  },
  inductor: {
    kind: 'inductor',
    nameJa: 'コイル',
    nameEn: 'Inductor',
    prefix: 'L',
    category: '基本部品',
    terminals: TWO_TERMINALS('a', 'b', '端子1', '端子2'),
    defaultRotation: 0,
    params: [
      {
        type: 'number', key: 'inductance', label: 'インダクタンス', unit: 'H', default: 0.01, min: 1e-9, max: 1000,
        slider: { min: 1e-6, max: 10, scale: 'log' },
      },
      {
        type: 'number', key: 'windingResistance', label: '巻線抵抗', unit: 'Ω', default: 0, min: 0, max: 1e6,
        slider: { min: 0, max: 100, scale: 'linear', step: 1 },
      },
      {
        type: 'number', key: 'initialCurrent', label: '時刻0の電流', unit: 'A', default: 0, min: -100, max: 100,
        slider: { min: 0, max: 0.1, scale: 'linear', step: 0.001 },
      },
    ],
    principle: '電流が作る磁場にエネルギーを蓄える。電流が変わると、その変化を妨げる向きに電圧が生じる(自己誘導)。',
    mathModel: 'v = L\\frac{di}{dt} + r\\,i,\\qquad W = \\tfrac{1}{2}L\\,i^2',
    purpose: '電流の急な変化を抑える、磁場でリレーやモーターを動かす、電源回路でエネルギーを受け渡す。',
    validRange: '1 nH～1000 H。鉄心が磁気飽和せず、インダクタンスが電流によらない範囲。',
    simplification: '磁気飽和、鉄損、線間の容量、定格電流、近くのコイルとの結合を無視する。',
    misconception: 'コイルは電流そのものを妨げるのではなく、電流の変化を妨げる。電流が一定なら、巻線抵抗の分しか電圧は生じない。',
    relatedWorlds: ['W03', 'W04', 'W09'],
  },
  led: {
    kind: 'led',
    nameJa: 'LED',
    nameEn: 'Light-emitting diode',
    prefix: 'LED',
    category: '半導体',
    terminals: TWO_TERMINALS('a', 'k', 'アノード(正側)', 'カソード(負側)'),
    defaultRotation: 90,
    params: [
      { type: 'boolean', key: 'exponential', label: 'モデル', default: false, onLabel: '指数関数モデル(Level 4)', offLabel: '定電圧降下モデル(Level 2)' },
      {
        type: 'number', key: 'forwardVoltage', label: '順方向電圧', unit: 'V', default: 2, min: 0.1, max: 10,
        slider: { min: 1.5, max: 3.6, scale: 'linear', step: 0.05 },
      },
      {
        type: 'number', key: 'onResistance', label: '導通時の抵抗', unit: 'Ω', default: 0, min: 0, max: 1000,
        slider: { min: 0, max: 50, scale: 'linear', step: 1 },
      },
      {
        type: 'number', key: 'ratedCurrent', label: '定格電流', unit: 'A', default: 0.02, min: 1e-4, max: 5,
        slider: { min: 0.005, max: 0.05, scale: 'linear', step: 0.001 },
      },
    ],
    principle: 'PN接合に順方向の電流を流すと、電子と正孔が再結合するときのエネルギーの一部が光になる。',
    mathModel: 'i > 0:\\ v = V_F + r_d\\,i,\\qquad v < V_F:\\ i = 0',
    purpose: '表示、照明、フォトカプラ、光通信の光源。',
    validRange: '順方向電圧0.1～10 V。電流が定格以下で、温度が一定の範囲。',
    simplification: '定電圧降下モデルでは、順方向電圧に達するまで電流を0、達した後は一定電圧(と導通時の抵抗)とみなす。指数関数モデルでは、定格電流のときの電圧を順方向電圧とし(理想係数2)、導通時の抵抗を使わない。温度依存、逆方向の降伏、破壊、明るさを計算しない。',
    misconception: 'LEDは電圧で明るさが決まる部品ではない。わずかな電圧の差で電流が大きく変わるため、電流を制限する抵抗などが必要である。',
    relatedWorlds: ['W02', 'W06'],
  },
  diode: {
    kind: 'diode', nameJa: 'ダイオード', nameEn: 'Diode', prefix: 'D', category: '半導体',
    terminals: TWO_TERMINALS('a', 'k', 'アノード(正側)', 'カソード(負側)'),
    defaultRotation: 0,
    params: [
      { type: 'boolean', key: 'exponential', label: 'モデル', default: true, onLabel: '指数関数モデル(Level 4)', offLabel: '定電圧降下モデル(Level 2)' },
      { type: 'number', key: 'forwardVoltage', label: '順方向電圧(1 mA、27 ℃)', unit: 'V', default: 0.6, min: 0.1, max: 2, slider: { min: 0.2, max: 1, scale: 'linear', step: 0.01 } },
      { type: 'number', key: 'ideality', label: '理想係数 n', unit: '', default: 1, min: 1, max: 2, slider: { min: 1, max: 2, scale: 'linear', step: 0.05 } },
      { type: 'number', key: 'temperature', label: '温度', unit: '℃', default: 27, min: -55, max: 150, slider: { min: -20, max: 120, scale: 'linear', step: 1 } },
    ],
    principle: 'p型とn型の半導体の境目に空乏層ができる。順方向の電圧は障壁を下げて電流を流し、逆方向の電圧は障壁を上げて電流を止める。',
    mathModel: 'i = I_S\\left(e^{v/(nV_T)}-1\\right),\\qquad V_T = \\frac{kT}{q}\\approx 25.9\\,\\mathrm{mV}\\ (27\\,{}^\\circ\\mathrm{C})',
    purpose: '整流、電圧の制限、逆接続からの保護、コイルの電流の逃げ道。',
    validRange: '順方向電圧0.1～2 V(1 mA、27 ℃)、-55～150 ℃。接合の直列抵抗が無視できる電流の範囲。',
    simplification: '定電圧降下モデルでは、順方向電圧に達するまで電流を0とし、温度と理想係数を使わない。指数関数モデルでも、直列抵抗、接合容量、逆回復、逆方向の降伏、自己発熱を無視する。遮断中の漏れ電流は1 GΩの抵抗で表す。',
    misconception: '順方向電圧は決まった定数ではない。電流が10倍になるごとに約60 mV(n = 1)増え、温度が1 ℃上がるごとに約2 mV減る。',
    relatedWorlds: ['W06', 'W07', 'W12'],
  },
  zener: {
    kind: 'zener', nameJa: 'ツェナーダイオード', nameEn: 'Zener diode', prefix: 'DZ', category: '半導体',
    terminals: TWO_TERMINALS('a', 'k', 'アノード(正側)', 'カソード(負側)'),
    defaultRotation: 0,
    params: [
      { type: 'number', key: 'zenerVoltage', label: '降伏電圧(5 mA)', unit: 'V', default: 5.1, min: 2, max: 200, slider: { min: 2.4, max: 24, scale: 'linear', step: 0.1 } },
      { type: 'number', key: 'forwardVoltage', label: '順方向電圧(1 mA、27 ℃)', unit: 'V', default: 0.6, min: 0.1, max: 2, slider: { min: 0.2, max: 1, scale: 'linear', step: 0.01 } },
      { type: 'number', key: 'ideality', label: '理想係数 n', unit: '', default: 1, min: 1, max: 2, slider: { min: 1, max: 2, scale: 'linear', step: 0.05 } },
      { type: 'number', key: 'temperature', label: '温度', unit: '℃', default: 27, min: -55, max: 150, slider: { min: -20, max: 120, scale: 'linear', step: 1 } },
    ],
    principle: '逆方向の電圧が降伏電圧に達すると、電流が急に流れ始める。電流が変わっても電圧はあまり変わらない。',
    mathModel: 'i = I_S\\left(e^{v/(nV_T)}-1\\right) - I_Z\\,e^{-(v+V_Z)/V_B}',
    purpose: '一定の電圧を作る、過大な電圧から回路を守る。',
    validRange: '降伏電圧2～200 V。電流を抵抗などで制限した範囲。',
    simplification: '降伏の鋭さを、電流が約2.7倍になるごとに50 mV増える指数関数とみなす。定格電力、降伏電圧の温度変化、接合容量を無視する。遮断中の漏れ電流は1 GΩの抵抗で表す。',
    misconception: '降伏は故障ではない。電流を制限していれば、逆方向の電圧を下げると元に戻る。',
    relatedWorlds: ['W06', 'W07'],
  },
  npn: {
    kind: 'npn', nameJa: 'NPNトランジスタ', nameEn: 'NPN transistor', prefix: 'Q', category: '半導体',
    terminals: [{ id: 'c', label: 'コレクタ', dx: 20, dy: -40 }, { id: 'b', label: 'ベース', dx: -40, dy: 0 }, { id: 'e', label: 'エミッタ', dx: 20, dy: 40 }],
    defaultRotation: 0,
    params: [
      { type: 'number', key: 'beta', label: '直流電流増幅率 β', unit: '', default: 100, min: 5, max: 2000, slider: { min: 20, max: 500, scale: 'linear', step: 5 } },
      { type: 'number', key: 'baseVoltage', label: 'ベース・エミッタ電圧(1 mA、27 ℃)', unit: 'V', default: 0.65, min: 0.3, max: 1.2, slider: { min: 0.5, max: 0.8, scale: 'linear', step: 0.01 } },
      { type: 'number', key: 'earlyVoltage', label: 'アーリー電圧(0で無視)', unit: 'V', default: 0, min: 0, max: 1000, slider: { min: 0, max: 200, scale: 'linear', step: 5 } },
      { type: 'number', key: 'temperature', label: '温度', unit: '℃', default: 27, min: -55, max: 150, slider: { min: -20, max: 120, scale: 'linear', step: 1 } },
    ],
    principle: 'ベースとエミッタの間の電圧で、エミッタから注入されるキャリアの量が変わる。薄いベースを通り抜けたキャリアがコレクタに集まり、大きな電流になる。',
    mathModel: 'I_C = I_S\\left(e^{V_{BE}/V_T}-e^{V_{BC}/V_T}\\right),\\qquad I_B \\approx \\frac{I_C}{\\beta}\\ (\\text{活性領域})',
    purpose: '信号の増幅、小さな電流による大きな電流の開閉。',
    validRange: 'β = 5～2000、-55～150 ℃。エバース・モルのモデルが成り立つ、中程度の電流の範囲。',
    simplification: '接合容量、端子の直列抵抗、大電流でのβの低下、βの温度変化、降伏、自己発熱、定格を無視する。逆方向のβは1とする。応答は無限に速い。遮断中の漏れ電流は接合ごとに100 GΩの抵抗で表す。',
    misconception: 'トランジスタが電流を生み出すのではない。コレクタ電流のエネルギーは電源から供給され、トランジスタは流れる量を調節している。',
    relatedWorlds: ['W06', 'W07', 'W09'],
  },
  pnp: {
    kind: 'pnp', nameJa: 'PNPトランジスタ', nameEn: 'PNP transistor', prefix: 'Q', category: '半導体',
    terminals: [{ id: 'c', label: 'コレクタ', dx: 20, dy: 40 }, { id: 'b', label: 'ベース', dx: -40, dy: 0 }, { id: 'e', label: 'エミッタ', dx: 20, dy: -40 }],
    defaultRotation: 0,
    params: [
      { type: 'number', key: 'beta', label: '直流電流増幅率 β', unit: '', default: 100, min: 5, max: 2000, slider: { min: 20, max: 500, scale: 'linear', step: 5 } },
      { type: 'number', key: 'baseVoltage', label: 'ベース・エミッタ電圧(1 mA、27 ℃)', unit: 'V', default: 0.65, min: 0.3, max: 1.2, slider: { min: 0.5, max: 0.8, scale: 'linear', step: 0.01 } },
      { type: 'number', key: 'earlyVoltage', label: 'アーリー電圧(0で無視)', unit: 'V', default: 0, min: 0, max: 1000, slider: { min: 0, max: 200, scale: 'linear', step: 5 } },
      { type: 'number', key: 'temperature', label: '温度', unit: '℃', default: 27, min: -55, max: 150, slider: { min: -20, max: 120, scale: 'linear', step: 1 } },
    ],
    principle: 'ベースとエミッタの間の電圧で、エミッタから注入されるキャリアの量が変わる。薄いベースを通り抜けたキャリアがコレクタに集まり、大きな電流になる。PNPでは、電圧と電流の向きがすべてNPNと逆になる。',
    mathModel: 'I_C = I_S\\left(e^{V_{BE}/V_T}-e^{V_{BC}/V_T}\\right),\\qquad I_B \\approx \\frac{I_C}{\\beta}\\ (\\text{活性領域})',
    purpose: '信号の増幅、小さな電流による大きな電流の開閉。',
    validRange: 'β = 5～2000、-55～150 ℃。エバース・モルのモデルが成り立つ、中程度の電流の範囲。',
    simplification: '接合容量、端子の直列抵抗、大電流でのβの低下、βの温度変化、降伏、自己発熱、定格を無視する。逆方向のβは1とする。応答は無限に速い。遮断中の漏れ電流は接合ごとに100 GΩの抵抗で表す。',
    misconception: 'トランジスタが電流を生み出すのではない。コレクタ電流のエネルギーは電源から供給され、トランジスタは流れる量を調節している。',
    relatedWorlds: ['W06', 'W07', 'W09'],
  },
  nmos: {
    kind: 'nmos', nameJa: 'NチャネルMOSFET', nameEn: 'N-channel MOSFET', prefix: 'M', category: '半導体',
    terminals: [{ id: 'd', label: 'ドレイン', dx: 20, dy: -40 }, { id: 'g', label: 'ゲート', dx: -40, dy: 0 }, { id: 's', label: 'ソース', dx: 20, dy: 40 }],
    defaultRotation: 0,
    params: [
      { type: 'number', key: 'threshold', label: 'しきい値電圧(大きさ)', unit: 'V', default: 2, min: 0.1, max: 20, slider: { min: 0.5, max: 5, scale: 'linear', step: 0.1 } },
      { type: 'number', key: 'transconductance', label: '素子定数 K', unit: 'A/V²', default: 0.02, min: 1e-06, max: 100, slider: { min: 0.0001, max: 1, scale: 'log' } },
      { type: 'number', key: 'lambda', label: 'チャネル長変調係数 λ', unit: '1/V', default: 0, min: 0, max: 1, slider: { min: 0, max: 0.1, scale: 'linear', step: 0.005 } },
    ],
    principle: '絶縁されたゲートの電圧で、ドレインとソースの間に電流の通り道(チャネル)を作る。ゲートには直流電流が流れない。',
    mathModel: '\\text{飽和: } I_D = \\tfrac{K}{2}(V_{GS}-V_T)^2,\\quad \\text{線形: } I_D = K\\left[(V_{GS}-V_T)V_{DS}-\\tfrac{1}{2}V_{DS}^2\\right]',
    purpose: '少ない電力での電流の開閉、増幅、論理回路。',
    validRange: 'しきい値電圧0.1～20 V。基板をソースにつないだ、長いチャネルの素子。',
    simplification: 'ゲートの容量、ボディダイオード、基板効果、速度飽和、しきい値以下の電流、温度変化、降伏、定格を無視する。応答は無限に速い。遮断中の漏れ電流は1 GΩの抵抗で表す。',
    misconception: 'MOSFETの飽和領域は、電流がほぼ一定になる領域を指す。バイポーラトランジスタの飽和領域(完全に導通した状態)とは意味が違う。',
    relatedWorlds: ['W06', 'W07', 'W09', 'W12'],
  },
  pmos: {
    kind: 'pmos', nameJa: 'PチャネルMOSFET', nameEn: 'P-channel MOSFET', prefix: 'M', category: '半導体',
    terminals: [{ id: 'd', label: 'ドレイン', dx: 20, dy: 40 }, { id: 'g', label: 'ゲート', dx: -40, dy: 0 }, { id: 's', label: 'ソース', dx: 20, dy: -40 }],
    defaultRotation: 0,
    params: [
      { type: 'number', key: 'threshold', label: 'しきい値電圧(大きさ)', unit: 'V', default: 2, min: 0.1, max: 20, slider: { min: 0.5, max: 5, scale: 'linear', step: 0.1 } },
      { type: 'number', key: 'transconductance', label: '素子定数 K', unit: 'A/V²', default: 0.02, min: 1e-06, max: 100, slider: { min: 0.0001, max: 1, scale: 'log' } },
      { type: 'number', key: 'lambda', label: 'チャネル長変調係数 λ', unit: '1/V', default: 0, min: 0, max: 1, slider: { min: 0, max: 0.1, scale: 'linear', step: 0.005 } },
    ],
    principle: '絶縁されたゲートの電圧で、ドレインとソースの間に電流の通り道(チャネル)を作る。ゲートには直流電流が流れない。Pチャネルでは、電圧と電流の向きがすべてNチャネルと逆になる。',
    mathModel: '\\text{飽和: } I_D = \\tfrac{K}{2}(V_{GS}-V_T)^2,\\quad \\text{線形: } I_D = K\\left[(V_{GS}-V_T)V_{DS}-\\tfrac{1}{2}V_{DS}^2\\right]',
    purpose: '少ない電力での電流の開閉、増幅、論理回路。',
    validRange: 'しきい値電圧0.1～20 V。基板をソースにつないだ、長いチャネルの素子。',
    simplification: 'ゲートの容量、ボディダイオード、基板効果、速度飽和、しきい値以下の電流、温度変化、降伏、定格を無視する。応答は無限に速い。遮断中の漏れ電流は1 GΩの抵抗で表す。',
    misconception: 'MOSFETの飽和領域は、電流がほぼ一定になる領域を指す。バイポーラトランジスタの飽和領域(完全に導通した状態)とは意味が違う。',
    relatedWorlds: ['W06', 'W07', 'W09', 'W12'],
  },
  opamp: {
    kind: 'opamp', nameJa: 'オペアンプ', nameEn: 'Operational amplifier', prefix: 'U', category: 'アナログ',
    terminals: [{ id: 'o', label: '出力', dx: 40, dy: 0 }, { id: 'p', label: '+入力(非反転入力)', dx: -40, dy: 20 }, { id: 'm', label: '-入力(反転入力)', dx: -40, dy: -20 }],
    defaultRotation: 0,
    params: [
      { ...IDEAL_PARAM('モデル'), default: false, onLabel: '理想(利得が無限大)', offLabel: '非理想(利得、帯域、出力範囲が有限)' },
      { type: 'number', key: 'gain', label: '開ループ利得', unit: '', default: 100000.0, min: 1, max: 100000000.0, slider: { min: 100.0, max: 10000000.0, scale: 'log' } },
      { type: 'number', key: 'bandwidth', label: '利得帯域幅積', unit: 'Hz', default: 1000000.0, min: 1, max: 10000000000.0, slider: { min: 10000.0, max: 100000000.0, scale: 'log' } },
      { type: 'number', key: 'slewRate', label: 'スルーレート', unit: 'V/s', default: 500000.0, min: 1, max: 1000000000000.0, slider: { min: 10000.0, max: 100000000.0, scale: 'log' } },
      { type: 'number', key: 'highLimit', label: '出力の上限', unit: 'V', default: 12, min: 0, max: 1000, slider: { min: 0, max: 15, scale: 'linear', step: 0.5 } },
      { type: 'number', key: 'lowLimit', label: '出力の下限', unit: 'V', default: -12, min: -1000, max: 0, slider: { min: -15, max: 0, scale: 'linear', step: 0.5 } },
      { type: 'number', key: 'offsetVoltage', label: '入力オフセット電圧', unit: 'V', default: 0, min: -0.1, max: 0.1, slider: { min: -0.01, max: 0.01, scale: 'linear', step: 0.0005 } },
    ],
    principle: '2つの入力の電位差を、非常に大きな倍率で増幅する。出力を-入力へ戻す(負帰還)と、入力の差がほぼ0になるように出力が決まる。',
    mathModel: 'v_o = A(v_+-v_-)\\ (V_L\\le v_o\\le V_H),\\qquad \\text{理想: } v_+=v_-,\\ i_\\pm=0',
    purpose: '増幅、加算、積分、比較、発振、センサー信号の処理。',
    validRange: '負帰還をかけた増幅回路と、非理想モデルでの比較器・発振回路。',
    simplification: '電源端子を省略し、出力範囲を直接指定する。出力は接地を基準とする。入力電流、出力抵抗、最大出力電流、雑音、同相信号の影響を無視する。周波数特性は1次遅れとみなす。',
    misconception: '2つの入力の電位がいつも等しいわけではない。負帰還がかかり、出力が上限や下限に達していないときだけ、ほぼ等しくなる。',
    relatedWorlds: ['W07', 'W14'],
  },
  ground: {
    kind: 'ground',
    nameJa: '接地(基準電位)',
    nameEn: 'Ground / Reference',
    prefix: 'GND',
    category: '基本部品',
    terminals: [{ id: 'g', label: '基準', dx: 0, dy: 0 }],
    defaultRotation: 0,
    params: [],
    principle: '回路内の1点を電位0 Vの基準として選ぶ。',
    mathModel: 'V_{\\mathrm{ref}} = 0',
    purpose: '各節点の電位を数値で表すための基準を与える。',
    validRange: '複数配置した接地は、すべて同じ節点として扱う。',
    simplification: '接地配線の抵抗と電位差を無視する。',
    misconception: '回路図の接地は、必ずしも地球(大地)との接続を意味しない。',
    relatedWorlds: ['W01', 'W02', 'W18'],
  },
  ammeter: {
    kind: 'ammeter',
    nameJa: '電流計',
    nameEn: 'Ammeter',
    prefix: 'A',
    category: '測定器',
    terminals: TWO_TERMINALS('p', 'n', '+端子', '-端子'),
    defaultRotation: 0,
    params: [
      IDEAL_PARAM('モデル'),
      {
        type: 'number',
        key: 'internalResistance',
        label: '内部抵抗(非理想時)',
        unit: 'Ω',
        default: 1,
        min: 1e-3,
        max: 1e4,
        slider: { min: 0.1, max: 100, scale: 'log' },
      },
    ],
    principle: '測りたい電流を自分の中に通して測る。そのため回路を切り開いて直列に入れる。',
    mathModel: '\\text{理想: } v = 0,\\qquad \\text{非理想: } v = r_A\\,i',
    purpose: '枝電流の測定。+端子から-端子へ流れる向きを正とする。',
    validRange: '直流。測定範囲の上限は設けない。',
    simplification: '分解能、確度、ヒューズを無視する。',
    misconception: '並列に接続すると、理想電流計は導線と同じになり、短絡を起こす。',
    relatedWorlds: ['W02', 'W14'],
  },
  voltmeter: {
    kind: 'voltmeter',
    nameJa: '電圧計',
    nameEn: 'Voltmeter',
    prefix: 'VM',
    category: '測定器',
    terminals: TWO_TERMINALS('p', 'n', '+端子', '-端子'),
    defaultRotation: 0,
    params: [
      IDEAL_PARAM('モデル'),
      {
        type: 'number',
        key: 'internalResistance',
        label: '内部抵抗(非理想時)',
        unit: 'Ω',
        default: 1e7,
        min: 1,
        max: 1e9,
        slider: { min: 1e3, max: 1e8, scale: 'log' },
      },
    ],
    principle: '2点間の電位差を測る。回路に電流をほとんど流さないよう、並列に接続する。',
    mathModel: '\\text{理想: } i = 0,\\qquad \\text{非理想: } i = \\frac{v}{r_V}',
    purpose: '部品両端の電圧、節点間の電位差の測定。',
    validRange: '直流。測定範囲の上限は設けない。',
    simplification: '分解能、確度、入力容量を無視する。',
    misconception: '直列に入れると、理想電圧計は電流を止め、回路の動作を変えてしまう。',
    relatedWorlds: ['W02', 'W14'],
  },
  ohmmeter: {
    kind: 'ohmmeter',
    nameJa: '抵抗計',
    nameEn: 'Ohmmeter',
    prefix: 'OM',
    category: '測定器',
    terminals: TWO_TERMINALS('p', 'n', '端子1', '端子2'),
    defaultRotation: 0,
    params: [],
    principle: '測定器が内部から既知の電流を流し、生じた電圧との比から抵抗を求める。',
    mathModel: 'R_{\\mathrm{eq}} = \\frac{v_{\\mathrm{test}}}{i_{\\mathrm{test}}}',
    purpose: '2点間の合成抵抗の測定。電源を外した状態で使う。',
    validRange: '抵抗、スイッチ、測定器だけからなる回路。',
    simplification: '測定電流による発熱とリード線の抵抗を無視する。',
    misconception: '回路に組み込んだまま測ると、目的の抵抗だけでなく並列経路も含めた値になる。',
    relatedWorlds: ['W02', 'W14'],
  },
  port: {
    kind: 'port',
    nameJa: '測定点ラベル',
    nameEn: 'Node label',
    prefix: 'P',
    category: '補助',
    terminals: [{ id: 't', label: '測定点', dx: 0, dy: 0 }],
    defaultRotation: 0,
    params: [{ type: 'text', key: 'name', label: '名前', default: 'OUT' }],
    principle: '節点に名前を付ける。電流は流れない。',
    mathModel: 'i = 0',
    purpose: '出力点など、判定や説明の対象となる節点の明示。',
    validRange: '同じ名前のラベルどうしは接続されない。',
    simplification: 'なし。',
    misconception: '名前が同じでも、配線しない限り電気的にはつながらない。',
    relatedWorlds: ['W02'],
  },
  junction: {
    kind: 'junction',
    nameJa: '接続点',
    nameEn: 'Junction',
    prefix: 'J',
    category: '補助',
    terminals: [{ id: 't', label: '接続点', dx: 0, dy: 0 }],
    defaultRotation: 0,
    params: [],
    principle: '導線どうしをつなぐ点。ここで電流が分かれたり合流したりする。',
    mathModel: '\\sum_k i_k = 0',
    purpose: '配線の分岐。',
    validRange: '導線の抵抗を0とみなせる範囲。',
    simplification: '導線の抵抗を無視する。',
    misconception: '図の上で交差しているだけの線は接続されていない。黒丸がある点だけが接続点である。',
    relatedWorlds: ['W02'],
  },
};

/** 将来の実装候補。操作可能な部品とは別に「未実装」と表示する。 */
export const PLANNED_COMPONENTS: ReadonlyArray<{ category: string; names: string[]; phase: number }> = [
  { category: '受動素子', names: ['可変抵抗'], phase: 7 },
  { category: '信号源', names: ['パルス電圧源'], phase: 7 },
  { category: 'デジタル', names: ['論理ゲート', 'フリップフロップ'], phase: 7 },
  { category: '電気機器', names: ['変圧器', 'DCモーター', '仮想バッテリー'], phase: 9 },
];

export function defaultParams(kind: ComponentKind): Record<string, ParamValue> {
  return Object.fromEntries(COMPONENT_LIBRARY[kind].params.map((p) => [p.key, p.default]));
}

/** 不正な値の説明を返す。問題がなければnull。 */
export function validateParam(spec: ParamSpec, value: ParamValue | undefined): string | null {
  if (spec.type === 'boolean') return typeof value === 'boolean' ? null : `${spec.label}の指定が不正です。`;
  if (spec.type === 'text') {
    return typeof value === 'string' && value.trim() !== '' && value.length <= 12
      ? null
      : `${spec.label}は1～12文字で指定してください。`;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) return `${spec.label}が数値ではありません。`;
  if (value < spec.min || value > spec.max) {
    return `${spec.label}は${spec.min}～${spec.max} ${spec.unit}の範囲で指定してください。`;
  }
  return null;
}

export const numParam = (c: CircuitComponent, key: string): number => c.params[key] as number;

/** 部品定数の単位。数値でない項目ではnull。 */
export function paramUnit(kind: ComponentKind, key: string): Unit | null {
  const spec = COMPONENT_LIBRARY[kind].params.find((p) => p.key === key);
  return spec?.type === 'number' ? spec.unit : null;
}

/** 選んだモデルで使われる定数か。使わない定数は、画面に出さず、掃引の対象にもしない。 */
export function isParamUsed(c: Pick<CircuitComponent, 'kind' | 'params'>, key: string): boolean {
  if (c.kind === 'led') return key !== 'onResistance' || c.params.exponential !== true;
  if (c.kind === 'diode') return !['ideality', 'temperature'].includes(key) || c.params.exponential === true;
  if (c.kind === 'opamp') return key === 'ideal' || c.params.ideal !== true;
  return true;
}
