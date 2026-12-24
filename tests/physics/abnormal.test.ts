import { describe, expect, it } from 'vitest';
import type { CircuitDocument, DiagnosticCode } from '../../src/engine/circuit/types';
import { simulateDc } from '../../src/engine/dc/simulate';
import { solveLinear } from '../../src/engine/solver/linear';
import { AM, circuit, divider, G, I, OM, R, SW, V, VM } from '../helpers';

const codes = (doc: CircuitDocument) => simulateDc(doc).diagnostics.map((d) => d.code);
const expectError = (doc: CircuitDocument, code: DiagnosticCode) => {
  const r = simulateDc(doc);
  expect(r.status).toBe('error');
  expect(r.diagnostics.map((d) => d.code)).toContain(code);
  expect(r.elements).toEqual({});
};

describe('異常な回路の検出', () => {
  it('部品なし・配線なし', () => {
    expectError(circuit([], []), 'EMPTY_CIRCUIT');
    expectError(circuit([V('V1', 5), R('R1', 100)], []), 'EMPTY_CIRCUIT');
  });

  it('基準電位の欠落', () => {
    expectError(circuit([V('V1', 5), R('R1', 100)], [['V1.p', 'R1.a'], ['V1.n', 'R1.b']]), 'MISSING_GROUND');
  });

  it('導線による短絡、電流計を並列に入れた短絡', () => {
    expectError(circuit([V('V1', 5), G()], [['V1.p', 'V1.n'], ['V1.n', 'G.g']]), 'SHORTED_SOURCE');
    expectError(
      circuit([V('V1', 5), AM('A1'), R('R1', 100), G()], [
        ['V1.p', 'R1.a'], ['V1.n', 'R1.b'], ['V1.n', 'G.g'], ['A1.p', 'R1.a'], ['A1.n', 'R1.b'],
      ]),
      'SHORTED_SOURCE',
    );
  });

  it('矛盾する理想電圧源と、一意に決まらない同電圧の並列', () => {
    const pair = (a: number, b: number) =>
      circuit([V('V1', a), V('V2', b), R('R1', 100), G()], [
        ['V1.p', 'V2.p'], ['V1.n', 'V2.n'], ['V1.n', 'G.g'], ['R1.a', 'V1.p'], ['R1.b', 'V1.n'],
      ]);
    expectError(pair(5, 9), 'CONFLICTING_SOURCES');
    expectError(pair(5, 5), 'INDETERMINATE_LOOP');
  });

  it('内部抵抗があれば電圧の異なる電源の並列も解ける', () => {
    const r = simulateDc(
      circuit([V('V1', 5, 1), V('V2', 9, 1), G()], [['V1.p', 'V2.p'], ['V1.n', 'V2.n'], ['V1.n', 'G.g']]),
    );
    expect(r.status).toBe('ok');
    expect(r.elements.V1!.v).toBeCloseTo(7, 10);
    expect(r.elements.V1!.i).toBeCloseTo(2, 10);
  });

  it('電流源の開放', () => {
    expectError(circuit([I('I1', 0.01), R('R1', 100), G()], [['I1.p', 'R1.a'], ['I1.n', 'G.g']]), 'CURRENT_SOURCE_OPEN');
  });

  it('不正な部品定数: 負、0、NaN、無限大、範囲外', () => {
    for (const bad of [-100, 0, Number.NaN, Number.POSITIVE_INFINITY, 1e12]) {
      expectError(divider(5, bad, 2000), 'INVALID_PARAMETER');
    }
  });

  it('存在しない端子への配線', () => {
    expectError(circuit([V('V1', 5), G()], [['V1.p', 'R9.a'], ['V1.n', 'G.g']]), 'BROKEN_REFERENCE');
  });

  it('未接続端子は警告し、電流0として解く', () => {
    const r = simulateDc(circuit([V('V1', 5), R('R1', 100), G()], [['V1.p', 'R1.a'], ['V1.n', 'G.g']]));
    expect(r.status).toBe('ok');
    expect(r.diagnostics.map((d) => d.code)).toContain('UNCONNECTED_TERMINAL');
    expect(r.elements.R1!.i).toBe(0);
  });

  it('開いたスイッチの両端には電源電圧が現れ、電流は0', () => {
    const r = simulateDc(
      circuit([V('V1', 5), SW('S1', false), R('R1', 100), G()], [
        ['V1.p', 'S1.a'], ['S1.b', 'R1.a'], ['R1.b', 'V1.n'], ['V1.n', 'G.g'],
      ]),
    );
    expect(r.elements.S1!.v).toBeCloseTo(5, 12);
    expect(r.elements.R1!.i).toBe(0);
  });

  it('浮遊節点は警告し、電位を表示しない', () => {
    const doc = divider(5, 3000, 2000);
    doc.components.push(R('X1', 100), R('X2', 100));
    doc.wires.push({ id: 'x', from: { component: 'X1', terminal: 'a' }, to: { component: 'X2', terminal: 'a' } });
    const r = simulateDc(doc);
    expect(r.status).toBe('ok');
    expect(r.diagnostics.map((d) => d.code)).toContain('FLOATING_NODES');
    expect(r.nodeVoltages[r.terminalNode['X1:a']!]).toBeNull();
  });

  it('つながっていない回路間の電圧計は測定不能', () => {
    const doc = divider(5, 3000, 2000);
    doc.components.push(R('X1', 100), VM('M1'));
    doc.wires.push(
      { id: 'x1', from: { component: 'M1', terminal: 'p' }, to: { component: 'R1', terminal: 'a' } },
      { id: 'x2', from: { component: 'M1', terminal: 'n' }, to: { component: 'X1', terminal: 'a' } },
    );
    const r = simulateDc(doc);
    expect(r.elements.M1!.v).toBeNull();
    expect(r.diagnostics.map((d) => d.code)).toContain('METER_UNDEFINED');
  });

  it('電源がある回路の抵抗測定は無効、開放は開放と表示する', () => {
    const doc = divider(5, 3000, 2000);
    doc.components.push(OM('M'));
    doc.wires.push(
      { id: 'x1', from: { component: 'M', terminal: 'p' }, to: { component: 'R2', terminal: 'a' } },
      { id: 'x2', from: { component: 'M', terminal: 'n' }, to: { component: 'R2', terminal: 'b' } },
    );
    expect(simulateDc(doc).ohmReadings.M!.status).toBe('invalid');
    // 電源を無効にすると、R1は片側が開放なのでR2だけが測れる。
    doc.components[0]!.enabled = false;
    const off = simulateDc(doc).ohmReadings.M!;
    expect(off.status === 'value' && off.ohms).toBeCloseTo(2000, 8);

    const open = simulateDc(circuit([R('R1', 100), OM('M')], [['M.p', 'R1.a']]));
    expect(open.ohmReadings.M!.status).toBe('open');
  });

  it('無効にした部品は取り外したものとして扱う', () => {
    const doc = divider(5, 3000, 2000);
    doc.components.find((c) => c.id === 'R2')!.enabled = false;
    const r = simulateDc(doc);
    expect(r.nodeVoltages[r.terminalNode['OUT:t']!]).toBeCloseTo(5, 10);
    expect(r.elements.R2).toBeUndefined();
  });
});

