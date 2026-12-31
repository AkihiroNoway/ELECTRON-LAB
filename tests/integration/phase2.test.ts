import { describe, expect, it } from 'vitest';
import { compareWithHypotheses, judgeDiagnosis, mergeFindings, remaining } from '../../src/assessment/diagnosis';
import { createRow } from '../../src/assessment/evaluate';
import { computeRank } from '../../src/assessment/mastery';
import { runSweep, sweepOutputs, sweepTargets, sweepValues } from '../../src/assessment/sweep';
import { MISSIONS, missionById } from '../../src/content/missions';
import { ledCircuit, part, sourceUnderTest } from '../../src/content/presets';
import type { StepOf } from '../../src/content/schema';
import { ref } from '../../src/engine/circuit/build';
import type { CircuitDocument } from '../../src/engine/circuit/types';
import { simulateDc } from '../../src/engine/dc/simulate';
import { toCsv } from '../../src/features/laboratory/columns';
import { parseBackup } from '../../src/storage/backup';
import type { Attempt } from '../../src/storage/types';
import { BACKUP_VERSION } from '../../src/storage/types';

const near = (actual: number | null | undefined, expected: number) =>
  expect(Math.abs(actual! - expected)).toBeLessThanOrEqual(1e-9 * Math.abs(expected));

/** 測定点と接地の間に電圧計をつなぐ。 */
const probe = (doc: CircuitDocument, point: string): CircuitDocument => ({
  ...doc,
  components: [...doc.components, part('voltmeter', 'VMX', 900, 300, 90)],
  wires: [...doc.wires, { id: 'x1', from: ref(point), to: ref('VMX.p') }, { id: 'x2', from: ref('VMX.n'), to: ref('GND1.g') }],
});

const diagnoses = MISSIONS.flatMap((m) => m.steps.filter((s): s is StepOf<'diagnose'> => s.type === 'diagnose').map((s) => ({ m, s })));

describe('故障診断(Mission 008)', () => {
  const [first, second] = diagnoses.map((d) => d.s) as [StepOf<'diagnose'>, StepOf<'diagnose'>];

  it('R3の断線: 手計算の4 mA、TP1 8 V、TP2 0 V', () => {
    near(simulateDc(first.circuit!).elements.A0!.i, 0.004);
    near(simulateDc(probe(first.circuit!, 'TP1.t')).elements.VMX!.v, 8);
    expect(simulateDc(probe(first.circuit!, 'TP2.t')).elements.VMX!.v).toBeCloseTo(0, 12);
  });

  it('R4が3 kΩ: 手計算の36/7 mA、TP1 48/7 V、TP2 36/7 V', () => {
    near(simulateDc(second.circuit!).elements.A0!.i, 0.036 / 7);
    near(simulateDc(probe(second.circuit!, 'TP1.t')).elements.VMX!.v, 48 / 7);
    near(simulateDc(probe(second.circuit!, 'TP2.t')).elements.VMX!.v, 36 / 7);
  });

  it('最初の電流計だけでは1つに絞れず、TP2を測ると実際の故障だけが残る', () => {
    for (const { s } of diagnoses) {
      const faulty = s.circuit!.components.find((c) => c.fault)!;
      const before = compareWithHypotheses(s, s.circuit!)!;
      expect(remaining(before).length, s.id).toBeGreaterThan(1);
      const after = mergeFindings(before, compareWithHypotheses(s, probe(s.circuit!, 'TP2.t'))!);
      expect(remaining(after)).toHaveLength(1);
      const answer = s.candidates.find((c) => c.id === remaining(after)[0])!;
      expect(answer.component).toBe(faulty.id);
      expect(answer.fault).toEqual(faulty.fault);
    }
  });

  it('正しい仮説でも根拠が足りなければ合格にせず、矛盾する仮説には測定値を示す', () => {
    const before = compareWithHypotheses(first, first.circuit!)!;
    expect(judgeDiagnosis(before, 'R3-open')).toEqual({ status: 'insufficient', others: 2 });
    const wrong = judgeDiagnosis(before, 'R1-open');
    expect(wrong.status === 'contradicted' && wrong.reason).toContain('4 mA');
    const after = mergeFindings(before, compareWithHypotheses(first, probe(first.circuit!, 'TP2.t'))!);
    expect(judgeDiagnosis(after, 'R3-open')).toEqual({ status: 'correct' });
    expect(judgeDiagnosis(after, 'R4-open').status).toBe('contradicted');
  });

  it('故障の場所を、診断メッセージや記録から読み取れない', () => {
    for (const { s } of diagnoses) {
      const sim = simulateDc(s.circuit!);
      expect(sim.diagnostics).toEqual([]);
      const row = createRow('x', 0, 'M008', s.id, s.circuit!, sim);
      expect(Object.keys(row.readings)).toEqual(['A0']);
    }
  });
});

