import { describe, expect, it } from 'vitest';
import { formatSI, parseQuantity } from '../../src/engine/units/si';

describe('単位の読み取り', () => {
  it.each([
    ['1000', 'Ω', 1000],
    ['4.7k', 'Ω', 4700],
    ['4k7', 'Ω', 4700],
    ['2.2 kΩ', 'Ω', 2200],
    ['1M', 'Ω', 1e6],
    ['１０ｋ', 'Ω', 10000],
    ['5 mA', 'A', 0.005],
    ['-12V', 'V', -12],
    ['1e3', 'Ω', 1000],
    ['25mW', 'W', 0.025],
  ] as const)('%s', (text, unit, expected) => {
    const r = parseQuantity(text, unit);
    expect(r.ok && r.value).toBeCloseTo(expected, 12);
  });

  it.each([['', 'V'], ['abc', 'V'], ['5 mA', 'V'], ['5x', 'Ω'], ['1e999', 'V']] as const)('不正な入力 %s', (text, unit) => {
    expect(parseQuantity(text, unit).ok).toBe(false);
  });
});

describe('表示', () => {
  it.each([
    [0.005, 'A', '5 mA'],
    [545.4545454, 'Ω', '545.5 Ω'],
    [999.96, 'Ω', '1 kΩ'],
    [0.000625, 'A', '625 μA'],
    [1e-16, 'A', '0 A'],
    [-1.25, 'V', '-1.25 V'],
    [Number.NaN, 'V', '測定不能'],
    [Number.POSITIVE_INFINITY, 'V', '測定不能'],
    [null, 'V', '測定不能'],
  ] as const)('%s', (value, unit, expected) => {
    expect(formatSI(value, unit)).toBe(expected);
  });
});
