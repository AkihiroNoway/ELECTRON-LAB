import { beforeEach, describe, expect, it } from 'vitest';
import { computeMastery, computeRank, possibleMisconceptions } from '../../src/assessment/mastery';
import { firstReview, reschedule } from '../../src/assessment/review';
import { missionById } from '../../src/content/missions';
import { PRESETS } from '../../src/content/presets';
import { simulateDc as simulate } from '../../src/engine/dc/simulate';
import { linearFit } from '../../src/features/laboratory/columns';
import { answerReview, markDone, recordAttempt } from '../../src/storage/actions';
import { exportBackup, importBackup, parseBackup } from '../../src/storage/backup';
import { db } from '../../src/storage/db';
import type { Attempt } from '../../src/storage/types';

const DAY = 86_400_000;
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
});

const attempt = (over: Partial<Attempt> = {}): Omit<Attempt, 'id' | 'at'> => ({
  missionId: 'M001', stepId: 's5', itemId: 'q1', type: 'numeric', input: '1', correct: true, hintLevel: 0,
  confidence: null, errorType: null, misconception: null, skills: ['basics'], ...over,
});

describe('保存と読込み', () => {
  it('回路を保存して読み戻すと、接続と計算結果が一致する', async () => {
    for (const { id, title, circuit: doc } of PRESETS) {
      await db.circuits.put({ id, name: title, doc, updatedAt: 1 });
      const loaded = (await db.circuits.get(id))!.doc;
      expect(loaded).toEqual(doc);
      expect(simulate(loaded)).toEqual(simulate(doc));
    }
  });

  it('書き出した学習データを、空の端末へ復元できる', async () => {
    await markDone(missionById('M001')!, 's1');
    await db.circuits.put({ id: 'c1', name: '回路', doc: PRESETS[0]!.circuit, updatedAt: 1 });
    const text = JSON.stringify(await exportBackup());
    const original = JSON.parse(text).data;
    await Promise.all(db.tables.map((t) => t.clear()));
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(await importBackup(parsed.backup)).toBe(2);
    expect((await exportBackup()).data).toEqual(original);
  });

  it('読込みは既存の別データを消さない', async () => {
    await db.circuits.put({ id: 'old', name: '以前の回路', doc: PRESETS[0]!.circuit, updatedAt: 1 });
    const text = JSON.stringify(await exportBackup()).replaceAll('"old"', '"new"');
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error(parsed.error);
    await importBackup(parsed.backup);
    expect((await db.circuits.toArray()).map((c) => c.id).sort()).toEqual(['new', 'old']);
  });

  it('壊れたデータ、別形式、新しい版は、理由を示して拒否する', async () => {
    const good = await exportBackup();
    const fail = (value: unknown) => {
      const r = parseBackup(typeof value === 'string' ? value : JSON.stringify(value));
      return r.ok ? 'ok' : r.error;
    };
    expect(fail('{broken')).toContain('JSON');
    expect(fail({ hello: 1 })).toContain('ではありません');
    expect(fail({ ...good, version: 99 })).toContain('新しいバージョン');
    expect(fail({ ...good, version: 0 })).toContain('変換できません');
    expect(fail({ ...good, data: { ...good.data, attempts: [{ id: 1 }] } })).toContain('data.attempts.0');
  });
});

describe('進捗と復習', () => {
  it('必須の手順をすべて終えたときだけ完了になり、復習が予定される', async () => {
    const mission = missionById('M001')!;
    const required = mission.steps.filter((s) => s.required);
    for (const s of required.slice(0, -1)) await markDone(mission, s.id);
    expect((await db.progress.get('M001'))!.completedAt).toBeNull();
    expect(await db.reviews.count()).toBe(0);
    await markDone(mission, required.at(-1)!.id);
    expect((await db.progress.get('M001'))!.completedAt).not.toBeNull();
    expect(await db.reviews.count()).toBe(mission.reviewQuestions.length);
  });

  it('正解で間隔が1、3、7、14、30日と広がり、誤答で1日に戻る', async () => {
    let item = firstReview('M001', 'r1', 0);
    const days = [item.dueAt / DAY];
    for (let i = 0; i < 5; i++) {
      item = reschedule(item, true, 0);
      days.push(item.dueAt / DAY);
    }
    expect(days).toEqual([1, 3, 7, 14, 30, 30]);
    expect(reschedule(item, false, 0).dueAt / DAY).toBe(1);
    await answerReview(item, false);
    expect((await db.reviews.get(item.id))!.lastResult).toBe(false);
  });
});

describe('習熟度', () => {
  const saved = async (list: Array<Partial<Attempt>>) => {
    for (const a of list) await recordAttempt(attempt(a));
    return db.attempts.toArray();
  };
  const at = (list: Array<Partial<Attempt>>): Attempt[] => list.map((a, i) => ({ id: String(i), at: i, ...attempt(a) }));

  it('根拠が3件未満なら水準を判定しない', async () => {
    const skill = attempt().skills[0]!;
    const of = (list: Attempt[]) => computeMastery(list).find((m) => m.evidence.length > 0 && m.skill === skill)!;
    const two = await saved([{ itemId: 'a' }, { itemId: 'b' }]);
    expect(of(two)).toMatchObject({ status: 'insufficient', score: null });
    expect(of(at([{ itemId: 'a' }, { itemId: 'b' }, { itemId: 'c' }]))).toMatchObject({ status: 'strong', score: 1 });
    expect(of(at([{ itemId: 'a', hintLevel: 5 }, { itemId: 'b', hintLevel: 2 }, { itemId: 'c', correct: false }])).score).toBeCloseTo(0.3, 12);
  });

  it('同じ課題を繰り返し解いても、根拠の件数は増えない', () => {
    const repeated = computeMastery(at([{}, {}, {}, {}]));
    expect(repeated.find((m) => m.evidence.length > 0)!.evidence).toHaveLength(1);
  });

  it('ミッションを完了しただけではランクが上がらない', () => {
    expect(computeRank([], ['M001', 'M002', 'M003', 'M004'])).toBe(0);
    expect(computeRank(at([{ hintLevel: 1 }]), ['M001'])).toBe(0);
    expect(computeRank(at([{}]), ['M001'])).toBe(1);
  });

  it('誤概念の候補は、再確認に正解すると消える', () => {
    const wrong = { correct: false, misconception: 'current-consumed' };
    expect(possibleMisconceptions(at([wrong, wrong]))).toEqual([{ id: 'current-consumed', count: 2 }]);
    expect(possibleMisconceptions(at([wrong, { type: 'misconception', stepId: 'recheck', itemId: 'current-consumed' }]))).toEqual([]);
  });
});

it('直線近似は傾きと切片を求め、xが1種類なら求めない', () => {
  const fit = linearFit([2, 4, 8].map((x) => ({ x, y: 0.001 * x + 0.5 })))!;
  expect(fit.slope).toBeCloseTo(0.001, 12);
  expect(fit.intercept).toBeCloseTo(0.5, 12);
  expect(linearFit([{ x: 1, y: 1 }, { x: 1, y: 2 }])).toBeNull();
});
