import { useEffect, useMemo, useRef, useState } from 'react';
import { useSettings } from '../../app/settings';
import { COMPONENT_LIBRARY } from '../../engine/circuit/library';
import {
  isBlind,
  METER_KINDS,
  terminalKey,
  type CircuitComponent,
  type CircuitDocument,
  type ComponentKind,
  type SimulationResult,
  type TerminalRef,
} from '../../engine/circuit/types';
import { computeWireCurrents, terminalCurrents } from '../../engine/circuit/wireCurrents';
import type { TransientResult } from '../../engine/transient/simulateTransient';
import { formatSI } from '../../engine/units/si';
import { regionText } from './device';
import { flowSegments, junctionDots, rotate, routeWires, snap, terminalPosition, type FlowSegment, type Point } from './geometry';
import { useLab } from './store';
import { ComponentSymbol } from './Symbol';

interface View {
  x: number;
  y: number;
  scale: number;
}

const MIN_SCALE = 0.3;
const MAX_SCALE = 3;
/** これ未満の電流は、数値誤差と区別できないため流れとして描かない。 */
const VISIBLE_CURRENT = 1e-12;

function boundsOf(doc: CircuitDocument) {
  const xs = doc.components.map((c) => c.x);
  const ys = doc.components.map((c) => c.y);
  if (xs.length === 0) return { x: 0, y: 0, width: 800, height: 500 };
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { x: minX - 90, y: minY - 80, width: maxX - minX + 220, height: maxY - minY + 160 };
}

/** 時間変化の再生中に流れの速さが毎回変わると点が飛んで見えるため、段階に分ける。 */
const FLOW_LEVELS = 8;

interface CanvasProps {
  sim: SimulationResult | null;
  /** 流れの表示に使う状態。省略するとsimを使う。 */
  flow?: SimulationResult | null;
  /** simの電圧と電流が実効値か。 */
  effective?: boolean;
  /** 時間変化の計算結果。流れの速さの基準を、計算した時間全体の最大電流にするために使う。 */
  run?: TransientResult | null;
  /** スイッチの状態を、表示している時刻に合わせた回路。 */
  shownDoc?: CircuitDocument;
}

