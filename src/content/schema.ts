import { z } from 'zod';
import { FIELD_KINDS, MAX_BODIES } from '../engine/electromagnetism/scene';

/** 教材データのスキーマ。表示や判定のコードから独立しており、テストで全件を検証する。 */

const componentKind = z.enum([
  'resistor', 'vsource', 'isource', 'acsource', 'switch', 'led', 'diode', 'zener', 'npn', 'pnp', 'nmos', 'pmos', 'opamp', 'capacitor', 'inductor', 'ground', 'ammeter', 'voltmeter', 'ohmmeter', 'port', 'junction',
]);

const fault = z.discriminatedUnion('type', [
  z.object({ type: z.literal('open') }),
  z.object({ type: z.literal('value'), param: z.string(), value: z.number() }),
]);

const terminalRef = z.object({ component: z.string().min(1), terminal: z.string().min(1) });

export const circuitDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  components: z
    .array(
      z.object({
        id: z.string().min(1),
        kind: componentKind,
        label: z.string().min(1).max(20),
        x: z.number().finite(),
        y: z.number().finite(),
        rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
        params: z.record(z.string(), z.union([z.number().finite(), z.boolean(), z.string()])),
        enabled: z.boolean(),
        fixed: z.boolean().optional(),
        lockedParams: z.array(z.string()).optional(),
        hidden: z.boolean().optional(),
        fault: fault.optional(),
      }),
    )
    .max(1000),
  wires: z.array(z.object({ id: z.string().min(1), from: terminalRef, to: terminalRef })).max(3000),
  transient: z.object({ duration: z.number().positive().max(1e5), fromSteady: z.boolean().optional() }).optional(),
}).superRefine((doc, ctx) => {
  const ids = new Set(doc.components.map((c) => c.id));
  if (ids.size !== doc.components.length) ctx.addIssue({ code: 'custom', message: '部品IDが重複しています。' });
  if (new Set(doc.wires.map((w) => w.id)).size !== doc.wires.length) {
    ctx.addIssue({ code: 'custom', message: '配線IDが重複しています。' });
  }
  for (const w of doc.wires) {
    if (!ids.has(w.from.component) || !ids.has(w.to.component)) {
      ctx.addIssue({ code: 'custom', message: '存在しない部品への配線があります。' });
    }
  }
});

/** 場と素子の実験(電磁気学、PN接合)の条件。 */
export const fieldSceneSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  kind: z.enum(['charges', 'wires', 'particle', 'magnet', 'generator', 'wave', 'junction']),
  params: z.record(z.string(), z.number().finite()),
  bodies: z.array(z.object({ id: z.string().min(1), label: z.string().min(1).max(20), x: z.number().finite(), y: z.number().finite(), value: z.number().finite() })).max(MAX_BODIES),
  locked: z.array(z.string()),
}).superRefine((scene, ctx) => {
  for (const spec of FIELD_KINDS[scene.kind].params) {
    const value = scene.params[spec.key];
    if (value === undefined || value < spec.min || value > spec.max) ctx.addIssue({ code: 'custom', message: `${spec.label}の値がないか、範囲を超えています。` });
  }
  if (new Set(scene.bodies.map((b) => b.id)).size !== scene.bodies.length) ctx.addIssue({ code: 'custom', message: '物体のIDが重複しています。' });
});

export const skillIds = [
  'basics', 'dc', 'ac', 'transient', 'em', 'semiconductor', 'analog', 'digital', 'signal', 'machines',
  'power', 'control', 'measurement', 'embedded', 'design', 'diagnosis', 'math',
] as const;
export const skillId = z.enum(skillIds);
export type SkillId = z.infer<typeof skillId>;

export const unitSchema = z.enum(['V', 'A', 'Ω', 'W', 'S', 'F', 'H', 's', 'J', 'Hz', 'var', 'VA', '°', 'dB', 'm', 'm²', 'C', 'N', 'N/m', 'V/m', 'V·m', 'T', 'T·m', 'Wb', 'A·m²', 'm/s', 'W/m²', 'e', 'u', 'eV', 'V/s', 'A/V²', '1/V', '℃', 'm⁻³', 'F/m²', '']);
const unit = unitSchema;

