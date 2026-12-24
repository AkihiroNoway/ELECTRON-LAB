import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { href, navigate } from '../../app/router';
import { useStudyTimer } from '../../app/useStudyTimer';
import { FormulaCard } from '../../components/FormulaCard';
import { FORMULAS } from '../../content/formulas';
import { PRESETS } from '../../content/presets';
import { newId } from '../../engine/circuit/build';
import { db } from '../../storage/db';
import { LabShell, useSimulation } from './LabShell';
import { emptyDocument, useLab } from './store';

/** 名前を付けて保存する前の作業内容を、自動で残すためのID。 */
export const WORKING_ID = '__working__';

export function LabPage({ source, id }: { source: string | undefined; id: string | undefined }) {
  const sim = useSimulation();
  const name = useLab((s) => s.doc.name);
  const [message, setMessage] = useState<string | null>(null);
  const saved = useLiveQuery(() => db.circuits.orderBy('updatedAt').reverse().filter((c) => c.id !== WORKING_ID).toArray(), []) ?? [];
  useStudyTimer('lab');

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let ready = false;

    const open = async () => {
      const preset = source === 'preset' ? PRESETS.find((p) => p.id === id) : undefined;
      const record = source === 'circuit' && id ? await db.circuits.get(id) : undefined;
      const working = source === undefined ? await db.circuits.get(WORKING_ID) : undefined;
      if (cancelled) return;
      if (preset) useLab.getState().load({ ...preset.circuit, id: newId('circuit'), name: preset.title });
      else useLab.getState().load(record?.doc ?? working?.doc ?? emptyDocument());
      if (source === 'circuit' && !record) setMessage('指定された回路は見つかりませんでした。空の回路を開きます。');
      ready = true;
    };
    void open();

    const save = () => {
      const { doc } = useLab.getState();
      void db.circuits.put({ id: WORKING_ID, name: doc.name || '作業中', doc, updatedAt: Date.now() });
    };
    const unsubscribe = useLab.subscribe((s, previous) => {
      if (!ready || s.doc === previous.doc) return;
      clearTimeout(timer);
      timer = setTimeout(save, 400);
    });
    return () => {
      cancelled = true;
      unsubscribe();
      if (timer) {
        clearTimeout(timer);
        if (ready) save();
      }
    };
  }, [source, id]);

  const store = async (asNew: boolean) => {
    const { doc } = useLab.getState();
    const title = doc.name.trim() || '名称未設定の回路';
    const target = asNew ? { ...doc, id: newId('circuit'), name: `${title}の複製`.slice(0, 80) } : { ...doc, name: title };
    await db.circuits.put({ id: target.id, name: target.name, doc: target, updatedAt: Date.now() });
    if (asNew) navigate('lab', 'circuit', target.id);
    setMessage(`「${target.name}」を保存しました。`);
  };

  const left = (
    <section aria-label="実験一覧">
      <h2>実験一覧</h2>
      <details open>
        <summary>用意された回路</summary>
        <ul className="link-list">
          {PRESETS.map((p) => (
            <li key={p.id}><a href={href('lab', 'preset', p.id)} title={p.description}>{p.title}</a></li>
          ))}
        </ul>
      </details>
      <details open={saved.length > 0}>
        <summary>保存した回路({saved.length})</summary>
        <ul className="link-list">
          {saved.map((c) => (
            <li key={c.id}>
              <a href={href('lab', 'circuit', c.id)}>{c.name}</a>
              <button type="button" className="link" aria-label={`${c.name}を削除`} onClick={() => window.confirm(`「${c.name}」を削除しますか。`) && db.circuits.delete(c.id)}>削除</button>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );

  const toolbar = (
    <>
      <span className="divider" />
      <label className="field inline">
        <span className="visually-hidden">回路の名前</span>
        <input type="text" value={name} maxLength={80} onChange={(e) => useLab.getState().rename(e.target.value)} />
      </label>
      <button type="button" className="primary" onClick={() => store(false)}>保存</button>
      <button type="button" onClick={() => store(true)}>複製</button>
      <button type="button" onClick={() => useLab.getState().clear()} title="元に戻すで取り消せます">回路を空にする</button>
    </>
  );

  return (
    <LabShell
      sim={sim}
      context="lab"
      stepId={null}
      left={left}
      toolbar={toolbar}
      right={
        <section aria-label="実験の手引き">
          {message && <p className="notice" role="status">{message}</p>}
          <h2>自由実験室</h2>
          <ol className="guide">
            <li>左の部品ライブラリから、電源、抵抗、接地を配置する。</li>
            <li>端子(小さな丸)から端子へドラッグして配線する。</li>
            <li>部品をクリックし、この欄で値を変える。</li>
            <li>電流計は直列、電圧計は並列に入れて測る。</li>
            <li>「現在の値を記録」で条件ごとの結果を残し、グラフで比べる。</li>
          </ol>
          <p className="note">仮想実験の結果は、現実の回路の安全性を保証しません。商用電源、高電圧、大電流の実験を実物で行わないでください。</p>
          <h2>公式</h2>
          {FORMULAS.map((f) => <FormulaCard key={f.id} formula={f} />)}
        </section>
      }
    />
  );
}
