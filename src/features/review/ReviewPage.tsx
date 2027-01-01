import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { href } from '../../app/router';
import { useStudyTimer } from '../../app/useStudyTimer';
import { REVIEW_INTERVAL_DAYS } from '../../assessment/review';
import { ChoiceQuestion } from '../../components/ChoiceQuestion';
import { RichText } from '../../components/Math';
import { NumericQuestion } from '../../components/NumericQuestion';
import { presetPath } from '../../content/fieldPresets';
import { MISCONCEPTIONS, misconceptionById, PLANNED_MISCONCEPTIONS } from '../../content/misconceptions';
import { missionById } from '../../content/missions';
import type { ChoiceQuestion as ChoiceData, Misconception } from '../../content/schema';
import { answerFields, answerReview, recordAttempt } from '../../storage/actions';
import { db } from '../../storage/db';
import type { ReviewItem } from '../../storage/types';

export function ReviewPage({ misconceptionId }: { misconceptionId: string | undefined }) {
  useStudyTimer('review');
  const selected = misconceptionId ? misconceptionById(misconceptionId) : undefined;
  return (
    <main className="page">
      <h1>復習</h1>
      {selected ? <MisconceptionLesson key={selected.id} item={selected} /> : <DueReviews />}
      <section>
        <h2>誤概念を確かめる</h2>
        <p>典型的な誤解を、問題、反例の実験、再確認の順に確かめます。</p>
        <ul className="plain">
          {MISCONCEPTIONS.map((m) => (
            <li key={m.id}><a href={href('review', 'misconception', m.id)} aria-current={m.id === misconceptionId ? 'page' : undefined}>{m.title}</a></li>
          ))}
        </ul>
        <details>
          <summary>未実装の誤概念({PLANNED_MISCONCEPTIONS.length})</summary>
          <ul className="planned">{PLANNED_MISCONCEPTIONS.map((m) => <li key={m.title}>{m.title}(Phase {m.phase})</li>)}</ul>
        </details>
      </section>
    </main>
  );
}

function DueReviews() {
  // 解答した直後に解説を読めるよう、画面を開いた時点の対象を固定する。
  const [openedAt] = useState(() => Date.now());
  const [queue, setQueue] = useState<ReviewItem[] | null>(null);
  const items = useLiveQuery(() => db.reviews.orderBy('dueAt').toArray(), []);
  if (!items) return <p className="empty">読み込んでいます。</p>;
  const current = queue ?? items.filter((i) => i.dueAt <= openedAt);
  const upcoming = items.filter((i) => i.dueAt > openedAt);

  return (
    <section>
      <h2>今日の復習</h2>
      {items.length === 0 && <p>ミッションを完了すると、翌日から条件を変えた問題がここに並びます。</p>}
      {items.length > 0 && current.length === 0 && (
        <p>
          今日の復習はありません。次は{new Date(upcoming[0]!.dueAt).toLocaleDateString('ja-JP')}です。
          待たずに確認したい場合は、<button type="button" onClick={() => setQueue(items)}>予定を早めて全問解く</button>
        </p>
      )}
      {current.map((item) => {
        const mission = missionById(item.missionId);
        const question = mission?.reviewQuestions.find((q) => q.id === item.questionId);
        if (!mission || !question) return null;
        return (
          <div key={item.id} className="review-item">
            <h3>{mission.id} {mission.title}</h3>
            <NumericQuestion
              question={question}
              onAnswer={async (text, r) => {
                if (queue === null) setQueue(current);
                await recordAttempt({
                  missionId: mission.id, stepId: 'review', itemId: question.id, type: 'review', hintLevel: 0, confidence: null,
                  skills: ['dc'], ...answerFields(text, r),
                });
                await answerReview(item, r.correct);
              }}
            />
          </div>
        );
      })}
      <p className="note">
        正解すると間隔を{REVIEW_INTERVAL_DAYS.join('日、')}日と広げ、誤答すると翌日に戻します。予定日を過ぎても不利益はありません。
      </p>
    </section>
  );
}

function MisconceptionLesson({ item }: { item: Misconception }) {
  const [detected, setDetected] = useState(false);
  const record = (stepId: 'detect' | 'recheck', question: ChoiceData) => (i: number) => {
    const option = question.options[i]!;
    setDetected(true);
    void recordAttempt({
      missionId: 'misconception', stepId, itemId: item.id, type: 'misconception', input: option.text, correct: option.correct,
      hintLevel: 0, confidence: null, errorType: option.correct ? null : 'concept', misconception: item.id, skills: ['basics'],
    });
  };
  return (
    <article className="misconception">
      <p><a href={href('review')}>今日の復習に戻る</a></p>
      <h2>「{item.title}」は正しいか</h2>
      <h3>1. 予想する</h3>
      <ChoiceQuestion question={item.detect} onAnswer={record('detect', item.detect)} />
      {detected && (
        <>
          <h3>2. 実験で確かめる</h3>
          <RichText text={item.experiment.instruction} />
          <a className="button" href={href(...presetPath(item.experiment.preset))}>実験室で開く</a>
          <h3>3. 原理を整理する</h3>
          <dl className="about">
            <dt>誤解が生じる理由</dt><dd><RichText text={item.why} /></dd>
            <dt>正しい原理</dt><dd><RichText text={item.principle} /></dd>
            <dt>成立条件</dt><dd><RichText text={item.conditions} /></dd>
          </dl>
          <h3>4. 再確認する</h3>
          <ChoiceQuestion question={item.recheck} onAnswer={record('recheck', item.recheck)} />
        </>
      )}
    </article>
  );
}
