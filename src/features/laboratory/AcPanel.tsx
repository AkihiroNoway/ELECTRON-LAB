import { useId, useState } from 'react';
import { acPowerOf, phaseOf, type AcResult } from '../../engine/ac/simulateAc';
import { isBlind, METER_KINDS, type CircuitDocument } from '../../engine/circuit/types';
import { angle, magnitude, scale, type Complex } from '../../engine/solver/complex';
import { formatSI } from '../../engine/units/si';
import { useLab } from './store';
import { useTime } from './timeStore';

/** 図に描く1本の矢印。電源の電流は、供給する向きで表す。 */
interface Vector {
  key: string;
  label: string;
  kind: 'v' | 'i';
  value: Complex;
}

const SOURCES = ['vsource', 'isource', 'acsource'];
/** 重なって読めなくならないよう、矢印の数を制限する。 */
const MAX_VECTORS = 6;

function vectorsOf(doc: CircuitDocument, ac: AcResult): Vector[] {
  const tone = ac.tones[0];
  if (!tone) return [];
  const blind = isBlind(doc);
  return doc.components.flatMap((c): Vector[] => {
    const e = tone.elements[c.id];
    if (!e || (blind && !METER_KINDS.includes(c.kind))) return [];
    const voltage: Vector[] = e.v && !['ammeter', 'switch'].includes(c.kind) ? [{ key: `v:${c.id}`, label: `${c.label} 電圧`, kind: 'v', value: e.v }] : [];
    const current: Vector[] = c.kind === 'voltmeter' ? [] : [{ key: `i:${c.id}`, label: `${c.label} 電流`, kind: 'i', value: SOURCES.includes(c.kind) ? scale(e.i, -1) : e.i }];
    return [...voltage, ...current];
  }).filter((x) => phaseOf(ac, x.value, x.kind) !== null); // 打ち消し合って0になった量は、向きを持たない。
}

/** 最初に描く矢印。電源の電圧と、測定器の読みを選ぶ。測定器がなければ、部品の電圧と電源の電流を選ぶ。 */
function defaultVectors(doc: CircuitDocument, ac: AcResult, vectors: Vector[]): string[] {
  const kindOf = new Map(doc.components.map((c) => [c.id, c.kind]));
  const meters = vectors.filter((x) => ['ammeter', 'voltmeter'].includes(kindOf.get(x.key.slice(2)) ?? ''));
  const rest = vectors.filter((x) => (x.kind === 'v') !== (x.key === `i:${ac.reference}`));
  const source = vectors.filter((x) => x.key === `v:${ac.reference}`);
  return [...new Set([...source, ...(meters.length > 0 ? meters : rest)].map((x) => x.key))].slice(0, MAX_VECTORS);
}

const degreeText = (value: number | null) => (value === null ? '-' : `${Number(value.toFixed(1))}°`);

