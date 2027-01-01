import { create } from 'zustand';
import { acOf } from '../../assessment/evaluate';
import { hasAcSource, type CircuitDocument, type ComponentKind } from '../../engine/circuit/types';

/** 時間変化のある回路で、画面に表示している時刻。回路の編集とは別に扱い、「元に戻す」の対象にしない。 */
interface TimeState {
  /** 表示している時刻[s]。 */
  t: number;
  playing: boolean;
  /** 全体を何秒かけて再生するか。'real'は実際の速さ。 */
  pace: number | 'real';
  /** trueなら、十分に時間がたった後の状態を表示する。nullなら、回路に合わせて決める。 */
  steady: boolean | null;
  /** 差を読み取るための基準の時刻。 */
  mark: number | null;
  set: (values: Partial<Omit<TimeState, 'set' | 'reset'>>) => void;
  reset: () => void;
}

export const useTime = create<TimeState>((set) => ({
  t: 0,
  playing: false,
  pace: 8,
  steady: null,
  mark: null,
  set: (values) => set(values),
  reset: () => set({ t: 0, playing: false, steady: null, mark: null }),
}));

const NONLINEAR: readonly ComponentKind[] = ['led', 'diode', 'zener', 'npn', 'pnp', 'nmos', 'pmos'];

/** 正帰還で2つの状態を取るオペアンプ。状態が切り替わる波形は、1つの動作点の近くの近似では表せない。 */
const switches = (doc: CircuitDocument): boolean =>
  doc.components.some((c) => c.enabled && c.kind === 'opamp') && acOf(doc).diagnostics.some((d) => d.code === 'MULTIPLE_STATES' || d.code === 'AMP_NO_FEEDBACK');

/** 交流の回路では、選ばない限り定常状態を表示する。小信号の近似になるダイオードやトランジスタの回路は、実際の波形が分かるように除く。 */
export const showsSteady = (choice: boolean | null, doc: CircuitDocument): boolean =>
  choice ?? (hasAcSource(doc) && !doc.components.some((c) => c.enabled && NONLINEAR.includes(c.kind)) && !switches(doc));
