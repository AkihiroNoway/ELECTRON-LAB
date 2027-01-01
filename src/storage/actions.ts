import type { AnswerResult } from '../assessment/evaluate';
import { firstReview, reschedule } from '../assessment/review';
import type { Mission } from '../content/schema';
import { newId } from '../engine/circuit/build';
import { db } from './db';
import type { Attempt, MissionProgress, ReviewItem } from './types';

export const recordAttempt = (attempt: Omit<Attempt, 'id' | 'at'>): Promise<string> =>
  db.attempts.put({ id: newId('a'), at: Date.now(), ...attempt });

export const answerFields = (text: string, r: AnswerResult) => ({
  input: text,
  correct: r.correct,
  errorType: r.errorType,
  misconception: r.misconception,
});

export function newProgress(mission: Mission, now: number): MissionProgress {
  return {
    missionId: mission.id, stepId: mission.steps[0]!.id, done: [], skipped: [], circuits: {}, scenes: {}, predictions: {}, hints: {},
    memo: '', startedAt: now, completedAt: null, updatedAt: now,
  };
}

/** 進捗を更新する。必須の手順がすべて終わった時点で完了とし、復習を予定する。 */
export async function updateProgress(mission: Mission, change: (p: MissionProgress) => Partial<MissionProgress>): Promise<void> {
  await db.transaction('rw', db.progress, db.reviews, async () => {
    const now = Date.now();
    const current = (await db.progress.get(mission.id)) ?? newProgress(mission, now);
    const next: MissionProgress = { ...current, ...change(current), updatedAt: now };
    if (next.completedAt === null && mission.steps.every((s) => !s.required || next.done.includes(s.id))) {
      next.completedAt = now;
      for (const q of mission.reviewQuestions) {
        const item = firstReview(mission.id, q.id, now);
        if (!(await db.reviews.get(item.id))) await db.reviews.put(item);
      }
    }
    await db.progress.put(next);
  });
}

export const markDone = (mission: Mission, stepId: string): Promise<void> =>
  updateProgress(mission, (p) =>
    p.done.includes(stepId) ? {} : { done: [...p.done, stepId], skipped: p.skipped.filter((s) => s !== stepId) },
  );

export const answerReview = (item: ReviewItem, correct: boolean): Promise<string> =>
  db.reviews.put(reschedule(item, correct, Date.now()));
