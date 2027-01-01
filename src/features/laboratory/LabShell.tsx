import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, type ReactNode } from 'react';
import { useSettings } from '../../app/settings';
import { isDynamic, type SimulationResult } from '../../engine/circuit/types';
import { simulateDc } from '../../engine/dc/simulate';
import { circuitAt, DEFAULT_DURATION, simulateTransient, snapshot, type TransientResult } from '../../engine/transient/simulateTransient';
import { db } from '../../storage/db';
import { BottomPanel } from './BottomPanel';
import { Canvas } from './Canvas';
import { Inspector } from './Inspector';
import { Palette, ViewOptions } from './Palette';
import { GRID } from './geometry';
import { useLab } from './store';
import { TimeBar } from './TimeBar';
import { useTime } from './timeStore';

interface LabResult {
  /** 表示している時刻の状態。計算を停止しているときはnull。 */
  sim: SimulationResult | null;
  /** 時間変化の計算結果。コンデンサもコイルもない回路ではnull。 */
  run: TransientResult | null;
  /** 記録に付ける時刻。直流の値を表示しているときはnull。 */
  time: number | null;
}

/** 編集中の回路の解析結果。時刻が変わっても、時間変化の計算はやり直さない。 */
function useSimulation(): LabResult {
  const doc = useLab((s) => s.doc);
  const running = useLab((s) => s.running);
  const t = useTime((s) => s.t);
  const steady = useTime((s) => s.steady);
  const dynamic = isDynamic(doc);
  const run = useMemo(() => (running && dynamic ? simulateTransient(doc) : null), [doc, running, dynamic]);
  const dc = useMemo(() => (running && (!dynamic || steady) ? simulateDc(doc) : null), [doc, running, dynamic, steady]);
  return useMemo(() => {
    if (dc || !run) return { sim: dc, run, time: null };
    const time = Math.min(t, run.duration);
    return { sim: snapshot(run, doc, time), run, time };
  }, [dc, run, doc, t]);
}

const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

function useShortcuts() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      const lab = useLab.getState();
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      const arrows: Record<string, [number, number]> = {
        arrowleft: [-GRID, 0], arrowright: [GRID, 0], arrowup: [0, -GRID], arrowdown: [0, GRID],
      };
      if (command && key === 'z') (event.shiftKey ? lab.redo : lab.undo)();
      else if (command && key === 'y') lab.redo();
      else if (command && key === 'c') {
        // 文字列を選択しているときは、ブラウザ標準のコピーを優先する。
        if (lab.selection.length === 0 || window.getSelection()?.toString()) return;
        lab.copy();
      } else if (command && key === 'v') lab.paste();
      else if (command || event.altKey) return;
      else if (key === 'delete' || key === 'backspace') lab.deleteSelection();
      else if (key === 'r') lab.rotateSelection();
      else if (key === 'escape') {
        lab.setPlacing(null);
        lab.setWiring(null);
      } else if (arrows[key] && lab.selection.length > 0) lab.moveSelection(...arrows[key]);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

interface LabShellProps {
  /** 記録の保存先となる、ミッションIDまたは'lab'。 */
  context: string;
  stepId: string | null;
  /** 予測を記録する前に、時間変化の答えを見せない。 */
  conceal?: boolean;
  toolbar?: ReactNode;
  left?: ReactNode;
  right: ReactNode;
}

