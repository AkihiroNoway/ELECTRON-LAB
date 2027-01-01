import Dexie, { type EntityTable } from 'dexie';
import type { MeasurementRow } from '../assessment/evaluate';
import { addLedModels, addScenes, addSwitchSchedules } from './migrate';
import type { Attempt, MissionProgress, ReviewItem, SavedCircuit, SavedScene, SelfExplanation, StudySession } from './types';

/** 学習データはすべて端末内のIndexedDBに保存し、外部へ送信しない。 */
export class LabDatabase extends Dexie {
  attempts!: EntityTable<Attempt, 'id'>;
  progress!: EntityTable<MissionProgress, 'missionId'>;
  circuits!: EntityTable<SavedCircuit, 'id'>;
  measurements!: EntityTable<MeasurementRow, 'id'>;
  explanations!: EntityTable<SelfExplanation, 'id'>;
  reviews!: EntityTable<ReviewItem, 'id'>;
  sessions!: EntityTable<StudySession, 'id'>;
  fields!: EntityTable<SavedScene, 'id'>;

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
    this.version(3).upgrade(async (tx) => {
      for (const name of ['progress', 'circuits']) {
        await tx.table(name).toCollection().modify((value, ref) => {
          ref.value = addSwitchSchedules(value);
        });
      }
    });
    // 版4は部品の種類と、測定記録の省略できる項目が増えただけである。
    this.version(4);
    // 版5で、場の実験の保存先を加えた。
    this.version(5).stores({ fields: 'id, updatedAt' }).upgrade((tx) => tx.table('progress').toCollection().modify((value, ref) => {
      ref.value = addScenes(value);
    }));
    // 版6で、LEDにモデルの選択を加えた。
    this.version(6).upgrade(async (tx) => {
      for (const name of ['progress', 'circuits']) {
        await tx.table(name).toCollection().modify((value, ref) => {
          ref.value = addLedModels(value);
        });
      }
    });
  }
}

export const db = new LabDatabase();
