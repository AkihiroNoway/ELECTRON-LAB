import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { compareWithHypotheses, judgeDiagnosis, mergeFindings, remaining, type Findings } from '../../assessment/diagnosis';
import { evaluateDesign, evaluateFieldDesign, evaluateObserve, simulateQuestion, type DesignResult } from '../../assessment/evaluate';
import { ChoiceQuestion } from '../../components/ChoiceQuestion';
import { InlineText, RichText } from '../../components/Math';
import { NumericQuestion } from '../../components/NumericQuestion';
import type { Mission, MissionStep, StepOf } from '../../content/schema';
import { newId } from '../../engine/circuit/build';
import { simulateDc } from '../../engine/dc/simulate';
import { formatSI, parseQuantity } from '../../engine/units/si';
import { evaluateAnswer } from '../../assessment/evaluate';
import { answerFields, markDone, recordAttempt, updateProgress } from '../../storage/actions';
import { db } from '../../storage/db';
import type { Confidence, MissionProgress } from '../../storage/types';
import { FIELD_KINDS } from '../../engine/electromagnetism/scene';
import { useField } from '../fields/store';
import { useLab } from '../laboratory/store';

interface PanelProps<T extends MissionStep = MissionStep> {
  mission: Mission;
  step: T;
  progress: MissionProgress;
}

export function StepPanel({ mission, step, progress }: PanelProps) {
  const index = mission.steps.findIndex((s) => s.id === step.id);
  const previous = mission.steps[index - 1];
  const next = mission.steps[index + 1];
  const done = progress.done.includes(step.id);
  const go = (target: MissionStep, skip: boolean) =>
    updateProgress(mission, (p) => ({
      stepId: target.id,
      ...(skip && !p.done.includes(step.id) ? { skipped: [...new Set([...p.skipped, step.id])] } : {}),
    }));

  return (
    <div className="step">
      <p className="step-number">手順{index + 1}/{mission.steps.length}{done && '(完了)'}</p>
      <h2>{step.title}</h2>
      {step.body && <RichText text={step.body} />}
      <StepContent mission={mission} step={step} progress={progress} />
      {step.hints && <Hints mission={mission} step={step} progress={progress} />}
      <div className="row step-nav">
        {previous && <button type="button" onClick={() => go(previous, false)}>前へ</button>}
        <span className="spacer" />
        {next && (
          done
            ? <button type="button" className="primary" onClick={() => go(next, false)}>次へ</button>
            : <button type="button" onClick={() => go(next, true)}>{step.required ? '後で行う' : 'スキップ'}</button>
        )}
      </div>
    </div>
  );
}

function StepContent({ mission, step, progress }: PanelProps) {
  switch (step.type) {
    case 'observe': return <Observe mission={mission} step={step} progress={progress} />;
    case 'predict': return <Predict mission={mission} step={step} progress={progress} />;
    case 'compare': return <Compare mission={mission} step={step} progress={progress} />;
    case 'design': return <Design mission={mission} step={step} progress={progress} />;
    case 'fieldDesign': return <FieldDesign mission={mission} step={step} progress={progress} />;
    case 'numeric': return <Numeric mission={mission} step={step} progress={progress} />;
    case 'choice': return <Choice mission={mission} step={step} progress={progress} />;
    case 'diagnose': return <Diagnose mission={mission} step={step} progress={progress} />;
    case 'explain': return <Explain mission={mission} step={step} progress={progress} />;
  }
}

const HINT_NAMES = ['観察する場所', '関係する物理量', '使う法則・公式', '途中までの計算', '模範解答'];

function Hints({ mission, step, progress }: PanelProps) {
  const level = progress.hints[step.id] ?? 0;
  const solution = (step.type === 'design' || step.type === 'fieldDesign') && level === 5 ? step : null;
  return (
    <section className="hints" aria-label="ヒント">
      <h3>ヒント</h3>
      {step.hints!.slice(0, level).map((hint, i) => (
        <div key={i} className="hint">
          <strong>ヒント{i + 1} {HINT_NAMES[i]}</strong>
          <p><InlineText text={hint} /></p>
        </div>
      ))}
      {solution && <DesignSolution step={solution} />}
      {level < 5 && (
        <button type="button" onClick={() => updateProgress(mission, (p) => ({ hints: { ...p.hints, [step.id]: level + 1 } }))}>
          ヒント{level + 1}({HINT_NAMES[level]})を見る
        </button>
      )}
      <p className="note">ヒントを使っても先へ進めます。結果は、自力で解いた場合と区別して記録します。</p>
    </section>
  );
}

