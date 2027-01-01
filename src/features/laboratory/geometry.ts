import { COMPONENT_LIBRARY } from '../../engine/circuit/library';
import { terminalKey, type CircuitComponent, type CircuitDocument } from '../../engine/circuit/types';

export const GRID = 20;

export interface Point {
  x: number;
  y: number;
}

export const snap = (value: number): number => Math.round(value / GRID) * GRID;

/** 時計回りに回転する(SVGの座標系ではy軸が下向き)。 */
export function rotate({ x, y }: Point, rotation: number): Point {
  switch (rotation) {
    case 90:
      return { x: -y || 0, y: x };
    case 180:
      return { x: -x || 0, y: -y || 0 };
    case 270:
      return { x: y, y: -x || 0 };
    default:
      return { x, y };
  }
}

export function terminalPosition(c: CircuitComponent, terminalId: string): Point {
  const t = COMPONENT_LIBRARY[c.kind].terminals.find((s) => s.id === terminalId);
  if (!t) return { x: c.x, y: c.y };
  const p = rotate({ x: t.dx, y: t.dy }, c.rotation);
  return { x: c.x + p.x, y: c.y + p.y };
}

export interface RoutedWire {
  id: string;
  net: string;
  points: Point[];
}

const pointKey = (x: number, y: number) => `${x},${y}`;
const edgeKey = (x1: number, y1: number, x2: number, y2: number) =>
  x1 < x2 || y1 < y2 ? `${x1},${y1},${x2},${y2}` : `${x2},${y2},${x1},${y1}`;

/** この数を超える配線では、応答速度を優先して単純なL字配線にする。 */
const SMART_ROUTING_LIMIT = 80;

const COST = { bend: 3, body: 60, nearBody: 4, foreignTerminal: 80, foreignEdge: 40, foreignPoint: 5, sameEdge: 0.4 };

/**
 * 配線の描画経路を決める。結果は表示だけに使い、電気的接続には影響しない。
 * 異なる節点の配線が重ならないようにし、同じ節点の配線は合流させる。
 */
export function routeWires(doc: CircuitDocument, netOf: (key: string) => string): RoutedWire[] {
  const byId = new Map(doc.components.map((c) => [c.id, c]));
  const terminals = new Map<string, string>();
  const penalty = new Map<string, number>();
  const raise = (x: number, y: number, cost: number) => {
    const key = pointKey(x, y);
    penalty.set(key, Math.max(penalty.get(key) ?? 0, cost));
  };

  for (const c of doc.components) {
    const specs = COMPONENT_LIBRARY[c.kind].terminals;
    for (const t of specs) {
      const p = terminalPosition(c, t.id);
      terminals.set(pointKey(p.x, p.y), netOf(terminalKey(c.id, t.id)));
    }
    if (specs.length === 3) {
      for (const dx of [-GRID, 0, GRID]) for (const dy of [-GRID, 0, GRID]) raise(c.x + dx, c.y + dy, COST.body);
    }
    if (specs.length === 2) {
      for (const dx of [-GRID, 0, GRID]) {
        const p = rotate({ x: dx, y: 0 }, c.rotation);
        raise(c.x + p.x, c.y + p.y, COST.body);
        for (const dy of [-GRID, GRID]) {
          const q = rotate({ x: dx, y: dy }, c.rotation);
          raise(c.x + q.x, c.y + q.y, COST.nearBody);
        }
      }
    }
  }

  const xs = doc.components.map((c) => c.x);
  const ys = doc.components.map((c) => c.y);
  const bounds = {
    minX: snap(Math.min(...xs)) - 5 * GRID,
    maxX: snap(Math.max(...xs)) + 5 * GRID,
    minY: snap(Math.min(...ys)) - 5 * GRID,
    maxY: snap(Math.max(...ys)) + 5 * GRID,
  };

  const usedEdges = new Map<string, string>();
  const usedPoints = new Map<string, string>();
  const smart = doc.wires.length <= SMART_ROUTING_LIMIT;
  const length = (w: CircuitDocument['wires'][number]) => {
    const a = byId.get(w.from.component);
    const b = byId.get(w.to.component);
    if (!a || !b) return 0;
    const p = terminalPosition(a, w.from.terminal);
    const q = terminalPosition(b, w.to.terminal);
    return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
  };

  // 短い配線から決めると、長い配線が遠回りして重なりを避けやすい。
  const ordered = [...doc.wires].sort((a, b) => length(a) - length(b));
  const routed = new Map<string, RoutedWire>();
  for (const w of ordered) {
    const a = byId.get(w.from.component);
    const b = byId.get(w.to.component);
    if (!a || !b) continue;
    const start = terminalPosition(a, w.from.terminal);
    const goal = terminalPosition(b, w.to.terminal);
    const net = netOf(terminalKey(w.from.component, w.from.terminal));
    const points = smart
      ? findRoute(start, goal, net, { terminals, penalty, usedEdges, usedPoints, bounds })
      : elbow(start, goal);
    routed.set(w.id, { id: w.id, net, points });
    for (const [p, q] of unitEdges(points)) {
      usedEdges.set(edgeKey(p.x, p.y, q.x, q.y), net);
      usedPoints.set(pointKey(p.x, p.y), net);
      usedPoints.set(pointKey(q.x, q.y), net);
    }
  }
  return doc.wires.flatMap((w) => routed.get(w.id) ?? []);
}

