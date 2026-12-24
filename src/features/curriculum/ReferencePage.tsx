import { useState } from 'react';
import { href } from '../../app/router';
import { FormulaCard } from '../../components/FormulaCard';
import { Formula } from '../../components/Math';
import { FORMULAS } from '../../content/formulas';
import { GLOSSARY } from '../../content/glossary';
import { COMPONENT_LIBRARY, PLANNED_COMPONENTS } from '../../engine/circuit/library';

export function ReferencePage() {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const terms = GLOSSARY.filter((g) => [g.term, g.english, ...g.aliases].some((t) => t.toLowerCase().includes(q)));
  return (
    <main className="page">
      <h1>資料</h1>
      <section>
        <h2>公式</h2>
        {FORMULAS.map((f) => <FormulaCard key={f.id} formula={f} />)}
      </section>
      <section>
        <h2>用語集</h2>
        <label className="field">
          用語を検索
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <dl className="about">
          {terms.map((g) => (
            <div key={g.id}><dt>{g.term} <small>{g.english}</small></dt><dd>{g.definition}</dd></div>
          ))}
        </dl>
        {terms.length === 0 && <p className="empty">一致する用語はありません。</p>}
      </section>
      <section>
        <h2>部品</h2>
        {Object.values(COMPONENT_LIBRARY).map((c) => (
          <details key={c.kind}>
            <summary>{c.nameJa}({c.nameEn})</summary>
            <dl className="about">
              <dt>実装状況</dt><dd>実装済み(直流定常状態)</dd>
              <dt>端子</dt><dd>{c.terminals.map((t) => t.label).join('、')}</dd>
              <dt>パラメータ</dt>
              <dd>{c.params.length === 0 ? 'なし' : c.params.map((p) => (p.type === 'number' ? `${p.label}[${p.unit}]` : p.label)).join('、')}</dd>
              <dt>動作原理</dt><dd>{c.principle}</dd>
              <dt>数学モデル</dt><dd><Formula latex={c.mathModel} block /></dd>
              <dt>使用目的</dt><dd>{c.purpose}</dd>
              <dt>適用範囲</dt><dd>{c.validRange}</dd>
              <dt>モデルの簡略化</dt><dd>{c.simplification}</dd>
              <dt>典型的な誤解</dt><dd>{c.misconception}</dd>
            </dl>
          </details>
        ))}
        <details>
          <summary>未実装の部品</summary>
          <ul className="planned">{PLANNED_COMPONENTS.map((p) => <li key={p.category}>{p.names.join('、')}(Phase {p.phase}以降)</li>)}</ul>
        </details>
      </section>
      <p><a href={href('lab')}>実験室で部品を使う</a></p>
    </main>
  );
}
