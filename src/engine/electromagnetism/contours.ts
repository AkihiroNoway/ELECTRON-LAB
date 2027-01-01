import { electricField, type Body, type Vec } from './static';

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** 値がlevelになる線を、格子の各マスで直線とみなして求める(マーチングスクエア法)。 */
export function contourLines(f: (p: Vec) => number | null, box: Box, levels: readonly number[], nx: number): Array<{ level: number; lines: Vec[][] }> {
  const h = (box.x1 - box.x0) / nx;
  const ny = Math.round((box.y1 - box.y0) / h);
  // 物体の真上に格子点が重なって値が決まらない場合は、その周りのマスを描かない。
  const grid = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => f({ x: box.x0 + i * h, y: box.y0 + j * h })));
  return levels.map((level) => {
    const segments: Array<[Vec, Vec]> = [];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const corner = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const;
        const v = corner.map(([a, b]) => grid[b]![a]!);
        if (v.some((x) => x === null)) continue;
        const cuts: Vec[] = [];
        for (let k = 0; k < 4; k++) {
          const [a, b] = [v[k]!, v[(k + 1) % 4]!];
          if (a < level === b < level) continue;
          const w = (level - a) / (b - a);
          const [p, q] = [corner[k]!, corner[(k + 1) % 4]!];
          cuts.push({ x: box.x0 + (p[0] + (q[0] - p[0]) * w) * h, y: box.y0 + (p[1] + (q[1] - p[1]) * w) * h });
        }
        for (let k = 0; k + 1 < cuts.length; k += 2) segments.push([cuts[k]!, cuts[k + 1]!]);
      }
    }
    return { level, lines: joinSegments(segments, h * 1e-4) };
  });
}

/** 端がそろった線分をつなぎ、1本の折れ線にする。破線を正しく描くために使う。 */
function joinSegments(segments: ReadonlyArray<[Vec, Vec]>, resolution: number): Vec[][] {
  const key = (p: Vec) => `${Math.round(p.x / resolution)}/${Math.round(p.y / resolution)}`;
  const ends = new Map<string, number[]>();
  segments.forEach((s, i) => s.forEach((p) => ends.set(key(p), [...(ends.get(key(p)) ?? []), i])));
  const used = new Set<number>();
  const extend = (line: Vec[]) => {
    for (;;) {
      const at = key(line.at(-1)!);
      const i = ends.get(at)!.find((k) => !used.has(k));
      if (i === undefined) return line;
      used.add(i);
      const [a, b] = segments[i]!;
      line.push(key(a) === at ? b : a);
    }
  };
  return segments.flatMap((s, i) => {
    if (used.has(i)) return [];
    used.add(i);
    return [extend(extend([...s]).reverse())];
  });
}

/** 電荷の表面とみなす半径。電気力線はここから出て、ここで終わる。 */
const CORE = 0.012;

/** 電気力線。正電荷から出て負電荷へ向かう。1本ずつ4次のルンゲ・クッタ法でたどる。 */
export function fieldLines(charges: readonly Body[], box: Box, linesOfLargest = 16): Vec[][] {
  const active = charges.filter((c) => c.value !== 0);
  const largest = Math.max(0, ...active.map((c) => Math.abs(c.value)));
  if (largest === 0) return [];
  const step = 0.004;
  const margin = 0.5 * (box.x1 - box.x0);
  const outside = (p: Vec) => p.x < box.x0 - margin || p.x > box.x1 + margin || p.y < box.y0 - margin || p.y > box.y1 + margin;
  // 全体の電気量が負なら、負電荷から逆向きにたどる。線の始点を多い側に置くと、抜けがない。
  const sign = active.reduce((s, c) => s + c.value, 0) < 0 ? -1 : 1;
  const unit = (p: Vec): Vec | null => {
    const e = electricField(active, p);
    const size = e && Math.hypot(e.x, e.y);
    return e && size ? { x: (sign * e.x) / size, y: (sign * e.y) / size } : null;
  };
  const shift = (p: Vec, d: Vec, h: number) => ({ x: p.x + d.x * h, y: p.y + d.y * h });
  return active.filter((c) => Math.sign(c.value) === sign).flatMap((source) => {
    const count = Math.max(4, Math.round((linesOfLargest * Math.abs(source.value)) / largest));
    return Array.from({ length: count }, (_, k) => {
      const a = (2 * Math.PI * (k + 0.5)) / count;
      let p: Vec = { x: source.x + CORE * Math.cos(a), y: source.y + CORE * Math.sin(a) };
      const line = [p];
      for (let n = 0; n < 900; n++) {
        const k1 = unit(p);
        const k2 = k1 && unit(shift(p, k1, step / 2));
        const k3 = k2 && unit(shift(p, k2, step / 2));
        const k4 = k3 && unit(shift(p, k3, step));
        if (!k1 || !k2 || !k3 || !k4) break;
        p = { x: p.x + (step * (k1.x + 2 * k2.x + 2 * k3.x + k4.x)) / 6, y: p.y + (step * (k1.y + 2 * k2.y + 2 * k3.y + k4.y)) / 6 };
        line.push(p);
        if (outside(p) || active.some((c) => c !== source && Math.hypot(p.x - c.x, p.y - c.y) < CORE)) break;
      }
      return sign > 0 ? line : line.reverse();
    });
  });
}
