import { useLiveQuery } from 'dexie-react-hooks';
import { href } from '../../app/router';
import {
  computeAchievements, computeMastery, computeRank, describeTask, MASTERY_LABEL, MIN_EVIDENCE, possibleMisconceptions, RANKS,
} from '../../assessment/mastery';
import { misconceptionById } from '../../content/misconceptions';
import { MISSIONS } from '../../content/missions';
import { SKILLS } from '../../content/skills';
import { WORLDS } from '../../content/worlds';
import { db } from '../../storage/db';

const minutes = (seconds: number): string => `${Math.round(seconds / 60)}分`;

/** 選択できる学習時間と、その時間で終えられる活動。 */
const SESSION_PLANS: Array<{ minutes: number; label: string; target: string; path: string[] }> = [
  { minutes: 5, label: '5分', target: '現象を1つ観察する(開いたスイッチと電圧)', path: ['lab', 'preset', 'switch'] },
  { minutes: 15, label: '15分', target: '基礎実験(並列回路の電流を測り、合計を比べる)', path: ['lab', 'preset', 'parallel'] },
  { minutes: 30, label: '30分', target: '標準レッスン(ミッションを1つ進める)', path: ['mission'] },
  { minutes: 60, label: '60分', target: '設計演習(Mission 003と004を続けて行う)', path: ['mission', 'M003'] },
];

export function useLearningData() {
  return useLiveQuery(async () => {
    const [attempts, progress, sessions, reviews, measurements] = await Promise.all([
      db.attempts.toArray(), db.progress.toArray(), db.sessions.toArray(), db.reviews.toArray(),
      db.measurements.orderBy('at').reverse().limit(5).toArray(),
    ]);
    return { attempts, progress, sessions, reviews, measurements };
  }, []);
}