const elbow = (a: Point, b: Point): Point[] =>
  a.x === b.x || a.y === b.y ? [a, b] : [a, { x: b.x, y: a.y }, b];

interface RouteContext {
  terminals: Map<string, string>;
  penalty: Map<string, number>;
  usedEdges: Map<string, string>;
  usedPoints: Map<string, string>;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

const DIRECTIONS = [
  { x: GRID, y: 0 },
  { x: 0, y: GRID },
  { x: -GRID, y: 0 },
  { x: 0, y: -GRID },
] as const;

interface SearchState {
  x: number;
  y: number;
  dir: number;
  cost: number;
  estimate: number;
  previous: SearchState | null;
}

/** 格子上のA*探索。曲がり、部品との重なり、他の節点の配線との重なりを避ける。 */
function findRoute(start: Point, goal: Point, net: string, ctx: RouteContext): Point[] {
  if (start.x === goal.x && start.y === goal.y) return [start, goal];
  const heap = new MinHeap();
  const best = new Map<string, number>();
  const estimate = (x: number, y: number) => (COST.sameEdge * (Math.abs(x - goal.x) + Math.abs(y - goal.y))) / GRID;
  heap.push({ ...start, dir: -1, cost: 0, estimate: estimate(start.x, start.y), previous: null });

  for (let current = heap.pop(); current; current = heap.pop()) {
    if (current.x === goal.x && current.y === goal.y) return simplify(trace(current));
    const key = `${current.x},${current.y},${current.dir}`;
    if ((best.get(key) ?? Number.POSITIVE_INFINITY) < current.cost) continue;

    for (let dir = 0; dir < 4; dir++) {
      if (current.dir >= 0 && (dir + 2) % 4 === current.dir) continue;
      const x = current.x + DIRECTIONS[dir]!.x;
      const y = current.y + DIRECTIONS[dir]!.y;
      if (x < ctx.bounds.minX || x > ctx.bounds.maxX || y < ctx.bounds.minY || y > ctx.bounds.maxY) continue;

      const edgeNet = ctx.usedEdges.get(edgeKey(current.x, current.y, x, y));
      let cost = current.cost + (edgeNet === net ? COST.sameEdge : 1);
      if (edgeNet !== undefined && edgeNet !== net) cost += COST.foreignEdge;
      if (current.dir >= 0 && current.dir !== dir) cost += COST.bend;
      const isGoal = x === goal.x && y === goal.y;
      if (!isGoal) {
        const cell = pointKey(x, y);
        const terminalNet = ctx.terminals.get(cell);
        if (terminalNet !== undefined && terminalNet !== net) cost += COST.foreignTerminal;
        const pointNet = ctx.usedPoints.get(cell);
        if (pointNet !== undefined && pointNet !== net) cost += COST.foreignPoint;
        cost += ctx.penalty.get(cell) ?? 0;
      }

      const nextKey = `${x},${y},${dir}`;
      if (cost < (best.get(nextKey) ?? Number.POSITIVE_INFINITY)) {
        best.set(nextKey, cost);
        heap.push({ x, y, dir, cost, estimate: cost + estimate(x, y), previous: current });
      }
    }
  }
  return elbow(start, goal);
}

function trace(state: SearchState): Point[] {
  const points: Point[] = [];
  for (let s: SearchState | null = state; s; s = s.previous) points.push({ x: s.x, y: s.y });
  return points.reverse();
}

function simplify(points: Point[]): Point[] {
  return points.filter((p, i) => {
    const a = points[i - 1];
    const b = points[i + 1];
    return !a || !b || !((a.x === p.x && p.x === b.x) || (a.y === p.y && p.y === b.y));
  });
}

/** 折れ線を、格子1目盛りごとの辺に分ける。 */
export function unitEdges(points: Point[]): Array<[Point, Point]> {
  const edges: Array<[Point, Point]> = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const steps = Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) / GRID;
    const dx = Math.sign(b.x - a.x) * GRID;
    const dy = Math.sign(b.y - a.y) * GRID;
    for (let k = 0; k < steps; k++) {
      edges.push([{ x: a.x + dx * k, y: a.y + dy * k }, { x: a.x + dx * (k + 1), y: a.y + dy * (k + 1) }]);
    }
  }
  return edges;
}