function DesignSolution({ step }: { step: StepOf<'design' | 'fieldDesign'> }) {
  return (
    <div className="hint">
      <strong>模範設計</strong>
      <p><InlineText text={step.modelDesign} /></p>
      <strong>別解と比較</strong>
      <p><InlineText text={step.alternatives} /></p>
    </div>
  );
}

function Observe({ mission, step, progress }: PanelProps<StepOf<'observe'>>) {
  const rows = useLiveQuery(() => db.measurements.where('context').equals(mission.id).toArray(), [mission.id]);
  const results = evaluateObserve(step, rows ?? []);
  const complete = rows !== undefined && results.every((r) => r.done);
  const done = progress.done.includes(step.id);
  useEffect(() => {
    if (complete && !done) void markDone(mission, step.id);
  }, [complete, done, mission, step.id]);
  return (
    <ul className="checks">
      {results.map((r) => (
        <li key={r.label} className={r.done ? 'pass' : ''}>
          <span>{r.done ? '達成' : '未達成'}</span> {r.label}({Math.min(r.have, r.need)}/{r.need})
        </li>
      ))}
    </ul>
  );
}

const CONFIDENCE: Array<[Confidence, string]> = [['low', '低い'], ['middle', '半々'], ['high', '高い']];

function Predict({ mission, step, progress }: PanelProps<StepOf<'predict'>>) {
  const saved = (id: string) => progress.predictions[`${step.id}:${id}`];
  const submitted = step.questions.every((q) => saved(q.id));
  const [inputs, setInputs] = useState<Record<string, { text: string; confidence: Confidence }>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (submitted) {
    return (
      <div className="feedback neutral">
        <strong>予測を記録しました。</strong>
        <ul>
          {step.questions.map((q) => <li key={q.id}>{q.prompt}: {formatSI(saved(q.id)!.value, q.unit)}</li>)}
        </ul>
        <p>正誤は、実験した後の「予測と結果を比べる」で確認します。</p>
      </div>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    const predictions: MissionProgress['predictions'] = {};
    for (const q of step.questions) {
      const parsed = parseQuantity(inputs[q.id]?.text ?? '', q.unit);
      if (parsed.ok) predictions[`${step.id}:${q.id}`] = { value: parsed.value, confidence: inputs[q.id]!.confidence };
      else nextErrors[q.id] = parsed.error;
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    for (const q of step.questions) {
      const p = predictions[`${step.id}:${q.id}`]!;
      await recordAttempt({
        missionId: mission.id, stepId: step.id, itemId: q.id, type: 'predict', hintLevel: 0,
        confidence: p.confidence, skills: step.skills, ...answerFields(inputs[q.id]!.text, evaluateAnswer(q, p.value)),
      });
    }
    await updateProgress(mission, (p) => ({ predictions: { ...p.predictions, ...predictions } }));
    await markDone(mission, step.id);
  };

  const edit = (id: string, change: Partial<{ text: string; confidence: Confidence }>) =>
    setInputs((s) => ({ ...s, [id]: { text: '', confidence: 'middle', ...s[id], ...change } }));

  return (
    <form onSubmit={submit}>
      {step.questions.map((q) => (
        <div key={q.id} className="prediction">
          <label className="field">
            <span><InlineText text={q.prompt} /> [{q.unit}]</span>
            <input type="text" value={inputs[q.id]?.text ?? ''} onChange={(e) => edit(q.id, { text: e.target.value })} />
          </label>
          <label className="field inline">
            確信度
            <select value={inputs[q.id]?.confidence ?? 'middle'} onChange={(e) => edit(q.id, { confidence: e.target.value as Confidence })}>
              {CONFIDENCE.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          {errors[q.id] && <p className="error-text" role="alert">{errors[q.id]}</p>}
        </div>
      ))}
      <button type="submit" className="primary">予測を記録する</button>
      <p className="note">外れても減点はありません。仮説と結果の差が、学習の材料になります。</p>
    </form>
  );
}

function Compare({ mission, step, progress }: PanelProps<StepOf<'compare'>>) {
  const source = mission.steps.find((s): s is StepOf<'predict'> => s.id === step.predictStep && s.type === 'predict')!;
  const done = progress.done.includes(step.id);
  useEffect(() => {
    if (!done) void markDone(mission, step.id);
  }, [done, mission, step.id]);
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead><tr><th>量</th><th>予測値</th><th>理論値</th><th>シミュレーション値</th><th>予測の誤差</th></tr></thead>
          <tbody>
            {source.questions.map((q) => {
              const p = progress.predictions[`${source.id}:${q.id}`];
              const error = p ? ((p.value - q.expected) / q.expected) * 100 : null;
              return (
                <tr key={q.id}>
                  <th scope="row">{q.prompt}</th>
                  <td className="num">{p ? formatSI(p.value, q.unit) : '未入力'}</td>
                  <td className="num">{formatSI(q.expected, q.unit)}</td>
                  <td className="num">{formatSI(simulateQuestion(q), q.unit)}</td>
                  <td className="num">{error === null ? '-' : `${Number(error.toPrecision(3))} %`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {source.questions.map((q) => {
        const p = progress.predictions[`${source.id}:${q.id}`];
        const result = p ? evaluateAnswer(q, p.value) : null;
        return (
          <div key={q.id} className="solution">
            <strong>{q.prompt}</strong>
            {result && !result.correct && <p><InlineText text={result.feedback} /></p>}
            <p><InlineText text={q.solution} /></p>
          </div>
        );
      })}
      <RichText text={step.commentary} />
    </>
  );
}

function Design({ mission, step, progress }: PanelProps<StepOf<'design'>>) {
  const doc = useLab((s) => s.doc);
  const [result, setResult] = useState<{ doc: typeof doc; value: DesignResult } | null>(null);
  const hintLevel = progress.hints[step.id] ?? 0;

  const judge = async () => {
    const value = evaluateDesign(step, doc);
    setResult({ doc, value });
    const valuesOf = (kind: 'resistor' | 'capacitor') => doc.components.filter((c) => c.kind === kind && c.enabled);
    const resistors = valuesOf('resistor');
    const capacitors = valuesOf('capacitor');
    await recordAttempt({
      missionId: mission.id, stepId: step.id, itemId: 'design', type: 'design',
      input: `抵抗${resistors.length}本: ${resistors.map((c) => formatSI(c.params.resistance as number, 'Ω')).join('、')}${
        capacitors.length > 0 ? `。コンデンサ${capacitors.length}個: ${capacitors.map((c) => formatSI(c.params.capacitance as number, 'F')).join('、')}` : ''}`,
      correct: value.passed, hintLevel, confidence: null, errorType: null, misconception: null, skills: step.skills,
    });
    if (value.passed) await markDone(mission, step.id);
  };

  return (
    <>
      <h3>要求仕様</h3>
      <ul>{step.requirements.map((r) => <li key={r}>{r}</li>)}</ul>
      <button type="button" className="primary" onClick={judge}>この設計を判定する</button>
      {result && <DesignOutcome step={step} result={result.value} stale={result.doc !== doc} subject="回路" />}
    </>
  );
}

function FieldDesign({ mission, step, progress }: PanelProps<StepOf<'fieldDesign'>>) {
  const scene = useField((s) => s.scene);
  const [result, setResult] = useState<{ scene: typeof scene; value: DesignResult } | null>(null);

  const judge = async () => {
    const value = evaluateFieldDesign(step, scene);
    setResult({ scene, value });
    const kind = FIELD_KINDS[scene.kind];
    await recordAttempt({
      missionId: mission.id, stepId: step.id, itemId: 'design', type: 'design',
      input: [
        ...kind.params.filter((p) => !scene.locked.includes(p.key)).map((p) => `${p.label} ${formatSI(scene.params[p.key]!, p.unit)}`),
        ...scene.bodies.map((b) => `${b.label} ${formatSI(b.value, kind.body!.unit)} (${formatSI(b.x, 'm')}, ${formatSI(b.y, 'm')})`),
      ].join('、'),
      correct: value.passed, hintLevel: progress.hints[step.id] ?? 0, confidence: null, errorType: null, misconception: null, skills: step.skills,
    });
    if (value.passed) await markDone(mission, step.id);
  };

  return (
    <>
      <h3>要求仕様</h3>
      <ul>{step.requirements.map((r) => <li key={r}>{r}</li>)}</ul>
      <button type="button" className="primary" onClick={judge}>この設計を判定する</button>
      {result && <DesignOutcome step={step} result={result.value} stale={result.scene !== scene} subject="条件" />}
    </>
  );
}

/** 設計の判定結果。staleなら、判定した後に内容が変わっている。 */
function DesignOutcome({ step, result, stale, subject }: { step: StepOf<'design' | 'fieldDesign'>; result: DesignResult; stale: boolean; subject: string }) {
  return (
    <div className={`design-result${stale ? ' stale' : ''}`} role="status">
      <p className={`feedback ${result.passed ? 'good' : 'retry'}`}>
        <strong>{result.passed ? '合格: すべての条件を満たしています。' : '未達成の条件があります。'}</strong>
        {stale && ` (${subject}を変更したため、再判定が必要です)`}
      </p>
      {result.conditions.map((c) => (
        <div key={c.label}>
          <h4>試験条件: {c.label}</h4>
          {c.circuitError ? (
            <p className="error-text">回路を解析できません。{c.circuitError}</p>
          ) : (
            <table>
              <thead><tr><th>項目</th><th>結果</th><th>要求</th><th>判定</th></tr></thead>
              <tbody>
                {c.checks.map((r) => (
                  <tr key={r.label}>
                    <th scope="row">{r.label}</th><td className="num">{r.actual}</td><td>{r.required}</td>
                    <td className={r.passed ? 'pass' : 'fail'}>{r.passed ? '合格' : '不合格'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}
      {result.metrics.length > 0 && (
        <>
          <h4>参考値(合否には影響しません)</h4>
          <dl className="readouts">
            {result.metrics.map((m) => <div key={m.label}><dt>{m.label}</dt><dd>{m.value}</dd></div>)}
          </dl>
        </>
      )}
      {result.passed && <DesignSolution step={step} />}
    </div>
  );
}

function Numeric({ mission, step, progress }: PanelProps<StepOf<'numeric'>>) {
  const done = progress.done.includes(step.id);
  const [correct, setCorrect] = useState<string[]>([]);
  return (
    <>
      {step.questions.map((q) => (
        <NumericQuestion
          key={q.id}
          question={q}
          alreadyCorrect={done}
          onAnswer={async (text, r) => {
            const solved = r.correct ? [...new Set([...correct, q.id])] : correct;
            setCorrect(solved);
            await recordAttempt({
              missionId: mission.id, stepId: step.id, itemId: q.id, type: 'numeric',
              hintLevel: progress.hints[step.id] ?? 0, confidence: null, skills: step.skills, ...answerFields(text, r),
            });
            if (step.questions.every((x) => solved.includes(x.id))) await markDone(mission, step.id);
          }}
        />
      ))}
    </>
  );
}

function Choice({ mission, step, progress }: PanelProps<StepOf<'choice'>>) {
  const done = progress.done.includes(step.id);
  return (
    <>
      <ChoiceQuestion
        question={step.question}
        onAnswer={async (i) => {
          const option = step.question.options[i]!;
          await recordAttempt({
            missionId: mission.id, stepId: step.id, itemId: 'choice', type: 'choice', input: option.text, correct: option.correct,
            hintLevel: 0, confidence: null, errorType: option.correct ? null : 'concept', misconception: option.misconception ?? null,
            skills: step.skills,
          });
          if (option.correct) await markDone(mission, step.id);
        }}
      />
      {done && <RichText text={step.explanation} />}
    </>
  );
}

function Diagnose({ mission, step, progress }: PanelProps<StepOf<'diagnose'>>) {
  const doc = useLab((s) => s.doc);
  const done = progress.done.includes(step.id);
  /** 測定ごとに残った仮説の数。画面を離れると消えるが、測り直せば同じ結果になる。 */
  const [log, setLog] = useState<Array<{ meters: string; left: number }>>([]);
  const [findings, setFindings] = useState<Findings>({});
  const [choice, setChoice] = useState<string | null>(null);
  const [message, setMessage] = useState<{ good: boolean; text: string } | null>(null);
  const label = (id: string) => step.candidates.find((c) => c.id === id)!.label;

  const measure = (): Findings | null => {
    const added = compareWithHypotheses(step, doc);
    if (added === null) {
      setMessage({ good: false, text: '測定値がありません。回路のエラーを直し、測定器を2つの端子とも配線してください。' });
      return null;
    }
    const merged = mergeFindings(findings, added);
    const sim = simulateDc(doc);
    const meters = doc.components
      .filter((c) => (c.kind === 'ammeter' || c.kind === 'voltmeter') && sim.elements[c.id])
      .map((c) => `${c.label} ${c.kind === 'ammeter' ? formatSI(sim.elements[c.id]!.i, 'A') : formatSI(sim.elements[c.id]!.v, 'V')}`)
      .join('、');
    setFindings(merged);
    if (log.at(-1)?.meters !== meters) setLog([...log, { meters, left: remaining(merged).length }]);
    setMessage(null);
    return merged;
  };

  const submit = async () => {
    const current = measure();
    if (current === null || choice === null) return;
    const verdict = judgeDiagnosis(current, choice);
    if (verdict.status === 'insufficient') {
      setMessage({ good: false, text: `これまでの測定値と矛盾しませんが、同じ測定値になる仮説が他に${verdict.others}個あります。仮説によって値が変わる場所を選んで測りましょう。` });
      return;
    }
    const correct = verdict.status === 'correct';
    setMessage({
      good: correct,
      text: correct ? `${label(choice)}だけが、すべての測定値と矛盾しません。` : `「${label(choice)}」は測定値と矛盾します。${verdict.reason}`,
    });
    await recordAttempt({
      missionId: mission.id, stepId: step.id, itemId: 'diagnosis', type: 'diagnose', input: `${label(choice)}(測定${log.length}回)`,
      correct, hintLevel: progress.hints[step.id] ?? 0, confidence: null, errorType: correct ? null : 'concept', misconception: null, skills: step.skills,
    });
    if (correct) await markDone(mission, step.id);
  };

  return (
    <>
      <p className="notice"><strong>症状: </strong>{step.symptom}</p>
      <button type="button" onClick={measure}>この測定で仮説を絞る</button>
      {log.length > 0 && (
        <ol className="diagnosis-log">
          {log.map((l, i) => <li key={i}>{l.meters}: 矛盾しない仮説は{step.candidates.length}個中{l.left}個</li>)}
        </ol>
      )}
      <fieldset className="hypotheses">
        <legend>原因の仮説</legend>
        {step.candidates.map((c) => (
          <label key={c.id} className="check">
            <input type="radio" name={`${step.id}-hypothesis`} checked={choice === c.id} onChange={() => setChoice(c.id)} />
            {c.label}
          </label>
        ))}
      </fieldset>
      <button type="button" className="primary" onClick={submit} disabled={choice === null}>この仮説で結論を出す</button>
      {message && (
        <p className={`feedback ${message.good ? 'good' : 'retry'}`} role="status">
          <strong>{message.good ? '特定できました。' : '見直しましょう。'}</strong> {message.text}
        </p>
      )}
      {done && (
        <>
          {Object.values(findings).some(Boolean) && (
            <>
              <h3>除いた仮説と根拠</h3>
              <ul>
                {step.candidates.filter((c) => findings[c.id]).map((c) => <li key={c.id}><strong>{c.label}</strong>: {findings[c.id]}</li>)}
              </ul>
            </>
          )}
          <RichText text={step.explanation} />
        </>
      )}
    </>
  );
}

function Explain({ mission, step }: PanelProps<StepOf<'explain'>>) {
  const latest = useLiveQuery(
    () => db.explanations.where('missionId').equals(mission.id).filter((e) => e.stepId === step.id).sortBy('at').then((l) => l.at(-1) ?? null),
    [mission.id, step.id],
  );
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? latest?.text ?? '';
  const found = step.keywords.filter((k) => text.includes(k));

  const save = async () => {
    await db.explanations.put({
      id: newId('e'), at: Date.now(), missionId: mission.id, stepId: step.id, text, rubric: step.rubric.map(() => false),
    });
    await markDone(mission, step.id);
    setDraft(null);
  };

  return (
    <>
      <ul>{step.prompts.map((p) => <li key={p}>{p}</li>)}</ul>
      <label className="field">
        自分の説明
        <textarea rows={7} value={text} onChange={(e) => setDraft(e.target.value)} />
      </label>
      <p className="note">
        含まれているキーワード: {found.length > 0 ? found.join('、') : 'なし'}。キーワードの有無だけでは、説明の正しさは判断できません。
      </p>
      <button type="button" className="primary" onClick={save} disabled={text.trim() === '' || draft === null}>説明を保存して自己評価する</button>
      {latest && (
        <>
          <h3>自己評価</h3>
          {step.rubric.map((r, i) => (
            <label key={r} className="check">
              <input
                type="checkbox"
                checked={latest.rubric[i] ?? false}
                onChange={(e) => db.explanations.update(latest.id, { rubric: step.rubric.map((_, k) => (k === i ? e.target.checked : (latest.rubric[k] ?? false))) })}
              />
              {r}
            </label>
          ))}
          <details>
            <summary>模範説明を見る</summary>
            <RichText text={step.modelAnswer} />
          </details>
        </>
      )}
    </>
  );
}
