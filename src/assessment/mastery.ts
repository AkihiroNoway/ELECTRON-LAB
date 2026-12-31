import { missionById } from '../content/missions';
import type { SkillId } from '../content/schema';
import { SKILLS } from '../content/skills';
import type { Attempt } from '../storage/types';

/**
 * 習熟度の計算規則。
 * 1. 採点対象(設計、数値解答、選択問題、復習)の結果を、課題ごとに最新の1件だけ数える。
 * 2. 自力正解1点、ヒント1～3使用0.6点、ヒント4～5使用0.3点、誤答0点とする。
 * 3. 根拠となる課題が3件未満なら水準を判定せず、「評価不足」と表示する。
 */
export const MIN_EVIDENCE = 3;

export function attemptScore(attempt: Pick<Attempt, 'correct' | 'hintLevel'>): number {
  if (!attempt.correct) return 0;
  if (attempt.hintLevel === 0) return 1;
  return attempt.hintLevel <= 3 ? 0.6 : 0.3;
}

export type MasteryStatus = 'unassessed' | 'insufficient' | 'developing' | 'proficient' | 'strong';

export const MASTERY_LABEL: Record<MasteryStatus, string> = {
  unassessed: '未評価',
  insufficient: '評価不足',
  developing: '学習中',
  proficient: 'おおむね習得',
  strong: '習得',
};

export interface SkillMastery {
  skill: SkillId;
  name: string;
  status: MasteryStatus;
  /** 判定できる場合だけ0～1の値を持つ。 */
  score: number | null;
  evidence: Attempt[];
}

const GRADED: ReadonlySet<Attempt['type']> = new Set(['design', 'numeric', 'choice', 'diagnose', 'review']);

export function computeMastery(attempts: Attempt[]): SkillMastery[] {
  const latest = new Map<string, Attempt>();
  for (const a of [...attempts].sort((x, y) => x.at - y.at)) {
    if (GRADED.has(a.type)) latest.set(`${a.missionId}/${a.stepId}/${a.itemId}`, a);
  }
  const graded = [...latest.values()];
  return SKILLS.map(({ id, name }) => {
    const evidence = graded.filter((a) => a.skills.includes(id));
    if (evidence.length === 0) return { skill: id, name, status: 'unassessed', score: null, evidence };
    if (evidence.length < MIN_EVIDENCE) return { skill: id, name, status: 'insufficient', score: null, evidence };
    const score = evidence.reduce((sum, a) => sum + attemptScore(a), 0) / evidence.length;
    const status: MasteryStatus = score >= 0.85 ? 'strong' : score >= 0.6 ? 'proficient' : 'developing';
    return { skill: id, name, status, score, evidence };
  });
}

/** 誤概念に対応する誤答が、その後の正解で解消されていないものを返す。 */
export function possibleMisconceptions(attempts: Attempt[]): Array<{ id: string; count: number }> {
  const sorted = [...attempts].sort((a, b) => a.at - b.at);
  const open = new Map<string, number>();
  for (const a of sorted) {
    if (a.misconception && !a.correct) open.set(a.misconception, (open.get(a.misconception) ?? 0) + 1);
    // 誤概念の再確認問題に正解したら、候補から外す。
    if (a.type === 'misconception' && a.correct && a.stepId === 'recheck') open.delete(a.itemId);
  }
  return [...open].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
}

export const RANKS = [
  { name: 'Trainee', requirement: '開始時のランク' },
  { name: 'Laboratory Assistant', requirement: 'ミッションを1つ完了し、数値の予測または計算に1回以上自力で正解する' },
  { name: 'Junior Engineer', requirement: 'ミッション001～004をすべて完了し、設計課題を2つ以上ヒントなしで達成する' },
  { name: 'Circuit Designer', requirement: 'Junior Engineerの条件に加えて、ミッション005～008をすべて完了し、故障診断を2件以上ヒントなしで達成する' },
  { name: 'Electronics Engineer', requirement: '未実装の分野の評価が必要' },
  { name: 'Systems Engineer', requirement: '未実装の分野の評価が必要' },
  { name: 'Senior Engineer', requirement: '未実装の分野の評価が必要' },
  { name: 'Research Engineer', requirement: '未実装の分野の評価が必要' },
  { name: 'Principal Engineer', requirement: '未実装の分野の評価が必要' },
  { name: 'Chief Engineer', requirement: '未実装の分野の評価が必要' },
] as const;

