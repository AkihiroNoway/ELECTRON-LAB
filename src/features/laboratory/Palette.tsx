import { useSettings, type FlowMode } from '../../app/settings';
import { COMPONENT_LIBRARY, PLANNED_COMPONENTS } from '../../engine/circuit/library';
import type { ComponentKind } from '../../engine/circuit/types';
import { isBlind } from '../../engine/circuit/types';
import { isAllowed, useLab } from './store';
import { ComponentSymbol } from './Symbol';

const CATEGORIES = ['基本部品', '電源', '半導体', 'アナログ', '測定器', '補助'] as const;
const KINDS = Object.values(COMPONENT_LIBRARY);

export function Palette() {
  const restriction = useLab((s) => s.restriction);
  const placing = useLab((s) => s.placing);
  const count = useLab((s) => s.doc.components.length);
  const usable = KINDS.filter((k) => isAllowed(restriction, k.kind));

  const activate = (kind: ComponentKind, viaKeyboard: boolean) => {
    const lab = useLab.getState();
    // キーボード操作ではマウス位置がないので、空いている場所へ直接置く。
    if (viaKeyboard) lab.addComponent(kind, { x: 200 + (count % 5) * 100, y: 500 + Math.floor(count / 5) * 60 });
    else lab.setPlacing(placing === kind ? null : kind);
  };

  return (
    <section aria-label="部品ライブラリ">
      <h2>部品ライブラリ</h2>
      {usable.length === 0 ? (
        <p className="note">この手順では、部品の追加は必要ありません。</p>
      ) : (
        <>
          <p className="note">ドラッグするか、クリックしてから置く場所をクリックします。</p>
          {CATEGORIES.map((category) => {
            const kinds = usable.filter((k) => k.category === category);
            return kinds.length === 0 ? null : (
              <div key={category}>
                <h3>{category}</h3>
                <div className="palette">
                  {kinds.map((k) => (
                    <button
                      key={k.kind}
                      type="button"
                      draggable
                      className={placing === k.kind ? 'active' : ''}
                      aria-pressed={placing === k.kind}
                      title={k.purpose}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/x-electron-lab', k.kind);
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={(e) => activate(k.kind, e.detail === 0)}
                    >
                      <svg viewBox={k.terminals.length === 3 ? '-44 -44 88 88' : '-44 -26 88 52'} aria-hidden="true">
                        {k.kind === 'junction' ? (
                          <circle r="5" className="junction" />
                        ) : (
                          <g className="component">
                            <ComponentSymbol component={{ kind: k.kind, rotation: 0, params: { closed: false } }} />
                            {k.kind === 'port' && <text className="port-label" y={14} textAnchor="middle">OUT</text>}
                          </g>
                        )}
                      </svg>
                      <span>{k.nameJa}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </>
      )}
      {restriction.allowedKinds === null && (
        <details>
          <summary>未実装の部品</summary>
          <ul className="planned">
            {PLANNED_COMPONENTS.map((p) => (
              <li key={p.category}>
                {p.category}(Phase {p.phase}以降): {p.names.join('、')}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

const FLOW_LABELS: Record<FlowMode, string> = { none: '表示しない', current: '電流の向き(正電荷)', electron: '電子の移動方向' };

export function ViewOptions() {
  const s = useSettings();
  const blind = useLab((l) => isBlind(l.doc));
  const toggles = [
    ['showPotential', '節点の電位'],
    ['showVoltage', '部品の電圧'],
    ['showCurrent', '部品の電流'],
    ['showPower', '部品の電力'],
  ] as const;
  return (
    <section aria-label="表示の設定">
      <h2>見える化</h2>
      {blind && <p className="note">値を伏せた部品か故障のある回路です。電位、電流、電力は表示しません。電圧計と電流計で測ってください。</p>}
      {toggles.map(([key, label]) => (
        <label key={key} className="check">
          <input type="checkbox" checked={s[key]} disabled={blind} onChange={(e) => s.update({ [key]: e.target.checked })} />
          {label}
        </label>
      ))}
      <label className="field">
        流れの表示
        <select value={s.flow} disabled={blind} onChange={(e) => s.update({ flow: e.target.value as FlowMode })}>
          {Object.entries(FLOW_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      {s.flow !== 'none' && (
        <>
          <div className="row">
            <button type="button" onClick={() => s.update({ animationPlaying: !s.animationPlaying })}>
              {s.animationPlaying ? '一時停止' : '再生'}
            </button>
            <label className="field inline">
              速さ
              <select value={s.animationSpeed} onChange={(e) => s.update({ animationSpeed: Number(e.target.value) })}>
                {[0.25, 0.5, 1, 2, 4].map((v) => (
                  <option key={v} value={v}>{v}倍</option>
                ))}
              </select>
            </label>
          </div>
          <p className="note">
            点の速さは、回路内の電流の大小を表す模式図です。電子の実際の速さ(多くの場合1 mm/s以下)や、信号の伝わる速さではありません。
          </p>
        </>
      )}
    </section>
  );
}