export function Canvas({ sim, flow = sim, effective = false, run = null, shownDoc }: CanvasProps) {
  const doc = useLab((s) => s.doc);
  const selection = useLab((s) => s.selection);
  const selectedWire = useLab((s) => s.selectedWire);
  const placing = useLab((s) => s.placing);
  const wiring = useLab((s) => s.wiring);
  const loadCount = useLab((s) => s.loadCount);
  const lab = useLab.getState;
  const settings = useSettings();
  const blind = isBlind(doc);

  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const [pointer, setPointer] = useState<Point | null>(null);
  const drag = useRef<
    | { mode: 'pan'; clientX: number; clientY: number; view: View }
    | { mode: 'move'; origin: Point; applied: Point; key: string }
    | { mode: 'wire'; from: TerminalRef; origin: Point }
    | null
  >(null);

  const fit = () => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const b = boundsOf(lab().doc);
    const scale = Math.min(1.4, Math.max(MIN_SCALE, Math.min(box.width / b.width, box.height / b.height)));
    setView({
      scale,
      x: b.x + b.width / 2 - box.width / 2 / scale,
      y: b.y + b.height / 2 - box.height / 2 / scale,
    });
  };
  // 回路を読み込んだときだけ全体表示に合わせ、編集中は視点を動かさない。
  useEffect(fit, [loadCount]); // eslint-disable-line react-hooks/exhaustive-deps

  const toWorld = (clientX: number, clientY: number): Point => {
    const box = svgRef.current!.getBoundingClientRect();
    return { x: view.x + (clientX - box.left) / view.scale, y: view.y + (clientY - box.top) / view.scale };
  };

  const zoom = (factor: number, clientX?: number, clientY?: number) => {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const cx = (clientX ?? box.left + box.width / 2) - box.left;
    const cy = (clientY ?? box.top + box.height / 2) - box.top;
    setView((v) => {
      const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
      return { scale, x: v.x + cx / v.scale - cx / scale, y: v.y + cy / v.scale - cy / scale };
    });
  };

  // ReactのonWheelは受動リスナーのため、ページのスクロールを止めるには直接登録する。
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoom(event.deltaY < 0 ? 1.12 : 1 / 1.12, event.clientX, event.clientY);
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  const terminalNode = sim?.terminalNode;
  const netOf = useMemo(() => {
    // 解析が失敗した回路でも配線を描けるよう、接続情報だけを使う。
    return (key: string) => String(terminalNode?.[key] ?? key);
  }, [terminalNode]);
  const routes = useMemo(() => routeWires(doc, netOf), [doc, netOf]);
  const dots = useMemo(() => junctionDots(routes, doc, netOf), [routes, doc, netOf]);
  const flows = useMemo<FlowSegment[]>(() => {
    if (!flow || flow.status !== 'ok' || blind || settings.flow === 'none') return [];
    const segments = flowSegments(routes, computeWireCurrents(doc, flow));
    for (const c of doc.components) {
      const terminals = COMPONENT_LIBRARY[c.kind].terminals;
      const state = flow.elements[c.id];
      if (terminals.length === 2 && state?.i) {
        segments.push({ from: terminalPosition(c, terminals[0]!.id), to: terminalPosition(c, terminals[1]!.id), current: state.i });
      }
      // トランジスタでは、端子から記号の中心までの導線に流れを描く。
      if (terminals.length === 3 && c.kind !== 'opamp') {
        terminalCurrents(c.kind, state).forEach((current, k) => {
          const { dx, dy, id } = terminals[k]!;
          const inner = rotate(k === 1 ? { x: -10, y: 0 } : { x: dx, y: dy / 2 }, c.rotation);
          segments.push({ from: terminalPosition(c, id), to: { x: c.x + inner.x, y: c.y + inner.y }, current });
        });
      }
    }
    return segments.filter((s) => Math.abs(s.current) > VISIBLE_CURRENT);
  }, [doc, flow, routes, settings.flow, blind]);
  const peak = useMemo(
    () => (run?.samples ?? []).reduce((max, s) => Object.values(s.elements).reduce((m, e) => Math.max(m, Math.abs(e.i ?? 0), Math.abs(e.control?.i ?? 0)), max), 0),
    [run],
  );
  const strongest = flows.reduce((max, s) => Math.max(max, Math.abs(s.current)), run ? peak : 0);

  const wired = useMemo(
    () => new Set(doc.wires.flatMap((w) => [terminalKey(w.from.component, w.from.terminal), terminalKey(w.to.component, w.to.terminal)])),
    [doc.wires],
  );
  const problemIds = useMemo(
    () => new Set((sim?.diagnostics ?? []).filter((d) => d.severity === 'error').flatMap((d) => d.componentIds)),
    [sim],
  );

  const terminalAt = (p: Point): TerminalRef | null => {
    let best: { ref: TerminalRef; d: number } | null = null;
    for (const c of doc.components) {
      for (const t of COMPONENT_LIBRARY[c.kind].terminals) {
        const q = terminalPosition(c, t.id);
        const d = Math.hypot(q.x - p.x, q.y - p.y);
        if (d <= 11 && (!best || d < best.d)) best = { ref: { component: c.id, terminal: t.id }, d };
      }
    }
    return best?.ref ?? null;
  };

  const capture = (event: React.PointerEvent) => svgRef.current?.setPointerCapture(event.pointerId);

  const onBackgroundDown = (event: React.PointerEvent) => {
    if (event.button !== 0 && event.button !== 1) return;
    const p = toWorld(event.clientX, event.clientY);
    if (placing) {
      lab().addComponent(placing, p);
      return;
    }
    if (wiring) {
      // 何もない場所をクリックすると、接続点を置いて配線を続ける。
      const id = lab().addComponent('junction', p);
      if (id) {
        const next = { component: id, terminal: 't' };
        lab().connect(wiring, next);
        lab().setWiring(next);
      }
      return;
    }
    lab().select([]);
    drag.current = { mode: 'pan', clientX: event.clientX, clientY: event.clientY, view };
    capture(event);
  };

  const onTerminalDown = (event: React.PointerEvent, terminal: TerminalRef) => {
    if (event.button !== 0 || placing) return;
    event.stopPropagation();
    if (wiring) {
      lab().connect(wiring, terminal);
      return;
    }
    lab().setWiring(terminal);
    const p = toWorld(event.clientX, event.clientY);
    setPointer(p);
    drag.current = { mode: 'wire', from: terminal, origin: p };
    capture(event);
  };

  const onComponentDown = (event: React.PointerEvent, id: string) => {
    if (event.button !== 0 || placing || wiring) return;
    event.stopPropagation();
    const { selection: current, select } = lab();
    if (event.shiftKey) {
      select(current.includes(id) ? current.filter((s) => s !== id) : [...current, id]);
      return;
    }
    if (!current.includes(id)) select([id]);
    drag.current = {
      mode: 'move',
      origin: toWorld(event.clientX, event.clientY),
      applied: { x: 0, y: 0 },
      key: `move:${event.timeStamp}`,
    };
    capture(event);
  };

  const onWireDown = (event: React.PointerEvent, wireId: string) => {
    if (event.button !== 0 || placing) return;
    event.stopPropagation();
    if (wiring) {
      const at = nearestOnRoute(wireId, toWorld(event.clientX, event.clientY));
      const junction = at && lab().splitWire(wireId, at);
      if (junction) lab().connect(wiring, junction);
      return;
    }
    lab().selectWire(wireId);
  };

  const nearestOnRoute = (wireId: string, p: Point): Point | null => {
    const route = routes.find((r) => r.id === wireId);
    if (!route) return null;
    let best: { point: Point; d: number } | null = null;
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1]!;
      const b = route.points[i]!;
      const q = {
        x: snap(Math.min(Math.max(p.x, Math.min(a.x, b.x)), Math.max(a.x, b.x))),
        y: snap(Math.min(Math.max(p.y, Math.min(a.y, b.y)), Math.max(a.y, b.y))),
      };
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (!best || d < best.d) best = { point: q, d };
    }
    return best?.point ?? null;
  };

  const onMove = (event: React.PointerEvent) => {
    const p = toWorld(event.clientX, event.clientY);
    if (wiring || placing) setPointer(p);
    const d = drag.current;
    if (d?.mode === 'pan') {
      setView({
        ...d.view,
        x: d.view.x - (event.clientX - d.clientX) / d.view.scale,
        y: d.view.y - (event.clientY - d.clientY) / d.view.scale,
      });
    } else if (d?.mode === 'move') {
      const total = { x: snap(p.x - d.origin.x), y: snap(p.y - d.origin.y) };
      lab().moveSelection(total.x - d.applied.x, total.y - d.applied.y, d.key);
      d.applied = total;
    }
  };

  const onUp = (event: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (d?.mode === 'move') lab().endCoalescing();
    if (d?.mode === 'wire') {
      const p = toWorld(event.clientX, event.clientY);
      const target = terminalAt(p);
      const moved = Math.hypot(p.x - d.origin.x, p.y - d.origin.y) > 14;
      // ほとんど動かしていなければ、続けてもう一方の端子をクリックする操作とみなす。
      if (!moved) return;
      if (target) lab().connect(d.from, target);
      else lab().setWiring(null);
    }
  };

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    const kind = event.dataTransfer.getData('application/x-electron-lab') as ComponentKind;
    if (kind in COMPONENT_LIBRARY) lab().addComponent(kind, toWorld(event.clientX, event.clientY));
  };

  const wiringStart = wiring
    ? (() => {
        const c = doc.components.find((x) => x.id === wiring.component);
        return c ? terminalPosition(c, wiring.terminal) : null;
      })()
    : null;

  return (
    <div className="canvas-wrap">
      <svg
        ref={svgRef}
        className={`canvas${placing ? ' placing' : ''}${wiring ? ' wiring' : ''}`}
        role="application"
        aria-label="回路エディタ"
        data-testid="canvas"
        onPointerDown={onBackgroundDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => (drag.current = null)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={onDrop}
      >
        <defs>
          <pattern
            id="grid-dots"
            width={20 * view.scale}
            height={20 * view.scale}
            patternUnits="userSpaceOnUse"
            x={-view.x * view.scale - 10 * view.scale}
            y={-view.y * view.scale - 10 * view.scale}
          >
            <circle cx={10 * view.scale} cy={10 * view.scale} r={0.9} className="grid-dot" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid-dots)" />
        <g transform={`scale(${view.scale}) translate(${-view.x} ${-view.y})`}>
          {routes.map((r) => (
            <g key={r.id} className={`wire${selectedWire === r.id ? ' selected' : ''}`} onPointerDown={(e) => onWireDown(e, r.id)}>
              <polyline className="wire-hit" points={r.points.map((p) => `${p.x},${p.y}`).join(' ')} />
              <polyline className="wire-line" data-testid="wire" points={r.points.map((p) => `${p.x},${p.y}`).join(' ')} />
            </g>
          ))}
          {dots.map((p) => (
            <circle key={`${p.x},${p.y}`} cx={p.x} cy={p.y} r={4} className="junction" />
          ))}

          {flows.map((s, i) => (
            <FlowLine
              key={i}
              segment={s}
              strongest={strongest}
              stepped={run !== null}
              reverse={settings.flow === 'electron'}
              playing={settings.animationPlaying}
              speed={settings.animationSpeed}
            />
          ))}

          {(shownDoc ?? doc).components.map((c) => (
            <ComponentView
              key={c.id}
              component={c}
              sim={sim}
              blind={blind}
              effective={effective}
              switchNote={run ? scheduleNote(doc, c.id) : null}
              selected={selection.includes(c.id)}
              problem={problemIds.has(c.id)}
              onPointerDown={(e) => onComponentDown(e, c.id)}
            />
          ))}

          {settings.showPotential && !blind && sim?.status === 'ok' && <Potentials doc={doc} sim={sim} effective={effective} />}

          {doc.components.flatMap((c) =>
            COMPONENT_LIBRARY[c.kind].terminals.map((t) => {
              const p = terminalPosition(c, t.id);
              const key = terminalKey(c.id, t.id);
              const active = wiring?.component === c.id && wiring.terminal === t.id;
              return (
                <circle
                  key={key}
                  cx={p.x}
                  cy={p.y}
                  r={active ? 7 : wired.has(key) ? 2 : 5}
                  className={`terminal${wired.has(key) ? ' connected' : ' open'}${active ? ' active' : ''}`}
                  data-terminal={`${c.label}.${t.id}`}
                  onPointerDown={(e) => onTerminalDown(e, { component: c.id, terminal: t.id })}
                >
                  <title>{`${c.label} ${t.label}${wired.has(key) ? '' : '(未接続)'}`}</title>
                </circle>
              );
            }),
          )}

          {wiringStart && pointer && (
            <line className="wire-preview" x1={wiringStart.x} y1={wiringStart.y} x2={pointer.x} y2={pointer.y} />
          )}
          {placing && pointer && (
            <g className="ghost" transform={`translate(${snap(pointer.x)} ${snap(pointer.y)}) rotate(${COMPONENT_LIBRARY[placing].defaultRotation})`}>
              <ComponentSymbol component={{ kind: placing, rotation: COMPONENT_LIBRARY[placing].defaultRotation, params: {} }} />
            </g>
          )}
        </g>
      </svg>

      <div className="canvas-tools">
        <button type="button" onClick={() => zoom(1.25)} aria-label="拡大">+</button>
        <button type="button" onClick={() => zoom(0.8)} aria-label="縮小">-</button>
        <button type="button" onClick={fit}>全体表示</button>
      </div>
      {(placing || wiring) && (
        <div className="canvas-hint" role="status">
          {placing
            ? `${COMPONENT_LIBRARY[placing].nameJa}を置く場所をクリック(Escで中止)`
            : '接続先の端子または配線をクリック(何もない場所なら曲がり角を作成、Escで中止)'}
        </div>
      )}
    </div>
  );
}

