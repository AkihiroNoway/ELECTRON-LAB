import { useEffect, useState } from 'react';
import { Formula } from '../../components/Math';
import { COMPONENT_LIBRARY, isParamUsed, validateParam, type NumberParamSpec } from '../../engine/circuit/library';
import { isBlind, isDynamic, METER_KINDS, terminalKey, type CircuitComponent, type SimulationResult } from '../../engine/circuit/types';
import { formatSI, parseQuantity } from '../../engine/units/si';
import { quantitiesOf, regionText } from './device';
import { useLab } from './store';

export function Inspector({ sim, effective = false }: { sim: SimulationResult | null; effective?: boolean }) {
  const selection = useLab((s) => s.selection);
  const selectedWire = useLab((s) => s.selectedWire);
  const doc = useLab((s) => s.doc);
  const lab = useLab.getState();
  const component = selection.length === 1 ? doc.components.find((c) => c.id === selection[0]) : undefined;

  if (selectedWire) {
    const wire = doc.wires.find((w) => w.id === selectedWire);
    const label = (id: string) => doc.components.find((c) => c.id === id)?.label ?? '';
    return (
      <section className="inspector" aria-label="選択した配線">
        <h2>配線</h2>
        {wire && <p>{label(wire.from.component)} と {label(wire.to.component)} をつないでいます。</p>}
        <button type="button" onClick={lab.deleteSelection}>配線を削除</button>
      </section>
    );
  }
  if (selection.length > 1) {
    return (
      <section className="inspector" aria-label="選択した部品">
        <h2>{selection.length}個の部品を選択中</h2>
        <div className="row">
          <button type="button" onClick={lab.rotateSelection}>回転</button>
          <button type="button" onClick={lab.copy}>コピー</button>
          <button type="button" onClick={lab.deleteSelection}>削除</button>
        </div>
      </section>
    );
  }
  if (!component) return null;

  const spec = COMPONENT_LIBRARY[component.kind];
  const visible = !isBlind(doc) || METER_KINDS.includes(component.kind);
  const names = quantitiesOf(component);
  const threeTerminal = spec.terminals.length === 3;
  const state = sim?.status === 'ok' && visible ? sim.elements[component.id] : undefined;

  return (
    <section className="inspector" aria-label="選択した部品" key={component.id}>
      <h2>
        {component.label} <small>{spec.nameJa}({spec.nameEn})</small>
      </h2>
      {component.hidden && <p className="note">この部品の値は伏せられています。測定値から推定してください。</p>}
      {!visible && !component.hidden && <p className="note">表示している値は部品の表示値です。実際の状態は、測定器で確かめてください。</p>}
      {!component.hidden && spec.params.map((p) => {
        // 切替えの時刻は、時間変化のある回路だけで意味を持つ。
        if (component.kind === 'switch' && p.key !== 'closed' && !isDynamic(doc)) return null;
        if (!isParamUsed(component, p.key)) return null;
        if (p.key === 'switchTime' && !component.params.scheduled) return null;
        const locked = component.lockedParams?.includes(p.key) ?? false;
        const value = component.params[p.key];
        if (p.type === 'number') return <NumberField key={p.key} component={component} spec={p} locked={locked} />;
        if (p.type === 'boolean') {
          return (
            <label key={p.key} className="field">
              {p.label}
              <select
                value={String(value)}
                disabled={locked}
                onChange={(e) => lab.setParam(component.id, p.key, e.target.value === 'true')}
              >
                <option value="true">{p.onLabel}</option>
                <option value="false">{p.offLabel}</option>
              </select>
            </label>
          );
        }
        return (
          <label key={p.key} className="field">
            {p.label}
            <input
              type="text"
              maxLength={12}
              value={String(value)}
              disabled={locked || component.fixed}
              onChange={(e) => lab.setParam(component.id, p.key, e.target.value, true)}
            />
          </label>
        );
      })}

      {component.kind === 'acsource' && !component.hidden && (
        <p className="note">実効値は {formatSI((component.params.amplitude as number) / Math.SQRT2, 'V')}、周期は {formatSI(1 / (component.params.frequency as number), 's')}。</p>
      )}
      {state && spec.terminals.length === 2 && (
        <dl className="readouts">
          <div><dt>電圧{effective && '(実効値)'}</dt><dd>{formatSI(state.v, 'V')}</dd></div>
          <div><dt>電流{effective && '(実効値)'}</dt><dd>{formatSI(state.i, 'A')}</dd></div>
          <div>
            <dt>{state.p !== null && state.p < 0 ? '供給電力' : '消費電力'}{effective && '(平均)'}</dt>
            <dd>{formatSI(state.p === null ? null : Math.abs(state.p), 'W')}</dd>
          </div>
        </dl>
      )}
      {state && !effective && visible && names && component.kind !== 'opamp' && (
        <p className="note">動作領域: <strong>{regionText(component, state)}</strong></p>
      )}
      {state && threeTerminal && names && (
        <dl className="readouts">
          <div><dt>{names.v}{effective && '(実効値)'}</dt><dd>{formatSI(state.v, 'V')}</dd></div>
          <div><dt>{names.i}{effective && '(実効値)'}</dt><dd>{formatSI(component.kind === 'opamp' && !effective && state.i !== null ? -state.i : state.i, 'A')}</dd></div>
          {state.control && <div><dt>{names.cv}{effective && '(実効値)'}</dt><dd>{formatSI(state.control.v, 'V')}</dd></div>}
          {state.control && names.ci && <div><dt>{names.ci}{effective && '(実効値)'}</dt><dd>{formatSI(state.control.i, 'A')}</dd></div>}
          <div>
            <dt>{state.p !== null && state.p < 0 ? '供給電力' : '消費電力'}{effective && '(平均)'}</dt>
            <dd>{formatSI(state.p === null ? null : Math.abs(state.p), 'W')}</dd>
          </div>
        </dl>
      )}
      {state && component.kind === 'opamp' && !effective && (
        <p className="note">{regionText(component, state) && `${regionText(component, state)}しています。`}出力電流は、出力端子から流れ出る向きが正です。「入力の差」は、+入力の電位から-入力の電位を引いた値です。</p>
      )}
      {state && threeTerminal && component.kind !== 'opamp' && !effective && (
        <p className="note">電圧は{spec.terminals[2]!.label}を基準にした値、電流は部品へ流れ込む向きが正です。PNPとPチャネルでは、どちらも負になります。</p>
      )}
      {state && !effective && spec.terminals.length === 2 && (
        <p className="note">
          電圧は{spec.terminals[1]!.label}から見た{spec.terminals[0]!.label}の電位、電流は{spec.terminals[0]!.label}へ流れ込む向きが正(受動符号規約)です。
        </p>
      )}

      <div className="row">
        <button type="button" onClick={lab.rotateSelection} title="Rキー">回転</button>
        <button type="button" onClick={lab.copy} title="Ctrl+C">コピー</button>
        <button type="button" onClick={() => lab.setEnabled(component.id, !component.enabled)} disabled={component.fixed}>
          {component.enabled ? '無効にする' : '有効にする'}
        </button>
        <button type="button" onClick={lab.deleteSelection} disabled={component.fixed} title="Deleteキー">削除</button>
      </div>
      {component.fixed && <p className="note">課題で固定された部品のため、削除と無効化はできません。</p>}

      <ConnectionEditor component={component} />

      <details>
        <summary>この部品について</summary>
        <dl className="about">
          <dt>動作原理</dt><dd>{spec.principle}</dd>
          <dt>数学モデル</dt><dd><Formula latex={spec.mathModel} block /></dd>
          <dt>使用目的</dt><dd>{spec.purpose}</dd>
          <dt>適用範囲</dt><dd>{spec.validRange}</dd>
          <dt>モデルの簡略化</dt><dd>{spec.simplification}</dd>
          <dt>典型的な誤解</dt><dd>{spec.misconception}</dd>
          <dt>関連単元</dt><dd>{spec.relatedWorlds.join('、')}</dd>
        </dl>
      </details>
    </section>
  );
}

