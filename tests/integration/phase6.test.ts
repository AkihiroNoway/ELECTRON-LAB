import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { evaluateDesign, periodOf } from '../../src/assessment/evaluate';
import { missionById } from '../../src/content/missions';
import { PRESETS } from '../../src/content/presets';
import { circuitDocumentSchema, type StepOf } from '../../src/content/schema';
import type { CircuitDocument, ComponentKind } from '../../src/engine/circuit/types';
import { computeWireCurrents, terminalCurrents } from '../../src/engine/circuit/wireCurrents';
import { simulateDc } from '../../src/engine/dc/simulate';
import { characteristicOf, type CurvePoint } from '../../src/engine/nonlinear/characteristic';
import { regionText } from '../../src/features/laboratory/device';
import { rotate } from '../../src/features/laboratory/geometry';
import { emptyDocument, useLab } from '../../src/features/laboratory/store';
import { parseBackup } from '../../src/storage/backup';
import { LabDatabase } from '../../src/storage/db';
import { BACKUP_VERSION } from '../../src/storage/types';

const preset = (id: string) => structuredClone(PRESETS.find((p) => p.id === id)!.circuit);
const set = (doc: CircuitDocument, id: string, params: Record<string, number | boolean>): CircuitDocument =>
  ({ ...doc, components: doc.components.map((c) => (c.id === id ? { ...c, params: { ...c.params, ...params } } : c)) });
const at = (points: CurvePoint[], x: number) => {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const k = sorted.findIndex((p) => p.x >= x);
  const [a, b] = [sorted[k - 1]!, sorted[k]!];
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
};

describe('特性曲線と負荷線', () => {
  it('ダイオードの負荷線は V = E - RI の直線で、曲線との交点が動作点になる', () => {
    const doc = preset('diode');
    const state = simulateDc(doc).elements.D1! as { v: number; i: number };
    const c = characteristicOf(doc, 'D1', state)!;
    for (const p of c.load) expect(p.x).toBeCloseTo(5 - 1000 * p.y, 8);
    expect(at(c.load, state.v) / state.i).toBeCloseTo(1, 6);
    expect(at(c.curves[0]!.points, state.v) / state.i).toBeCloseTo(1, 1);
  });

  it('トランジスタとMOSFETでは、今の条件の曲線が動作点を通る', () => {
    for (const [name, id] of [['common-emitter', 'Q1'], ['mosfet', 'M1']] as const) {
      const doc = preset(name);
      const state = simulateDc(doc).elements[id]! as { v: number; i: number; control: { v: number; i: number } };
      const c = characteristicOf(doc, id, state)!;
      expect(c.curves).toHaveLength(3);
      expect(at(c.curves.find((x) => x.current)!.points, state.v) / state.i, name).toBeCloseTo(1, 3);
      expect(at(c.load, state.v) / state.i, name).toBeCloseTo(1, 6);
    }
  });

  it('抵抗と、定電圧降下モデルのLEDは対象にしない', () => {
    expect(characteristicOf(preset('diode'), 'R1', null)).toBeNull();
    expect(characteristicOf(preset('led'), 'LED1', null)).toBeNull();
    expect(characteristicOf(set(preset('led'), 'LED1', { exponential: true }), 'LED1', null)).not.toBeNull();
  });
});

describe('3端子の部品', () => {
  it('流れ込む電流の合計は0で、配線の電流が各端子で電流則を満たす', () => {
    const doc = preset('common-emitter');
    const sim = simulateDc(doc);
    const q = terminalCurrents('npn', sim.elements.Q1);
    expect(Math.abs(q.reduce((a, b) => a + b, 0))).toBeLessThan(1e-15);
    const currents = computeWireCurrents(doc, sim);
    (['c', 'b', 'e'] as const).forEach((terminal, k) => {
      const into = doc.wires.reduce((sum, w) => {
        const i = currents[w.id]!;
        if (w.to.component === 'Q1' && w.to.terminal === terminal) return sum + i;
        return w.from.component === 'Q1' && w.from.terminal === terminal ? sum - i : sum;
      }, 0);
      expect(into, terminal).toBeCloseTo(q[k]!, 12);
    });
  });

  it('画面と同じ操作で置き、回転と取り消しができ、スキーマに合う', () => {
    const lab = () => useLab.getState();
    for (const kind of ['diode', 'zener', 'npn', 'pnp', 'nmos', 'pmos', 'opamp'] satisfies ComponentKind[]) {
      lab().load(emptyDocument());
      const id = lab().addComponent(kind, { x: 200, y: 200 })!;
      lab().select([id]);
      lab().rotateSelection();
      circuitDocumentSchema.parse(lab().doc);
      lab().undo();
      lab().undo();
      expect(lab().doc.components).toEqual([]);
    }
    expect(rotate({ x: 20, y: -40 }, 90)).toEqual({ x: 40, y: 20 });
  });

  it('動作している領域の名前を、電圧から求める', () => {
    const region = (doc: CircuitDocument, id: string) => regionText(doc.components.find((c) => c.id === id)!, simulateDc(doc).elements[id]!);
    expect(region(preset('common-emitter'), 'Q1')).toContain('活性');
    expect(region(preset('transistor-switch'), 'Q1')).toContain('飽和');
    expect(region(preset('mosfet'), 'M1')).toContain('飽和');
    expect(region(set(preset('mosfet'), 'VG', { voltage: 5 }), 'M1')).toContain('線形');
    expect(region(set(preset('mosfet'), 'VG', { voltage: 1 }), 'M1')).toContain('遮断');
  });
});