function FlowLine({ segment, strongest, stepped, reverse, playing, speed }: { segment: FlowSegment; strongest: number; stepped: boolean; reverse: boolean; playing: boolean; speed: number }) {
  const forward = segment.current > 0 !== reverse;
  const [a, b] = forward ? [segment.from, segment.to] : [segment.to, segment.from];
  // 速さは電流の大きさの模式表示。桁の違いを見分けられるよう、回路内の最大電流に対する比の平方根を使う。
  const exact = Math.sqrt(Math.abs(segment.current) / strongest);
  const ratio = stepped ? Math.ceil(exact * FLOW_LEVELS) / FLOW_LEVELS : exact;
  return (
    <line
      className={`flow${reverse ? ' electron' : ''}`}
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      style={{
        animationDuration: `${Math.min(20, 0.7 / Math.max(ratio, 0.03) / speed).toFixed(3)}s`,
        animationPlayState: playing ? 'running' : 'paused',
      }}
    />
  );
}

function scheduleNote(doc: CircuitDocument, id: string): string | null {
  const c = doc.components.find((x) => x.id === id);
  if (c?.kind !== 'switch' || !c.params.scheduled) return null;
  return `${formatSI(c.params.switchTime as number, 's')}で${c.params.closed ? '開く' : '閉じる'}`;
}

