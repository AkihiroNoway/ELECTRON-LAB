import { create } from 'zustand';

/** 時間変化のある回路で、画面に表示している時刻。回路の編集とは別に扱い、「元に戻す」の対象にしない。 */
interface TimeState {
  /** 表示している時刻[s]。 */
  t: number;
  playing: boolean;
  /** 全体を何秒かけて再生するか。'real'は実際の速さ。 */
  pace: number | 'real';
  /** trueなら、十分に時間がたった後の状態を表示する。 */
  steady: boolean;
  /** 差を読み取るための基準の時刻。 */
  mark: number | null;
  set: (values: Partial<Omit<TimeState, 'set' | 'reset'>>) => void;
  reset: () => void;
}

export const useTime = create<TimeState>((set) => ({
  t: 0,
  playing: false,
  pace: 8,
  steady: false,
  mark: null,
  set: (values) => set(values),
  reset: () => set({ t: 0, playing: false, steady: false, mark: null }),
}));