/** 試験条件。部品定数を一時的に置き換えて解析する。 */
const override = z.object({ component: z.string(), param: z.string(), value: z.union([z.number(), z.boolean()]) });

/** 解析結果から取り出す量。 */
const quantity = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('portVoltage'), port: z.string() }),
  z.object({ kind: z.literal('sourceCurrent'), component: z.string() }),
  z.object({ kind: z.literal('sourcePower'), component: z.string() }),
  z.object({ kind: z.literal('elementVoltage'), component: z.string() }),
  z.object({ kind: z.literal('elementCurrent'), component: z.string() }),
  z.object({ kind: z.literal('elementPower'), component: z.string() }),
  /** 時刻timeの値。 */
  z.object({ kind: z.literal('portVoltageAt'), port: z.string(), time: z.number() }),
  z.object({ kind: z.literal('elementCurrentAt'), component: z.string(), time: z.number() }),
  /** 測定点の電位が、最初にlevelへ達する時刻。 */
  z.object({ kind: z.literal('portReaches'), port: z.string(), level: z.number() }),
  /** 時刻from以降の最大値と最小値。 */
  z.object({ kind: z.literal('portHighest'), port: z.string(), from: z.number() }),
  z.object({ kind: z.literal('portLowest'), port: z.string(), from: z.number() }),
  /** 波形の後半で、平均値を下から上へ横切る間隔の平均。 */
  z.object({ kind: z.literal('portPeriod'), port: z.string() }),
  z.object({ kind: z.literal('currentReaches'), component: z.string(), level: z.number() }),
  /** 計算した時間の中での最大値。 */
  z.object({ kind: z.literal('portPeak'), port: z.string() }),
  /** 電流の絶対値の最大値。 */
  z.object({ kind: z.literal('currentPeak'), component: z.string() }),
  /** 交流の定常状態で、基準の電源から見た位相[°]。電源の電流は供給する向きで表す。 */
  z.object({ kind: z.literal('voltagePhase'), component: z.string() }),
  z.object({ kind: z.literal('currentPhase'), component: z.string() }),
  z.object({ kind: z.literal('portPhase'), port: z.string() }),
  /** 基準の電源の端子電圧に対する、測定点の電位の比[dB]。 */
  z.object({ kind: z.literal('portGain'), port: z.string() }),
  /** 電源では供給、ほかの部品では消費を正とする。無効電力は誘導性で正。 */
  z.object({ kind: z.literal('reactivePower'), component: z.string() }),
  z.object({ kind: z.literal('apparentPower'), component: z.string() }),
  z.object({ kind: z.literal('powerFactor'), component: z.string() }),
  z.object({ kind: z.literal('resistanceBetween'), a: z.string(), b: z.string() }),
]);
export type Quantity = z.infer<typeof quantity>;

const check = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('quantity'),
    label: z.string(),
    quantity,
    unit,
    target: z.number().optional(),
    /** 目標値に対する相対許容誤差。 */
    tolerance: z.number().positive().max(0.5).optional(),
    min: z.number().optional(),
    max: z.number().optional(),
  }),
  z.object({
    type: z.literal('partCount'),
    label: z.string(),
    kind: componentKind,
    min: z.number().int().optional(),
    max: z.number().int().optional(),
  }),
  z.object({
    type: z.literal('allParams'),
    label: z.string(),
    kind: componentKind,
    param: z.string(),
    allowed: z.array(z.number()),
  }),
]);
export type Check = z.infer<typeof check>;

const condition = z.object({ label: z.string(), overrides: z.array(override).default([]), checks: z.array(check).min(1) });

const hints = z.tuple([z.string(), z.string(), z.string(), z.string(), z.string()]);