describe('設計の判定', () => {
  it('周期は、同じ向きに横切る時刻の間隔から求め、振動しなければ値を出さない', () => {
    const wave = Array.from({ length: 2001 }, (_, k) => ({ x: k * 1e-5, y: 2 + 3 * Math.sin(2 * Math.PI * 440 * k * 1e-5) }));
    expect(periodOf(wave)! * 440).toBeCloseTo(1, 4);
    expect(periodOf(wave.map((p) => ({ ...p, y: 1 })))).toBeNull();
  });

  it('部品の値の条件を、その定数の単位で示す', () => {
    const step = missionById('M025')!.steps.find((s) => s.type === 'design') as StepOf<'design'>;
    const checks = evaluateDesign(step, step.solutions[0]!).conditions.flatMap((c) => c.checks);
    expect(checks.find((c) => c.label === '利得帯域幅積')!.required).toBe('1 MHz');
  });

  it('増幅率が3に届かないウィーンブリッジ回路は、発振回路として合格しない', () => {
    const step = missionById('M026')!.steps.find((s) => s.type === 'design') as StepOf<'design'>;
    expect(evaluateDesign(step, set(structuredClone(step.solutions[0]!), 'RF', { resistance: 19000 })).passed).toBe(false);
  });
});

describe('保存データの移行(版5から版6)', () => {
  // 版5までのLEDには、モデルの選択がない。
  const old = preset('led');
  for (const c of old.components) if (c.kind === 'led') delete c.params.exponential;
  const progress = {
    missionId: 'M005', stepId: 's1', done: [], skipped: [], circuits: { s1: old }, predictions: {}, hints: {}, memo: 'メモ', startedAt: 1, completedAt: null, updatedAt: 1, scenes: {},
  };
  const saved = { id: 'c', name: 'LED', doc: old, updatedAt: 1 };
  const withModel = preset('led');

  it('版5の書き出しに、定電圧降下モデルを補って読み込む', () => {
    const data = { attempts: [], progress: [progress], circuits: [saved], measurements: [], explanations: [], reviews: [], sessions: [], fields: [] };
    const r = parseBackup(JSON.stringify({ format: 'electron-lab-backup', version: 5, exportedAt: 1, data }));
    expect(r.ok && r.backup.version).toBe(BACKUP_VERSION);
    expect(r.ok && r.backup.data.circuits[0]).toEqual({ ...saved, doc: withModel });
    expect(r.ok && r.backup.data.progress[0]).toEqual({ ...progress, circuits: { s1: withModel } });
  });

  it('版5のデータベースを開いても、回路が残り、計算結果が変わらない', async () => {
    const before = new Dexie('v5-test');
    before.version(5).stores({
      attempts: 'id, at, missionId', progress: 'missionId', circuits: 'id, updatedAt', measurements: 'id, at, context',
      explanations: 'id, at, missionId', reviews: 'id, dueAt', sessions: 'id, at', fields: 'id, updatedAt',
    });
    await before.table('circuits').put(saved);
    await before.table('progress').put(progress);
    before.close();
    const db = new LabDatabase('v5-test');
    const circuit = (await db.circuits.get('c'))!.doc;
    expect(circuit).toEqual(withModel);
    // (5 V - 2 V) / 330 Ω
    expect(simulateDc(circuit).elements.LED1!.i).toBeCloseTo(3 / 330, 12);
    expect((await db.progress.get('M005'))!.circuits.s1).toEqual(withModel);
    await db.delete();
  });
});
