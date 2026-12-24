import { useState } from 'react';
import { evaluateAnswer, type AnswerResult } from '../assessment/evaluate';
import type { Question } from '../content/schema';
import { parseQuantity } from '../engine/units/si';
import { InlineText } from './Math';

const PLACEHOLDER: Record<string, string> = { V: '例: 2.5 V', A: '例: 5 mA', Ω: '例: 1.2k', W: '例: 25 mW', S: '例: 1 mS', '': '数値' };

interface Props {
  question: Question;
  alreadyCorrect?: boolean;
  onAnswer: (text: string, result: AnswerResult) => void;
}

/** 数値解答。接頭語付きの入力を受け付け、誤答の種類に応じた助言を返す。 */
export function NumericQuestion({ question: q, alreadyCorrect = false, onAnswer }: Props) {
  const [text, setText] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const solved = result?.correct ?? alreadyCorrect;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseQuantity(text, q.unit);
    if (!parsed.ok) {
      setInputError(parsed.error);
      return;
    }
    setInputError(null);
    const answer = evaluateAnswer(q, parsed.value);
    setResult(answer);
    onAnswer(text, answer);
  };

  return (
    <form className="numeric" onSubmit={submit}>
      <label className="field">
        <span><InlineText text={q.prompt} /></span>
        <input type="text" value={text} placeholder={PLACEHOLDER[q.unit]} onChange={(e) => setText(e.target.value)} />
      </label>
      <button type="submit" disabled={text.trim() === ''}>答え合わせ</button>
      {inputError && <p className="error-text" role="alert">{inputError}</p>}
      {result && (
        <div className={`feedback ${result.correct ? 'good' : 'retry'}`} role="status">
          <strong>{result.correct ? '正解' : '見直しましょう'}</strong> {!result.correct && <InlineText text={result.feedback} />}
        </div>
      )}
      {solved && <p className="solution">解き方: <InlineText text={q.solution} /></p>}
    </form>
  );
}