class MinHeap {
  private readonly items: SearchState[] = [];

  push(item: SearchState): void {
    this.items.push(item);
    let i = this.items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.items[parent]!.estimate <= this.items[i]!.estimate) break;
      [this.items[parent], this.items[i]] = [this.items[i]!, this.items[parent]!];
      i = parent;
    }
  }

  pop(): SearchState | undefined {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length > 0 && last) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let smallest = i;
        if (left < this.items.length && this.items[left]!.estimate < this.items[smallest]!.estimate) smallest = left;
        if (right < this.items.length && this.items[right]!.estimate < this.items[smallest]!.estimate) smallest = right;
        if (smallest === i) break;
        [this.items[smallest], this.items[i]] = [this.items[i]!, this.items[smallest]!];
        i = smallest;
      }
    }
    return top;
  }
}

/** 同じ節点の配線と部品の足が、合わせて3方向以上から集まる点。接続を示す黒丸を描く。 */
export function junctionDots(wires: RoutedWire[], doc: CircuitDocument, netOf: (key: string) => string): Point[] {
  const directions = new Map<string, { point: Point; sides: Set<string> }>();
  for (const w of wires) {
    for (const [a, b] of unitEdges(w.points)) {
      for (const [p, q] of [[a, b], [b, a]] as const) {
        const key = `${w.net}|${pointKey(p.x, p.y)}`;
        if (!directions.has(key)) directions.set(key, { point: p, sides: new Set() });
        directions.get(key)!.sides.add(pointKey(q.x - p.x, q.y - p.y));
      }
    }
  }
  for (const c of doc.components) {
    if (c.kind === 'junction') continue;
    for (const t of COMPONENT_LIBRARY[c.kind].terminals) {
      const p = terminalPosition(c, t.id);
      directions.get(`${netOf(terminalKey(c.id, t.id))}|${pointKey(p.x, p.y)}`)?.sides.add(`${c.id}.${t.id}`);
    }
  }
  return [...directions.values()].filter((d) => d.sides.size >= 3).map((d) => d.point);
}

export interface FlowSegment {
  from: Point;
  to: Point;
  /** fromからtoの向きを正とする電流。 */
  current: number;
}

/** 重なった配線の電流を合算し、同じ電流の直線区間にまとめる。 */
export function flowSegments(wires: RoutedWire[], currents: Record<string, number>): FlowSegment[] {
  const total = new Map<string, FlowSegment>();
  for (const w of wires) {
    const current = currents[w.id];
    if (current === undefined) continue;
    for (const [a, b] of unitEdges(w.points)) {
      const forward = a.x < b.x || a.y < b.y;
      const key = edgeKey(a.x, a.y, b.x, b.y);
      const edge = total.get(key) ?? { from: forward ? a : b, to: forward ? b : a, current: 0 };
      edge.current += forward ? current : -current;
      total.set(key, edge);
    }
  }

  const horizontal = (e: FlowSegment) => e.from.y === e.to.y;
  const sorted = [...total.values()].sort((a, b) =>
    horizontal(a) !== horizontal(b)
      ? Number(horizontal(a)) - Number(horizontal(b))
      : horizontal(a)
        ? a.from.y - b.from.y || a.from.x - b.from.x
        : a.from.x - b.from.x || a.from.y - b.from.y,
  );
  const merged: FlowSegment[] = [];
  for (const e of sorted) {
    const last = merged[merged.length - 1];
    if (
      last &&
      horizontal(last) === horizontal(e) &&
      last.to.x === e.from.x &&
      last.to.y === e.from.y &&
      Math.abs(last.current - e.current) <= 1e-9 * Math.max(Math.abs(e.current), 1e-12)
    ) {
      last.to = e.to;
    } else {
      merged.push({ ...e });
    }
  }
  return merged;
}
