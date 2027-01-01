import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSettings } from '../../app/settings';
import { createFieldRow, type MeasurementRow } from '../../assessment/evaluate';
import { Chart } from '../../components/Chart';
import { Formula } from '../../components/Math';
import { newId } from '../../engine/circuit/build';
import { generatorEmf, generatorFlux, magnetEmf, magnetFlux } from '../../engine/electromagnetism/motion';
import { FIELD_KINDS, generatorOf, magnetOf, magnetPosition, measureScene, sceneDuration, sceneWarnings, type FieldScene } from '../../engine/electromagnetism/scene';
import { formatSI } from '../../engine/units/si';
import { db } from '../../storage/db';
import { Graph, Records } from '../laboratory/BottomPanel';
import { buildColumns, type Column } from '../laboratory/columns';
import { ComparePanel } from '../laboratory/ComparePanel';
import { isTyping, Splitter } from '../laboratory/LabShell';
import { PaceSelect, Transport } from '../laboratory/TimeBar';
import { useTime } from '../laboratory/timeStore';
import { FieldCanvas } from './FieldCanvas';
import { FieldControls } from './FieldControls';
import { useField } from './store';

interface FieldShellProps {
  context: string;
  stepId: string | null;
  /** 予測を記録する前に、答えになる値と図を見せない。 */
  conceal?: boolean;
  toolbar?: ReactNode;
  left?: ReactNode;
  right: ReactNode;
}

const CONCEALED = '予測を記録すると、測定値を見られます。';

/** 場の実験の画面。左に条件、中央に図と記録、右に課題や手引きを置く。 */
export function FieldShell({ context, stepId, conceal = false, toolbar, left, right }: FieldShellProps) {
  const s = useSettings();
  const scene = useField((f) => f.scene);
  const loadCount = useField((f) => f.loadCount);
  const canUndo = useField((f) => f.past.length > 0);
  const canRedo = useField((f) => f.future.length > 0);
  const { undo, redo } = useField.getState();
  const duration = sceneDuration(scene);
  const time = useTime((x) => Math.min(x.t, duration ?? 0));
  useEffect(() => useTime.getState().reset(), [loadCount]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || !(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      (key === 'y' || e.shiftKey ? redo : undo)();
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);
  const all = useLiveQuery(() => db.measurements.where('context').equals(context).sortBy('at'), [context]);
  const rows = useMemo(() => (all ?? []).filter((r) => r.scene === scene.kind), [all, scene.kind]);
  const warnings = useMemo(() => sceneWarnings(scene), [scene]);

  return (
    <div className="lab">
      <div className="toolbar" role="toolbar" aria-label="実験の操作">
        <button type="button" onClick={undo} disabled={!canUndo} title="Ctrl+Z">元に戻す</button>
        <button type="button" onClick={redo} disabled={!canRedo} title="Ctrl+Y">やり直す</button>
        {toolbar}
        <span className="spacer" />
        <button type="button" aria-pressed={s.leftOpen} onClick={() => s.update({ leftOpen: !s.leftOpen })}>左欄</button>
        <button type="button" aria-pressed={s.bottomOpen} onClick={() => s.update({ bottomOpen: !s.bottomOpen })}>下欄</button>
        <button type="button" aria-pressed={s.rightOpen} onClick={() => s.update({ rightOpen: !s.rightOpen })}>右欄</button>
      </div>
      <div className="lab-main">
        {s.leftOpen && (
          <>
            <aside className="panel left" style={{ width: s.leftWidth }} aria-label="実験の設定">
              {left}
              <FieldControls />
            </aside>
            <Splitter label="左欄の幅" axis="x" value={s.leftWidth} min={170} max={360} direction={1} onChange={(leftWidth) => s.update({ leftWidth })} />
          </>
        )}
        <div className="center">
          <div className="status-line" role="status" data-testid="field-status">
            {warnings.length > 0 ? <span className="state error">{warnings.join(' ')}</span> : <span className="state ok">{FIELD_KINDS[scene.kind].classification}</span>}
          </div>
          {duration !== null && !conceal && (
            <div className="time-bar" role="group" aria-label="時間の操作">
              <Transport duration={duration} disabled={false} />
              <output data-testid="time">t = {formatSI(time, 's', 3)}</output>
              <PaceSelect duration={duration} />
            </div>
          )}
          <FieldCanvas scene={scene} time={time} conceal={conceal} />
          {s.bottomOpen && (
            <>
              <Splitter label="下欄の高さ" axis="y" value={s.bottomHeight} min={120} max={480} direction={-1} onChange={(bottomHeight) => s.update({ bottomHeight })} />
              <div className="panel bottom" style={{ height: s.bottomHeight }}>
                <FieldResults scene={scene} time={time} duration={duration} rows={rows} conceal={conceal} context={context} stepId={stepId} />
              </div>
            </>
          )}
        </div>
        {s.rightOpen && (
          <>
            <Splitter label="右欄の幅" axis="x" value={s.rightWidth} min={280} max={620} direction={-1} onChange={(rightWidth) => s.update({ rightWidth })} />
            <aside className="panel right" style={{ width: s.rightWidth }} aria-label="課題と手引き">{right}</aside>
          </>
        )}
      </div>
    </div>
  );
}

const TABS = [['now', '測定値'], ['records', '測定記録'], ['graph', 'グラフ'], ['compare', '記録の比較'], ['basis', '計算の根拠']] as const;

function FieldResults({ scene, time, duration, rows, conceal, context, stepId }: {
  scene: FieldScene;
  time: number;
  duration: number | null;
  rows: MeasurementRow[];
  conceal: boolean;
  context: string;
  stepId: string | null;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('now');
  const columns = useMemo(() => buildColumns(rows), [rows]);
  // 一度も変えていない条件は、表の列にせずまとめて示す。
  const same = (c: Column) => c.role === 'condition' && rows.every((r) => c.get(r) === c.get(rows[0]!));
  const varied = columns.filter((c) => !same(c));
  const constant = columns.filter(same);
  const x = varied.find((c) => c.role === 'condition');
  const y = varied.find((c) => c.role === 'reading');
  const record = () => db.measurements.put(createFieldRow(newId('m'), Date.now(), context, stepId, useField.getState().scene, duration === null ? null : time));

  return (
    <div className="bottom-panel">
      <div className="tabs" role="tablist" aria-label="実験結果">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}{id === 'records' && `(${rows.length})`}</button>
        ))}
        <span className="spacer" />
        <button type="button" className="primary" onClick={record} disabled={conceal}>現在の値を記録</button>
      </div>
      <div className="tab-body" role="tabpanel">
        {tab === 'now' && (conceal ? <p className="empty">{CONCEALED}</p> : <Now scene={scene} time={time} />)}
        {tab === 'records' && (
          <>
            <Records rows={rows} columns={varied} />
            {constant.length > 0 && <p className="note">すべての記録で同じ条件: {constant.map((c) => `${c.label} ${formatSI(c.get(rows[0]!), c.unit)}`).join('、')}</p>}
          </>
        )}
        {tab === 'graph' && (rows.length < 2 || !x || !y
          ? <p className="empty">条件を変えた記録が2件以上あると、関係をグラフで確認できます。</p>
          : <Graph key={scene.kind} rows={rows} columns={columns} initial={{ x: x.key, y: y.key }} />)}
        {tab === 'compare' && <ComparePanel rows={rows} columns={columns} />}
        {tab === 'basis' && <Basis scene={scene} />}
      </div>
    </div>
  );
}