/** 交流の定常状態を、フェーザ図と部品ごとの電力で示す。 */
export function AcPanel({ ac }: { ac: AcResult | null }) {
  const doc = useLab((s) => s.doc);
  const t = useTime((s) => s.t);
  const [chosen, setChosen] = useState<string[] | null>(null);
  const [turning, setTurning] = useState(false);

  if (!ac) return <p className="empty">「定常状態」を選ぶと、フェーザ図と電力を表示します。</p>;
  if (ac.status !== 'ok') return <p className="empty">計算できません。{ac.diagnostics.find((d) => d.severity === 'error')?.message}</p>;
  const [tone] = ac.tones;
  if (ac.tones.length !== 1 || !tone) {
    return <p className="empty">周波数の異なる電源が{ac.tones.length}種類あります。フェーザ図は、1つの周波数だけの回路で使えます。波形と実効値は表示できます。</p>;
  }

  const vectors = vectorsOf(doc, ac);
  const keys = chosen ?? defaultVectors(doc, ac, vectors);
  const shown = vectors.filter((x) => keys.includes(x.key));
  const blind = isBlind(doc);
  const rows = doc.components.filter((c) => tone.elements[c.id] && (!blind || METER_KINDS.includes(c.kind)) && !['switch', 'ohmmeter'].includes(c.kind));
  const turn = turning ? 2 * Math.PI * tone.frequency * t : 0;

  return (
    <div className="graph ac-panel">
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>部品</th><th>電圧<br /><small>実効値</small></th><th>位相</th><th>電流<br /><small>実効値</small></th><th>位相</th>
              <th>有効電力</th><th>無効電力</th><th>皮相電力</th><th>力率</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const e = tone.elements[c.id]!;
              const source = SOURCES.includes(c.kind);
              const sign = source ? -1 : 1;
              const meter = METER_KINDS.includes(c.kind);
              const s = meter ? null : acPowerOf(ac, c.id);
              return (
                <tr key={c.id}>
                  <th scope="row">{c.label}{source && <small>(供給)</small>}</th>
                  <td className="num">{c.kind === 'ammeter' ? '-' : formatSI(e.v && magnitude(e.v) / Math.SQRT2, 'V')}</td>
                  <td className="num">{c.kind === 'ammeter' ? '-' : degreeText(phaseOf(ac, e.v, 'v'))}</td>
                  <td className="num">{c.kind === 'voltmeter' ? '-' : formatSI(magnitude(e.i) / Math.SQRT2, 'A')}</td>
                  <td className="num">{c.kind === 'voltmeter' ? '-' : degreeText(phaseOf(ac, scale(e.i, sign), 'i'))}</td>
                  <td className="num">{s ? formatSI(tidy(s.active, s.apparent) * sign, 'W') : '-'}</td>
                  <td className="num">{s ? formatSI(tidy(s.reactive, s.apparent) * sign, 'var') : '-'}</td>
                  <td className="num">{s ? formatSI(s.apparent, 'VA') : '-'}</td>
                  <td className="num">{s?.factor == null ? '-' : Number(tidy(s.factor, 1).toFixed(3))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="note">位相は、{doc.components.find((c) => c.id === ac.reference)?.label}の電圧を基準とし、正が進み、負が遅れ。無効電力は、電流が遅れる負荷で正。</p>
      </div>
      <div className="phasor">
        <PhasorDiagram vectors={shown} turn={turn} />
        <label className="check">
          <input type="checkbox" checked={turning} onChange={(e) => setTurning(e.target.checked)} />
          時刻に合わせて回す
        </label>
        <details>
          <summary>描く矢印({shown.length}/{MAX_VECTORS})</summary>
          <ul className="channel-list">
            {vectors.map((x) => {
              const on = shown.includes(x);
              return (
                <li key={x.key}>
                  <label className="check">
                    <input
                      type="checkbox" checked={on} disabled={!on && shown.length >= MAX_VECTORS}
                      onChange={() => setChosen(on ? shown.filter((s) => s !== x).map((s) => s.key) : [...shown.map((s) => s.key), x.key])}
                    />
                    {x.label}
                  </label>
                </li>
              );
            })}
          </ul>
        </details>
      </div>
    </div>
  );
}

/** 皮相電力に比べて無視できる値は、丸め誤差とみなして0にする。 */
const tidy = (value: number, reference: number): number => (Math.abs(value) < 1e-9 * reference ? 0 : value);

const WIDTH = 300;
const HEIGHT = 230;
const RADIUS = 88;

/** フェーザ図。電圧と電流は単位が違うため、それぞれの最大値に長さをそろえる。 */
function PhasorDiagram({ vectors, turn }: { vectors: Vector[]; turn: number }) {
  const arrowId = useId();
  const longest = { v: 0, i: 0 };
  for (const x of vectors) longest[x.kind] = Math.max(longest[x.kind], magnitude(x.value));
  const [cx, cy] = [WIDTH / 2, HEIGHT / 2];
  const arrows = vectors.map((x) => {
    // 電流は少し短くして、同じ向きの電圧と区別する。
    const length = (magnitude(x.value) / longest[x.kind]) * (x.kind === 'v' ? RADIUS : RADIUS * 0.7);
    const a = angle(x.value) + turn;
    return { ...x, a, x: cx + length * Math.cos(a), y: cy - length * Math.sin(a) };
  });
  // 近くに並ぶ名前は、上下にずらして重なりを避ける。
  const labels = arrows
    .map((p) => ({ key: p.key, text: p.label, kind: p.kind, right: p.x >= cx, x: p.x + (p.x >= cx ? 7 : -7), y: p.y + 4 }))
    .sort((p, q) => p.y - q.y);
  for (let k = 1; k < labels.length; k++) {
    const above = labels.slice(0, k).filter((l) => l.right === labels[k]!.right && labels[k]!.y - l.y < 13);
    if (above.length > 0) labels[k]!.y = Math.max(...above.map((l) => l.y)) + 13;
  }
  const names = vectors.map((x) => x.label).join('、');
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`フェーザ図。${names || '矢印なし'}。`}>
      <defs>
        {(['v', 'i'] as const).map((kind) => (
          <marker key={kind} id={`${arrowId}${kind}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0 0L8 4L0 8Z" className={`tip ${kind}`} />
          </marker>
        ))}
      </defs>
      <circle cx={cx} cy={cy} r={RADIUS} className="guide" />
      <path d={`M${cx - RADIUS - 12} ${cy}H${cx + RADIUS + 12}M${cx} ${cy - RADIUS - 12}V${cy + RADIUS + 12}`} className="guide" />
      {arrows.map((p) => (
        <g key={p.key}>
          {turn !== 0 && <path d={`M${p.x} ${p.y}H${cx}`} className="projection" />}
          <line x1={cx} y1={cy} x2={p.x} y2={p.y} className={`vector ${p.kind}`} markerEnd={`url(#${arrowId}${p.kind})`} data-vector={p.label} />
        </g>
      ))}
      {labels.map((l) => <text key={l.key} x={l.x} y={l.y} textAnchor={l.right ? 'start' : 'end'}>{l.text}</text>)}
    </svg>
  );
}
