import { describe, expect, it } from 'vitest';
import { createComponent } from '../../src/engine/circuit/build';
import type { ParamValue } from '../../src/engine/circuit/types';
import { MAX_LEDS } from '../../src/engine/dc/solveWithLeds';
import { simulateDc } from '../../src/engine/dc/simulate';
import { AM, circuit, G, I, OM, R, V } from '../helpers';

const LED = (id: string, forwardVoltage = 2, params: Record<string, ParamValue> = {}) =>
  createComponent('led', { x: 0, y: 0 }, { id, label: id, params: { forwardVoltage, ...params } });
const near = (actual: number | null | undefined, expected: number) =>
  expect(Math.abs(actual! - expected)).toBeLessThanOrEqual(1e-9 * Math.max(Math.abs(expected), 1e-6));
const codes = (sim: ReturnType<typeof simulateDc>) => sim.diagnostics.map((d) => d.code);

const single = (v: number, r: number, led = LED('D1')) =>
  simulateDc(circuit([V('V1', v), R('R1', r), led, G()], [['V1.p', 'R1.a'], ['R1.b', 'D1.a'], ['D1.k', 'V1.n'], ['V1.n', 'G.g']]));

describe('定電圧降下モデルのLED', () => {
  it('5 V・300 Ω・順方向電圧2 Vで10 mA、抵抗30 mW、LED20 mW(仕様書の値)', () => {
    const s = single(5, 300);
    near(s.elements.D1!.i, 0.01);
    near(s.elements.D1!.v, 2);
    near(s.elements.R1!.p, 0.03);
    near(s.elements.D1!.p, 0.02);
    near(s.elements.V1!.p, -0.05);
  });

  it('順方向電圧以下では電流が流れず、LEDに電源電圧がそのままかかる', () => {
    for (const v of [0, 1, 2]) {
      const s = single(v, 300);
      expect(s.status, `${v} V`).toBe('ok');
      near(s.elements.D1!.i, 0);
      near(s.elements.D1!.v, v);
    }
  });

  it('逆向きの電圧では流れない', () => {
    const s = single(-5, 300);
    near(s.elements.D1!.i, 0);
    near(s.elements.D1!.v, -5);
  });

  it('導通時の抵抗を含めると、(5 - 2)/(280 + 20) = 10 mA、LEDは2.2 V', () => {
    const s = single(5, 280, LED('D1', 2, { onResistance: 20 }));
    near(s.elements.D1!.i, 0.01);
    near(s.elements.D1!.v, 2.2);
  });

  it('直列2個: 5 Vでは1 V分が抵抗に、3 Vでは両方とも非導通', () => {
    const two = (v: number) =>
      simulateDc(circuit([V('V1', v), R('R1', 100), LED('D1'), LED('D2'), G()], [
        ['V1.p', 'R1.a'], ['R1.b', 'D1.a'], ['D1.k', 'D2.a'], ['D2.k', 'V1.n'], ['V1.n', 'G.g'],
      ]));
    near(two(5).elements.D2!.i, 0.01);
    expect(two(3).status).toBe('ok');
    near(two(3).elements.D1!.i, 0);
  });

  it('順方向電圧の異なるLEDを並列にすると、低い方だけが点灯する', () => {
    const s = simulateDc(circuit([V('V1', 5), R('R1', 300), LED('D1', 2), LED('D2', 3), G()], [
      ['V1.p', 'R1.a'], ['R1.b', 'D1.a'], ['R1.b', 'D2.a'], ['D1.k', 'V1.n'], ['D2.k', 'V1.n'], ['V1.n', 'G.g'],
    ]));
    near(s.elements.D1!.i, 0.01);
    near(s.elements.D2!.i, 0);
  });

  it('同じLEDを直接並列にすると配分を決められず、エラーにする', () => {
    const s = simulateDc(circuit([V('V1', 5), R('R1', 300), LED('D1'), LED('D2'), G()], [
      ['V1.p', 'R1.a'], ['R1.b', 'D1.a'], ['R1.b', 'D2.a'], ['D1.k', 'V1.n'], ['D2.k', 'V1.n'], ['V1.n', 'G.g'],
    ]));
    expect(s.status).toBe('error');
    expect(codes(s)).toContain('LED_NOT_UNIQUE');
    expect(s.elements).toEqual({});
  });

  it('抵抗なしで電圧源につなぐと、値を作らずにエラーにする', () => {
    const s = simulateDc(circuit([V('V1', 5), LED('D1'), G()], [['V1.p', 'D1.a'], ['D1.k', 'V1.n'], ['V1.n', 'G.g']]));
    expect(codes(s)).toContain('LED_NO_SOLUTION');
  });

  it('LEDと無関係な短絡では、短絡を原因として示す', () => {
    const s = simulateDc(circuit([V('V1', 5), AM('A1'), R('R1', 300), LED('D1'), G()], [
      ['V1.p', 'A1.p'], ['A1.n', 'V1.n'], ['V1.p', 'R1.a'], ['R1.b', 'D1.a'], ['D1.k', 'V1.n'], ['V1.n', 'G.g'],
    ]));
    expect(codes(s)).toContain('SHORTED_SOURCE');
  });

  it('電流源で駆動でき、逆向きの電流源では解がない', () => {
    const drive = (i: number) =>
      simulateDc(circuit([I('I1', i), LED('D1'), G()], [['I1.p', 'D1.a'], ['D1.k', 'I1.n'], ['I1.n', 'G.g']]));
    near(drive(0.01).elements.D1!.v, 2);
    expect(drive(-0.01).status).toBe('error');
  });

  it('定格電流を超えると警告し、LEDを含む回路の抵抗測定は無効とする', () => {
    expect(codes(single(5, 100))).toContain('LED_OVER_CURRENT');
    expect(codes(single(5, 150))).not.toContain('LED_OVER_CURRENT');
    const s = simulateDc(circuit([OM('OM1'), R('R1', 100), LED('D1')], [['OM1.p', 'R1.a'], ['R1.b', 'D1.a'], ['D1.k', 'OM1.n']]));
    expect(s.ohmReadings.OM1).toEqual({ status: 'invalid', reason: 'LEDかダイオードがつながっています' });
  });

  it('LEDの数の上限を超えたら、計算せずに知らせる', () => {
    const n = MAX_LEDS + 1;
    const ids = Array.from({ length: n }, (_, k) => `D${k}`);
    const s = simulateDc(circuit([V('V1', 5), G(), ...ids.map((id) => LED(id)), ...ids.map((id) => R(`R${id}`, 300))], [
      ['V1.n', 'G.g'], ...ids.flatMap((id): Array<[string, string]> => [['V1.p', `R${id}.a`], [`R${id}.b`, `${id}.a`], [`${id}.k`, 'V1.n']]),
    ]));
    expect(codes(s)).toContain('LED_TOO_MANY');
  });

  it('無作為な回路でも、採用した解はLEDの条件と電力収支を満たす', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let lit = 0;
    for (let k = 0; k < 60; k++) {
      const parts = [V('V1', 12 * random() - 3), V('V2', 9 * random()), ...[1, 2, 3, 4].map((n) => R(`R${n}`, 50 + 2000 * random())),
        LED('D1', 1.5 + 2 * random()), LED('D2', 1.5 + 2 * random()), LED('D3', 1.5 + 2 * random()), G()];
      const s = simulateDc(circuit(parts, [
        ['V1.p', 'R1.a'], ['R1.b', 'D1.a'], ['D1.k', 'R2.a'], ['R2.b', 'G.g'], ['V1.n', 'G.g'], ['V2.n', 'G.g'],
        ['V2.p', 'R3.a'], ['R3.b', 'D2.a'], ['D2.k', 'D1.k'], ['D3.a', 'R1.b'], ['D3.k', 'R4.a'], ['R4.b', 'V2.p'],
      ]));
      expect(s.status).toBe('ok');
      for (const id of ['D1', 'D2', 'D3']) {
        const { v, i } = s.elements[id]!;
        const vf = parts.find((p) => p.id === id)!.params.forwardVoltage as number;
        expect(i!).toBeGreaterThanOrEqual(-1e-12);
        if (v !== null) expect(v).toBeLessThanOrEqual(vf + 1e-9);
        if (i! > 1e-9) { lit++; expect(Math.abs(v! - vf)).toBeLessThan(1e-9); }
      }
      // 全LEDが非導通だと電流も電力も0になり、相対残差は丸め誤差どうしの比になる。
      // そこで、12 V・1/50 Sの規模での倍精度の丸め(1e-15 W、1e-16 A)を下限として、絶対値で確かめる。
      const powers = Object.values(s.elements).map((e) => e.p!);
      const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
      expect(Math.abs(sum(powers))).toBeLessThanOrEqual(1e-12 * sum(powers.map(Math.abs)) + 1e-15);
      const i = (id: string) => s.elements[id]!.i!;
      const largest = Math.max(...Object.values(s.elements).map((e) => Math.abs(e.i!)));
      expect(Math.abs(i('R1') - i('D1') - i('D3'))).toBeLessThanOrEqual(1e-12 * largest + 1e-16);
      expect(Math.abs(i('D1') + i('D2') - i('R2'))).toBeLessThanOrEqual(1e-12 * largest + 1e-16);
    }
    expect(lit).toBeGreaterThan(20);
  });
});
