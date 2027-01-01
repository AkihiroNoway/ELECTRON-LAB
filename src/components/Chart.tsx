import { useId, useMemo, useRef, useState } from 'react';
import { formatSI, type Unit } from '../engine/units/si';

export interface ChartSeries {
  label: string;
  points: Array<{ x: number; y: number }>;
  /** trueなら点、falseなら線で描く。 */
  markers: boolean;
  /** 線種と色の番号。省略すると並び順で決める。 */
  slot?: number;
  /** 比較のために残した、薄い線。 */
  muted?: boolean;
  /** 点の下に描く直線(傾きと切片)。 */
  fit?: { slope: number; intercept: number } | undefined;
}

interface Axis {
  label: string;
  unit: string;
}

const DEFAULT_WIDTH = 560;
const MARGIN = { top: 14, right: 18, bottom: 40, left: 66 };

/** 1、2、5の倍数で目盛りを決める。 */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!(max > min)) return [min];
  const raw = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * magnitude).find((s) => s >= raw * 0.999)!;
  const ticks: number[] = [];
  for (let k = Math.ceil(min / step - 1e-9); k * step <= max + step * 1e-9; k++) ticks.push(Number((k * step).toPrecision(12)));
  return ticks;
}

/** 対数目盛り。10の累乗を目盛りとし、範囲が狭いときは2と5の倍数も加える。 */
export function logTicks(min: number, max: number): number[] {
  const [lo, hi] = [Math.floor(Math.log10(min)), Math.ceil(Math.log10(max))];
  const steps = hi - lo <= 2 ? [1, 2, 5] : [1];
  const ticks: number[] = [];
  for (let e = lo; e <= hi; e++) for (const s of steps) ticks.push(Number((s * 10 ** e).toPrecision(12)));
  return ticks.filter((t) => t >= min * (1 - 1e-9) && t <= max * (1 + 1e-9));
}

function range(values: number[]): [number, number] {
  let min = Math.min(0, ...values);
  let max = Math.max(0, ...values);
  if (min === max) max = min + 1;
  const step = niceTicks(min, max);
  const size = step.length > 1 ? step[1]! - step[0]! : max - min;
  min = Math.floor(min / size + 1e-9) * size;
  max = Math.ceil(max / size - 1e-9) * size;
  return [min, max];
}

const MARKERS = ['circle', 'square', 'triangle'] as const;

function Marker({ shape, x, y, className }: { shape: (typeof MARKERS)[number]; x: number; y: number; className: string }) {
  if (shape === 'circle') return <circle cx={x} cy={y} r={4.5} className={className} />;
  if (shape === 'square') return <rect x={x - 4} y={y - 4} width={8} height={8} className={className} />;
  return <path d={`M${x} ${y - 5.5} L${x + 5.5} ${y + 4} L${x - 5.5} ${y + 4} Z`} className={className} />;
}

