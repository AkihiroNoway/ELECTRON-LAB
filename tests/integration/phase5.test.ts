import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFieldRow, evaluateFieldDesign, evaluateObserve } from '../../src/assessment/evaluate';
import { FIELD_PRESETS, presetPath } from '../../src/content/fieldPresets';
import { missionById } from '../../src/content/missions';
import { fieldSceneSchema, type StepOf } from '../../src/content/schema';
import { ELECTRON_MASS_U } from '../../src/engine/electromagnetism/constants';
import { measureOne, measureScene, sceneWarnings, withParams } from '../../src/engine/electromagnetism/scene';
import { emptyScene, useField } from '../../src/features/fields/store';
import { buildColumns, toCsv } from '../../src/features/laboratory/columns';
import { exportBackup, importBackup, parseBackup } from '../../src/storage/backup';
import { LabDatabase } from '../../src/storage/db';

const preset = (id: string) => structuredClone(FIELD_PRESETS.find((p) => p.id === id)!.scene);
const field = () => useField.getState();

describe('場の実験の編集', () => {
  beforeEach(() => field().load(preset('em-dipole')));

  it('ドラッグのように続く移動は1回で元に戻り、別の操作は分けて戻る', () => {
    for (const x of [0.01, 0.02, 0.03]) field().move('probe', { x, y: 0.1 });
    field().set({ 'q1.value': 2e-9 });
    expect(field().scene.params.probeX).toBe(0.03);
    field().undo();
    expect(field().scene.bodies[0]!.value).toBe(1e-9);
    field().undo();
    expect(field().scene.params.probeX).toBe(0);
    field().redo();
    expect(field().scene.params.probeX).toBe(0.03);
  });

  it('位置は1 cm刻みにそろえ、図の範囲から出さない', () => {
    field().move('q1', { x: 3, y: 0.0449 });
    expect(field().scene.bodies[0]).toMatchObject({ x: 0.5, y: 0.04 });
  });

  it('固定した項目と、増減を禁じた物体は変わらない', () => {
    const step = missionById('M016')!.steps.find((s) => s.id === 's6') as StepOf<'fieldDesign'>;
    field().load(structuredClone(step.scene!));
    const before = field().scene;
    field().move('probe', { x: 0, y: 0 });
    field().move('q1', { x: 0, y: 0 });
    field().add();
    field().remove('q2');
    expect(field().scene).toBe(before);
    field().move('q2', { x: 0.2, y: 0 });
    expect(evaluateFieldDesign(step, field().scene).passed).toBe(true);
  });

  it('電荷を8個まで追加でき、重ならない位置と名前を付ける', () => {
    field().load(emptyScene('charges'));
    for (let i = 0; i < 10; i++) field().add();
    const { bodies } = field().scene;
    expect(bodies.map((b) => b.label)).toEqual(['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8']);
    expect(new Set(bodies.map((b) => `${b.x}/${b.y}`)).size).toBe(8);
    fieldSceneSchema.parse(field().scene);
  });
});

describe('測定できない条件', () => {
  it('電荷の位置に測定点を置くと、値を出さない', () => {
    const scene = withParams(preset('em-charge'), { probeX: 0 });
    expect(measureOne(scene, 'E')).toBeNull();
    expect(measureOne(scene, 'V')).toBeNull();
  });

  it('電荷が球面に近いときは、電束を出さずに理由を示す', () => {
    const scene = withParams(preset('em-charge'), { radius: 0.1 });
    expect(measureOne(scene, 'flux')).toBeNull();
    expect(measureScene(scene).find((m) => m.key === 'flux')!.reason).toContain('半径を変えてください');
  });

  it('光速の10 %を超えると警告し、電場があるときは円の半径を出さない', () => {
    const scene = preset('em-selector');
    expect(measureOne(scene, 'r')).toBeNull();
    expect(sceneWarnings(withParams(scene, { b: 0, e: 1e6, mass: ELECTRON_MASS_U })).join()).toContain('光速の10 %');
  });

  it('範囲外の条件と、足りない条件は、保存データとして受け付けない', () => {
    expect(fieldSceneSchema.safeParse(withParams(preset('em-magnet'), { radius: 0 })).success).toBe(false);
    const scene = preset('em-magnet');
    delete scene.params.speed;
    expect(fieldSceneSchema.safeParse(scene).success).toBe(false);
  });
});