const question = z.object({
  id: z.string(),
  prompt: z.string(),
  unit,
  expected: z.number(),
  tolerance: z.number().positive().max(0.5),
  /** 理論値が手計算の近似である場合の、モデルの値との相対差の上限。近似の理由は解説に書く。 */
  estimate: z.number().positive().max(0.03).optional(),
  solution: z.string(),
  /** 典型的な誤答と、見直すべき前提。 */
  pitfalls: z
    .array(z.object({ value: z.number(), feedback: z.string(), misconception: z.string().optional() }))
    .default([]),
  /** シミュレーション値を求めるための条件と量。 */
  simulate: z.object({ circuit: circuitDocumentSchema, overrides: z.array(override).default([]), quantity }).optional(),
  /** 場の実験から値を求めるための条件と量。 */
  field: z.object({ scene: fieldSceneSchema, set: z.record(z.string(), z.number()).default({}), measure: z.string() }).optional(),
});
export type Question = z.infer<typeof question>;

const choiceQuestion = z.object({
  prompt: z.string(),
  options: z
    .array(z.object({ text: z.string(), correct: z.boolean(), feedback: z.string(), misconception: z.string().optional() }))
    .min(2),
});
export type ChoiceQuestion = z.infer<typeof choiceQuestion>;

const stepBase = {
  id: z.string(),
  title: z.string(),
  /** 仕様書6章のSTEP番号。 */
  lessonStep: z.number().int().min(1).max(15),
  body: z.string(),
  required: z.boolean(),
  skills: z.array(skillId),
  circuit: circuitDocumentSchema.optional(),
  /** 回路の代わりに使う、場の実験。 */
  scene: fieldSceneSchema.optional(),
  hints: hints.optional(),
  /** 設計課題以外の手順で、学習者が追加できる部品(測定器など)。 */
  tools: z.array(componentKind).default([]),
};

const step = z.discriminatedUnion('type', [
  z.object({
    ...stepBase,
    type: z.literal('observe'),
    /** 必要な測定記録。distinct種類以上の値で記録すると合格。 */
    records: z
      .array(
        z.object({
          label: z.string(),
          component: z.string(),
          param: z.string(),
          distinct: z.number().int().positive(),
          where: z.array(z.object({ component: z.string(), param: z.string(), value: z.number(), not: z.boolean().default(false) })).default([]),
          /** 0でない値を示す測定器が、この数以上ある記録だけを数える。 */
          minMeters: z.number().int().default(0),
        }),
      )
      .min(1),
  }),
  z.object({ ...stepBase, type: z.literal('predict'), questions: z.array(question).min(1) }),
  z.object({ ...stepBase, type: z.literal('compare'), predictStep: z.string(), commentary: z.string() }),
  z.object({
    ...stepBase,
    type: z.literal('design'),
    requirements: z.array(z.string()).min(1),
    allowedKinds: z.array(componentKind).min(1),
    /** 追加する部品の初期値。lockedなら変更も禁止する。 */
    partDefaults: z
      .array(z.object({ kind: componentKind, params: z.record(z.string(), z.number()), locked: z.boolean() }))
      .default([]),
    conditions: z.array(condition).min(1),
    /** 合否に関係しない参考値。設計案の比較に使う。 */
    metrics: z.array(z.object({ label: z.string(), quantity, unit })).default([]),
    modelDesign: z.string(),
    alternatives: z.string(),
    /** 模範設計。テストで合格条件を満たすことを確認する。 */
    solutions: z.array(circuitDocumentSchema).min(1),
  }),
  z.object({
    ...stepBase,
    type: z.literal('fieldDesign'),
    requirements: z.array(z.string()).min(1),
    conditions: z
      .array(z.object({
        label: z.string(),
        set: z.record(z.string(), z.number()).default({}),
        checks: z
          .array(z.object({
            label: z.string(), measure: z.string(), unit,
            target: z.number().optional(), tolerance: z.number().positive().max(0.5).optional(), min: z.number().optional(), max: z.number().optional(),
          }))
          .min(1),
      }))
      .min(1),
    modelDesign: z.string(),
    alternatives: z.string(),
    solutions: z.array(fieldSceneSchema).min(1),
  }),
  z.object({ ...stepBase, type: z.literal('numeric'), questions: z.array(question).min(1) }),
  z.object({ ...stepBase, type: z.literal('choice'), question: choiceQuestion, explanation: z.string() }),
  z.object({
    ...stepBase,
    type: z.literal('diagnose'),
    /** 利用者から報告された症状。 */
    symptom: z.string(),
    /** 故障の仮説。faultがnullの候補は「正常」を表す。 */
    candidates: z
      .array(z.object({ id: z.string(), label: z.string(), component: z.string().nullable(), fault: fault.nullable() }))
      .min(3),
    explanation: z.string(),
  }),
  z.object({
    ...stepBase,
    type: z.literal('explain'),
    prompts: z.array(z.string()).min(1),
    keywords: z.array(z.string()),
    rubric: z.array(z.string()).min(1),
    modelAnswer: z.string(),
  }),
]);
export type MissionStep = z.infer<typeof step>;
export type StepOf<T extends MissionStep['type']> = Extract<MissionStep, { type: T }>;

