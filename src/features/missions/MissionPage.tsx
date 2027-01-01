import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { href } from '../../app/router';
import { useStudyTimer } from '../../app/useStudyTimer';
import { useWorkingCopy } from '../../app/useWorkingCopy';
import { FormulaCard } from '../../components/FormulaCard';
import { InlineText, RichText } from '../../components/Math';
import { formulaById } from '../../content/formulas';
import { MISSIONS } from '../../content/missions';
import type { Mission, MissionStep } from '../../content/schema';
import { WORLDS } from '../../content/worlds';
import { newProgress, updateProgress } from '../../storage/actions';
import { db } from '../../storage/db';
import type { MissionProgress } from '../../storage/types';
import { FieldShell } from '../fields/FieldShell';
import { emptyScene, useField } from '../fields/store';
import { LabShell } from '../laboratory/LabShell';
import { emptyDocument, useLab, type Restriction } from '../laboratory/store';
import { StepPanel } from './StepPanel';

/** この手順で使う回路を定義している手順。回路を指定しない手順は、直前の回路を引き継ぐ。 */
export function circuitOwner(mission: Mission, stepId: string): MissionStep | undefined {
  const index = mission.steps.findIndex((s) => s.id === stepId);
  return mission.steps.slice(0, index + 1).reverse().find((s) => s.circuit);
}

/** この手順で使う場の実験を定義している手順。 */
export function sceneOwner(mission: Mission, stepId: string): MissionStep | undefined {
  const index = mission.steps.findIndex((s) => s.id === stepId);
  return mission.steps.slice(0, index + 1).reverse().find((s) => s.scene);
}

const restrictionOf = (step: MissionStep): Restriction =>
  step.type === 'design'
    ? { allowedKinds: step.allowedKinds, partDefaults: step.partDefaults as Restriction['partDefaults'] }
    : { allowedKinds: step.tools, partDefaults: [] };

export function MissionPage({ mission }: { mission: Mission }) {
  const progress = useLiveQuery(() => db.progress.get(mission.id).then((p) => p ?? null), [mission.id]);
  useStudyTimer(mission.id);

  useEffect(() => {
    if (progress === null) void updateProgress(mission, () => ({}));
  }, [progress, mission]);

  if (!progress || progress.missionId !== mission.id) return <p className="empty page">読み込んでいます。</p>;
  // 教材の更新で手順IDが無くなった場合は、最初の手順から再開する。
  const step = mission.steps.find((s) => s.id === progress.stepId) ?? mission.steps[0]!;
  return <MissionWorkspace mission={mission} progress={progress} step={step} />;
}

type Tab = 'task' | 'explanation';

function MissionWorkspace({ mission, progress, step }: { mission: Mission; progress: MissionProgress; step: MissionStep }) {
  const [tab, setTab] = useState<Tab>('task');
  const Workspace = mission.steps.some((s) => s.scene) ? FieldWorkspace : CircuitWorkspace;
  return (
    <Workspace
      mission={mission}
      step={step}
      conceal={step.type === 'predict' && !step.questions.every((q) => progress.predictions[`${step.id}:${q.id}`])}
      left={<StepList mission={mission} progress={progress} current={step.id} />}
      right={
        <section aria-label="課題">
          <div className="tabs" role="tablist" aria-label="課題と解説">
            <button type="button" role="tab" aria-selected={tab === 'task'} onClick={() => setTab('task')}>課題</button>
            <button type="button" role="tab" aria-selected={tab === 'explanation'} onClick={() => setTab('explanation')}>詳細解説</button>
          </div>
          {tab === 'task' ? (
            <>
              {step.id === mission.steps[0]!.id && <Introduction mission={mission} />}
              <StepPanel key={`${mission.id}:${step.id}`} mission={mission} step={step} progress={progress} />
              {progress.completedAt !== null && <Completion mission={mission} progress={progress} />}
            </>
          ) : (
            <Explanation mission={mission} />
          )}
        </section>
      }
    />
  );
}

interface WorkspaceProps {
  mission: Mission;
  step: MissionStep;
  conceal: boolean;
  left: ReactNode;
  right: ReactNode;
}

function CircuitWorkspace({ mission, step, conceal, left, right }: WorkspaceProps) {
  const owner = circuitOwner(mission, step.id);
  const ownerId = owner?.id ?? null;

  useWorkingCopy(`${mission.id}/${ownerId}`, {
    open: async (cancelled) => {
      const latest = (await db.progress.get(mission.id)) ?? newProgress(mission, Date.now());
      if (!cancelled()) useLab.getState().load((ownerId && latest.circuits[ownerId]) || owner?.circuit || emptyDocument(), restrictionOf(step));
    },
    subscribe: (changed) => useLab.subscribe((s, previous) => s.doc !== previous.doc && changed()),
    save: () => {
      const { doc } = useLab.getState();
      if (ownerId) void updateProgress(mission, (p) => ({ circuits: { ...p.circuits, [ownerId]: doc } }));
    },
  });

  useEffect(() => useLab.getState().setRestriction(restrictionOf(step)), [step]);

  const reset = () => {
    if (owner?.circuit) useLab.getState().change(() => structuredClone(owner.circuit!));
  };
  return (
    <LabShell
      context={mission.id} stepId={step.id} conceal={conceal} left={left} right={right}
      toolbar={<><span className="divider" /><button type="button" onClick={reset} title="元に戻すで取り消せます">初期回路に戻す</button></>}
    />
  );
}