describe('極端な条件', () => {
  it('1 mΩと1 GΩの混在でも、1 mΩの電圧降下を桁落ちなく求める', () => {
    // 1 V / (1e9 + 1e-3) Ω ≒ 1e-9 A。1 mΩでの電圧降下は1e-12 V。
    const r = simulateDc(divider(1, 1e-3, 1e9));
    expect(r.status).toBe('ok');
    expect(Math.abs(r.elements.R1!.i! - 1e-9) / 1e-9).toBeLessThan(1e-6);
    expect(codes(divider(1, 1e-3, 1e9))).not.toContain('NUMERICAL_ERROR');
  });

  it('電圧がかかっていても電流の流れない回路を、計算誤差と誤判定しない', () => {
    const doc = circuit(
      [V('V1', 13.7), R('R1', 37), R('R2', 81000), R('R3', 910), G()],
      [['V1.p', 'R1.a'], ['R1.b', 'R2.a'], ['R1.b', 'R3.a'], ['R2.b', 'R3.b'], ['V1.n', 'G.g']],
    );
    const r = simulateDc(doc);
    expect(r.status).toBe('ok');
    expect(Math.abs(r.elements.R1!.i!)).toBeLessThan(1e-12);
  });

  it('結果にNaNやInfinityを含めない', () => {
    for (const doc of [divider(1000, 1e-3, 1e-3), divider(-1000, 1e9, 1e9), divider(0, 100, 100)]) {
      for (const e of Object.values(simulateDc(doc).elements)) {
        for (const value of [e.v, e.i, e.p]) expect(value === null || Number.isFinite(value)).toBe(true);
      }
    }
  });

  it('200本のはしご回路を解け、KCL残差が小さい', () => {
    const parts = [V('V1', 10), G()];
    const wires: Array<[string, string]> = [['V1.n', 'G.g']];
    let previous = 'V1.p';
    for (let k = 1; k <= 100; k++) {
      parts.push(R(`S${k}`, 100), R(`P${k}`, 1000));
      wires.push([previous, `S${k}.a`], [`S${k}.b`, `P${k}.a`], [`P${k}.b`, 'G.g']);
      previous = `S${k}.b`;
    }
    const r = simulateDc(circuit(parts, wires));
    expect(r.status).toBe('ok');
    // 無限はしごの入力抵抗: Rs/2 + sqrt(Rs^2/4 + Rs*Rp) = 50 + sqrt(102500) = 370.156... Ω
    expect(10 / -r.elements.V1!.i!).toBeCloseTo(370.1562, 3);
    expect(r.quality!.maxRelativeKclResidual).toBeLessThan(1e-9);
  });

  it('特異行列と非有限値を検出する', () => {
    const rows = (m: number[][]) => m.map((row) => Float64Array.from(row));
    expect(solveLinear(rows([[1, 2], [2, 4]]), Float64Array.from([1, 2]))).toMatchObject({ ok: false, reason: 'singular' });
    expect(solveLinear(rows([[1, Number.NaN], [0, 1]]), Float64Array.from([1, 1]))).toMatchObject({ ok: false, reason: 'invalid' });
  });
});