describe('値を伏せた部品', () => {
  it('Mission 007とMission 011の値は、記録とCSVに含まれない', () => {
    const bench = missionById('M007')!.steps.find((s) => s.id === 's2')!.circuit!;
    const row = createRow('x', 0, 'M007', 's2', bench, simulateDc(bench));
    expect(row.params['R1.resistance']).toBe(1000);
    expect(toCsv([row])).not.toContain('RX');
    const box = missionById('M011')!.steps[0]!.circuit!;
    const boxRow = createRow('x', 0, 'M011', 's1', box, simulateDc(box));
    expect(Object.keys(boxRow.params).some((k) => k.startsWith('V1.'))).toBe(false);
    expect(Object.keys(boxRow.readings).sort()).toEqual(['A1', 'VM1']);
  });

  it('Mission 007の解答は、伏せた値と一致する。電圧計の影響も手計算と一致する', () => {
    const steps = missionById('M007')!.steps;
    const hidden = (id: string) => steps.find((s) => s.id === id)!.circuit!.components.find((c) => c.hidden)!.params.resistance;
    const expected = (id: string, k: number) => (steps.find((s) => s.id === id) as StepOf<'numeric'>).questions[k]!.expected;
    expect(expected('s3', 0)).toBe(hidden('s2'));
    expect(expected('s5', 1)).toBe(hidden('s5'));
    // 1 MΩと10 MΩの並列は10/11 MΩ。9 Vのうち、(10/11)/(1 + 10/11) = 10/21がかかる。
    const v = simulateDc(steps.find((s) => s.id === 's5')!.circuit!).elements.VM1!.v!;
    near(v, 90 / 21);
    near((1e6 * v) / (9 - v), expected('s5', 0));
  });
});

describe('パラメータ掃引', () => {
  const doc = sourceUnderTest(6, 10, 50, false);
  const target = sweepTargets(doc).find((t) => t.key === 'RL.resistance')!;
  const power = sweepOutputs(doc).find((o) => o.label === 'RL 電力')!;

  it('負荷10 Ωで最大0.9 W、5 Ωと20 Ωで0.8 W。元の回路は変えない', () => {
    const { points, skipped } = runSweep(doc, target, [5, 10, 20], power.quantity);
    expect(skipped).toBe(0);
    [0.8, 0.9, 0.8].forEach((y, k) => near(points[k]!.y, y));
    expect(doc.components.find((c) => c.id === 'RL')!.params.resistance).toBe(50);
  });

  it('対数の掃引は両端を正確に含み、比が一定になる', () => {
    const v = sweepValues(1, 100, 61, 'log');
    expect([v[0], v[60]]).toEqual([1, 100]);
    near(v[30], 10);
    expect(runSweep(doc, target, v, power.quantity).points.reduce((a, b) => (b.y > a.y ? b : a)).x).toBeCloseTo(10, 9);
  });

  it('重ねる条件で内部抵抗を変えられ、固定された定数は対象にしない', () => {
    const { points } = runSweep(doc, target, [20], power.quantity, [{ component: 'V1', param: 'internalResistance', value: 20 }]);
    near(points[0]!.y, 0.45);
    expect(sweepTargets(doc).some((t) => t.component === 'V1')).toBe(false);
  });

  it('解けない点は0や無限大にせず、除いた数を返す', () => {
    const led = ledCircuit(5, 330);
    const t = sweepTargets(led).find((x) => x.key === 'R1.resistance')!;
    const two = { ...led, components: led.components.filter((c) => c.kind !== 'ground'), wires: led.wires.filter((w) => w.to.component !== 'GND1') };
    expect(runSweep(two, t, [100, 200], { kind: 'elementCurrent', component: 'LED1' })).toEqual({ points: [], skipped: 2 });
  });
});

describe('保存データの移行', () => {
  it('版1の書き出しデータを、内容を変えずに読み込める', () => {
    const data = { attempts: [], progress: [], circuits: [{ id: 'c1', name: '旧', doc: missionById('M001')!.steps[0]!.circuit!, updatedAt: 1 }], measurements: [], explanations: [], reviews: [], sessions: [] };
    const r = parseBackup(JSON.stringify({ format: 'electron-lab-backup', version: 1, exportedAt: 1, data }));
    expect(r.ok && r.backup.version).toBe(BACKUP_VERSION);
    expect(r.ok && r.backup.data.circuits).toEqual(data.circuits);
  });

  it('LED、伏せた値、故障を含む回路を、書き出しと読込みで失わない', () => {
    const circuits = [missionById('M005'), missionById('M007'), missionById('M008')].flatMap((m) =>
      m!.steps.filter((s) => s.circuit).map((s) => ({ id: `${m!.id}${s.id}`, name: 'x', doc: s.circuit!, updatedAt: 1 })));
    const data = { attempts: [], progress: [], circuits, measurements: [], explanations: [], reviews: [], sessions: [] };
    const r = parseBackup(JSON.stringify({ format: 'electron-lab-backup', version: 2, exportedAt: 1, data }));
    expect(r.ok && r.backup.data.circuits).toEqual(circuits);
  });
});

describe('ランク', () => {
  const attempt = (type: Attempt['type'], missionId: string, stepId: string, hintLevel = 0): Attempt => ({
    id: `${missionId}${stepId}`, at: 0, missionId, stepId, itemId: 'x', type, input: '', correct: true, hintLevel,
    confidence: null, errorType: null, misconception: null, skills: ['dc'],
  });
  const base = [attempt('numeric', 'M001', 's1'), attempt('design', 'M002', 's2'), attempt('design', 'M003', 's4')];
  const all = ['M001', 'M002', 'M003', 'M004', 'M005', 'M006', 'M007', 'M008'];

  it('Circuit Designerには、005～008の完了と、ヒントなしの故障診断2件が必要', () => {
    const both = [...base, attempt('diagnose', 'M008', 's3'), attempt('diagnose', 'M008', 's4')];
    expect(computeRank(both, all)).toBe(3);
    expect(computeRank(both, all.slice(0, 7))).toBe(2);
    expect(computeRank([...base, attempt('diagnose', 'M008', 's3'), attempt('diagnose', 'M008', 's4', 2)], all)).toBe(2);
  });
});