function FieldWorkspace({ mission, step, conceal, left, right }: WorkspaceProps) {
  const owner = sceneOwner(mission, step.id);
  const ownerId = owner?.id ?? null;

  useWorkingCopy(`${mission.id}/${ownerId}`, {
    open: async (cancelled) => {
      const latest = (await db.progress.get(mission.id)) ?? newProgress(mission, Date.now());
      if (!cancelled()) useField.getState().load((ownerId && latest.scenes[ownerId]) || owner?.scene || emptyScene('charges'));
    },
    subscribe: (changed) => useField.subscribe((s, previous) => s.scene !== previous.scene && changed()),
    save: () => {
      const { scene } = useField.getState();
      if (ownerId) void updateProgress(mission, (p) => ({ scenes: { ...p.scenes, [ownerId]: scene } }));
    },
  });

  const reset = () => {
    if (owner?.scene) useField.getState().change(() => structuredClone(owner.scene!));
  };
  return (
    <FieldShell
      context={mission.id} stepId={step.id} conceal={conceal} left={left} right={right}
      toolbar={<><span className="divider" /><button type="button" onClick={reset} title="元に戻すで取り消せます">初期条件に戻す</button></>}
    />
  );
}

function StepList({ mission, progress, current }: { mission: Mission; progress: MissionProgress; current: string }) {
  return (
    <section aria-label="手順">
      <h2>{mission.id} {mission.title}</h2>
      <ol className="steps">
        {mission.steps.map((s) => {
          const done = progress.done.includes(s.id);
          const skipped = progress.skipped.includes(s.id);
          const status = done ? '完了' : skipped ? 'スキップ' : s.required ? '必須' : '任意';
          return (
            <li key={s.id} className={done ? 'done' : ''}>
              <button
                type="button"
                aria-current={s.id === current ? 'step' : undefined}
                onClick={() => updateProgress(mission, () => ({ stepId: s.id }))}
              >
                <span>{s.title}</span>
                <small>{status}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Introduction({ mission }: { mission: Mission }) {
  const world = WORLDS.find((w) => w.id === mission.world);
  return (
    <div className="introduction">
      <p className="note">
        {world?.id} {world?.title}、難易度{mission.difficulty}/5、目安{mission.estimatedMinutes}分
        {mission.prerequisites.length > 0 && `、前提: ${mission.prerequisites.join('、')}`}
      </p>
      <RichText text={mission.background} />
      <details>
        <summary>到達目標と条件を見る</summary>
      <h3>到達目標</h3>
      <ul>{mission.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
      <h3>固定条件</h3>
      <ul>{mission.fixedConditions.map((c) => <li key={c}>{c}</li>)}</ul>
      <h3>変えられるもの</h3>
      <p>{mission.variables.join('、')}</p>
      </details>
    </div>
  );
}

const LEVELS = [
  ['intuitive', '直感的説明'],
  ['highSchool', '高校物理水準'],
  ['undergraduate', '大学基礎水準'],
  ['advanced', '大学専門水準'],
  ['practice', '設計・実務水準'],
] as const;

function Explanation({ mission }: { mission: Mission }) {
  const [level, setLevel] = useState<(typeof LEVELS)[number][0]>('intuitive');
  const e = mission.explanation;
  return (
    <div className="explanation">
      <p className="note">予測や設計の前に読むと答えが分かる部分があります。先に自分で試すことを勧めます。</p>
      <RichText text={e.summary} />
      <label className="field">
        説明の水準
        <select value={level} onChange={(ev) => setLevel(ev.target.value as typeof level)}>
          {LEVELS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <RichText text={e.levels[level]} />
      <h3>例題</h3>
      <div className="example">{e.example.map((line) => <p key={line}><InlineText text={line} /></p>)}</div>
      <h3>使う公式</h3>
      {e.formulas.map((id) => {
        const f = formulaById(id);
        return f && <FormulaCard key={id} formula={f} />;
      })}
      <h3>典型的な誤り</h3>
      <ul>{mission.commonMistakes.map((m) => <li key={m}><InlineText text={m} /></li>)}</ul>
      <h3>発展課題</h3>
      <RichText text={mission.advanced} />
      <h3>関連単元</h3>
      <ul>
        {mission.relatedUnits.map((id) => (
          <li key={id}><a href={href('curriculum', id)}>{id} {WORLDS.find((w) => w.id === id)?.title}</a></li>
        ))}
      </ul>
    </div>
  );
}

function Completion({ mission, progress }: { mission: Mission; progress: MissionProgress }) {
  const [memo, setMemo] = useState(progress.memo);
  const seconds = useLiveQuery(
    () => db.sessions.filter((s) => s.context === mission.id).toArray().then((l) => l.reduce((sum, s) => sum + s.seconds, 0)),
    [mission.id],
  );
  const next = useMemo(() => MISSIONS[MISSIONS.findIndex((m) => m.id === mission.id) + 1], [mission.id]);
  return (
    <section className="completion" aria-label="ミッション完了">
      <h2>ミッション完了</h2>
      <p>目安{mission.estimatedMinutes}分、実際の学習時間 約{Math.round((seconds ?? 0) / 60)}分。復習は明日から予定に入ります。</p>
      <label className="field">
        振り返り(今回理解できたこと、まだ説明できないこと)
        <textarea
          rows={4}
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
          onBlur={() => updateProgress(mission, () => ({ memo }))}
        />
      </label>
      {next ? (
        <a className="button primary" href={href('mission', next.id)}>次のミッション: {next.title}</a>
      ) : (
        <a className="button primary" href={href('review')}>実装済みのミッションはここまでです。復習へ進む</a>
      )}
    </section>
  );
}
