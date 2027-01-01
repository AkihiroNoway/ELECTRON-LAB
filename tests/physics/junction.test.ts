import { describe, expect, it } from 'vitest';
import { ELEMENTARY_CHARGE, EPSILON_0 } from '../../src/engine/electromagnetism/constants';
import { junctionState, potentialAt, type Junction } from '../../src/engine/semiconductor/junction';
import { formatSI, parseQuantity } from '../../src/engine/units/si';

const base: Junction = { acceptors: 1e22, donors: 1e22, bias: 0, temperature: 26.85 };
const SILICON = 11.7 * EPSILON_0;
const close = (actual: number, expected: number, tolerance = 1e-9) => expect(Math.abs(actual / expected - 1)).toBeLessThan(tolerance);

describe('PN接合(空乏近似)', () => {
  it('300 Kの拡散電位が (kT/q)ln(NA ND/ni²) の手計算と一致する', () => {
    // kT/q = 25.8520 mV、ln(10¹²) = 27.6310。
    close(junctionState(base)!.builtIn, 0.0258520 * 27.6310, 1e-4);
  });

  it('幅は電位差の平方根に比例し、接合容量は幅に反比例する', () => {
    const a = junctionState(base)!;
    const b = junctionState({ ...base, bias: -3 * a.builtIn })!;
    close(b.width / a.width, 2);
    close(a.capacitance / b.capacitance, 2);
  });

  it('両側のイオンの電気量が等しく、電場の最大値がガウスの法則を満たす', () => {
    const j = { ...base, acceptors: 3e23, donors: 2e21, bias: -4 };
    const s = junctionState(j)!;
    close(j.acceptors * s.pSide, j.donors * s.nSide);
    close(s.pSide + s.nSide, s.width);
    close(s.field, (ELEMENTARY_CHARGE * j.donors * s.nSide) / SILICON);
  });

  it('電位は接合面で連続し、傾きが電場と一致し、両端の差が障壁になる', () => {
    const j = { ...base, acceptors: 5e22, donors: 1e22, bias: -1 };
    const s = junctionState(j)!;
    const h = s.width * 1e-5;
    close(potentialAt(j, s, -1e-16), potentialAt(j, s, 0), 1e-6);
    close((potentialAt(j, s, h) - potentialAt(j, s, -h)) / (2 * h), s.field, 1e-4);
    expect(potentialAt(j, s, -s.width)).toBe(0);
    close(potentialAt(j, s, s.width), s.builtIn + 1);
  });

  it('端の少数キャリアは、電圧がkT/q・ln10増えるごとに10倍になる', () => {
    const a = junctionState(base)!;
    close(junctionState({ ...base, bias: a.vt * Math.LN10 })!.holes / a.holes, 10);
    close(a.holes * base.donors, a.ni ** 2);
  });

  it('拡散電位以上の順方向電圧では、値を出さない', () => {
    expect(junctionState({ ...base, bias: 0.8 })).toBeNull();
  });
});

it('キャリア密度は指数で表示し、その表示を読み戻せる', () => {
  expect(formatSI(1e22, 'm⁻³')).toBe('1×10²² m⁻³');
  expect(formatSI(2.5e21, 'm⁻³')).toBe('2.5×10²¹ m⁻³');
  for (const text of ['2.5×10²¹ m⁻³', '2.5e21', '2.5e21 m-3']) expect(parseQuantity(text, 'm⁻³')).toEqual({ ok: true, value: 2.5e21 });
});
