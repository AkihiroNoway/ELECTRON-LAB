import type { ReviewItem } from '../storage/types';

/** 正解が続くほど間隔を広げる。誤答した場合は最初に戻す。 */
export const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const;

const DAY = 24 * 60 * 60 * 1000;

export function firstReview(missionId: string, questionId: string, now: number): ReviewItem {
  return {
    id: `${missionId}:${questionId}`,
    missionId,
    questionId,
    interval: 0,
    dueAt: now + REVIEW_INTERVAL_DAYS[0] * DAY,
    lastResult: null,
  };
}

export function reschedule(item: ReviewItem, correct: boolean, now: number): ReviewItem {
  const interval = correct ? Math.min(item.interval + 1, REVIEW_INTERVAL_DAYS.length - 1) : 0;
  return { ...item, interval, dueAt: now + REVIEW_INTERVAL_DAYS[interval]! * DAY, lastResult: correct };
}
