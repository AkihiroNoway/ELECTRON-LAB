import { describe, expect, it } from 'vitest';
import { evaluateAnswer, evaluateDesign, evaluateFieldDesign, simulateQuestion } from '../../src/assessment/evaluate';
import { FIELD_PRESETS } from '../../src/content/fieldPresets';
import { FORMULAS, formulaById } from '../../src/content/formulas';
import { GLOSSARY } from '../../src/content/glossary';
import { MISCONCEPTIONS, misconceptionById } from '../../src/content/misconceptions';
import { MISSIONS, missionById } from '../../src/content/missions';
import { PRESETS } from '../../src/content/presets';
import { circuitDocumentSchema, fieldSceneSchema, worldSchema, type ChoiceQuestion } from '../../src/content/schema';
import { SKILLS } from '../../src/content/skills';
import { PLANNED_MISSIONS, WORLDS } from '../../src/content/worlds';
import { simulateSteady } from '../../src/engine/ac/simulateAc';
import { hasAcSource } from '../../src/engine/circuit/types';
import { simulateDc } from '../../src/engine/dc/simulate';
import { simulateTransient } from '../../src/engine/transient/simulateTransient';
import { showsSteady } from '../../src/features/laboratory/timeStore';
import { sceneWarnings } from '../../src/engine/electromagnetism/scene';

const presetIds = [...PRESETS, ...FIELD_PRESETS].map((p) => p.id);
const worldIds = new Set(WORLDS.map((w) => w.id));

function expectAcyclic(items: Array<{ id: string; prerequisites: string[] }>) {
  const byId = new Map(items.map((i) => [i.id, i]));
  const state = new Map<string, 'open' | 'done'>();
  const visit = (id: string) => {
    if (state.get(id) === 'done') return;
    expect(state.get(id), `${id}に循環依存があります`).not.toBe('open');
    state.set(id, 'open');
    const item = byId.get(id);
    expect(item, `${id}が存在しません`).toBeDefined();
    item!.prerequisites.forEach(visit);
    state.set(id, 'done');
  };
  items.forEach((i) => visit(i.id));
}

describe('カリキュラム', () => {
  it('20ワールドがスキーマに合い、前提関係に循環がない', () => {
    expect(WORLDS).toHaveLength(20);
    WORLDS.forEach((w) => worldSchema.parse(w));
    expectAcyclic(WORLDS);
    expectAcyclic(SKILLS);
    expectAcyclic(MISSIONS);
  });

  it('実装済みと表示する項目は、学習内容の一覧にあり、対応するミッションが存在する', () => {
    for (const w of WORLDS) {
      for (const item of w.implemented) {
        expect(w.topics).toContain(item.topic);
        item.missions.forEach((id) => expect(missionById(id), id).toBeDefined());
      }
    }
  });

  it('未実装ミッションは、実装済みミッションと重複しない', () => {
    for (const p of PLANNED_MISSIONS) {
      expect(missionById(p.id)).toBeUndefined();
      expect(worldIds.has(p.world)).toBe(true);
    }
  });
});

describe('参照の整合性', () => {
  it('ミッションから参照する単元、公式、誤概念が存在する', () => {
    const checkChoice = (q: ChoiceQuestion) =>
      q.options.forEach((o) => o.misconception && expect(misconceptionById(o.misconception), o.misconception).toBeDefined());
    for (const m of MISSIONS) {
      expect(worldIds.has(m.world)).toBe(true);
      m.relatedUnits.forEach((id) => expect(worldIds.has(id)).toBe(true));
      m.explanation.formulas.forEach((id) => expect(formulaById(id), id).toBeDefined());
      expect(new Set(m.steps.map((s) => s.id)).size).toBe(m.steps.length);
      for (const s of m.steps) {
        if (s.type === 'compare') expect(m.steps.find((x) => x.id === s.predictStep)?.type).toBe('predict');
        if (s.type === 'choice') checkChoice(s.question);
        if (s.type === 'numeric' || s.type === 'predict') {
          s.questions.flatMap((q) => q.pitfalls).forEach((p) => p.misconception && expect(misconceptionById(p.misconception)).toBeDefined());
        }
        if (s.type === 'design' || s.type === 'fieldDesign') expect(s.hints, `${m.id} ${s.id}のヒント`).toBeDefined();
      }
    }
    for (const f of FORMULAS) {
      f.related.forEach((id) => expect(formulaById(id), id).toBeDefined());
      expect(presetIds).toContain(f.tryIt.preset);
    }
    for (const m of MISCONCEPTIONS) expect(presetIds).toContain(m.experiment.preset);
  });

  it('IDが重複しない', () => {
    for (const items of [GLOSSARY, FORMULAS, MISCONCEPTIONS, [...PRESETS, ...FIELD_PRESETS], SKILLS]) {
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    }
  });

  it('選択問題の正解は1つだけで、すべての選択肢に助言がある', () => {
    const questions = [
      ...MISCONCEPTIONS.flatMap((m) => [m.detect, m.recheck]),
      ...MISSIONS.flatMap((m) => m.steps.flatMap((s) => (s.type === 'choice' ? [s.question] : []))),
    ];
    for (const q of questions) {
      expect(q.options.filter((o) => o.correct), q.prompt).toHaveLength(1);
      q.options.forEach((o) => expect(o.feedback.length).toBeGreaterThan(5));
    }
  });
});

