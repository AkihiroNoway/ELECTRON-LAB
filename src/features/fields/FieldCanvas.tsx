import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { contourLines, fieldLines, type Box } from '../../engine/electromagnetism/contours';
import { COULOMB, MU_0 } from '../../engine/electromagnetism/constants';
import { generatorEmf, gyroPeriod, magnetEmf, particleAt } from '../../engine/electromagnetism/motion';
import { generatorOf, junctionOf, magnetOf, magnetPosition, magnetStart, particleOf, sceneDuration, waveOf, type FieldScene } from '../../engine/electromagnetism/scene';
import { electricField, electricPotential, forceOnCharge, forceOnWire, magneticField, vectorPotential, type Vec } from '../../engine/electromagnetism/static';
import { GAP, junctionState, potentialAt } from '../../engine/semiconductor/junction';
import { formatSI } from '../../engine/units/si';
import { useField } from './store';

interface Size {
  w: number;
  h: number;
}

/** 図の大きさに合わせて描き、文字の大きさを一定に保つ。 */
function useSize() {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ w: 760, h: 340 });
  useEffect(() => {
    const element = ref.current!;
    const read = () => element.clientWidth > 0 && element.clientHeight > 0 && setSize({ w: element.clientWidth, h: element.clientHeight });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

/** 始点からの差で指定する矢印。短すぎる矢印は描かない。 */
function Arrow({ x, y, dx, dy, className, opacity }: { x: number; y: number; dx: number; dy: number; className: string; opacity?: number }) {
  const length = Math.hypot(dx, dy);
  if (!(length > 2)) return null;
  const head = Math.min(9, length * 0.45);
  const [ux, uy] = [dx / length, dy / length];
  const [ex, ey] = [x + dx, y + dy];
  const [bx, by] = [ex - ux * head, ey - uy * head];
  return (
    <g className={`arrow ${className}`} opacity={opacity}>
      <line x1={x} y1={y} x2={bx} y2={by} />
      <path d={`M${ex} ${ey} L${bx - uy * head * 0.45} ${by + ux * head * 0.45} L${bx + uy * head * 0.45} ${by - ux * head * 0.45} Z`} />
    </g>
  );
}

const pathOf = (points: readonly Vec[]) => points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');

/** 1、2、5に10の累乗を掛けた値のうち、target以下で最大のもの。 */
const niceLength = (target: number): number => {
  if (!(target > 0)) return 0;
  const magnitude = 10 ** Math.floor(Math.log10(target));
  return Number(((target / magnitude >= 5 ? 5 : target / magnitude >= 2 ? 2 : 1) * magnitude).toPrecision(3));
};

function Ruler({ scale, size }: { scale: number; size: Size }) {
  const meters = niceLength(70 / scale);
  const y = size.h - 14;
  return (
    <g className="ruler">
      <path d={`M14 ${y - 4} V${y + 4} M14 ${y} H${14 + meters * scale} M${14 + meters * scale} ${y - 4} V${y + 4}`} />
      <text x={14 + meters * scale + 6} y={y + 4}>{formatSI(meters, 'm')}</text>
    </g>
  );
}

/** 手前向き(・)または奥向き(×)の記号。 */
function Normal({ x, y, out, r = 6, className = '' }: { x: number; y: number; out: boolean; r?: number; className?: string }) {
  const d = r * 0.7;
  return (
    <g className={`normal ${className}`}>
      <circle cx={x} cy={y} r={r} />
      {out ? <circle className="dot" cx={x} cy={y} r={r * 0.32} /> : <path d={`M${x - d} ${y - d} L${x + d} ${y + d} M${x + d} ${y - d} L${x - d} ${y + d}`} />}
    </g>
  );
}

interface Layers {
  arrows: boolean;
  lines: boolean;
  contours: boolean;
  forces: boolean;
  surface: boolean;
}

/** 点電荷、または直線電流の周りの場。 */
function StaticField({ scene, size, layers, conceal }: { scene: FieldScene; size: Size; layers: Layers; conceal: boolean }) {
  const { move, select, selected } = useField();
  const electric = scene.kind === 'charges';
  const scale = Math.min(size.w / 1, size.h / 0.6);
  const px = (p: Vec): Vec => ({ x: size.w / 2 + p.x * scale, y: size.h / 2 - p.y * scale });
  const box: Box = useMemo(() => ({ x0: -size.w / 2 / scale, x1: size.w / 2 / scale, y0: -size.h / 2 / scale, y1: size.h / 2 / scale }), [size, scale]);
  const { bodies } = scene;
  const field = electric ? electricField : magneticField;
  const largest = Math.max(0, ...bodies.map((b) => Math.abs(b.value)));

  const lines = useMemo(() => (electric && layers.lines ? fieldLines(bodies, box) : []), [electric, layers.lines, bodies, box]);
  const step = electric ? niceLength((COULOMB * largest) / 0.1 / 6) : ((MU_0 * largest) / (2 * Math.PI)) * 0.3;
  const contours = useMemo(() => {
    if (largest === 0 || !(electric ? layers.contours : layers.lines)) return [];
    const count = electric ? 10 : 20;
    const levels = Array.from({ length: 2 * count + 1 }, (_, k) => (k - count) * step);
    return contourLines((p) => (electric ? electricPotential : vectorPotential)(bodies, p), box, levels, 180);
  }, [electric, layers.contours, layers.lines, largest, step, bodies, box]);

  const arrows = useMemo(() => {
    if (!layers.arrows) return [];
    const gap = 46;
    const found: Array<{ x: number; y: number; ux: number; uy: number; size: number }> = [];
    for (let x = gap / 2; x < size.w; x += gap) {
      for (let y = gap / 2; y < size.h; y += gap) {
        const p = { x: (x - size.w / 2) / scale, y: (size.h / 2 - y) / scale };
        if (bodies.some((b) => Math.hypot(b.x - p.x, b.y - p.y) * scale < 24)) continue;
        const v = field(bodies, p);
        const strength = v ? Math.hypot(v.x, v.y) : 0;
        if (v && strength > 0) found.push({ x, y, ux: v.x / strength, uy: -v.y / strength, size: strength });
      }
    }
    const top = Math.max(...found.map((a) => a.size));
    return found.map((a) => ({ ...a, opacity: Math.max(0.2, 1 + Math.log10(a.size / top) / 3) }));
  }, [layers.arrows, bodies, field, scale, size]);

  const forces = bodies.map((b) => (electric ? forceOnCharge : forceOnWire)(bodies, b.id));
  // 矢印どうしが重ならないように、近い物体との距離に合わせて短くする。
  const nearest = Math.min(...bodies.flatMap((a, i) => bodies.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.y - b.y) * scale)));
  const longest = Math.min(62, Math.max(24, nearest * 0.42));
  const strongest = Math.max(...forces.map((f) => (f ? Math.hypot(f.x, f.y) : 0)));
  const probe = { x: scene.params.probeX!, y: scene.params.probeY! };
  const at = px(probe);
  const here = field(bodies, probe);
  const strength = here ? Math.hypot(here.x, here.y) : 0;

  const drag = (id: string) => ({
    tabIndex: 0,
    role: 'button',
    onPointerDown: (e: React.PointerEvent<SVGGElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      select(id === 'probe' ? null : id);
    },
    onPointerMove: (e: React.PointerEvent<SVGGElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const rect = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
      move(id, { x: (e.clientX - rect.left - size.w / 2) / scale, y: (size.h / 2 - (e.clientY - rect.top)) / scale });
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      const d = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, 0.01], ArrowDown: [0, -0.01] }[e.key];
      const now = id === 'probe' ? probe : bodies.find((b) => b.id === id);
      if (!d || !now) return;
      e.preventDefault();
      move(id, { x: now.x + d[0]!, y: now.y + d[1]! });
    },
  });

  return (
    <>
      {contours.map(({ level, lines: parts }) => (
        <path key={level} className={electric ? 'equipotential' : 'field-line'} d={parts.map((part) => pathOf(part.map(px))).join('')} />
      ))}
      {lines.map((line, i) => {
        const points = line.map(px);
        // 線の向きが分かるように、途中に矢じりを1つ付ける。
        const middle = Math.min(Math.floor(points.length / 2), 45);
        const [a, b] = [points[middle], points[middle + 2]];
        return (
          <g key={i}>
            <path className="field-line" d={pathOf(points)} />
            {a && b && <Arrow x={a.x} y={a.y} dx={((b.x - a.x) / Math.hypot(b.x - a.x, b.y - a.y)) * 9} dy={((b.y - a.y) / Math.hypot(b.x - a.x, b.y - a.y)) * 9} className="line-tip" />}
          </g>
        );
      })}
      {arrows.map((a) => <Arrow key={`${a.x}/${a.y}`} x={a.x - a.ux * 10} y={a.y - a.uy * 10} dx={a.ux * 20} dy={a.uy * 20} className="field-arrow" opacity={a.opacity} />)}
      {layers.surface && <circle className="surface" cx={at.x} cy={at.y} r={scene.params.radius! * scale} />}
      {layers.forces && !conceal && strongest > 0 && bodies.map((b, i) => {
        const f = forces[i];
        const p = px(b);
        return f && <Arrow key={b.id} x={p.x} y={p.y} dx={(f.x / strongest) * longest} dy={(-f.y / strongest) * longest} className="force" />;
      })}
      {bodies.map((b) => {
        const p = px(b);
        const name = `${b.label} ${formatSI(b.value, electric ? 'C' : 'A')}`;
        return (
          <g key={b.id} className={`body ${b.value < 0 ? 'negative' : 'positive'}${selected === b.id ? ' selected' : ''}`} aria-label={`${name}。矢印キーで移動`} data-body={b.label} {...drag(b.id)}>
            {electric ? (
              <>
                <circle cx={p.x} cy={p.y} r={11} />
                <text className="sign" x={p.x} y={p.y}>{b.value > 0 ? '+' : b.value < 0 ? '−' : '0'}</text>
              </>
            ) : <Normal x={p.x} y={p.y} out={b.value >= 0} r={11} />}
            <text className="label" x={p.x + 15} y={p.y - 10}>{name}</text>
          </g>
        );
      })}
      <g className="probe" aria-label="測定点。矢印キーで移動" data-body="probe" {...drag('probe')}>
        <circle className="hit" cx={at.x} cy={at.y} r={14} />
        {here && strength > 0 && !conceal && <Arrow x={at.x} y={at.y} dx={(here.x / strength) * 44} dy={(-here.y / strength) * 44} className="probe-arrow" />}
        <path d={`M${at.x - 7} ${at.y} H${at.x + 7} M${at.x} ${at.y - 7} V${at.y + 7}`} />
        <circle cx={at.x} cy={at.y} r={4} />
        <text className="label" x={at.x + 8} y={at.y + 19}>測定点{!conceal && (here ? ` ${formatSI(strength, electric ? 'V/m' : 'T')}` : ' --')}</text>
      </g>
      <Ruler scale={scale} size={size} />
      {electric && layers.contours && largest > 0 && <text className="caption" x={size.w - 12} y={size.h - 10} textAnchor="end">等電位線の間隔 {formatSI(step, 'V')}</text>}
    </>
  );
}

