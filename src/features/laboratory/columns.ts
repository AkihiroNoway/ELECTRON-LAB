import type { MeasurementRow } from '../../assessment/evaluate';
import { FIELD_KINDS } from '../../engine/electromagnetism/scene';
import type { Unit } from '../../engine/units/si';

export interface Column {
  key: string;
  label: string;
  unit: Unit;
  role: 'condition' | 'reading';
  get: (row: MeasurementRow) => number | null;
}

const CONDITION_KEYS: Record<string, { name: string; unit: Unit }> = {
  voltage: { name: '電圧設定', unit: 'V' },
  current: { name: '電流設定', unit: 'A' },
  time: { name: '時刻', unit: 's' },
  frequency: { name: '周波数', unit: 'Hz' },
  amplitude: { name: '振幅', unit: 'V' },
  capacitance: { name: '静電容量', unit: 'F' },
  inductance: { name: 'インダクタンス', unit: 'H' },
  resistance: { name: '抵抗値', unit: 'Ω' },
  temperature: { name: '温度', unit: '℃' },
};

/** 交流の定常状態を、実効値で記録した行か。 */
export const isEffective = (row: MeasurementRow): boolean => row.params['t.rms'] === true;

/** 記録に含まれる部品から、表とグラフで使う列を決める。 */
export function buildColumns(rows: MeasurementRow[]): Column[] {
  const columns = new Map<string, Column>();
  const add = (column: Column) => {
    if (!columns.has(column.key)) columns.set(column.key, column);
  };
  for (const row of rows) {
    if (row.scene) {
      const kind = FIELD_KINDS[row.scene];
      for (const key of Object.keys(row.params)) {
        const [owner, name] = [key.slice(0, key.lastIndexOf('.')), key.slice(key.lastIndexOf('.') + 1)];
        const spec = kind.params.find((p) => p.key === name);
        const own = owner === 'scene' && spec ? spec
          : key === 't.time' ? { label: '時刻', unit: 's' as Unit }
          : name === 'value' ? { label: `${owner} ${kind.body!.name}`, unit: kind.body!.unit } : { label: `${owner} ${name}`, unit: 'm' as Unit };
        add({ key: `c:${key}`, label: own.label, unit: own.unit, role: 'condition', get: (r) => (typeof r.params[key] === 'number' ? (r.params[key] as number) : null) });
      }
      for (const [key, { label, unit }] of Object.entries(row.values ?? {})) {
        add({ key: `m:${key}`, label, unit, role: 'reading', get: (r) => r.values?.[key]?.value ?? null });
      }
      continue;
    }
    for (const key of Object.keys(row.params)) {
      const dot = key.lastIndexOf('.');
      const spec = CONDITION_KEYS[key.slice(dot + 1)];
      if (!spec) continue;
      add({
        key: `c:${key}`, label: `${key.slice(0, dot)} ${spec.name}`, unit: spec.unit, role: 'condition',
        get: (r) => (typeof r.params[key] === 'number' ? (r.params[key] as number) : null),
      });
    }
    // 瞬時値と実効値は意味が違うため、別の列に分ける。
    const rms = isEffective(row);
    const mark = rms ? '(実効値)' : '';
    for (const { label, kind } of Object.values(row.readings)) {
      const same = (r: MeasurementRow) => isEffective(r) === rms;
      if (kind === 'ammeter') add({ key: `${rms ? 'I' : 'i'}:${label}`, label: `${label} 電流${mark}`, unit: 'A', role: 'reading', get: (r) => (same(r) ? (r.readings[label]?.i ?? null) : null) });
      if (kind === 'voltmeter') add({ key: `${rms ? 'V' : 'v'}:${label}`, label: `${label} 電圧${mark}`, unit: 'V', role: 'reading', get: (r) => (same(r) ? (r.readings[label]?.v ?? null) : null) });
      if (rms && (kind === 'ammeter' || kind === 'voltmeter')) add({ key: `a:${label}`, label: `${label} 位相`, unit: '°', role: 'reading', get: (r) => r.readings[label]?.phase ?? null });
      if (kind === 'resistor') add({ key: `p:${label}`, label: `${label} 消費電力`, unit: 'W', role: 'reading', get: (r) => r.readings[label]?.p ?? null });
    }
    for (const label of Object.keys(row.ohms)) {
      add({ key: `r:${label}`, label: `${label} 抵抗`, unit: 'Ω', role: 'reading', get: (r) => r.ohms[label] ?? null });
    }
  }
  const list = [...columns.values()];
  // 時刻は、部品の設定より先に置く。
  list.sort((a, b) => Number(b.key === 'c:t.time') - Number(a.key === 'c:t.time'));
  return [...list.filter((c) => c.role === 'condition'), ...list.filter((c) => c.role === 'reading')];
}

/** 最小二乗法による直線近似。xが2種類未満なら求めない。 */
export function linearFit(points: Array<{ x: number; y: number }>): { slope: number; intercept: number } | null {
  const n = points.length;
  if (n < 2) return null;
  const mx = points.reduce((s, p) => s + p.x, 0) / n;
  const my = points.reduce((s, p) => s + p.y, 0) / n;
  const sxx = points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  if (sxx <= 1e-24 * Math.max(1, mx * mx)) return null;
  const slope = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx;
  return { slope, intercept: my - slope * mx };
}

/** 表をCSVにする。Excelで文字化けしないようBOMを付ける。 */
export function tableCsv(lines: unknown[][]): string {
  const cell = (value: unknown): string => {
    const text = value === null || value === undefined ? '' : String(value);
    return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return `\uFEFF${lines.map((line) => line.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** 記録した電圧・電流・電力をSI基本単位で出力する。 */
export function toCsv(rows: MeasurementRow[]): string {
  const paramKeys = [...new Set(rows.flatMap((r) => Object.keys(r.params)))];
  const labels = [...new Set(rows.flatMap((r) => Object.keys(r.readings)))];
  const ohmLabels = [...new Set(rows.flatMap((r) => Object.keys(r.ohms)))];
  const phased = labels.filter((l) => rows.some((r) => r.readings[l]?.phase !== undefined));
  const values = [...new Map(rows.flatMap((r) => Object.entries(r.values ?? {}).map(([k, v]) => [k, `${v.label}[${v.unit}]`] as const)))];
  const header = [
    '記録日時', '実験', ...paramKeys,
    ...labels.flatMap((l) => [`${l}.v[V]`, `${l}.i[A]`, `${l}.p[W]`]),
    ...phased.map((l) => `${l}.phase[°]`),
    ...ohmLabels.map((l) => `${l}.R[Ω]`),
    ...values.map(([, label]) => label),
  ];
  const lines = rows.map((r) => [
    new Date(r.at).toISOString(), r.context, ...paramKeys.map((k) => r.params[k]),
    ...labels.flatMap((l) => [r.readings[l]?.v, r.readings[l]?.i, r.readings[l]?.p]),
    ...phased.map((l) => r.readings[l]?.phase),
    ...ohmLabels.map((l) => r.ohms[l]),
    ...values.map(([k]) => r.values?.[k]?.value),
  ]);
  return tableCsv([header, ...lines]);
}
