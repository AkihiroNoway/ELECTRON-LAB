import { describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { createRow, measureQuantity } from '../../src/assessment/evaluate';
import { PRESETS, rcCircuit, rlcCircuit } from '../../src/content/presets';
import { missionById } from '../../src/content/missions';
import { simulateDc } from '../../src/engine/dc/simulate';
import { simulateTransient, snapshot } from '../../src/engine/transient/simulateTransient';
import { buildColumns } from '../../src/features/laboratory/columns';
import { defaultChannels, describeDifference, energyBalance, scopeChannels } from '../../src/features/laboratory/scope';
import { parseBackup } from '../../src/storage/backup';
import { LabDatabase } from '../../src/storage/db';
import type { CircuitDocument } from '../../src/engine/circuit/types';
import { formatSI, parseQuantity } from '../../src/engine/units/si';

const preset = (id: string) => structuredClone(PRESETS.find((p) => p.id === id)!.circuit);
/** 版2までの形にするため、スイッチの切替え時刻の項目を除く。 */
const asOld = (doc: CircuitDocument): CircuitDocument => ({
  ...doc,
  components: doc.components.map((c) => (c.kind === 'switch' ? { ...c, params: { closed: c.params.closed! } } : c)),
});

describe('波形の欄', () => {
  const doc = rcCircuit(5, 10000, 1e-4, 5);
  const run = simulateTransient(doc);

  it('最初は測定器の波形を選ぶ', () => {
    expect(defaultChannels(scopeChannels(doc, run), doc, 3)).toEqual(['v:VM1', 'i:A1']);
  });

  it('値を伏せた回路では、測定器の波形だけを選べる', () => {
    const blind = { ...doc, components: doc.components.map((c) => (c.id === 'C1' ? { ...c, hidden: true } : c)) };
    expect(scopeChannels(blind, simulateTransient(blind)).map((ch) => ch.key).sort()).toEqual(['i:A1', 'v:VM1']);
  });

  it('エネルギーの収支が合い、充電では半分が熱になる', () => {
    const { supplied, stored, lost } = energyBalance(doc, run, 5);
    expect(Math.abs(supplied - stored - lost) / supplied).toBeLessThan(1e-3);
    expect(stored).toBeCloseTo(0.5 * 1e-4 * (5 * (1 - Math.exp(-5))) ** 2, 7);
    const rlc = rlcCircuit(20);
    const e = energyBalance(rlc, simulateTransient(rlc), 1e-3);
    expect(Math.abs(e.supplied - e.stored - e.lost) / e.supplied).toBeLessThan(1e-3);
  });

  it('残した波形の条件を、変えた部品の元の値で示す', () => {
    expect(describeDifference(doc, rcCircuit(5, 20000, 1e-4, 5), (v, u) => formatSI(v, u))).toBe('R1 = 10 kΩ');
    expect(describeDifference(doc, doc, (v, u) => formatSI(v, u))).toBe('');
  });

  it('測定記録に時刻が残り、表の最初の列になる', () => {
    const row = createRow('m', 0, 'lab', null, doc, snapshot(run, doc, 1), 1);
    expect(row.params['t.time']).toBe(1);
    expect(row.readings.VM1!.v).toBeCloseTo(3.1606, 3);
    expect(buildColumns([row])[0]).toMatchObject({ key: 'c:t.time', label: 't 時刻', unit: 's' });
  });
});

describe('時間変化の判定量', () => {
  const doc = rcCircuit(5, 10000, 1e-4, 5);
  const measure = (q: Parameters<typeof measureQuantity>[2]) => measureQuantity(doc, simulateDc(doc), q);

  it('達しない電圧と、計算した時間より後の値はnullになる', () => {
    expect(measure({ kind: 'portReaches', port: 'OUT', level: 6 })).toBeNull();
    expect(measure({ kind: 'portVoltageAt', port: 'OUT', time: 6 })).toBeNull();
    expect(measure({ kind: 'portReaches', port: 'OUT', level: 3 })).toBeCloseTo(Math.log(2.5), 3);
    expect(measure({ kind: 'currentPeak', component: 'A1' })).toBeCloseTo(5e-4, 9);
  });

  it('定常状態の値は、直流解析から求める', () => {
    expect(measure({ kind: 'portVoltage', port: 'OUT' })).toBeCloseTo(5, 9);
    expect(measure({ kind: 'elementVoltage', component: 'VM1' })).toBeCloseTo(5, 9);
  });
});

describe('単位', () => {
  it('F、H、s、Jを読み取り、接頭語を付けて表示する', () => {
    expect(parseQuantity('100 μF', 'F')).toEqual({ ok: true, value: 100 * 1e-6 });
    expect(parseQuantity('10mH', 'H')).toEqual({ ok: true, value: 0.01 });
    expect(parseQuantity('50 ms', 's')).toEqual({ ok: true, value: 0.05 });
    expect(parseQuantity('5 s', 'S').ok).toBe(false);
    expect(formatSI(4.7e-7, 'F')).toBe('470 nF');
    expect(formatSI(1.25e-5, 'J')).toBe('12.5 μJ');
  });
});

describe('保存データの版3への移行', () => {
  const empty = { attempts: [], progress: [], circuits: [], measurements: [], explanations: [], reviews: [], sessions: [] };

  it('版2のスイッチに「切り替えない」を補い、ほかの値は変えない', () => {
    const doc = asOld(preset('switch'));
    const r = parseBackup(JSON.stringify({ format: 'electron-lab-backup', version: 2, exportedAt: 1, data: { ...empty, circuits: [{ id: 'c', name: '旧', doc, updatedAt: 1 }] } }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const loaded = r.backup.data.circuits[0]!.doc;
    expect(loaded.components.find((c) => c.kind === 'switch')!.params).toEqual({ closed: false, scheduled: false, switchTime: 0.01 });
    expect(asOld(loaded)).toEqual(doc);
    expect(simulateDc(loaded).status).toBe('ok');
  });

  it('端末内のデータベースも、内容を消さずに移行する', async () => {
    const name = `migrate-${Math.random()}`;
    const old = new Dexie(name);
    old.version(2).stores({
      attempts: 'id, at, missionId', progress: 'missionId', circuits: 'id, updatedAt', measurements: 'id, at, context',
      explanations: 'id, at, missionId', reviews: 'id, dueAt', sessions: 'id, at',
    });
    const doc = asOld(preset('switch'));
    await old.table('circuits').put({ id: 'c', name: '旧', doc, updatedAt: 1 });
    await old.table('progress').put({ missionId: 'M006', stepId: 's1', memo: '残す', circuits: { s1: asOld(missionById('M006')!.steps[0]!.circuit!) } });
    old.close();

    const db = new LabDatabase(name);
    const circuit = (await db.circuits.get('c'))!;
    expect(asOld(circuit.doc)).toEqual(doc);
    expect(simulateDc(circuit.doc).status).toBe('ok');
    const progress = (await db.progress.get('M006'))!;
    expect(progress.memo).toBe('残す');
    expect(simulateDc(progress.circuits.s1!).status).toBe('ok');
    await db.delete();
  });

  it('コンデンサ、コイル、計算する時間を、書き出しと読込みで失わない', () => {
    const circuits = ['rc', 'rc-switch', 'rl', 'rl-switch', 'rlc'].map((id) => ({ id, name: id, doc: preset(id), updatedAt: 1 }));
    const r = parseBackup(JSON.stringify({ format: 'electron-lab-backup', version: 3, exportedAt: 1, data: { ...empty, circuits } }));
    expect(r.ok && r.backup.data.circuits).toEqual(circuits);
  });
});