/** これより多く回る軌道は、線が重なって見えなくなるため、途中まで描く。 */
const MAX_TURNS = 60;

function ParticleView({ scene, size, t, conceal }: { scene: FieldScene; size: Size; t: number; conceal: boolean }) {
  const p = particleOf(scene);
  const duration = scene.params.duration!;
  const period = gyroPeriod(p);
  const shown = Math.min(duration, (period ?? Infinity) * MAX_TURNS);
  const path = useMemo(() => {
    const n = Math.round(Math.max(300, (shown / (period ?? Infinity)) * 90));
    return Array.from({ length: n + 1 }, (_, k) => particleAt(p, (shown * k) / n).position);
  }, [p, shown, period]);
  const [xs, ys] = [path.map((q) => q.x), path.map((q) => q.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min((size.w - 200) / Math.max(x1 - x0, 1e-15), (size.h - 90) / Math.max(y1 - y0, 1e-15));
  const px = (q: Vec): Vec => ({ x: size.w / 2 + (q.x - (x0 + x1) / 2) * scale, y: size.h / 2 - (q.y - (y0 + y1) / 2) * scale });
  const now = particleAt(p, t);
  const at = px(now.position);
  const speed = Math.hypot(now.velocity.x, now.velocity.y);
  const sign = Math.sign(p.charge);
  const pull = { x: sign * now.velocity.y * p.b, y: sign * (p.e - now.velocity.x * p.b) };
  const strength = Math.hypot(pull.x, pull.y);
  const start = px({ x: 0, y: 0 });
  const marks: ReactNode[] = [];
  for (let x = 36; x < size.w; x += 72) for (let y = 30; y < size.h - 24; y += 66) if (p.b !== 0) marks.push(<Normal key={`${x}/${y}`} x={x} y={y} out={p.b > 0} r={5} className="background" />);
  return (
    <>
      {marks}
      {p.e !== 0 && [0.15, 0.5, 0.85].map((f) => <Arrow key={f} x={size.w * f} y={p.e > 0 ? size.h - 30 : 30} dx={0} dy={Math.sign(p.e) * -(size.h - 60)} className="electric" />)}
      {!conceal && <path className="track" d={pathOf(path.map(px))} />}
      <circle className="start" cx={start.x} cy={start.y} r={4} />
      <text className="label" x={start.x - 8} y={start.y - 9} textAnchor="end">出発点</text>
      {conceal ? (
        <Arrow x={start.x} y={start.y} dx={50 * Math.cos((p.angle * Math.PI) / 180)} dy={-50 * Math.sin((p.angle * Math.PI) / 180)} className="velocity" />
      ) : (
        <>
          {speed > 0 && <Arrow x={at.x} y={at.y} dx={(now.velocity.x / speed) * 50} dy={(-now.velocity.y / speed) * 50} className="velocity" />}
          {strength > 0 && <Arrow x={at.x} y={at.y} dx={(pull.x / strength) * 40} dy={(-pull.y / strength) * 40} className="force" />}
          <circle className={`particle ${p.charge < 0 ? 'negative' : 'positive'}`} cx={at.x} cy={at.y} r={8} />
          <text className="sign" x={at.x} y={at.y}>{p.charge > 0 ? '+' : p.charge < 0 ? '−' : '0'}</text>
          <Ruler scale={scale} size={size} />
        </>
      )}
      {shown < duration && !conceal && <text className="caption" x={size.w - 12} y={size.h - 10} textAnchor="end">軌道の線は、最初の{MAX_TURNS}周だけを描いています</text>}
    </>
  );
}

function MagnetView({ scene, size, t, conceal }: { scene: FieldScene; size: Size; t: number; conceal: boolean }) {
  const m = magnetOf(scene);
  const reach = magnetStart(scene) * 1.12;
  const scale = Math.min(size.w / 2 / reach, size.h / 2 / (m.radius * 1.5));
  const [cx, cy] = [size.w / 2, size.h / 2];
  const z = magnetPosition(scene, t);
  const x = cx + z * scale;
  const [half, height] = [m.radius * scale * 0.55, m.radius * scale * 0.5];
  const ry = m.radius * scale;
  const emf = magnetEmf(m, z, scene.params.speed!);
  const north = m.moment >= 0;
  const ring = (k: number, front: boolean) => `M${cx + k * 7} ${cy - ry} A${ry * 0.22} ${ry} 0 0 ${front ? 0 : 1} ${cx + k * 7} ${cy + ry}`;
  return (
    <>
      <line className="axis-line" x1={0} x2={size.w} y1={cy} y2={cy} />
      {[-1, 0, 1].map((k) => <path key={k} className="coil back" d={ring(k, false)} />)}
      <g className="magnet">
        <rect className={north ? 's' : 'n'} x={x - half} y={cy - height / 2} width={half} height={height} />
        <rect className={north ? 'n' : 's'} x={x} y={cy - height / 2} width={half} height={height} />
        <text x={x - half / 2} y={cy}>{north ? 'S' : 'N'}</text>
        <text x={x + half / 2} y={cy}>{north ? 'N' : 'S'}</text>
      </g>
      <Arrow x={x - 20} y={cy - height / 2 - 12} dx={45} dy={0} className="velocity" />
      {[-1, 0, 1].map((k) => <path key={k} className="coil" d={ring(k, true)} />)}
      <text className="label" x={cx} y={cy - ry - 8} textAnchor="middle">コイル({m.turns}巻)</text>
      <Ruler scale={scale} size={size} />
      {!conceal && (
        <text className="caption" x={size.w - 12} y={size.h - 10} textAnchor="end" data-testid="lenz">
          {Math.abs(emf) < 1e-12 ? '誘導起電力は0' : `端子をつなぐと、左から見て${emf > 0 ? '時計' : '反時計'}回りの電流が流れる向き`}
        </text>
      )}
    </>
  );
}

function GeneratorView({ scene, size, t, conceal }: { scene: FieldScene; size: Size; t: number; conceal: boolean }) {
  const g = generatorOf(scene);
  const [cx, cy] = [size.w / 2, size.h / 2];
  const r = Math.min(size.h * 0.34, size.w * 0.2);
  const angle = 2 * Math.PI * g.frequency * t;
  // コイル面の法線(細い矢印)と磁場のなす角が、回転角になる。
  const normal = { x: Math.cos(angle), y: -Math.sin(angle) };
  const ends = [1, -1].map((s) => ({ x: cx + s * r * normal.y, y: cy - s * r * normal.x }));
  const emf = generatorEmf(g, t);
  const flows = Math.abs(emf) > 1e-9 * Math.max(1e-12, g.turns * g.b * g.area * 2 * Math.PI * g.frequency);
  return (
    <>
      {g.b > 0 && [-0.36, -0.18, 0, 0.18, 0.36].map((f) => <Arrow key={f} x={cx - size.w * 0.38} y={cy + f * size.h} dx={size.w * 0.76} dy={0} className="magnetic" />)}
      <text className="label" x={cx - size.w * 0.38} y={cy - 0.36 * size.h - 8}>磁場 {formatSI(g.b, 'T')}</text>
      <circle className="orbit" cx={cx} cy={cy} r={r} />
      <line className="coil" x1={ends[0]!.x} y1={ends[0]!.y} x2={ends[1]!.x} y2={ends[1]!.y} />
      <Arrow x={cx} y={cy} dx={normal.x * r * 0.7} dy={normal.y * r * 0.7} className="velocity" />
      {ends.map((p, i) => (flows && !conceal
        // 起電力が正のとき、電流は法線の向きに対して右ねじの向きに流れようとする。
        ? <Normal key={i} x={p.x} y={p.y} out={(i === 0) === emf > 0} r={9} className="current" />
        : <circle key={i} className="start" cx={p.x} cy={p.y} r={6} />))}
      <text className="caption" x={size.w - 12} y={size.h - 10} textAnchor="end">回転角 {Math.round(((angle * 180) / Math.PI) % 360)}°(細い矢印はコイル面に垂直な向き)</text>
    </>
  );
}

function WaveView({ scene, size, t, conceal }: { scene: FieldScene; size: Size; t: number; conceal: boolean }) {
  const w = waveOf(scene);
  const length = w.wavelength >= 0.03 && w.wavelength <= 10 ? 1 : 2 * w.wavelength;
  const [left, width, cy, top] = [30, size.w - 60, size.h / 2, size.h * 0.32];
  const scale = width / length;
  const phase = (x: number) => 2 * Math.PI * (scene.params.frequency! * t - x / w.wavelength);
  const n = Math.min(3000, Math.max(300, Math.round((length / w.wavelength) * 60)));
  const curve = (size: number) => pathOf(Array.from({ length: n + 1 }, (_, k) => ({ x: left + (width * k) / n, y: cy - size * Math.sin(phase((length * k) / n)) })));
  const stems = Array.from({ length: 41 }, (_, k) => (length * k) / 40);
  // 電場が最大になる、左端に最も近い位置から1波長分を示す。
  const cycles = scene.params.frequency! * t - 0.25;
  const crest = (cycles - Math.floor(cycles)) * w.wavelength;
  const fits = crest + w.wavelength <= length && w.wavelength * scale > 60;
  const has = scene.params.amplitude! > 0;
  return (
    <>
      <Arrow x={left - 10} y={cy} dx={width + 30} dy={0} className="axis-arrow" />
      {has && !conceal && (
        <>
          {length / w.wavelength <= 8 && stems.map((x) => <Arrow key={x} x={left + x * scale} y={cy} dx={0} dy={-top * Math.sin(phase(x))} className="electric" opacity={0.5} />)}
          <path className="wave-e" d={curve(top)} />
          <path className="wave-b" d={curve(top * 0.45)} />
          {fits && (
            <g className="dimension">
              <path d={`M${left + crest * scale} ${cy - top - 22} V${cy - top - 8} M${left + (crest + w.wavelength) * scale} ${cy - top - 22} V${cy - top - 8} M${left + crest * scale} ${cy - top - 15} H${left + (crest + w.wavelength) * scale}`} />
              <text x={left + (crest + w.wavelength / 2) * scale} y={cy - top - 20} textAnchor="middle">1波長 {formatSI(w.wavelength, 'm')}</text>
            </g>
          )}
          <text className="label wave-e-label" x={left} y={size.h - 30}>実線: 電場(上下の向き)</text>
          <text className="label wave-b-label" x={left + 175} y={size.h - 30}>破線: 磁場(上の山は手前向き)</text>
        </>
      )}
      {has ? !conceal && <Ruler scale={scale} size={size} /> : <text className="label" x={size.w / 2} y={cy - 20} textAnchor="middle">振幅が0のため、波はありません。</text>}
      <text className="label" x={size.w - 14} y={cy + 18} textAnchor="end">進む向き</text>
    </>
  );
}

/** PN接合の断面と、バンド図。 */
function JunctionView({ scene, size, conceal }: { scene: FieldScene; size: Size; conceal: boolean }) {
  const j = junctionOf(scene);
  const s = junctionState(j);
  const [left, width] = [70, size.w - 140];
  const cx = left + width / 2;
  if (!s) return <text className="label" x={size.w / 2} y={size.h / 2} textAnchor="middle">この条件では、空乏層がありません。</text>;
  // 空乏層の変化が見えるよう、縮尺は段階的に変える。
  const span = niceLength(Math.max(s.pSide, s.nSide) * 2 * 5) || 1e-6;
  const scale = width / span;
  const [p, n] = conceal ? [0, 0] : [s.pSide * scale, s.nSide * scale];
  const [top, h] = [24, size.h * 0.3];
  const dots = (from: number, to: number, sign: 1 | -1) => {
    const found: ReactNode[] = [];
    for (let k = 0; from + 14 + k * 26 < to - 8; k++) {
      for (let r = 0; r < 3; r++) {
        const [x, y] = [from + 14 + k * 26, top + h * (0.2 + 0.3 * r) + (k % 2) * h * 0.1];
        found.push(<g key={`${k}/${r}`} className={`carrier ${sign > 0 ? 'hole' : 'electron'}`}><circle cx={x} cy={y} r={6} /><text x={x} y={y}>{sign > 0 ? '+' : '−'}</text></g>);
      }
    }
    return found;
  };
  const ions = (from: number, to: number, sign: 1 | -1) => {
    const columns = Math.floor((to - from) / 18);
    return Array.from({ length: columns * 4 }, (_, k) => {
      const x = from + ((Math.floor(k / 4) + 0.5) * (to - from)) / columns;
      const y = top + (h * ((k % 4) + 0.5)) / 4;
      return <g key={k} className="ion"><rect x={x - 6} y={y - 6} width={12} height={12} /><text x={x} y={y}>{sign > 0 ? '+' : '−'}</text></g>;
    });
  };

  // 電子のエネルギー[eV]。電位が高いほど低い。
  const [bandTop, bandBottom] = [top + h + 46, size.h - 34];
  const center = s.vt * Math.log(j.acceptors / s.ni);
  const range = GAP + s.barrier;
  const py = (e: number) => bandTop + ((GAP / 2 - e) / range) * (bandBottom - bandTop);
  const edge = (offset: number) => pathOf(Array.from({ length: 201 }, (_, k) => {
    const x = ((k / 200) - 0.5) * span;
    return { x: left + (k / 200) * width, y: py(offset - potentialAt(j, s, x)) };
  }));
  const right = left + width;
  return (
    <>
      <rect className="region-p" x={left} y={top} width={width / 2} height={h} />
      <rect className="region-n" x={cx} y={top} width={width / 2} height={h} />
      {!conceal && <rect className="depletion" x={cx - p} y={top} width={p + n} height={h} />}
      {dots(left, cx - p, 1)}
      {dots(cx + n, right, -1)}
      {ions(cx - p, cx, -1)}
      {ions(cx, cx + n, 1)}
      <line className="boundary" x1={cx} x2={cx} y1={top} y2={top + h} />
      <text className="label" x={left} y={top - 8}>p型(正孔が多い)</text>
      <text className="label" x={right} y={top - 8} textAnchor="end">n型(電子が多い)</text>
      {!conceal && (
        <>
          <g className="dimension">
            <path d={`M${cx - p} ${top + h + 4} V${top + h + 16} M${cx + n} ${top + h + 4} V${top + h + 16} M${cx - p} ${top + h + 10} H${cx + n}`} />
            <text x={cx + n + 8} y={top + h + 15}>空乏層 {formatSI(s.width, 'm', 3)}</text>
          </g>
          <path className="band" d={edge(GAP / 2)} />
          <path className="band" d={edge(-GAP / 2)} />
          <path className="fermi" d={`M${left} ${py(-center)} H${cx - p}`} />
          <path className="fermi" d={`M${cx + n} ${py(-center + j.bias)} H${right}`} />
          <text className="label" x={left} y={py(GAP / 2) - 7}>伝導帯の下端</text>
          <text className="label" x={left} y={py(-GAP / 2) + 17}>価電子帯の上端</text>
          <text className="label" x={right} y={py(-center + j.bias) + 17} textAnchor="end">フェルミ準位</text>
          <Arrow x={right + 14} y={py(GAP / 2 - s.barrier)} dx={0} dy={py(GAP / 2) - py(GAP / 2 - s.barrier)} className="force" />
          <text className="label" x={right + 62} y={py(GAP / 2) - 7} textAnchor="end">障壁 {formatSI(s.barrier, 'eV', 3)}</text>
          <Ruler scale={scale} size={size} />
        </>
      )}
    </>
  );
}

const LAYERS: Array<[keyof Layers, { charges: string; wires: string | null }]> = [
  ['lines', { charges: '電気力線', wires: '磁力線' }],
  ['contours', { charges: '等電位線', wires: null }],
  ['arrows', { charges: '向きの矢印', wires: '向きの矢印' }],
  ['forces', { charges: '働く力', wires: '働く力' }],
  ['surface', { charges: '球面', wires: '円周' }],
];

/** 場の実験の図。concealなら、予測の答えになるものを描かない。 */
export function FieldCanvas({ scene, time, conceal }: { scene: FieldScene; time: number; conceal: boolean }) {
  const [ref, size] = useSize();
  const [layers, setLayers] = useState<Layers>({ arrows: false, lines: true, contours: true, forces: true, surface: false });
  const kind = scene.kind;
  const t = Math.min(time, sceneDuration(scene) ?? 0);
  return (
    <>
      {(kind === 'charges' || kind === 'wires') && (
        <div className="layer-bar" role="group" aria-label="図に表示するもの">
          {LAYERS.map(([id, names]) => names[kind] && (
            <label key={id} className="check"><input type="checkbox" checked={layers[id]} onChange={(e) => setLayers({ ...layers, [id]: e.target.checked })} />{names[kind]}</label>
          ))}
        </div>
      )}
      <div className="canvas-wrap field-canvas" ref={ref}>
        <svg width={size.w} height={size.h} role="group" aria-label={`${scene.name}の図`}>
          {(kind === 'charges' || kind === 'wires') && <StaticField scene={scene} size={size} layers={layers} conceal={conceal} />}
          {kind === 'particle' && <ParticleView scene={scene} size={size} t={t} conceal={conceal} />}
          {kind === 'magnet' && <MagnetView scene={scene} size={size} t={t} conceal={conceal} />}
          {kind === 'generator' && <GeneratorView scene={scene} size={size} t={t} conceal={conceal} />}
          {kind === 'junction' && <JunctionView scene={scene} size={size} conceal={conceal} />}
          {kind === 'wave' && <WaveView scene={scene} size={size} t={t} conceal={conceal} />}
        </svg>
      </div>
    </>
  );
}