export function Dashboard() {
  const data = useLearningData();
  if (!data) return <p className="empty page">読み込んでいます。</p>;

  const { attempts, progress, sessions, reviews, measurements } = data;
  const completed = progress.filter((p) => p.completedAt !== null).map((p) => p.missionId);
  const mastery = computeMastery(attempts);
  const assessed = mastery.filter((m) => m.status !== 'unassessed');
  const rank = computeRank(attempts, completed);
  const misconceptions = possibleMisconceptions(attempts);
  const due = reviews.filter((r) => r.dueAt <= Date.now());
  const inProgress = [...progress].filter((p) => p.completedAt === null).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const next = MISSIONS.find((m) => m.id === inProgress?.missionId) ?? MISSIONS.find((m) => !completed.includes(m.id));
  const total = sessions.reduce((sum, s) => sum + s.seconds, 0);
  const topicCount = WORLDS.reduce((sum, w) => sum + w.topics.length, 0);
  const implementedCount = WORLDS.reduce((sum, w) => sum + w.implemented.length, 0);

  return (
    <main className="page">
      <h1>ダッシュボード</h1>

      <section className="lead">
        <h2>{inProgress ? '続きから始める' : completed.length === 0 ? '最初の実験' : '次に学ぶ'}</h2>
        {next ? (
          <>
            <p className="lead-title">{next.id} {next.title}</p>
            <p>{next.objectives[0]}</p>
            <a className="button primary" href={href('mission', next.id)}>{inProgress ? '再開する' : '始める'}</a>
          </>
        ) : (
          <>
            <p>実装済みのミッションをすべて完了しました。復習で定着を確認しましょう。</p>
            <a className="button primary" href={href('review')}>復習へ進む</a>
          </>
        )}
      </section>

      <dl className="figures">
        <div><dt>完了ミッション</dt><dd>{completed.length}/{MISSIONS.length}<small>(実装済みの数)</small></dd></div>
        <div><dt>学習時間</dt><dd>{minutes(total)}</dd></div>
        <div><dt>今日の復習</dt><dd>{due.length}件</dd></div>
        <div><dt>ランク</dt><dd className="text">{RANKS[rank]!.name}</dd></div>
      </dl>

      <div className="columns">
        <section>
          <h2>使える時間から選ぶ</h2>
          <ul className="plain">
            {SESSION_PLANS.map((p) => (
              <li key={p.minutes}>
                <strong>{p.label}</strong>{' '}
                <a href={p.path.length === 1 ? href('mission', next?.id ?? 'M001') : href(...p.path)}>{p.target}</a>
              </li>
            ))}
            <li className="planned"><strong>90分以上</strong> 複合ミッション、総合開発プロジェクト(未実装)</li>
          </ul>
        </section>

        <section>
          <h2>ミッション</h2>
          <ul className="plain">
            {MISSIONS.map((m) => {
              const p = progress.find((x) => x.missionId === m.id);
              const status = p?.completedAt ? '完了' : p ? `途中(${p.done.length}/${m.steps.length})` : '未着手';
              return <li key={m.id}><a href={href('mission', m.id)}>{m.id} {m.title}</a> <small>{status}</small></li>;
            })}
          </ul>
        </section>

        <section>
          <h2>技能</h2>
          {assessed.length === 0 && <p>まだ評価した技能はありません。ミッションの課題に答えると、根拠とともに表示します。</p>}
          {assessed.map((m) => (
            <details key={m.skill}>
              <summary>{m.name}: {MASTERY_LABEL[m.status]}{m.score !== null && `(${Math.round(m.score * 100)}点)`}</summary>
              <ul>
                {m.evidence.map((a) => (
                  <li key={a.id}>
                    {describeTask(a)}: {a.correct ? (a.hintLevel === 0 ? '自力で達成' : `ヒント${a.hintLevel}まで使って達成`) : '未達成'}
                  </li>
                ))}
              </ul>
            </details>
          ))}
          <details>
            <summary>未評価の技能({mastery.length - assessed.length})</summary>
            <ul>
              {mastery.filter((m) => m.status === 'unassessed').map((m) => {
                const pre = SKILLS.find((s) => s.id === m.skill)!.prerequisites.map((id) => SKILLS.find((s) => s.id === id)!.name);
                return <li key={m.skill}>{m.name}{pre.length > 0 && <small>(前提: {pre.join('、')})</small>}</li>;
              })}
            </ul>
          </details>
          <details>
            <summary>点数の計算方法</summary>
            <p>
              課題ごとに最新の結果を1件だけ使います。自力で達成は1点、ヒント1～3は0.6点、ヒント4～5は0.3点、未達成は0点とし、平均を100点満点で表します。
              根拠が{MIN_EVIDENCE}件未満の技能は「評価不足」とし、点数を出しません。「未評価」は、能力が低いという意味ではありません。
            </p>
          </details>
        </section>

        <section>
          <h2>見直したい考え方</h2>
          {misconceptions.length === 0 ? (
            <p>該当する回答はありません。</p>
          ) : (
            <>
              <ul className="plain">
                {misconceptions.map((m) => (
                  <li key={m.id}><a href={href('review', 'misconception', m.id)}>{misconceptionById(m.id)?.title}</a> <small>関連する誤答{m.count}件</small></li>
                ))}
              </ul>
              <p className="note">少数の回答に基づく候補です。再確認問題に正解すると、一覧から外れます。</p>
            </>
          )}
        </section>

        <section>
          <h2>最近の実験</h2>
          {measurements.length === 0 ? <p>まだ記録がありません。</p> : (
            <ul className="plain">
              {measurements.map((m) => (
                <li key={m.id}>
                  <a href={m.context === 'lab' ? href('lab') : href('mission', m.context)}>{m.context === 'lab' ? '自由実験室' : m.context}</a>{' '}
                  <small>{new Date(m.at).toLocaleString('ja-JP')}</small>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2>カリキュラムの進捗</h2>
          <p>全20ワールド、{topicCount}項目のうち、現在学習できるのは{implementedCount}項目です。</p>
          <a href={href('curriculum')}>カリキュラム全体を見る</a>
        </section>

        <section>
          <h2>実績</h2>
          <ul className="achievements">
            {computeAchievements(attempts, completed).map((a) => (
              <li key={a.id} className={a.earned ? 'earned' : ''}>
                <strong>{a.earned ? '達成' : '未達成'}</strong> {a.name}<br /><small>{a.condition}</small>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2>ランクの条件</h2>
          <ol className="ranks">
            {RANKS.map((r, i) => <li key={r.name} aria-current={i === rank ? 'true' : undefined}><strong>{r.name}</strong><br /><small>{r.requirement}</small></li>)}
          </ol>
        </section>
      </div>
    </main>
  );
}
