import { useState } from 'react';
import type { ChoiceQuestion as Question } from '../content/schema';
import { InlineText } from './Math';

/** 選択問題。誤答では、どの前提を見直すかを示し、何度でも答え直せる。 */
export function ChoiceQuestion({ question, onAnswer }: { question: Question; onAnswer: (index: number) => void }) {
  const [answered, setAnswered] = useState<number | null>(null);
  const option = answered === null ? undefined : question.options[answered];
  return (
    <fieldset className="choice">
      <legend><InlineText text={question.prompt} /></legend>
      {question.options.map((o, i) => (
        <button
          key={o.text}
          type="button"
          aria-pressed={answered === i}
          className={answered === i ? (o.correct ? 'correct' : 'incorrect') : ''}
          onClick={() => {
            setAnswered(i);
            onAnswer(i);
          }}
        >
          {o.text}
        </button>
      ))}
      {option && (
        <div className={`feedback ${option.correct ? 'good' : 'retry'}`} role="status">
          <strong>{option.correct ? '正解' : '見直しましょう'}</strong> <InlineText text={option.feedback} />
        </div>
      )}
    </fieldset>
  );
}