/** 実効値であることを、値の後に示す。 */
const withRms = (text: string, effective: boolean): string => (effective && /\d/.test(text) ? `${text} rms` : text);

function mainValue(c: CircuitComponent, sim: SimulationResult | null, effective: boolean): string | null {
  const state = sim?.status === 'ok' ? sim.elements[c.id] : undefined;
  if (c.hidden) return '値は不明';
  switch (c.kind) {
    case 'resistor':
      return formatSI(c.params.resistance as number, 'Ω');
    case 'vsource': {
      const r = c.params.internalResistance as number;
      return `${formatSI(c.params.voltage as number, 'V')}${r > 0 ? `、内部${formatSI(r, 'Ω')}` : ''}`;
    }
    case 'acsource': {
      const r = c.params.internalResistance as number;
      return `${formatSI(c.params.amplitude as number, 'V')}、${formatSI(c.params.frequency as number, 'Hz')}${r > 0 ? `、内部${formatSI(r, 'Ω')}` : ''}`;
    }
    case 'isource':
      return formatSI(c.params.current as number, 'A');
    case 'led':
      return state ? ((state.i ?? 0) > VISIBLE_CURRENT ? '点灯' : '消灯') : `VF ${formatSI(c.params.forwardVoltage as number, 'V')}`;
    case 'diode':
      return c.params.exponential ? null : `VF ${formatSI(c.params.forwardVoltage as number, 'V')}`;
    case 'zener':
      return `VZ ${formatSI(c.params.zenerVoltage as number, 'V')}`;
    case 'opamp':
      return c.params.ideal ? '理想' : null;
    case 'switch':
      return c.params.closed ? '閉' : '開';
    case 'capacitor':
      return formatSI(c.params.capacitance as number, 'F');
    case 'inductor': {
      const r = c.params.windingResistance as number;
      return `${formatSI(c.params.inductance as number, 'H')}${r > 0 ? `、巻線${formatSI(r, 'Ω')}` : ''}`;
    }
    case 'ammeter':
      return state ? withRms(formatSI(state.i, 'A'), effective) : '--';
    case 'voltmeter':
      return state ? withRms(formatSI(state.v, 'V'), effective) : '--';
    case 'ohmmeter': {
      const r = sim?.status === 'ok' ? sim.ohmReadings[c.id] : undefined;
      if (!r) return '--';
      return r.status === 'value' ? formatSI(r.ohms, 'Ω') : r.status === 'open' ? '開放(∞)' : '測定不可';
    }
    case 'port':
      return String(c.params.name);
    default:
      return null;
  }
}