function NumberField({ component, spec, locked }: { component: CircuitComponent; spec: NumberParamSpec; locked: boolean }) {
  const value = component.params[spec.key] as number;
  const { setParam, endCoalescing } = useLab.getState();
  const [text, setText] = useState(() => formatSI(value, spec.unit, 6));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setText(formatSI(value, spec.unit, 6));
    setError(null);
  }, [value, spec.unit]);

  const commit = () => {
    // 表示用の丸め値から実際の値を書き換えないよう、変更がなければ何もしない。
    if (text === formatSI(value, spec.unit, 6)) return setError(null);
    const parsed = parseQuantity(text, spec.unit);
    if (!parsed.ok) return setError(parsed.error);
    const problem = validateParam(spec, parsed.value);
    if (problem) return setError(problem);
    setError(null);
    setParam(component.id, spec.key, parsed.value);
  };

  const { slider } = spec;
  const log = slider.scale === 'log';
  const position = log
    ? Math.log10(Math.min(slider.max, Math.max(slider.min, value)))
    : Math.min(slider.max, Math.max(slider.min, value));

  return (
    <div className="number-field">
      <label className="field">
        {spec.label}
        <input
          type="text"
          value={text}
          disabled={locked}
          aria-invalid={error !== null}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
      </label>
      {!locked && (
        <input
          type="range"
          aria-label={`${spec.label}のスライダー`}
          min={log ? Math.log10(slider.min) : slider.min}
          max={log ? Math.log10(slider.max) : slider.max}
          step={log ? 0.01 : (slider.step ?? 'any')}
          value={position}
          onChange={(e) => {
            const raw = Number(e.target.value);
            setParam(component.id, spec.key, log ? Number((10 ** raw).toPrecision(2)) : raw, true);
          }}
          onPointerUp={endCoalescing}
        />
      )}
      {locked && <p className="note">課題の条件として固定されています。</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
    </div>
  );
}

/** マウスを使わずに配線するための接続欄。 */
function ConnectionEditor({ component }: { component: CircuitComponent }) {
  const doc = useLab((s) => s.doc);
  const connect = useLab((s) => s.connect);
  const others = doc.components
    .filter((c) => c.id !== component.id)
    .flatMap((c) => COMPONENT_LIBRARY[c.kind].terminals.map((t) => ({ key: terminalKey(c.id, t.id), text: `${c.label} ${t.label}`, ref: { component: c.id, terminal: t.id } })));
  return (
    <details>
      <summary>端子の接続先を一覧から選ぶ</summary>
      {COMPONENT_LIBRARY[component.kind].terminals.map((t) => (
        <label key={t.id} className="field">
          {t.label}から
          <select
            value=""
            onChange={(e) => {
              const target = others.find((o) => o.key === e.target.value);
              if (target) connect({ component: component.id, terminal: t.id }, target.ref);
            }}
          >
            <option value="">接続先を選択</option>
            {others.map((o) => (
              <option key={o.key} value={o.key}>{o.text}</option>
            ))}
          </select>
        </label>
      ))}
    </details>
  );
}