export function LabShell({ context, stepId, conceal = false, toolbar, left, right }: LabShellProps) {
  const s = useSettings();
  const { sim, run, time } = useSimulation();
  const doc = useLab((l) => l.doc);
  const loadCount = useLab((l) => l.loadCount);
  const dynamic = isDynamic(doc);
  useEffect(() => useTime.getState().reset(), [loadCount]);
  // スイッチの表示は、表示している時刻の状態に合わせる。
  const operated = run === null || time === null ? 0 : run.events.filter((at) => at <= time).length;
  const shownDoc = useMemo(
    () => (operated === 0 || !run ? doc : circuitAt(doc, run.events[operated - 1]!)),
    [doc, run, operated],
  );
  useShortcuts();
  const rows = useLiveQuery(() => db.measurements.where('context').equals(context).sortBy('at'), [context]) ?? [];
  const canUndo = useLab((l) => l.past.length > 0);
  const canRedo = useLab((l) => l.future.length > 0);
  const hasSelection = useLab((l) => l.selection.length > 0);
  const canDelete = useLab((l) => l.selection.length > 0 || l.selectedWire !== null);
  const canPaste = useLab((l) => l.clipboard.length > 0);
  const running = useLab((l) => l.running);
  const lab = useLab.getState();
  const error = sim?.diagnostics.find((d) => d.severity === 'error');
  const warnings = sim?.diagnostics.filter((d) => d.severity === 'warning') ?? [];

  return (
    <div className="lab">
      <div className="toolbar" role="toolbar" aria-label="回路の操作">
        <button type="button" onClick={lab.undo} disabled={!canUndo} title="Ctrl+Z">元に戻す</button>
        <button type="button" onClick={lab.redo} disabled={!canRedo} title="Ctrl+Y">やり直す</button>
        <span className="divider" />
        <button type="button" onClick={lab.rotateSelection} disabled={!hasSelection} title="Rキー">回転</button>
        <button type="button" onClick={lab.copy} disabled={!hasSelection} title="Ctrl+C">コピー</button>
        <button type="button" onClick={lab.paste} disabled={!canPaste} title="Ctrl+V">貼り付け</button>
        <button type="button" onClick={lab.deleteSelection} disabled={!canDelete} title="Deleteキー">削除</button>
        <span className="divider" />
        <button type="button" aria-pressed={running} onClick={() => lab.setRunning(!running)}>
          {running ? '計算を停止' : '計算を開始'}
        </button>
        {toolbar}
        <span className="spacer" />
        <button type="button" aria-pressed={s.leftOpen} onClick={() => s.update({ leftOpen: !s.leftOpen })}>左欄</button>
        <button type="button" aria-pressed={s.bottomOpen} onClick={() => s.update({ bottomOpen: !s.bottomOpen })}>下欄</button>
        <button type="button" aria-pressed={s.rightOpen} onClick={() => s.update({ rightOpen: !s.rightOpen })}>右欄</button>
      </div>

      <div className="lab-main">
        {s.leftOpen && (
          <>
            <aside className="panel left" style={{ width: s.leftWidth }} aria-label="部品と表示">
              {left}
              <Palette />
              <ViewOptions />
            </aside>
            <Splitter label="左欄の幅" axis="x" value={s.leftWidth} min={170} max={360} direction={1} onChange={(leftWidth) => s.update({ leftWidth })} />
          </>
        )}
        <div className="center">
          <div className="status-line" role="status" data-testid="sim-status">
            {!sim && <span className="state stopped">停止中</span>}
            {sim?.status === 'ok' && (
              <span className="state ok">
                計算済み{warnings.length > 0 && `(注意${warnings.length}件: ${warnings[0]!.message})`}
              </span>
            )}
            {error && (
              <span className="state error">
                <strong>{error.message}</strong> {error.advice}
              </span>
            )}
          </div>
          {dynamic && !conceal && <TimeBar duration={doc.transient?.duration ?? DEFAULT_DURATION} ready={run?.status === 'ok'} />}
          <Canvas sim={sim} run={run} shownDoc={shownDoc} />
          {s.bottomOpen && (
            <>
              <Splitter label="下欄の高さ" axis="y" value={s.bottomHeight} min={120} max={480} direction={-1} onChange={(bottomHeight) => s.update({ bottomHeight })} />
              <div className="panel bottom" style={{ height: s.bottomHeight }}>
                <BottomPanel conceal={conceal} sim={sim} run={run} time={time} rows={rows} context={context} stepId={stepId} />
              </div>
            </>
          )}
        </div>
        {s.rightOpen && (
          <>
            <Splitter label="右欄の幅" axis="x" value={s.rightWidth} min={280} max={620} direction={-1} onChange={(rightWidth) => s.update({ rightWidth })} />
            <aside className="panel right" style={{ width: s.rightWidth }} aria-label="設定と課題">
              <Inspector sim={sim} />
              {right}
            </aside>
          </>
        )}
      </div>
    </div>
  );
}

function Splitter({ label, axis, value, min, max, direction, onChange }: {
  label: string;
  axis: 'x' | 'y';
  value: number;
  min: number;
  max: number;
  direction: 1 | -1;
  onChange: (value: number) => void;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div
      className={`splitter ${axis}`}
      role="separator"
      aria-label={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      onPointerDown={(e) => {
        const target = e.currentTarget;
        const origin = axis === 'x' ? e.clientX : e.clientY;
        target.setPointerCapture(e.pointerId);
        const move = (m: PointerEvent) => onChange(clamp(value + direction * ((axis === 'x' ? m.clientX : m.clientY) - origin)));
        const up = () => {
          target.removeEventListener('pointermove', move);
          target.removeEventListener('pointerup', up);
          target.removeEventListener('pointercancel', up);
        };
        target.addEventListener('pointermove', move);
        target.addEventListener('pointerup', up);
        target.addEventListener('pointercancel', up);
      }}
      onKeyDown={(e) => {
        const step = { ArrowLeft: -20, ArrowUp: -20, ArrowRight: 20, ArrowDown: 20 }[e.key];
        if (step === undefined) return;
        e.preventDefault();
        e.stopPropagation();
        onChange(clamp(value + direction * step));
      }}
    />
  );
}
