import katex from 'katex';
import { Fragment, useMemo } from 'react';
import { GLOSSARY } from '../content/glossary';

export function Formula({ latex, block = false }: { latex: string; block?: boolean }) {
  const html = useMemo(
    () => katex.renderToString(latex, { displayMode: block, throwOnError: false, strict: 'ignore', output: 'htmlAndMathml' }),
    [latex, block],
  );
  // KaTeXが生成したHTMLだけを挿入する。入力は教材データに限り、利用者の入力は渡さない。
  return <span className={block ? 'math-block' : 'math-inline'} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** 頻出する基本語は、下線が多くなりすぎるため自動注釈の対象にしない。 */
const COMMON = new Set(['voltage', 'potential', 'current', 'resistance', 'power', 'dmm']);
const DEFINITIONS = new Map(
  GLOSSARY.filter((g) => !COMMON.has(g.id)).flatMap((g) => [g.term, ...g.aliases].map((t) => [t, g] as const)),
);
const TERM_PATTERN = new RegExp(`(${[...DEFINITIONS.keys()].sort((a, b) => b.length - a.length).join('|')})`, 'g');

/** 用語集にある語へ、初出の1回だけ定義を付ける。 */
function annotate(text: string, seen: Set<string>) {
  return text.split(TERM_PATTERN).map((piece, i) => {
    const entry = DEFINITIONS.get(piece);
    if (!entry || seen.has(entry.id)) return <Fragment key={i}>{piece}</Fragment>;
    seen.add(entry.id);
    return <abbr key={i} title={`${entry.term}(${entry.english}): ${entry.definition}`}>{piece}</abbr>;
  });
}

/** $...$ を数式、改行を段落として表示する。 */
export function RichText({ text }: { text: string }) {
  const seen = new Set<string>();
  return (
    <>
      {text.split('\n').filter(Boolean).map((line, i) => <p key={i}>{renderInline(line, seen)}</p>)}
    </>
  );
}

export function InlineText({ text }: { text: string }) {
  return <>{renderInline(text, new Set())}</>;
}

const renderInline = (text: string, seen: Set<string>) =>
  text.split(/\$([^$]+)\$/g).map((piece, k) =>
    k % 2 === 1 ? <Formula key={k} latex={piece} /> : <Fragment key={k}>{annotate(piece, seen)}</Fragment>,
  );
