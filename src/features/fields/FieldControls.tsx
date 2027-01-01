import { useEffect, useState } from 'react';
import { FIELD_KINDS, MAX_BODIES, STAGE } from '../../engine/electromagnetism/scene';
import { formatSI, parseQuantity, type Unit } from '../../engine/units/si';
import { isLocked, useField } from './store';

const STEPS = 200;

function NumberField({ label, unit, value, min, max, slider, disabled, onChange }: {
  label: string;
  unit: Unit;
  value: number;
  min: number;
  max: number;
  slider?: { min: number; max: number; step?: number; log?: boolean };
  disabled: boolean;
  onChange: (value: number) => void;
}) {
  const shown = formatSI(value, unit, 7);
  const [text, setText] = useState(shown);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setText(shown);
    setError(null);
  }, [shown]);

  const commit = () => {
    if (text === shown) return setError(null);
    const parsed = parseQuantity(text, unit);
    if (!parsed.ok) return setError(parsed.error);
    if (parsed.value < min || parsed.value > max) return setError(`${formatSI(min, unit)}～${formatSI(max, unit)}の範囲で指定してください。`);
    setError(null);
    onChange(parsed.value);
  };

  const ratio = slider?.log ? Math.log(slider.max / slider.min) : 0;
  return (
    <div className="field">
      <label>
        {label}{disabled && ' (固定)'}
        <input
          type="text" value={text} disabled={disabled} aria-invalid={error !== null}
          onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
      </label>
      {slider && !disabled && (slider.log ? (
        <input
          type="range" aria-label={`${label}の調整`} aria-valuetext={shown} min={0} max={STEPS}
          value={Math.round((Math.log(Math.max(value, slider.min) / slider.min) / ratio) * STEPS)}
          onChange={(e) => onChange(Number((slider.min * Math.exp((Number(e.target.value) / STEPS) * ratio)).toPrecision(3)))}
        />
      ) : (
        <input
          type="range" aria-label={`${label}の調整`} aria-valuetext={shown} min={0} max={Math.round((slider.max - slider.min) / slider.step!)}
          value={Math.round((value - slider.min) / slider.step!)}
          onChange={(e) => onChange(Number((slider.min + Number(e.target.value) * slider.step!).toPrecision(6)))}
        />
      ))}
      {error && <span className="error-text" role="alert">{error}</span>}
    </div>
  );
}

/** 実験の条件と、置いた電荷や導線の設定。 */
export function FieldControls() {
  const { scene, selected, set, add, remove, select } = useField();
  const kind = FIELD_KINDS[scene.kind];
  const body = kind.body;
  const fixed = isLocked(scene, 'bodies');
  return (
    <>
      {body && (
        <section aria-label={`${body.name}の設定`}>
          <h2>{body.name}</h2>
          {scene.bodies.map((b) => (
            <div key={b.id} className="body-item">
              <div className="row">
                <button type="button" aria-pressed={selected === b.id} onClick={() => select(selected === b.id ? null : b.id)}>
                  {b.label}: {formatSI(b.value, body.unit)}
                </button>
                {!fixed && !isLocked(scene, b.id) && <button type="button" className="link" aria-label={`${b.label}を削除`} onClick={() => remove(b.id)}>削除</button>}
              </div>
              {selected === b.id && (
                <>
                  <NumberField
                    label={`${b.label}の${body.name}`} unit={body.unit} value={b.value} min={-body.max} max={body.max} disabled={isLocked(scene, b.id)}
                    slider={{ min: -body.slider, max: body.slider, step: body.slider / 50 }} onChange={(v) => set({ [`${b.id}.value`]: v })}
                  />
                  {(['x', 'y'] as const).map((axis) => (
                    <NumberField
                      key={axis} label={`${b.label}の位置 ${axis}`} unit="m" value={b[axis]} disabled={isLocked(scene, b.id)}
                      min={axis === 'x' ? STAGE.x0 : STAGE.y0} max={axis === 'x' ? STAGE.x1 : STAGE.y1} onChange={(v) => set({ [`${b.id}.${axis}`]: v })}
                    />
                  ))}
                </>
              )}
            </div>
          ))}
          {!fixed && <button type="button" onClick={add} disabled={scene.bodies.length >= MAX_BODIES}>{body.name}を追加</button>}
        </section>
      )}
      <section aria-label="実験の条件">
        <h2>条件</h2>
        {kind.params.map((p) => (
          <NumberField
            key={p.key} label={p.label} unit={p.unit} value={scene.params[p.key]!} min={p.min} max={p.max} slider={p.slider}
            disabled={isLocked(scene, p.key)} onChange={(v) => set({ [p.key]: v })}
          />
        ))}
      </section>
    </>
  );
}