describe('例題と設計課題の正しさ', () => {
  it('自由実験室の回路は、抵抗計の台を除いてエラーなく解ける', () => {
    for (const p of PRESETS) {
      circuitDocumentSchema.parse(p.circuit);
      // 画面と同じく、交流は定常状態、それ以外は最初の状態を調べる。
      // 発振回路には安定な動作点がないので、直流の計算はそれを報告し、時間変化は計算できなければならない。
      if (['relaxation', 'wien'].includes(p.id)) {
        expect(simulateDc(p.circuit).diagnostics.map((d) => d.code), p.id).toContain('UNSTABLE');
        expect(simulateTransient(p.circuit).diagnostics.filter((d) => d.severity === 'error'), p.id).toEqual([]);
        continue;
      }
      // 状態が切り替わるコンパレータは、画面でも波形を最初に表示する。
      expect(showsSteady(null, p.circuit) && p.id === 'schmitt').toBe(false);
      const sim = p.id === 'schmitt' ? simulateTransient(p.circuit) : hasAcSource(p.circuit) ? simulateSteady(p.circuit) : simulateDc(p.circuit);
      expect(sim.diagnostics.filter((d) => d.severity === 'error'), p.id).toEqual([]);
    }
  });

  it('物理実験の用意された条件は、スキーマに合い、注意が出ない', () => {
    for (const p of FIELD_PRESETS) {
      fieldSceneSchema.parse(p.scene);
      expect(sceneWarnings(p.scene), p.id).toEqual([]);
    }
  });

  it('予測問題と計算問題の理論値は、独立に解いたシミュレーション値と一致する', () => {
    let checked = 0;
    for (const m of MISSIONS) {
      for (const s of m.steps) {
        if (s.type !== 'predict' && s.type !== 'numeric') continue;
        for (const q of s.questions) {
          // 予測問題は、結果と比べる手順で使うため、必ずシミュレーション値を持つ。
          if (s.type === 'predict') expect(q.simulate ?? q.field, `${m.id} ${q.id}`).toBeDefined();
          if (!q.simulate && !q.field) continue;
          const value = simulateQuestion(q);
          expect(value, `${m.id} ${q.id}`).not.toBeNull();
          // 時間変化の値には、時間刻みによる誤差がある。上限は計算法の誤差の目安(2e-4)とする。
          // 近似の理論値には、教材に明記した差の上限を使う。正解とみなす範囲には、近似の差も収まっていなければならない。
          if (q.estimate) expect(q.estimate, `${m.id} ${q.id}`).toBeLessThan(q.tolerance);
          const limit = q.estimate ?? (q.simulate && /At$|Reaches$|Peak$/.test(q.simulate.quantity.kind) ? 2e-4 : 1e-9);
          expect(Math.abs((value! - q.expected) / q.expected), `${m.id} ${s.id} ${q.id}`).toBeLessThan(limit);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThanOrEqual(25);
  });

  it('正答は正解、典型的な誤答は不正解と判定する', () => {
    for (const m of MISSIONS) {
      const questions = [
        ...m.steps.flatMap((s) => (s.type === 'numeric' || s.type === 'predict' ? s.questions : [])),
        ...m.reviewQuestions,
      ];
      for (const q of questions) {
        expect(evaluateAnswer(q, q.expected).correct).toBe(true);
        for (const p of q.pitfalls) {
          const r = evaluateAnswer(q, p.value);
          expect(r.correct, `${m.id} ${q.id} ${p.value}`).toBe(false);
          expect(r.feedback).toBe(p.feedback);
        }
      }
    }
  });

  it('模範設計と別解はすべて合格し、最初の回路は不合格になる', () => {
    for (const m of MISSIONS) {
      for (const s of m.steps) {
        if (s.type === 'fieldDesign') {
          s.solutions.forEach((scene, i) => {
            expect(scene.locked).toEqual(s.scene!.locked);
            expect(s.scene!.locked.map((key) => scene.params[key])).toEqual(s.scene!.locked.map((key) => s.scene!.params[key]));
            const r = evaluateFieldDesign(s, scene);
            expect(r.passed, `${m.id} ${s.id} 解${i + 1}: ${JSON.stringify(r.conditions)}`).toBe(true);
          });
          expect(evaluateFieldDesign(s, s.scene!).passed, `${m.id} ${s.id}の初期条件`).toBe(false);
          continue;
        }
        if (s.type !== 'design') continue;
        s.solutions.forEach((doc, i) => {
          const r = evaluateDesign(s, doc);
          expect(r.passed, `${m.id} ${s.id} 解${i + 1}: ${JSON.stringify(r.conditions)}`).toBe(true);
        });
        expect(evaluateDesign(s, s.circuit!).passed, `${m.id} ${s.id}の初期回路`).toBe(false);
      }
    }
  });
});
