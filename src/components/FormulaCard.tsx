import { href } from '../app/router';
import { presetPath } from '../content/fieldPresets';
import { formulaById } from '../content/formulas';
import type { Formula as FormulaData } from '../content/schema';
import { Chart } from './Chart';
import { Formula, InlineText, RichText } from './Math';

const SAMPLES = 60;

export function FormulaCard({ formula: f }: { formula: FormulaData }) {
  const { graph } = f;
  const xs = Array.from({ length: SAMPLES + 1 }, (_, k) => graph.x.min + ((graph.x.max - graph.x.min) * k) / SAMPLES);
  return (
    <details className="formula-card">
      <summary>{f.name}</summary>
      <div className="formula-lines">
        {f.latex.split(/(?<=,)\\q{1,2}uad\s*/).map((part) => <Formula key={part} latex={part} block />)}
      </div>
      <RichText text={f.meaning} />
      <table>
        <thead><tr><th>記号</th><th>意味</th><th>単位</th></tr></thead>
        <tbody>
          {f.variables.map((v) => (
            <tr key={v.symbol}><td><Formula latex={v.symbol} /></td><td><InlineText text={v.meaning} /></td><td>{v.unit}</td></tr>
          ))}
        </tbody>
      </table>
      <details>
        <summary>導出を見る</summary>
        <ol>{f.derivation.map((d) => <li key={d}><InlineText text={d} /></li>)}</ol>
      </details>
      <dl className="about">
        <dt>成立条件</dt><dd><InlineText text={f.conditions} /></dd>
        <dt>具体例</dt><dd><InlineText text={f.example} /></dd>
        <dt>適用できない例</dt><dd><InlineText text={f.notApplicable} /></dd>
        <dt>実務上の用途</dt><dd><InlineText text={f.practice} /></dd>
        <dt>関連する公式</dt><dd>{f.related.map((id) => formulaById(id)?.name).join('、')}</dd>
      </dl>
      <Chart
        title={graph.title}
        x={graph.x}
        y={graph.y}
        series={graph.series.map((s) => ({ label: s.label, markers: false, points: xs.map((x) => ({ x, y: s.f(x) })) }))}
      />
      <p>
        <strong>実験で確かめる: </strong>{f.tryIt.instruction}{' '}
        <a href={href(...presetPath(f.tryIt.preset))}>実験室で開く</a>
      </p>
    </details>
  );
}
