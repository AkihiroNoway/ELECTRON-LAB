import { useEffect, useState } from 'react';
import { MAX_DURATION, MIN_DURATION } from '../../engine/transient/simulateTransient';
import { formatSI, parseQuantity } from '../../engine/units/si';
import { useLab } from './store';
import { showsSteady, useTime } from './timeStore';

/** 1コマで進む割合。 */
const FRAME = 1 / 100;
const PACES = [4, 8, 20] as const;

/** 時刻の再生、一時停止、1コマ送り。 */
export function Transport({ duration, disabled }: { duration: number; disabled: boolean }) {
  const { t, playing, pace, set } = useTime();
  const now = Math.min(t, duration);

  // 再生の進み方は経過時間から決め、計算の刻みや画面の更新間隔には依存させない。
  useEffect(() => {
    if (!playing || disabled) return;
    let frame = 0;
    let last: number | null = null;
    const rate = pace === 'real' ? 1 : duration / pace;
    const tick = (at: number) => {
      const elapsed = last === null ? 0 : (at - last) / 1000;
      last = at;
      const next = Math.min(duration, useTime.getState().t + elapsed * rate);
      set(next >= duration ? { t: duration, playing: false } : { t: next });
      if (next < duration) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, disabled, pace, duration, set]);

  const move = (to: number) => set({ t: Math.min(duration, Math.max(0, to)), playing: false });
  const frameOf = Math.round(now / (duration * FRAME));

  return (
    <>
      <button
        type="button"
        className="primary"
        disabled={disabled}
        onClick={() => set(playing ? { playing: false } : { playing: true, t: now >= duration ? 0 : now })}
      >
        {playing ? '一時停止' : '再生'}
      </button>
      <button type="button" disabled={disabled} onClick={() => move(0)} aria-label="最初へ" title="最初へ">|◀</button>
      <button type="button" disabled={disabled} onClick={() => move((frameOf - 1) * FRAME * duration)} aria-label="1コマ戻る">◀</button>
      <button type="button" disabled={disabled} onClick={() => move((frameOf + 1) * FRAME * duration)} aria-label="1コマ進む">▶</button>
      <input
        type="range"
        aria-label="時刻"
        aria-valuetext={formatSI(now, 's')}
        min={0}
        max={1000}
        value={Math.round((now / duration) * 1000)}
        disabled={disabled}
        onChange={(e) => move((Number(e.target.value) / 1000) * duration)}
      />
    </>
  );
}

const speedText = (speed: number): string =>
  speed === 1 ? '実際の速さで再生します' : speed < 1 ? `実際の1/${Number((1 / speed).toPrecision(2))}の速さで再生します` : `実際の${Number(speed.toPrecision(2))}倍の速さで再生します`;

/** 全体を何秒かけて再生するか。 */
export function PaceSelect({ duration }: { duration: number }) {
  const { pace, set } = useTime();
  return (
    <label className="field inline">
      <span className="visually-hidden">再生にかける時間</span>
      <select
        title={speedText(pace === 'real' ? 1 : duration / pace)}
        value={String(pace)}
        onChange={(e) => set({ pace: e.target.value === 'real' ? 'real' : Number(e.target.value) })}
      >
        {PACES.map((p) => <option key={p} value={p}>{p}秒で再生</option>)}
        <option value="real">実際の速さ</option>
      </select>
    </label>
  );
}

/** 回路の時間変化の操作と、計算する時間の設定。 */
export function TimeBar({ duration, alternating, ready }: { duration: number; alternating: boolean; ready: boolean }) {
  const { t, steady: choice, set } = useTime();
  const steady = useLab((s) => showsSteady(choice, s.doc));
  // 直流の定常状態は時間によらず一定なので、時刻を操作する意味がない。
  const frozen = steady && !alternating;

  const fromSteady = useLab((s) => s.doc.transient?.fromSteady === true);

  return (
    <div className="time-bar" role="group" aria-label="時間の操作">
      <Transport duration={duration} disabled={!ready || frozen} />
      <output data-testid="time">{frozen ? '定常状態' : `t = ${formatSI(Math.min(t, duration), 's', 3)}`}</output>
      <DurationField duration={duration} />
      <PaceSelect duration={duration} />
      <label className="check" title={alternating ? '時刻0からの過渡的な変化が消えた後の、くり返しの波形です。回路図には実効値を表示します。' : '十分に時間がたった後の値を表示します。'}>
        <input type="checkbox" checked={steady} onChange={(e) => set({ steady: e.target.checked, playing: false })} />
        定常状態
      </label>
      {!steady && (
        <label className="check" title="時刻0の状態を、コンデンサとコイルの初期値ではなく、交流を加える前の直流の動作点とします。">
          <input
            type="checkbox" checked={fromSteady}
            onChange={(e) => useLab.getState().change((d) => ({ ...d, transient: { duration, ...(e.target.checked ? { fromSteady: true } : {}) } }))}
          />
          動作点から始める
        </label>
      )}
    </div>
  );
}

function DurationField({ duration }: { duration: number }) {
  const [text, setText] = useState(() => formatSI(duration, 's'));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setText(formatSI(duration, 's'));
    setError(null);
  }, [duration]);
  const commit = () => {
    if (text === formatSI(duration, 's')) return setError(null);
    const parsed = parseQuantity(text, 's');
    if (!parsed.ok) return setError(parsed.error);
    if (parsed.value < MIN_DURATION || parsed.value > MAX_DURATION) return setError('1 ns～100 ksの範囲で指定してください。');
    setError(null);
    useLab.getState().change((d) => ({ ...d, transient: { ...d.transient, duration: parsed.value } }));
  };
  return (
    <label className="field inline">
      長さ
      <input
        type="text"
        size={7}
        value={text}
        aria-invalid={error !== null}
        aria-label="計算する時間"
        title={error ?? '計算する時間の長さ。例: 50 ms'}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      {error && <span className="error-text" role="alert">{error}</span>}
    </label>
  );
}
