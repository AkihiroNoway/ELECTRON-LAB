import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { href, navigate } from '../../app/router';
import { useStudyTimer } from '../../app/useStudyTimer';
import { useWorkingCopy } from '../../app/useWorkingCopy';
import { FormulaCard } from '../../components/FormulaCard';
import { FIELD_PRESETS, presetPath } from '../../content/fieldPresets';
import { FORMULAS } from '../../content/formulas';
import { newId } from '../../engine/circuit/build';
import { FIELD_KINDS, type FieldKind } from '../../engine/electromagnetism/scene';
import { db } from '../../storage/db';
import { FieldShell } from './FieldShell';
import { emptyScene, useField } from './store';

/** 名前を付けて保存する前の作業内容を、自動で残すためのID。 */
const WORKING_ID = '__working__';
const isKind = (value: string | undefined): value is FieldKind => value !== undefined && Object.hasOwn(FIELD_KINDS, value);

/** 電磁気とPN接合の自由実験。回路の自由実験室と同じく、用意された条件、保存した実験、作業中の内容を開ける。 */
export function FieldPage({ source, id }: { source: string | undefined; id: string | undefined }) {
  const name = useField((s) => s.scene.name);
  const kind = useField((s) => s.scene.kind);
  const [message, setMessage] = useState<string | null>(null);
  const saved = useLiveQuery(() => db.fields.orderBy('updatedAt').reverse().filter((c) => c.id !== WORKING_ID).toArray(), []) ?? [];
  useStudyTimer('field');

  useWorkingCopy(`${source}/${id}`, {
    open: async (cancelled) => {
      const preset = source === 'preset' ? FIELD_PRESETS.find((p) => p.id === id) : undefined;
      const key = source === 'saved' ? id : source === undefined ? WORKING_ID : undefined;
      const record = key ? await db.fields.get(key) : undefined;
      if (cancelled()) return;
      const fresh = source === 'new' && isKind(id) ? emptyScene(id) : structuredClone(FIELD_PRESETS[0]!.scene);
      useField.getState().load(record?.scene ?? { ...(preset ? structuredClone(preset.scene) : fresh), id: newId('scene') });
      if ((source === 'saved' && !record) || (source === 'preset' && !preset)) setMessage('指定された実験は見つかりませんでした。最初の実験を開きます。');
    },
    subscribe: (changed) => useField.subscribe((s, previous) => s.scene !== previous.scene && changed()),
    save: () => {
      const { scene } = useField.getState();
      void db.fields.put({ id: WORKING_ID, name: scene.name || '作業中', scene, updatedAt: Date.now() });
    },
  });

  const store = async (asNew: boolean) => {
    const { scene } = useField.getState();
    const title = scene.name.trim() || '名称未設定の実験';
    const target = asNew ? { ...scene, id: newId('scene'), name: `${title}の複製`.slice(0, 80) } : { ...scene, name: title };
    await db.fields.put({ id: target.id, name: target.name, scene: target, updatedAt: Date.now() });
    if (asNew) navigate('field', 'saved', target.id);
    setMessage(`「${target.name}」を保存しました。`);
  };

  return (
    <FieldShell
      context="field"
      stepId={null}
      toolbar={
        <>
          <span className="divider" />
          <label className="field inline">
            <span className="visually-hidden">実験の名前</span>
            <input type="text" value={name} maxLength={80} onChange={(e) => useField.getState().change((s) => ({ ...s, name: e.target.value }), 'name')} />
          </label>
          <button type="button" className="primary" onClick={() => store(false)}>保存</button>
          <button type="button" onClick={() => store(true)}>複製</button>
        </>
      }
      right={
        <>
          <section aria-label="実験一覧">
            <h2>実験一覧</h2>
            <details open>
              <summary>用意された実験</summary>
              <ul className="link-list">
                {FIELD_PRESETS.map((p) => <li key={p.id}><a href={href('field', 'preset', p.id)} title={p.description}>{p.title}</a></li>)}
              </ul>
            </details>
            <details open={saved.length > 0}>
              <summary>保存した実験({saved.length})</summary>
              <ul className="link-list">
                {saved.map((c) => (
                  <li key={c.id}>
                    <a href={href('field', 'saved', c.id)}>{c.name}</a>
                    <button type="button" className="link" aria-label={`${c.name}を削除`} onClick={() => window.confirm(`「${c.name}」を削除しますか。`) && db.fields.delete(c.id)}>削除</button>
                  </li>
                ))}
              </ul>
            </details>
          </section>
          <section aria-label="実験の手引き">
            {message && <p className="notice" role="status">{message}</p>}
            <h2>{FIELD_KINDS[kind].title}</h2>
            <ol className="guide">
              {FIELD_KINDS[kind].body && <li>図の{FIELD_KINDS[kind].body.name}と測定点は、ドラッグか矢印キーで動かせる。</li>}
              <li>左の欄で、条件を数値またはスライダーで変える。「5 cm」「2 nC」のように単位を付けて入力できる。</li>
              <li>「現在の値を記録」で条件ごとの結果を残し、「グラフ」で関係を調べる。</li>
              <li>「計算の根拠」で、使った式と、無視した現象を確かめる。</li>
            </ol>
            <h3>図の見方</h3>
            <p>{FIELD_KINDS[kind].picture}</p>
            <h3>このモデルの前提</h3>
            <p>{FIELD_KINDS[kind].assumptions}</p>
            <p className="note">仮想実験の結果は、現実の実験の安全性を保証しません。高電圧、強い磁石、放射線を扱う実験を、指導者なしに実物で行わないでください。</p>
            <h2>公式</h2>
            {FORMULAS.filter((f) => presetPath(f.tryIt.preset)[0] === 'field').map((f) => <FormulaCard key={f.id} formula={f} />)}
          </section>
        </>
      }
    />
  );
}
