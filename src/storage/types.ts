import { z } from 'zod';
import { circuitDocumentSchema, fieldSceneSchema, skillId, unitSchema } from '../content/schema';

/** 端末内に保存するデータの型。読込み時にも同じスキーマで検証する。 */

export const attemptSchema = z.object({
  id: z.string(),
  at: z.number(),
  missionId: z.string(),
  stepId: z.string(),
  /** 設問番号、または誤概念のID。 */
  itemId: z.string(),
  type: z.enum(['predict', 'design', 'numeric', 'choice', 'diagnose', 'review', 'misconception']),
  input: z.string(),
  correct: z.boolean(),
  hintLevel: z.number().int().min(0).max(5),
  confidence: z.enum(['low', 'middle', 'high']).nullable(),
  errorType: z.enum(['prefix', 'sign', 'concept', 'calculation']).nullable(),
  misconception: z.string().nullable(),
  skills: z.array(skillId),
});
export type Attempt = z.infer<typeof attemptSchema>;
export type Confidence = NonNullable<Attempt['confidence']>;

export const progressSchema = z.object({
  missionId: z.string(),
  stepId: z.string(),
  done: z.array(z.string()),
  skipped: z.array(z.string()),
  /** 手順ごとの作業中の回路。 */
  circuits: z.record(z.string(), circuitDocumentSchema),
  /** 手順ごとの、作業中の場の実験。 */
  scenes: z.record(z.string(), fieldSceneSchema),
  /** "手順ID:設問ID"をキーとする予測値。 */
  predictions: z.record(z.string(), z.object({ value: z.number(), confidence: z.enum(['low', 'middle', 'high']) })),
  hints: z.record(z.string(), z.number().int().min(0).max(5)),
  memo: z.string(),
  startedAt: z.number(),
  completedAt: z.number().nullable(),
  updatedAt: z.number(),
});
export type MissionProgress = z.infer<typeof progressSchema>;

export const savedCircuitSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(80),
  doc: circuitDocumentSchema,
  updatedAt: z.number(),
});
export type SavedCircuit = z.infer<typeof savedCircuitSchema>;

export const savedSceneSchema = z.object({ id: z.string(), name: z.string().min(1).max(80), scene: fieldSceneSchema, updatedAt: z.number() });
export type SavedScene = z.infer<typeof savedSceneSchema>;

const nullableNumber = z.number().nullable();
export const measurementSchema = z.object({
  id: z.string(),
  at: z.number(),
  context: z.string(),
  stepId: z.string().nullable(),
  params: z.record(z.string(), z.union([z.number(), z.boolean()])),
  readings: z.record(
    z.string(),
    z.object({ label: z.string(), kind: z.string(), v: nullableNumber, i: nullableNumber, p: nullableNumber, phase: nullableNumber.optional() }),
  ),
  ohms: z.record(z.string(), nullableNumber),
  scene: fieldSceneSchema.shape.kind.optional(),
  values: z.record(z.string(), z.object({ label: z.string(), unit: unitSchema, value: nullableNumber })).optional(),
});

export const explanationSchema = z.object({
  id: z.string(),
  at: z.number(),
  missionId: z.string(),
  stepId: z.string(),
  text: z.string(),
  rubric: z.array(z.boolean()),
});
export type SelfExplanation = z.infer<typeof explanationSchema>;

export const reviewSchema = z.object({
  id: z.string(),
  missionId: z.string(),
  questionId: z.string(),
  interval: z.number().int().min(0),
  dueAt: z.number(),
  lastResult: z.boolean().nullable(),
});
export type ReviewItem = z.infer<typeof reviewSchema>;

export const sessionSchema = z.object({
  id: z.string(),
  at: z.number(),
  context: z.string(),
  seconds: z.number().nonnegative(),
});
export type StudySession = z.infer<typeof sessionSchema>;

export const BACKUP_FORMAT = 'electron-lab-backup';
/**
 * 版2: LED、値を伏せた部品(hidden)、故障(fault)、故障診断の解答(diagnose)を追加した。
 * 版3: コンデンサ、コイル、計算する時間(transient)、スイッチの切替え時刻を追加した。
 * 版4: 交流電源と、測定記録の位相(phase)を追加した。
 * 版5: 場の実験の作業内容(scenes)、保存した実験(fields)、測定値(values)を追加した。
 * 版6: ダイオード、トランジスタ、オペアンプ、LEDのモデルの選択、過渡計算を動作点から始める設定(fromSteady)を追加した。
 */
export const BACKUP_VERSION = 6;

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(BACKUP_VERSION),
  exportedAt: z.number(),
  data: z.object({
    attempts: z.array(attemptSchema),
    progress: z.array(progressSchema),
    circuits: z.array(savedCircuitSchema),
    measurements: z.array(measurementSchema),
    explanations: z.array(explanationSchema),
    reviews: z.array(reviewSchema),
    sessions: z.array(sessionSchema),
    fields: z.array(savedSceneSchema),
  }),
});
export type Backup = z.infer<typeof backupSchema>;