/** 軸名・単位・凡例を必ず表示するXYグラフ。系列は色に加えて記号と線種でも区別する。 */
export function Chart({ title, x, y, series, height = 230, width = DEFAULT_WIDTH, logX = false, xRange, cursor = null, mark = null, onPick }: {
  title: string;
  x: Axis;
  y: Axis;
  series: ChartSeries[];
  height?: number;
  /** 図の座標での幅。狭い場所に並べるときは小さくして、文字の大きさを保つ。 */
  width?: number;
  /** 横軸を対数目盛りにする。値はすべて正であること。 */
  logX?: boolean;
  /** 横軸の範囲。省略すると、0と全部の点を含む範囲にする。 */
  xRange?: [number, number];
  /** 現在の位置を示す縦線。 */
  cursor?: number | null;
  /** 基準Aの位置を示す縦線。 */
  mark?: number | null;
  /** 図を押した位置の、横軸の値を受け取る。 */
  onPick?: (x: number) => void;
}) {
  const [hover, setHover] = useState<{ series: number; point: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const clipId = useId();
  const all = series.flatMap((s) => s.points);
  const [xMin, xMax] = useMemo((): [number, number] => {
    if (xRange) return xRange;
    const xs = all.map((p) => p.x);
    return logX ? [Math.min(...xs), Math.max(...xs)] : range(xs);
  }, [all, logX, xRange]);
  const [yMin, yMax] = useMemo(() => range(all.map((p) => p.y)), [all]);
  const plotW = width - MARGIN.left - MARGIN.right;
  const plotH = height - MARGIN.top - MARGIN.bottom;
  const px = (v: number) =>
    MARGIN.left + (logX ? Math.log(v / xMin) / Math.log(xMax / xMin) : (v - xMin) / (xMax - xMin)) * plotW;
  const py = (v: number) => MARGIN.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;
  const tick = (v: number, unit: string) => formatSI(v, unit as Unit, 3);
  const slot = (i: number) => (i < 3 ? i + 1 : 0);
  const lineClass = (s: ChartSeries, i: number) => `line s${slot(s.slot ?? i)} d${(s.slot ?? i) % 3}${s.muted ? ' muted' : ''}`;

  const onMove = (event: React.PointerEvent) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const mx = ((event.clientX - box.left) / box.width) * width;
    const my = ((event.clientY - box.top) / box.height) * height;
    let best: { series: number; point: number; d: number } | null = null;
    series.forEach((s, i) =>
      s.points.forEach((p, k) => {
        const d = (px(p.x) - mx) ** 2 + (py(p.y) - my) ** 2;
        if (d < 900 && (!best || d < best.d)) best = { series: i, point: k, d };
      }),
    );
    setHover(best);
  };

  const pick = (event: React.PointerEvent) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!onPick || logX || !box || box.width === 0) return;
    const ratio = (((event.clientX - box.left) / box.width) * width - MARGIN.left) / plotW;
    onPick(xMin + Math.min(1, Math.max(0, ratio)) * (xMax - xMin));
  };

  const active = hover ? series[hover.series]?.points[hover.point] : undefined;

  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      {series.length > 1 && (
        <ul className="legend">
          {series.map((s, i) => (
            <li key={s.label}>
              <svg width="22" height="12" aria-hidden="true">
                {(!s.markers || s.fit) && <line x1="0" x2="22" y1="6" y2="6" className={lineClass(s, i)} />}
                {s.markers && <Marker shape={MARKERS[i % 3]!} x={11} y={6} className={`mark s${slot(i)}`} />}
              </svg>
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${title}。横軸は${x.label}[${x.unit}]、縦軸は${y.label}[${y.unit}]。`}
        className={onPick ? 'pickable' : undefined}
        onPointerMove={(e) => {
          onMove(e);
          if (e.buttons === 1) pick(e);
        }}
        onPointerDown={pick}
        onPointerLeave={() => setHover(null)}
      >
        <clipPath id={clipId}>
          <rect x={MARGIN.left} y={MARGIN.top - 6} width={plotW + 6} height={plotH + 12} />
        </clipPath>
        {(logX ? logTicks(xMin, xMax) : niceTicks(xMin, xMax, width < 400 ? 3 : 5)).map((v) => (
          <g key={`x${v}`}>
            <line className="grid" x1={px(v)} x2={px(v)} y1={MARGIN.top} y2={MARGIN.top + plotH} />
            <text className="tick" x={px(v)} y={MARGIN.top + plotH + 15} textAnchor="middle">{tick(v, x.unit)}</text>
          </g>
        ))}
        {niceTicks(yMin, yMax, 4).map((v) => (
          <g key={`y${v}`}>
            <line className="grid" x1={MARGIN.left} x2={MARGIN.left + plotW} y1={py(v)} y2={py(v)} />
            <text className="tick" x={MARGIN.left - 6} y={py(v) + 4} textAnchor="end">{tick(v, y.unit)}</text>
          </g>
        ))}
        <line className="axis" x1={px(logX ? xMin : 0)} x2={px(logX ? xMin : 0)} y1={MARGIN.top} y2={MARGIN.top + plotH} />
        <line className="axis" x1={MARGIN.left} x2={MARGIN.left + plotW} y1={py(0)} y2={py(0)} />
        <text className="axis-label" x={MARGIN.left + plotW / 2} y={height - 6} textAnchor="middle">
          {x.label} [{x.unit}]
        </text>
        <text className="axis-label" transform={`translate(12 ${MARGIN.top + plotH / 2}) rotate(-90)`} textAnchor="middle">
          {y.label} [{y.unit}]
        </text>
        <g clipPath={`url(#${clipId})`}>
          {series.map((s, i) => (
            <g key={s.label}>
              {s.fit && (
                <line
                  className={`line s${slot(i)} d${i % 3}`}
                  x1={px(xMin)} x2={px(xMax)}
                  y1={py(s.fit.intercept + s.fit.slope * xMin)} y2={py(s.fit.intercept + s.fit.slope * xMax)}
                />
              )}
              {s.markers
                ? s.points.map((p, k) => <Marker key={k} shape={MARKERS[i % 3]!} x={px(p.x)} y={py(p.y)} className={`mark s${slot(i)}`} />)
                : (
                  <polyline
                    className={lineClass(s, i)}
                    points={s.points.map((p) => `${px(p.x)},${py(p.y)}`).join(' ')}
                  />
                )}
            </g>
          ))}
        </g>
        {[{ x: mark, name: 'A' }, { x: cursor, name: '' }].map(({ x: at, name }) => at !== null && (
          <g key={name} className={name ? 'mark-line' : 'cursor-line'}>
            <line x1={px(at)} x2={px(at)} y1={MARGIN.top} y2={MARGIN.top + plotH} />
            {name && <text x={px(at) + 4} y={MARGIN.top + 10}>{name}</text>}
          </g>
        ))}
        {active && (
          <g className="tooltip" transform={`translate(${Math.min(px(active.x) + 10, width - 160)} ${Math.max(py(active.y) - 44, 2)})`}>
            <rect width="150" height="38" />
            <text x="8" y="16">{x.label}: {formatSI(active.x, x.unit as Unit)}</text>
            <text x="8" y="31">{y.label}: {formatSI(active.y, y.unit as Unit)}</text>
          </g>
        )}
      </svg>
    </figure>
  );
}