/** 達成済みランクの番号。クリック数や滞在時間は使わない。 */
export function computeRank(attempts: Attempt[], completedMissions: string[]): number {
  const unaided = attempts.filter((a) => a.correct && a.hintLevel === 0);
  const numeric = unaided.some((a) => a.type === 'predict' || a.type === 'numeric');
  if (completedMissions.length === 0 || !numeric) return 0;
  const designs = new Set(unaided.filter((a) => a.type === 'design').map((a) => `${a.missionId}/${a.stepId}`));
  const completed = (...ids: string[]) => ids.every((id) => completedMissions.includes(id));
  if (!completed('M001', 'M002', 'M003', 'M004') || designs.size < 2) return 1;
  const diagnoses = new Set(unaided.filter((a) => a.type === 'diagnose').map((a) => `${a.missionId}/${a.stepId}`));
  return completed('M005', 'M006', 'M007', 'M008') && diagnoses.size >= 2 ? 3 : 2;
}

export interface Achievement {
  id: string;
  name: string;
  condition: string;
  earned: boolean;
}

export function computeAchievements(attempts: Attempt[], completedMissions: string[]): Achievement[] {
  const passed = attempts.filter((a) => a.correct);
  const designs = passed.filter((a) => a.type === 'design');
  const distinctDesigns = new Set(
    designs.filter((a) => a.missionId === 'M002' && a.stepId === 's5').map((a) => a.input),
  );
  return [
    {
      id: 'ohm', name: 'オームの法則を実験で確認した', condition: 'Mission 001を完了する',
      earned: completedMissions.includes('M001'),
    },
    {
      id: 'predict', name: '電力の変化を予測できた', condition: 'Mission 001で、10 Vのときの消費電力の予測を的中させる',
      earned: passed.some((a) => a.type === 'predict' && a.missionId === 'M001' && a.itemId === 'q2'),
    },
    {
      id: 'two-ways', name: '1つの仕様を2通りの回路で実現した', condition: 'Mission 002の150 Ωの課題を、抵抗の本数が異なる2通りの設計で達成する',
      earned: distinctDesigns.size >= 2,
    },
    {
      id: 'low-power', name: '性能を保ったまま消費電力を減らした', condition: 'Mission 003の設計課題を達成する',
      earned: designs.some((a) => a.missionId === 'M003'),
    },
    {
      id: 'robust', name: '負荷の変化に耐える回路を設計した', condition: 'Mission 004の設計課題(負荷に強い分圧回路)をヒントなしで達成する',
      earned: designs.some((a) => a.missionId === 'M004' && a.stepId === 's6' && a.hintLevel === 0),
    },
    {
      id: 'unknown', name: '未知の抵抗値を測定で突き止めた', condition: 'Mission 007で、測定値から未知の抵抗値を求める',
      earned: passed.some((a) => a.missionId === 'M007' && a.stepId === 's3' && a.itemId === 'q1'),
    },
    {
      id: 'diagnose', name: '測定を根拠に故障を特定した', condition: 'Mission 008の2件の故障診断を達成する',
      earned: new Set(passed.filter((a) => a.type === 'diagnose' && a.missionId === 'M008').map((a) => a.stepId)).size >= 2,
    },
  ];
}

export function misstepSummary(attempts: Attempt[]): Record<string, number> {
  const count: Record<string, number> = {};
  for (const a of attempts) if (!a.correct && a.errorType) count[a.errorType] = (count[a.errorType] ?? 0) + 1;
  return count;
}

export const describeTask = (a: Attempt): string => {
  const mission = missionById(a.missionId);
  const step = mission?.steps.find((s) => s.id === a.stepId);
  return `${a.missionId} ${step?.title ?? (a.type === 'review' ? '復習' : a.stepId)}`;
};
