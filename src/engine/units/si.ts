/**
 * 単位の入出力。内部計算はすべてSI基本単位で行い、
 * 接頭語の付与と丸めは表示の直前だけで行う。
 */

export type Unit = 'V' | 'A' | 'Ω' | 'W' | 'S' | 'F' | 'H' | 's' | 'J' | 'Hz' | 'var' | 'VA' | '°' | 'dB'
  | 'm' | 'm²' | 'C' | 'N' | 'N/m' | 'V/m' | 'V·m' | 'T' | 'T·m' | 'Wb' | 'A·m²' | 'm/s' | 'W/m²' | 'e' | 'u' | 'eV' | 'V/s' | 'A/V²' | '1/V' | '℃' | 'm⁻³' | 'F/m²' | '';

const PREFIX_FACTORS: Record<string, number> = {
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  μ: 1e-6,
  m: 1e-3,
  '': 1,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
};

const DISPLAY_PREFIXES: ReadonlyArray<readonly [number, string]> = [
  [1e9, 'G'],
  [1e6, 'M'],
  [1e3, 'k'],
  [1, ''],
  [1e-3, 'm'],
  [1e-6, 'μ'],
  [1e-9, 'n'],
  [1e-12, 'p'],
];

const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** 接頭語を付けない単位。 */
const PLAIN_UNITS: ReadonlySet<Unit> = new Set<Unit>(['°', 'dB', 'm/s', 'm²', 'A·m²', 'e', 'u', 'A/V²', '1/V', '℃', 'm⁻³']);

const UNIT_ALIASES: Record<string, Unit> = {
  'N/m': 'N/m',
  'V/m': 'V/m',
  'V·m': 'V·m',
  'T·m': 'T·m',
  'A·m²': 'A·m²',
  'A·m2': 'A·m²',
  'W/m²': 'W/m²',
  'W/m2': 'W/m²',
  'm/s': 'm/s',
  'V/s': 'V/s',
  'A/V²': 'A/V²',
  'A/V2': 'A/V²',
  '1/V': '1/V',
  // 入力はNFKCで正規化してから読むため、「℃」は「°C」に、「m⁻³」は「m-3」になる。
  '°C': '℃',
  'm-3': 'm⁻³',
  'F/m²': 'F/m²',
  'F/m2': 'F/m²',
  'm²': 'm²',
  m2: 'm²',
  Wb: 'Wb',
  eV: 'eV',
  m: 'm',
  e: 'e',
  u: 'u',
  // 「VA」を「A」と読み違えないよう、長い単位を先に置く。
  VA: 'VA',
  var: 'var',
  Hz: 'Hz',
  dB: 'dB',
  '°': '°',
  度: '°',
  V: 'V',
  A: 'A',
  W: 'W',
  S: 'S',
  F: 'F',
  H: 'H',
  s: 's',
  秒: 's',
  J: 'J',
  C: 'C',
  N: 'N',
  T: 'T',
  Ω: 'Ω',
  ohm: 'Ω',
  Ohm: 'Ω',
  オーム: 'Ω',
};

/** 接頭語とも読める単位。その単位を求めているときだけ、単位として読む。 */
const AMBIGUOUS_UNITS: ReadonlySet<string> = new Set(['m', 'e', 'u']);

export type ParseResult = { ok: true; value: number } | { ok: false; error: string };

/**
 * "4.7k" "4k7" "3 mA" "1e3Ω" などをSI値へ変換する。
 * 大文字Mはメガ、小文字mはミリとして区別する。
 */
export function parseQuantity(input: string, expected: Unit): ParseResult {
  // 画面の表示と同じ「1×10²²」の形も、そのまま入力できるようにする。
  const plain = input.replace(/×10([⁻⁰¹²³⁴-⁹]+)/, (_, e: string) => `e${e.replace(/./gu, (c) => (c === '⁻' ? '-' : String(SUPERSCRIPTS.indexOf(c))))}`);
  const text = plain.normalize('NFKC').replace(/[\s,]/g, '').replace(/−/g, '-');
  if (text === '') return { ok: false, error: '値を入力してください。' };

  if (expected === 'Ω') {
    const rkm = /^(\d+)([RrkKMG])(\d+)$/.exec(text);
    if (rkm) {
      const factor = PREFIX_FACTORS[rkm[2] === 'R' || rkm[2] === 'r' ? '' : rkm[2]!]!;
      return { ok: true, value: Number(`${rkm[1]}.${rkm[3]}`) * factor };
    }
  }

  const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(.*)$/.exec(text);
  if (!match) return { ok: false, error: `「${input}」は数値として読み取れません。` };

  const mantissa = Number(match[1]);
  const suffix = match[2]!;

  let prefix = suffix;
  for (const alias of Object.keys(UNIT_ALIASES)) {
    if (suffix.endsWith(alias) && (!AMBIGUOUS_UNITS.has(alias) || expected === alias)) {
      if (UNIT_ALIASES[alias] !== expected) {
        return { ok: false, error: `単位が違います。${expected || '単位なしの数値'} で入力してください。` };
      }
      prefix = suffix.slice(0, -alias.length);
      break;
    }
  }

  const factor = expected === 'm' && prefix === 'c' ? 1e-2 : PREFIX_FACTORS[prefix];
  if (factor === undefined) {
    return { ok: false, error: `「${suffix}」は使用できない単位または接頭語です。` };
  }
  const value = mantissa * factor;
  if (!Number.isFinite(value)) return { ok: false, error: '値が大きすぎて扱えません。' };
  return { ok: true, value };
}

/** これより小さい絶対値は、倍精度計算の残差とみなして0と表示する。 */
const DISPLAY_ZERO = 1e-13;

/** 有効数字digits桁で丸め、適切な接頭語を付けて表示する。非有限値は表示しない。 */
export function formatSI(value: number | null | undefined, unit: Unit, digits = 4): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '測定不能';
  const suffix = (prefix: string) => (unit === '' && prefix === '' ? '' : ` ${prefix}${unit}`);
  if (unit === 'm⁻³' && value !== 0) {
    const [mantissa, exponent] = value.toExponential(digits - 1).split('e') as [string, string];
    return `${Number(mantissa)}×10${Number(exponent).toString().replace(/./gu, (c) => (c === '-' ? '⁻' : SUPERSCRIPTS[Number(c)]!))} m⁻³`;
  }
  if (PLAIN_UNITS.has(unit)) return `${Number(Math.abs(value) < 1e-9 ? 0 : value.toPrecision(digits))} ${unit}`;
  if (Math.abs(value) < DISPLAY_ZERO) return `0${suffix('')}`;

  const rounded = Number(value.toPrecision(digits));
  const magnitude = Math.abs(rounded);
  const [scale, prefix] =
    DISPLAY_PREFIXES.find(([s]) => magnitude >= s * (1 - 1e-12)) ??
    DISPLAY_PREFIXES[DISPLAY_PREFIXES.length - 1]!;
  const scaled = Number((rounded / scale).toPrecision(digits));
  return `${scaled}${suffix(prefix)}`;
}
