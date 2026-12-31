import Dexie, { type EntityTable } from 'dexie';
import type { MeasurementRow } from '../assessment/evaluate';
import type { Attempt, MissionProgress, ReviewItem, SavedCircuit, SelfExplanation, StudySession } from './types';

/** 学習データはすべて端末内のIndexedDBに保存し、外部へ送信しない。 */
export class LabDatabase extends Dexie {
  attempts!: EntityTable<Attempt, 'id'>;
  progress!: EntityTable<MissionProgress, 'missionId'>;
  circuits!: EntityTable<SavedCircuit, 'id'>;
  measurements!: EntityTable<MeasurementRow, 'id'>;
  explanations!: EntityTable<SelfExplanation, 'id'>;
  reviews!: EntityTable<ReviewItem, 'id'>;
  sessions!: EntityTable<StudySession, 'id'>;

  constructor(name = 'electron-lab') {
    super(name);
    this.version(1).stores({
      attempts: 'id, at, missionId',
      progress: 'missionId',
      circuits: 'id, updatedAt',
      measurements: 'id, at, context',
      explanations: 'id, at, missionId',
      reviews: 'id, dueAt',
      sessions: 'id, at',
    });
    // 版2は値の種類が増えただけで、索引も既存の内容も変わらない(types.tsのBACKUP_VERSIONを参照)。
    this.version(2);
  }
}

export const db = new LabDatabase();
