/**
 * 回路データの型。
 * 位置(x, y, rotation)は表示専用であり、電気的接続はwiresの端子参照だけで決まる。
 */

export type ComponentKind =
  | 'resistor'
  | 'vsource'
  | 'isource'
  | 'acsource'
  | 'switch'
  | 'led'
  | 'diode'
  | 'zener'
  | 'npn'
  | 'pnp'
  | 'nmos'
  | 'pmos'
  | 'opamp'
  | 'capacitor'
  | 'inductor'
  | 'ground'
  | 'ammeter'
  | 'voltmeter'
  | 'ohmmeter'
  | 'port'
  | 'junction';

export type Rotation = 0 | 90 | 180 | 270;
export type ParamValue = number | boolean | string;

/**
 * 部品の故障。表示値(params)はそのままで、解析には実際の状態を使う。
 * - open: 断線。電流が流れない。
 * - value: 部品定数が表示値からずれている。
 */
export type Fault = { type: 'open' } | { type: 'value'; param: string; value: number };

export interface CircuitComponent {
  id: string;
  kind: ComponentKind;
  label: string;
  x: number;
  y: number;
  rotation: Rotation;
  params: Record<string, ParamValue>;
  /** falseの部品は回路から取り外したものとして扱う。 */
  enabled: boolean;
  /** 課題で固定された部品。削除と無効化を禁止する。 */
  fixed?: boolean | undefined;
  /** 課題で変更を禁止したパラメータ名。 */
  lockedParams?: string[] | undefined;
  /** 部品定数を画面と記録に出さない(未知の値を推定する課題)。 */
  hidden?: boolean | undefined;
  /** 故障診断の課題で与える故障。 */
  fault?: Fault | undefined;
}

export interface TerminalRef {
  component: string;
  terminal: string;
}

export interface Wire {
  id: string;
  from: TerminalRef;
  to: TerminalRef;
}

export interface CircuitDocument {
  schemaVersion: 1;
  id: string;
  name: string;
  components: CircuitComponent[];
  wires: Wire[];
  /** 時間変化を計算する条件。コンデンサかコイルを含む回路で使う。 */
  transient?: { duration: number; /** 時刻0を、指定した初期値ではなく直流の動作点から始める。 */ fromSteady?: boolean | undefined } | undefined;
}

export type DiagnosticCode =
  | 'EMPTY_CIRCUIT'
  | 'MISSING_GROUND'
  | 'INVALID_PARAMETER'
  | 'BROKEN_REFERENCE'
  | 'UNWIRED_COMPONENT'
  | 'UNCONNECTED_TERMINAL'
  | 'FLOATING_NODES'
  | 'SHORTED_SOURCE'
  | 'CONFLICTING_SOURCES'
  | 'INDETERMINATE_LOOP'
  | 'CURRENT_SOURCE_OPEN'
  | 'SINGULAR_MATRIX'
  | 'NUMERICAL_ERROR'
  | 'ILL_CONDITIONED'
  | 'METER_UNDEFINED'
  | 'OHMMETER_POWERED'
  | 'DUPLICATE_PORT'
  | 'LED_NO_SOLUTION'
  | 'LED_NOT_UNIQUE'
  | 'LED_TOO_MANY'
  | 'LED_OVER_CURRENT'
  | 'CAPACITOR_JUMP'
  | 'INDUCTOR_JUMP'
  | 'TOO_MANY_STEPS'
  | 'SWITCH_NOT_OPERATED'
  | 'AC_NONLINEAR'
  | 'AC_RESONANCE'
  | 'AC_LARGE_SIGNAL'
  | 'CONTROL_FLOATING'
  | 'AMP_OUTPUT_TIED'
  | 'AMP_NO_FEEDBACK'
  | 'AMP_SATURATED'
  | 'NOT_CONVERGED'
  | 'UNSTABLE'
  | 'MULTIPLE_STATES';

export interface Diagnostic {
  code: DiagnosticCode;
  severity: 'error' | 'warning';
  message: string;
  /** 学習者が次に確認すべきこと。 */
  advice: string;
  componentIds: string[];
}

/**
 * 受動符号規約に従う部品の状態。
 * v = 第1端子の電位 - 第2端子の電位、i = 第1端子へ流れ込む電流、p = v * i。
 * p > 0 は消費、p < 0 は供給を表す。
 * 3端子の部品では、vとiはコレクタとエミッタ(ドレインとソース)の組、controlはベースとエミッタ(ゲートとソース)の組を表し、
 * pは両方の組の合計になる。オペアンプでは、vとiは出力と基準の組、controlは+入力と-入力の組を表す。
 */
export interface ElementState {
  v: number | null;
  i: number | null;
  p: number | null;
  control?: { v: number | null; i: number };
}

export interface SolutionQuality {
  /** 各節点のKCL残差を、その節点に出入りする電流の絶対値和で割った最大値。 */
  maxRelativeKclResidual: number;
  /** 全部品の電力和を、電力の絶対値和で割った値。 */
  relativePowerResidual: number;
  /** 平衡化後の係数行列の条件数の推定値。 */
  conditionEstimate: number;
}

export type OhmReading =
  | { status: 'value'; ohms: number }
  | { status: 'open' }
  | { status: 'invalid'; reason: string };

export interface SimulationResult {
  status: 'ok' | 'error';
  diagnostics: Diagnostic[];
  /** 端子キー("部品ID:端子ID")から節点番号への対応。 */
  terminalNode: Record<string, number>;
  /** 節点電位。基準電位とつながらない節点はnull。 */
  nodeVoltages: Array<number | null>;
  elements: Record<string, ElementState>;
  ohmReadings: Record<string, OhmReading>;
  quality: SolutionQuality | null;
}

/**
 * 値を伏せた部品か故障した部品を含む回路では、測定器の指示だけを見せる。
 * 内部の電位や電流を表示すると、測定せずに答えが分かってしまうため。
 */
export const isBlind = (doc: CircuitDocument): boolean => doc.components.some((c) => c.hidden || c.fault);

/** 交流電源を含む回路か。 */
export const hasAcSource = (doc: CircuitDocument): boolean => doc.components.some((c) => c.enabled && c.kind === 'acsource');

/** コンデンサ、コイル、交流電源のどれかを含み、値が時間とともに変わる回路か。 */
export const isDynamic = (doc: CircuitDocument): boolean =>
  hasAcSource(doc) || doc.components.some((c) => c.enabled && (c.kind === 'capacitor' || c.kind === 'inductor'));

export const METER_KINDS: readonly ComponentKind[] = ['ammeter', 'voltmeter', 'ohmmeter'];

export const terminalKey = (component: string, terminal: string): string => `${component}:${terminal}`;