describe('測定記録', () => {
  const rows = [0.05, 0.1, 0.2].map((x, i) => createFieldRow(`r${i}`, i, 'M016', 's1', withParams(preset('em-charge'), { probeX: x }), null));

  it('観察の手順を、条件の種類の数で判定する', () => {
    const step = missionById('M016')!.steps[0] as StepOf<'observe'>;
    expect(evaluateObserve(step, rows.slice(0, 2))[0]!.done).toBe(false);
    expect(evaluateObserve(step, rows)[0]!.done).toBe(true);
  });

  it('表の列に、日本語の名前と単位を付け、CSVにSI基本単位で出力する', () => {
    const columns = buildColumns(rows);
    expect(columns.find((c) => c.key === 'c:scene.probeX')).toMatchObject({ label: '測定点 x', unit: 'm', role: 'condition' });
    expect(columns.find((c) => c.key === 'c:q1.value')).toMatchObject({ label: 'q1 電荷', unit: 'C' });
    const e = columns.find((c) => c.key === 'm:E')!;
    expect(e.get(rows[0]!)! / e.get(rows[1]!)!).toBeCloseTo(4, 10);
    expect(toCsv(rows)).toContain('測定点の電場の大きさ[V/m]');
  });
});

describe('保存データの移行(版4から版5)', () => {
  const progress = {
    missionId: 'M001', stepId: 's1', done: [], skipped: [], circuits: {}, predictions: {}, hints: {}, memo: 'メモ', startedAt: 1, completedAt: null, updatedAt: 1,
  };

  it('版4の書き出しに、場の実験の欄を補って読み込む', () => {
    const data = { attempts: [], progress: [progress], circuits: [], measurements: [], explanations: [], reviews: [], sessions: [] };
    const r = parseBackup(JSON.stringify({ format: 'electron-lab-backup', version: 4, exportedAt: 1, data }));
    expect(r.ok && r.backup.data.progress[0]).toEqual({ ...progress, scenes: {} });
    expect(r.ok && r.backup.data.fields).toEqual([]);
  });

  it('版4のデータベースを開いても、進捗が残る', async () => {
    const old = new Dexie('v4-test');
    old.version(4).stores({
      attempts: 'id, at, missionId', progress: 'missionId', circuits: 'id, updatedAt', measurements: 'id, at, context',
      explanations: 'id, at, missionId', reviews: 'id, dueAt', sessions: 'id, at',
    });
    await old.table('progress').put(progress);
    old.close();
    const db = new LabDatabase('v4-test');
    expect(await db.progress.get('M001')).toEqual({ ...progress, scenes: {} });
    expect(await db.fields.count()).toBe(0);
    await db.delete();
  });

  it('場の実験と測定値を、書き出して読み込むと元に戻る', async () => {
    const [a, b] = [new LabDatabase('v5-a'), new LabDatabase('v5-b')];
    const scene = preset('em-wires');
    await a.fields.put({ id: 's', name: '保存', scene, updatedAt: 1 });
    await a.measurements.put(createFieldRow('m', 1, 'field', null, scene, null));
    await a.progress.put({ ...progress, scenes: { s1: scene } });
    const parsed = parseBackup(JSON.stringify(await exportBackup(a)));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) await importBackup(parsed.backup, b);
    expect(await b.fields.toArray()).toEqual(await a.fields.toArray());
    expect(await b.measurements.toArray()).toEqual(await a.measurements.toArray());
    expect(await b.progress.toArray()).toEqual(await a.progress.toArray());
    await a.delete();
    await b.delete();
  });
});

it('用意された条件は、回路と場の実験を別の画面で開く', () => {
  expect(presetPath('ohm')[0]).toBe('lab');
  expect(presetPath('em-wave')[0]).toBe('field');
});