export const missionSchema = z.object({
  id: z.string().regex(/^M\d{3}$/),
  version: z.number().int().positive(),
  title: z.string(),
  world: z.string(),
  difficulty: z.number().int().min(1).max(5),
  prerequisites: z.array(z.string()),
  objectives: z.array(z.string()).min(1),
  background: z.string(),
  fixedConditions: z.array(z.string()),
  variables: z.array(z.string()),
  estimatedMinutes: z.number().positive(),
  steps: z.array(step).min(1),
  explanation: z.object({
    summary: z.string(),
    levels: z.object({
      intuitive: z.string(),
      highSchool: z.string(),
      undergraduate: z.string(),
      advanced: z.string(),
      practice: z.string(),
    }),
    example: z.array(z.string()).min(2),
    formulas: z.array(z.string()),
  }),
  commonMistakes: z.array(z.string()).min(1),
  advanced: z.string(),
  relatedUnits: z.array(z.string()),
  reviewQuestions: z.array(question).min(1),
});
export type Mission = z.infer<typeof missionSchema>;

export const worldSchema = z.object({
  id: z.string().regex(/^W\d{2}$/),
  title: z.string(),
  goal: z.string(),
  prerequisites: z.array(z.string()),
  phase: z.number().int().min(0).max(13),
  topics: z.array(z.string()).min(1),
  experiments: z.array(z.string()).min(1),
  /** 実際に学習できる項目。ここに無い項目は未実装と表示する。 */
  implemented: z.array(z.object({ topic: z.string(), missions: z.array(z.string()) })).default([]),
});
export type World = z.infer<typeof worldSchema>;

export const glossarySchema = z.object({
  id: z.string(),
  term: z.string(),
  english: z.string(),
  definition: z.string(),
  aliases: z.array(z.string()).default([]),
});
export type GlossaryEntry = z.infer<typeof glossarySchema>;

export const misconceptionSchema = z.object({
  id: z.string(),
  title: z.string(),
  why: z.string(),
  detect: choiceQuestion,
  experiment: z.object({ preset: z.string(), instruction: z.string() }),
  principle: z.string(),
  conditions: z.string(),
  recheck: choiceQuestion,
  world: z.string(),
});
export type Misconception = z.infer<typeof misconceptionSchema>;

export const formulaSchema = z.object({
  id: z.string(),
  name: z.string(),
  latex: z.string(),
  meaning: z.string(),
  variables: z.array(z.object({ symbol: z.string(), meaning: z.string(), unit: z.string() })).min(1),
  derivation: z.array(z.string()).min(1),
  conditions: z.string(),
  example: z.string(),
  graph: z.object({
    title: z.string(),
    x: z.object({ label: z.string(), unit: z.string(), min: z.number(), max: z.number() }),
    y: z.object({ label: z.string(), unit: z.string() }),
    series: z.array(z.object({ label: z.string(), f: z.custom<(x: number) => number>((v) => typeof v === 'function') })).min(1),
  }),
  tryIt: z.object({ preset: z.string(), instruction: z.string() }),
  notApplicable: z.string(),
  related: z.array(z.string()),
  practice: z.string(),
});
export type Formula = z.infer<typeof formulaSchema>;
