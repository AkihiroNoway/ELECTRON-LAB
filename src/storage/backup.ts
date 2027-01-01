import { db as defaultDb, type LabDatabase } from './db';
import { addLedModels, addScenes, addSwitchSchedules } from './migrate';
import { BACKUP_FORMAT, BACKUP_VERSION, backupSchema, type Backup } from './types';

export async function exportBackup(db: LabDatabase = defaultDb): Promise<Backup> {
  const [attempts, progress, circuits, measurements, explanations, reviews, sessions, fields] = await Promise.all([
    db.attempts.toArray(),
    db.progress.toArray(),
    db.circuits.toArray(),
    db.measurements.toArray(),
    db.explanations.toArray(),
    db.reviews.toArray(),
    db.sessions.toArray(),
    db.fields.toArray(),
  ]);
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: Date.now(),
    data: { attempts, progress, circuits, measurements, explanations, reviews, sessions, fields },
  };
}

/**
 * 旧バージョンの保存データを、1つ新しいバージョンの形へ変換する関数の表。
 * データ形式を変更したときは、BACKUP_VERSIONを上げて { 旧番号: 変換関数 } を追加する。
 */
const MIGRATIONS: Record<number, (raw: Record<string, unknown>) => Record<string, unknown>> = {
  // 版2は項目の追加だけなので、版1の内容はそのまま使える。
  1: (raw) => ({ ...raw, version: 2 }),
  // 版3でスイッチに増えた項目を、「切り替えない」として補う。
  2: (raw) => ({ ...addSwitchSchedules(raw), version: 3 }),
  // 版4は項目の追加だけである。
  3: (raw) => ({ ...raw, version: 4 }),
  4: (raw) => {
    const data = raw.data as { progress?: unknown } | undefined;
    const progress = Array.isArray(data?.progress) ? data.progress.map((p: unknown) => (typeof p === 'object' && p !== null ? addScenes(p) : p)) : data?.progress;
    return { ...raw, version: 5, data: { fields: [], ...data, progress } };
  },
  // 版6でLEDに、モデルの選択が増えた。
  5: (raw) => ({ ...addLedModels(raw), version: 6 }),
};

export type ParseBackupResult = { ok: true; backup: Backup } | { ok: false; error: string };

export function parseBackup(text: string): ParseBackupResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'JSONとして読み取れません。ファイルが壊れているか、別の形式です。' };
  }
  if (typeof raw !== 'object' || raw === null || (raw as { format?: unknown }).format !== BACKUP_FORMAT) {
    return { ok: false, error: 'ELECTRON LABの学習データではありません。' };
  }
  let current = raw as Record<string, unknown>;
  if (typeof current.version !== 'number') return { ok: false, error: 'データのバージョン番号がありません。' };
  if (current.version > BACKUP_VERSION) {
    return {
      ok: false,
      error: `新しいバージョン(${current.version})のデータです。このアプリはバージョン${BACKUP_VERSION}まで読み込めます。`,
    };
  }
  while ((current.version as number) < BACKUP_VERSION) {
    const migrate = MIGRATIONS[current.version as number];
    if (!migrate) return { ok: false, error: `バージョン${String(current.version)}のデータは変換できません。` };
    current = migrate(current);
  }
  const parsed = backupSchema.safeParse(current);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `データの内容が不正です(${issue?.path.join('.') ?? '不明な場所'})。読み込みを中止しました。` };
  }
  return { ok: true, backup: parsed.data };
}

/** 既存のデータに追加する。同じIDの項目だけを読み込んだ内容で上書きし、他は残す。 */
export async function importBackup(backup: Backup, db: LabDatabase = defaultDb): Promise<number> {
  const { data } = backup;
  await db.transaction('rw', db.tables, async () => {
    await db.attempts.bulkPut(data.attempts);
    await db.progress.bulkPut(data.progress);
    await db.circuits.bulkPut(data.circuits);
    await db.measurements.bulkPut(data.measurements);
    await db.explanations.bulkPut(data.explanations);
    await db.reviews.bulkPut(data.reviews);
    await db.sessions.bulkPut(data.sessions);
    await db.fields.bulkPut(data.fields);
  });
  return Object.values(data).reduce((sum, list) => sum + list.length, 0);
}