const SAMPLES = 240;

function Now({ scene, time }: { scene: FieldScene; time: number }) {
  const duration = sceneDuration(scene);
  const waves = useMemo(() => {
    if (duration === null || (scene.kind !== 'magnet' && scene.kind !== 'generator')) return null;
    const ts = Array.from({ length: SAMPLES + 1 }, (_, k) => (duration * k) / SAMPLES);
    const flux = (t: number) => (scene.kind === 'magnet' ? magnetFlux(magnetOf(scene), magnetPosition(scene, t)) : generatorFlux(generatorOf(scene), t));
    const emf = (t: number) => (scene.kind === 'magnet' ? magnetEmf(magnetOf(scene), magnetPosition(scene, t), scene.params.speed!) : generatorEmf(generatorOf(scene), t));
    return { flux: ts.map((x) => ({ x, y: flux(x) })), emf: ts.map((x) => ({ x, y: emf(x) })) };
  }, [scene, duration]);
  const pick = (t: number) => useTime.getState().set({ t, playing: false });
  const chart = (title: string, unit: string, points: Array<{ x: number; y: number }>) => (
    <Chart
      title={title} x={{ label: '時刻', unit: 's' }} y={{ label: title, unit }} width={330} height={175}
      xRange={[0, duration!]} cursor={time} onPick={pick} series={[{ label: title, markers: false, points }]}
    />
  );
  return (
    <div className="field-now">
      <dl className="readouts">
        {measureScene(scene, time).map((m) => (
          <div key={m.key} data-measure={m.key}><dt>{m.label}{m.value === null && m.reason && <small> {m.reason}</small>}</dt><dd>{formatSI(m.value, m.unit)}</dd></div>
        ))}
      </dl>
      {waves && chart('1巻を貫く磁束', 'Wb', waves.flux)}
      {waves && chart('誘導起電力', 'V', waves.emf)}
    </div>
  );
}

function Basis({ scene }: { scene: FieldScene }) {
  const kind = FIELD_KINDS[scene.kind];
  return (
    <dl className="about">
      <dt>モデルの分類</dt><dd>{kind.classification}</dd>
      <dt>使った式</dt><dd>{kind.equations.map((e) => <Formula key={e} latex={e} block />)}</dd>
      <dt>前提</dt><dd>{kind.assumptions}</dd>
      <dt>無視した現象</dt><dd>{kind.ignored}</dd>
      <dt>図の見方</dt><dd>{kind.picture}</dd>
    </dl>
  );
}
