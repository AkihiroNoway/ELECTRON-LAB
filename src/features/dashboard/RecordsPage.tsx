import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { describeTask, misstepSummary } from '../../assessment/mastery';
import { exportBackup, importBackup, parseBackup } from '../../storage/backup';
import { db } from '../../storage/db';
import type { Attempt } from '../../storage/types';
import { dateStamp, downloadText } from '../../utils/download';

const TYPE_LABEL: Record<Attempt['type'], string> = {
  predict: '予測', design: '設計', numeric: '計算', choice: '選択', diagnose: '故障診断', review: '復習', misconception: '誤概念',
};
const ERROR_LABEL: Record<string, string> = { prefix: '接頭語・桁', sign: '符号', concept: '考え方', calculation: '計算・その他' };
const CONFIDENCE_LABEL = { low: '低い', middle: '半々', high: '高い' };

export function RecordsPage() {
  const attempts = useLiveQuery(() => db.attempts.orderBy('at').reverse().toArray(), []);
  const explanations = useLiveQuery(() => db.explanations.orderBy('at').reverse().toArray(), []) ?? [];
  const sessions = useLiveQuery(() => db.sessions.orderBy('at').reverse().limit(20).toArray(), []) ?? [];
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const save = async () => {
    downloadText(`electron-lab-backup-${dateStamp()}.json`, JSON.stringify(await exportBackup(), null, 2), 'application/json');
  };
  const load = async (file: File) => {
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) return setMessage({ text: parsed.error, error: true });
    try {
      const count = await importBackup(parsed.backup);
      setMessage({ text: `${count}件のデータを読み込みました。同じIDの項目は上書きし、それ以外は残しています。`, error: false });
    } catch (error) {
      setMessage({ text: `保存に失敗しました。元のデータは変更していません。(${String(error)})`, error: true });
    }
  };

  const errors = Object.entries(misstepSummary(attempts ?? []));

  return (
    <main className="page">
      <h1>学習記録</h1>
      <section>
        <h2>データの保存と移行</h2>
        <p>学習データは、このブラウザの中だけに保存しています。端末の移行やバックアップには、ファイルへの書き出しを使ってください。</p>
        <div className="row">
          <button type="button" className="primary" onClick={save}>JSONに書き出す</button>
          <button type="button" onClick={() => fileRef.current?.click()}>JSONを読み込む</button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            data-testid="import-file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void load(file);
            }}
          />
        </div>
        {message && <p className={message.error ? 'error-text' : 'notice'} role="status">{message.text}</p>}
      </section>

      <section>
        <h2>解答の履歴</h2>
        {errors.length > 0 && <p>誤答の種類: {errors.map(([k, n]) => `${ERROR_LABEL[k]} ${n}件`).join('、')}</p>}
        {!attempts?.length ? <p>まだ記録がありません。</p> : (
          <div className="table-scroll tall">
            <table>
              <thead><tr><th>日時</th><th>課題</th><th>種類</th><th>解答</th><th>結果</th><th>確信度</th><th>ヒント</th></tr></thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td>{new Date(a.at).toLocaleString('ja-JP')}</td>
                    <td>{a.type === 'misconception' ? '誤概念の確認' : describeTask(a)}</td>
                    <td>{TYPE_LABEL[a.type]}</td>
                    <td>{a.input}</td>
                    <td>{a.correct ? '達成' : `未達成${a.errorType ? `(${ERROR_LABEL[a.errorType]})` : ''}`}</td>
                    <td>{a.confidence ? CONFIDENCE_LABEL[a.confidence] : '-'}</td>
                    <td>{a.hintLevel === 0 ? 'なし' : a.hintLevel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2>自分の説明</h2>
        {explanations.length === 0 ? <p>まだ記録がありません。</p> : explanations.map((e) => (
          <details key={e.id}>
            <summary>{e.missionId} {new Date(e.at).toLocaleString('ja-JP')}(自己評価 {e.rubric.filter(Boolean).length}/{e.rubric.length})</summary>
            <p className="pre">{e.text}</p>
          </details>
        ))}
      </section>

      <section>
        <h2>学習時間(直近20回)</h2>
        <p className="note">画面を表示し、2分以内に操作があった時間だけを数えます。</p>
        {sessions.length === 0 ? <p>まだ記録がありません。</p> : (
          <table>
            <thead><tr><th>開始</th><th>内容</th><th>時間</th></tr></thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>{new Date(s.at).toLocaleString('ja-JP')}</td>
                  <td>{{ lab: '自由実験室', review: '復習' }[s.context] ?? s.context}</td>
                  <td className="num">{Math.floor(s.seconds / 60)}分{s.seconds % 60}秒</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
