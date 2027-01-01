import { useMemo, useState } from 'react';
import { Chart, type ChartSeries } from '../../components/Chart';
import { hasAcSource, isBlind, type CircuitDocument } from '../../engine/circuit/types';
import { sampleAt, type TransientResult } from '../../engine/transient/simulateTransient';
import { formatSI, type Unit } from '../../engine/units/si';
import { dateStamp, downloadText } from '../../utils/download';
import { tableCsv } from './columns';
import { defaultChannels, describeDifference, energyBalance, scopeChannels, type Channel } from './scope';
import { useLab } from './store';
import { useTime } from './timeStore';

/** 線種で区別できる波形の数。 */
const MAX_CHANNELS = 3;
const AXIS_NAMES: Partial<Record<Unit, string>> = { V: '電圧', A: '電流', W: '電力', J: 'エネルギー' };

const UNIT_ORDER = Object.keys(AXIS_NAMES) as Unit[];

const pointsOf = (run: TransientResult, ch: Channel) =>
  run.samples.flatMap((s) => {
    const y = ch.read(s);
    return y === null ? [] : [{ x: s.t, y }];
  });

/** 仮想オシロスコープ。時間を横軸にした波形と、2つの時刻の差を読み取る。 */
export function ScopePanel({ run }: { run: TransientResult | null }) {
  const doc = useLab((s) => s.doc);
  const { t, mark, set } = useTime();
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [kept, setKept] = useState<{ run: TransientResult; doc: CircuitDocument } | null>(null);
  const channels = useMemo(() => (run?.status === 'ok' ? scopeChannels(doc, run) : []), [doc, run]);
  const active = useMemo(() => {
    const picked = chosen === null ? defaultChannels(channels, doc, MAX_CHANNELS) : chosen;
    // 電圧、電流、電力、エネルギーの順に並べる。
    return channels.filter((ch) => picked.includes(ch.key)).sort((a, b) => UNIT_ORDER.indexOf(a.unit) - UNIT_ORDER.indexOf(b.unit));
  }, [channels, chosen, doc]);
  const keptChannels = useMemo(() => (kept ? scopeChannels(kept.doc, kept.run) : []), [kept]);
  const keptLabel = kept ? describeDifference(kept.doc, doc, (v, u) => formatSI(v, u)) : '';

  const charts = useMemo(() => {
    if (!run) return [];
    return UNIT_ORDER.filter((u) => active.some((ch) => ch.unit === u)).map((unit) => ({
      unit,
      series: active.filter((ch) => ch.unit === unit).flatMap((ch): ChartSeries[] => {
        const slot = active.indexOf(ch);
        const old = kept && keptChannels.find((k) => k.key === ch.key);
        return [
          { label: ch.label, points: pointsOf(run, ch), markers: false, slot },
          ...(old ? [{ label: `${ch.label}(残した波形${keptLabel && `: ${keptLabel}`})`, points: pointsOf(kept.run, old).filter((p) => p.x <= run.duration), markers: false, slot, muted: true }] : []),
        ];
      }),
    }));
  }, [run, active, kept, keptChannels, keptLabel]);

  if (!run) return <p className="empty">コンデンサ、コイル、交流電源のどれかを配置すると、時間変化の波形を表示します。</p>;
  if (run.status !== 'ok') {
    const reason = run.diagnostics.find((d) => d.severity === 'error');
    return <p className="empty">波形を計算できません。{reason ? `${reason.message}${reason.advice}` : '「診断」で原因を確認してください。'}</p>;
  }

  const now = Math.min(t, run.duration);
  const sample = sampleAt(run, now)!;
  const markSample = mark !== null && mark <= run.duration ? sampleAt(run, mark) : null;
  const energy = isBlind(doc) ? null : energyBalance(doc, run, now);

  const frequencies = doc.components.filter((c) => c.enabled && c.kind === 'acsource').map((c) => c.params.frequency as number);
  const threePeriods = 3 / Math.min(...frequencies);

  const toggle = (key: string) => {
    const keys = active.map((ch) => ch.key);
    setChosen(keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]);
  };
  const save = () => {
    const header = ['時刻[s]', ...active.map((ch) => `${ch.label}[${ch.unit}]`)];
    downloadText(`electron-lab-waveform-${dateStamp()}.csv`, tableCsv([header, ...run.samples.map((s) => [s.t, ...active.map((ch) => ch.read(s))])]), 'text/csv;charset=utf-8');
  };

  return (
    <div className="graph scope">
      <div className="graph-controls">
        <table className="scope-values">
          <thead>
            <tr><th>波形</th><th>現在</th>{markSample && <th>Aとの差</th>}</tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">時刻</th>
              <td className="num">{formatSI(now, 's')}</td>
              {markSample && <td className="num">{formatSI(now - markSample.t, 's')}</td>}
            </tr>
            {active.map((ch) => {
              const value = ch.read(sample);
              const base = markSample ? ch.read(markSample) : null;
              return (
                <tr key={ch.key}>
                  <th scope="row">{ch.label}</th>
                  <td className="num">{formatSI(value, ch.unit)}</td>
                  {markSample && <td className="num">{value === null || base === null ? '-' : formatSI(value - base, ch.unit)}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="row">
          <button type="button" onClick={() => set({ mark: mark === null ? now : null })}>{mark === null ? 'この時刻をAにする' : 'Aを消す'}</button>
          <button type="button" onClick={() => setKept(kept ? null : { run, doc })}>{kept ? '残した波形を消す' : 'この波形を残して比べる'}</button>
          <button type="button" onClick={save} disabled={active.length === 0}>CSVで保存</button>
          {hasAcSource(doc) && Math.abs(run.duration / threePeriods - 1) > 1e-6 && (
            <button type="button" onClick={() => useLab.getState().change((d) => ({ ...d, transient: { duration: threePeriods } }))}>3周期分を表示</button>
          )}
        </div>
        <details>
          <summary>表示する波形({active.length}/{MAX_CHANNELS})</summary>
          <ul className="channel-list">
            {channels.map((ch) => {
              const on = active.includes(ch);
              return (
                <li key={ch.key}>
                  <label className="check">
                    <input type="checkbox" checked={on} disabled={!on && active.length >= MAX_CHANNELS} onChange={() => toggle(ch.key)} />
                    {ch.label}
                  </label>
                </li>
              );
            })}
          </ul>
        </details>
        {energy && (
          <details>
            <summary>エネルギーの収支(時刻0から現在)</summary>
            <dl className="readouts">
              <div><dt>電源が供給</dt><dd>{formatSI(energy.supplied, 'J')}</dd></div>
              <div><dt>抵抗などで消費</dt><dd>{formatSI(energy.lost, 'J')}</dd></div>
              <div><dt>コンデンサとコイルの増加分</dt><dd>{formatSI(energy.stored, 'J')}</dd></div>
            </dl>
          </details>
        )}
        <p className="note">グラフを押すと、その時刻へ移動します。</p>
      </div>
      {charts.length === 0 && <p className="empty">表示する波形を選んでください。</p>}
      {charts.map(({ unit, series }) => (
        <Chart
          key={unit}
          title={`${AXIS_NAMES[unit] ?? ''}の時間変化`}
          x={{ label: '時刻', unit: 's' }}
          y={{ label: AXIS_NAMES[unit] ?? '値', unit }}
          series={series}
          width={330}
          height={205}
          xRange={[0, run.duration]}
          cursor={now}
          mark={mark !== null && mark <= run.duration ? mark : null}
          onPick={(x) => set({ t: x, playing: false, ...(hasAcSource(doc) ? {} : { steady: false }) })}
        />
      ))}
    </div>
  );
}
