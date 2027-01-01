import type { MeasurementRow } from '../../assessment/evaluate';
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
  capacitance: { name: '静電容量', unit: 'F' },
  inductance: { name: 'インダクタンス', unit: 'H' },
  resistance: { name: '抵抗値', unit: 'Ω' },
};

/** 記録に含まれる部品から、表とグラフで使う列を決める。 */
export function buildColumns(rows: MeasurementRow[]): Column[] {
  const columns = new Map<string, Column>();
  const add = (column: Column) => {
    if (!columns.has(column.key)) columns.set(column.key, column);
  };
  for (const row of rows) {
    for (const key of Object.keys(row.params)) {
      const dot = key.lastIndexOf('.');
      const spec = CONDITION_KEYS[key.slice(dot + 1)];
      if (!spec) continue;
      add({
        key: `c:${key}`, label: `${key.slice(0, dot)} ${spec.name}`, unit: spec.unit, role: 'condition',
        get: (r) => (typeof r.params[key] === 'number' ? (r.params[key] as number) : null),
      });
    }
    for (const { label, kind } of Object.values(row.readings)) {
      if (kind === 'ammeter') add({ key: `i:${label}`, label: `${label} 電流`, unit: 'A', role: 'reading', get: (r) => r.readings[label]?.i ?? null });
      if (kind === 'voltmeter') add({ key: `v:${label}`, label: `${label} 電圧`, unit: 'V', role: 'reading', get: (r) => r.readings[label]?.v ?? null });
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
  const header = [
    '記録日時', '実験', ...paramKeys,
    ...labels.flatMap((l) => [`${l}.v[V]`, `${l}.i[A]`, `${l}.p[W]`]),
    ...ohmLabels.map((l) => `${l}.R[Ω]`),
  ];
  const lines = rows.map((r) => [
    new Date(r.at).toISOString(), r.context, ...paramKeys.map((k) => r.params[k]),
    ...labels.flatMap((l) => [r.readings[l]?.v, r.readings[l]?.i, r.readings[l]?.p]),
    ...ohmLabels.map((l) => r.ohms[l]),
  ]);
  return tableCsv([header, ...lines]);
}
