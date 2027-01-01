import { describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { createRow } from '../../src/assessment/evaluate';
import { runSweep, sweepOutputs, sweepTargets, sweepValues } from '../../src/assessment/sweep';
import { PRESETS } from '../../src/content/presets';
import { simulateAc, simulateSteady } from '../../src/engine/ac/simulateAc';
import { simulateTransient, snapshot } from '../../src/engine/transient/simulateTransient';
import { buildColumns, toCsv } from '../../src/features/laboratory/columns';
import { showsSteady } from '../../src/features/laboratory/timeStore';
import { parseBackup } from '../../src/storage/backup';
import { LabDatabase } from '../../src/storage/db';
import { BACKUP_VERSION } from '../../src/storage/types';

const preset = (id: string) => structuredClone(PRESETS.find((p) => p.id === id)!.circuit);

describe('交流の記録', () => {
  const doc = preset('ac-rl');
  const ac = simulateAc(doc);
  const steady = createRow('a', 1, 'lab', null, doc, simulateSteady(doc), null, ac);
  const run = simulateTransient(doc);
  const instant = createRow('b', 2, 'lab', null, doc, snapshot(run, doc, 0.0005), 0.0005);

  it('実効値と瞬時値を、別の列に分ける', () => {
    const columns = buildColumns([steady, instant]);
    const labels = columns.map((c) => c.label);
    expect(labels).toContain('A1 電流(実効値)');
    expect(labels).toContain('A1 電流');
    expect(new Set(columns.map((c) => c.key)).size).toBe(columns.length);
    const rms = columns.find((c) => c.label === 'A1 電流(実効値)')!;
    expect(rms.get(steady)).toBeCloseTo(0.0141421, 6);
    expect(rms.get(instant)).toBeNull();
    expect(columns.find((c) => c.label === 'A1 電流')!.get(steady)).toBeNull();
    expect(columns.find((c) => c.label === 'A1 位相')!.get(steady)).toBeCloseTo(-53.13, 2);
    expect(columns.some((c) => c.label === 'V1 周波数')).toBe(true);
  });

  it('CSVに、実効値の印と位相を書き出す', () => {
    const [header, first, second] = toCsv([steady, instant]).split('\r\n').map((l) => l.replace('\uFEFF', '').split(','));
    const phase = header!.indexOf('A1.phase[°]');
    expect(phase).toBeGreaterThan(0);
    expect(Number(first![phase])).toBeCloseTo(-53.13, 2);
    expect(second![phase]).toBe('');
    expect(first![header!.indexOf('t.rms')]).toBe('true');
  });
});

describe('周波数の掃引', () => {
  it('RC回路の利得と位相が、1次遅れの式と一致する', () => {
    const doc = preset('ac-rc');
    const target = sweepTargets(doc).find((t) => t.component === 'V1' && t.param === 'frequency')!;
    const gain = sweepOutputs(doc).find((o) => o.quantity.kind === 'portGain')!;
    const values = sweepValues(10, 1e5, 9, 'log');
    const g = runSweep(doc, target, values, gain.quantity);
    const phase = runSweep(doc, target, values, gain.phase!);
    expect(g.skipped + phase.skipped).toBe(0);
    values.forEach((f, k) => {
      const x = 2 * Math.PI * f * 1000 * 1e-7;
      expect(g.points[k]!.y).toBeCloseTo(-10 * Math.log10(1 + x * x), 8);
      expect(phase.points[k]!.y).toBeCloseTo((-Math.atan(x) * 180) / Math.PI, 8);
    });
  });
});

describe('時間の表示', () => {
  it('交流の回路は定常状態、過渡の回路は時間変化から始め、選択があれば従う', () => {
    expect(showsSteady(null, preset('ac-rc'))).toBe(true);
    expect(showsSteady(null, preset('rc'))).toBe(false);
    expect(showsSteady(false, preset('ac-rc'))).toBe(false);
  });
});

describe('三相交流', () => {
  it('つり合った負荷では、中性線の電流が0になる', () => {
    const doc = preset('three-phase');
    const sim = simulateSteady(doc);
    expect(sim.elements.A1!.i).toBeCloseTo(1, 9);
    expect(sim.elements.A0!.i).toBeCloseTo(0, 9);
    // R1だけを50 Ωにすると、中性線に1 Aが流れる。
    doc.components.find((c) => c.id === 'R1')!.params.resistance = 50;
    expect(simulateSteady(doc).elements.A0!.i).toBeCloseTo(1, 9);
  });
});

describe('保存データの移行(版3から版4)', () => {
  const data = { attempts: [], progress: [], circuits: [], measurements: [], explanations: [], reviews: [], sessions: [] };
  const old = { id: 'r1', at: 1, context: 'lab', stepId: null, params: { 'R1.resistance': 100 }, readings: { A1: { label: 'A1', kind: 'ammeter', v: 0, i: 0.1, p: 0 } }, ohms: {} };

  it('版3の書き出しを、内容を変えずに読み込む', () => {
    const r = parseBackup(JSON.stringify({ format: 'electron-lab-backup', version: 3, exportedAt: 1, data: { ...data, measurements: [old] } }));
    expect(r.ok && r.backup.version).toBe(BACKUP_VERSION);
    expect(r.ok && r.backup.data.measurements).toEqual([old]);
  });

  it('位相を含む記録を、書き出しと読込みで失わない', () => {
    const doc = preset('ac-rl');
    const row = createRow('a', 1, 'lab', null, doc, simulateSteady(doc), null, simulateAc(doc));
    const r = parseBackup(JSON.stringify({ format: 'electron-lab-backup', version: 4, exportedAt: 1, data: { ...data, measurements: [row] } }));
    expect(r.ok && r.backup.data.measurements).toEqual([row]);
  });

  it('版3のデータベースを開いても、記録が残る', async () => {
    const name = `phase4-${Math.random()}`;
    const before = new Dexie(name);
    const current = new LabDatabase(`${name}-schema`);
    await current.open();
    const stores = Object.fromEntries(current.tables.map((t) => [t.name, [t.schema.primKey.src, ...t.schema.indexes.map((i) => i.src)].join(',')]));
    current.close();
    before.version(3).stores(stores);
    await before.open();
    await before.table('measurements').put(old);
    before.close();
    const after = new LabDatabase(name);
    expect(await after.table('measurements').toArray()).toEqual([old]);
    after.close();
  });
});