function ComponentView({ component: c, sim, blind, effective, switchNote, selected, problem, onPointerDown }: {
  component: CircuitComponent;
  sim: SimulationResult | null;
  blind: boolean;
  effective: boolean;
  /** 途中で切り替えるスイッチの、時刻と切替え後の状態。 */
  switchNote: string | null;
  selected: boolean;
  problem: boolean;
  onPointerDown: (event: React.PointerEvent) => void;
}) {
  const showVoltage = useSettings((s) => s.showVoltage);
  const showCurrent = useSettings((s) => s.showCurrent);
  const showPower = useSettings((s) => s.showPower);
  const isMeter = METER_KINDS.includes(c.kind);
  const count = COMPONENT_LIBRARY[c.kind].terminals.length;
  const twoTerminal = count === 2;
  const threeTerminal = count === 3;
  const vertical = c.rotation === 90 || c.rotation === 270;
  const state = sim?.status === 'ok' ? sim.elements[c.id] : undefined;

  const value = mainValue(c, sim, effective);
  const extra: string[] = [];
  if (switchNote) extra.push(switchNote);
  if (state && threeTerminal && !blind) {
    const region = effective ? null : regionText(c, state);
    if (region && c.kind !== 'opamp') extra.push(region);
    if (region?.includes('飽和') && c.kind === 'opamp') extra.push(region);
    if (c.kind !== 'opamp') {
      const mos = c.kind === 'nmos' || c.kind === 'pmos';
      if (showVoltage) extra.push(`${mos ? 'VDS' : 'VCE'} ${withRms(formatSI(state.v, 'V'), effective)}`);
      if (showCurrent) extra.push(`${mos ? 'ID' : 'IC'} ${withRms(formatSI(state.i, 'A'), effective)}`);
    }
  }
  if (state && twoTerminal && !isMeter && !blind) {
    const values: string[] = [];
    if (showVoltage) values.push(withRms(formatSI(state.v, 'V'), effective));
    if (showCurrent) values.push(withRms(formatSI(state.i, 'A'), effective));
    if (values.length > 0) extra.push(values.join('、'));
    if (showPower) {
      const p = state.p;
      extra.push(p !== null && p < 0 ? `供給 ${formatSI(-p, 'W')}` : `消費 ${formatSI(p, 'W')}`);
    }
  }

  // 3端子の部品は、端子のない側に名前を書く。
  const beside = vertical || (threeTerminal && c.kind !== 'opamp');
  const anchor = !beside ? 'middle' : threeTerminal && c.rotation === 180 ? 'end' : 'start';
  const labelX = !beside ? 0 : threeTerminal ? (c.rotation === 180 ? -34 : 34) : 24;
  // 縦向きでは、表示する行数に応じて全体を上へずらし、下の配線と重ならないようにする。
  const labelY = beside ? -4 - extra.length * 7 : threeTerminal ? -42 : -24;

  return (
    <g
      className={`component${selected ? ' selected' : ''}${problem ? ' problem' : ''}${c.enabled ? '' : ' disabled'}`}
      transform={`translate(${c.x} ${c.y})`}
      data-component={c.label}
      onPointerDown={onPointerDown}
    >
      <g transform={`rotate(${c.rotation})`}>
        {threeTerminal ? (
          <rect x={-30} y={-34} width={62} height={68} className="hit" />
        ) : twoTerminal ? (
          <rect x={-30} y={-20} width={60} height={40} className="hit" />
        ) : (
          <rect x={-14} y={c.kind === 'port' ? -30 : -8} width={28} height={34} className="hit" />
        )}
        {problem && threeTerminal && <rect x={-36} y={-40} width={74} height={80} className="problem-box" />}
        {problem && twoTerminal && <rect x={-34} y={-22} width={68} height={44} className="problem-box" />}
        <ComponentSymbol component={c} />
      </g>
      {c.kind === 'port' && <text className="port-label" y={-17} textAnchor="middle">{value}</text>}
      {c.kind === 'junction' && selected && <circle r={9} className="selection-ring" />}
      {(twoTerminal || threeTerminal) && (
        <text className="component-label" x={labelX} y={labelY} textAnchor={anchor}>
          <tspan className="name">{c.label}</tspan>
          {isMeter ? (
            vertical && <tspan className="reading" x={labelX} dy={16}>{value}</tspan>
          ) : (
            value && <tspan x={beside ? labelX : undefined} dy={beside ? 15 : 0} dx={beside ? undefined : 6}>{value}</tspan>
          )}
        </text>
      )}
      {isMeter && !vertical && <text className="component-label reading" y={36} textAnchor="middle">{value}</text>}
      {extra.map((line, i) => (
        <text key={line} className="extra" x={labelX} y={(beside ? labelY + (value ? 30 : 15) : threeTerminal ? 50 : 30) + i * 14} textAnchor={anchor}>{line}</text>
      ))}
      {!c.enabled && <path d="M-20 -20L20 20M20 -20L-20 20" className="disabled-mark" />}
    </g>
  );
}

