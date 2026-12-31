import { useState } from 'react';
import type { MeasurementRow } from '../../assessment/evaluate';
import { formatSI } from '../../engine/units/si';
import type { Column } from './columns';

/** 2件の記録を並べ、変えた条件と結果の差を対応させる。 */
export function ComparePanel({ rows, columns }: { rows: MeasurementRow[]; columns: Column[] }) {
  const [chosen, setChosen] = useState<{ a?: string; b?: string }>({});
  if (rows.length < 2) return <p className="empty">記録が2件以上あると、条件と結果の違いを並べて比べられます。</p>;
  const a = rows.find((r) => r.id === chosen.a) ?? rows.at(-2)!;
  const b = rows.find((r) => r.id === chosen.b) ?? rows.at(-1)!;

  const select = (label: string, value: string, key: 'a' | 'b') => (
    <label className="field inline">
      {label}
      <select value={value} onChange={(e) => setChosen({ ...chosen, [key]: e.target.value })}>
        {rows.map((r, i) => <option key={r.id} value={r.id}>記録{i + 1}</option>)}
      </select>
    </label>
  );
  const lines = columns.map((c) => {
    const [x, y] = [c.get(a), c.get(b)];
    const both = x !== null && y !== null;
    // 丸め誤差だけの差を「変化」と表示しない。
    const same = both && Math.abs(y - x) <= 1e-9 * Math.max(Math.abs(x), Math.abs(y));
    return { column: c, x, y, difference: both ? (same ? 0 : y - x) : null, ratio: both && x !== 0 ? y / x : null };
  });

  return (
    <div className="compare">
      <div className="row">{select('A', a.id, 'a')}{select('B', b.id, 'b')}</div>
      <div className="table-scroll">
        <table>
          <thead><tr><th>項目</th><th>種類</th><th>A</th><th>B</th><th>差(B - A)</th><th>比(B ÷ A)</th></tr></thead>
          <tbody>
            {lines.map(({ column: c, x, y, difference, ratio }) => (
              <tr key={c.key}>
                <th scope="row">{c.label}</th>
                <td>{c.role === 'condition' ? '条件' : '結果'}</td>
                <td className="num">{x === null ? '-' : formatSI(x, c.unit)}</td>
                <td className="num">{y === null ? '-' : formatSI(y, c.unit)}</td>
                <td className="num">{difference === null ? '-' : difference === 0 ? '変化なし' : formatSI(difference, c.unit)}</td>
                <td className="num">{ratio === null ? '-' : Number(ratio.toPrecision(4))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