/** 節点ごとに1か所だけ電位を表示する。 */
function Potentials({ doc, sim, effective }: { doc: CircuitDocument; sim: SimulationResult; effective: boolean }) {
  const chosen = new Map<number, Point & { toRight: boolean; margin: number }>();
  for (const c of doc.components) {
    if (c.kind === 'junction') continue;
    for (const t of COMPONENT_LIBRARY[c.kind].terminals) {
      const node = sim.terminalNode[terminalKey(c.id, t.id)];
      if (node === undefined || sim.nodeVoltages[node] == null) continue;
      const p = terminalPosition(c, t.id);
      const best = chosen.get(node);
      // 上、次に左にある端子を優先し、表示位置を安定させる。
      if (!best || p.y < best.y || (p.y === best.y && p.x < best.x)) {
        // 部品と重ならないよう、横向きの部品の右端では右側に表示する。
        chosen.set(node, { ...p, toRight: p.x > c.x, margin: c.kind === 'port' ? 20 : 4 });
      }
    }
  }
  // 理想電流計の両側は同電位なので、片側だけに表示する。
  for (const c of doc.components) {
    if (c.kind !== 'ammeter') continue;
    const [a, b] = COMPONENT_LIBRARY[c.kind].terminals.map((t) => sim.terminalNode[terminalKey(c.id, t.id)]);
    if (a === undefined || b === undefined || a === b || !chosen.has(a) || !chosen.has(b)) continue;
    if (formatSI(sim.nodeVoltages[a], 'V') === formatSI(sim.nodeVoltages[b], 'V')) chosen.delete(b);
  }
  return (
    <g className="potentials">
      {[...chosen].map(([node, p]) => {
        const text = withRms(formatSI(sim.nodeVoltages[node], 'V'), effective);
        const width = text.length * 7 + 10;
        return (
          <g key={node} transform={`translate(${p.toRight ? p.x + p.margin : p.x - width - p.margin} ${p.y - 22})`}>
            <rect width={width} height={16} />
            <text x={width / 2} y={12} textAnchor="middle">{text}</text>
          </g>
        );
      })}
    </g>
  );
}
