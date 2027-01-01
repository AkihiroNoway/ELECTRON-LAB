import { create } from 'zustand';
import { newId } from '../../engine/circuit/build';
import { defaultScene, FIELD_KINDS, MAX_BODIES, STAGE, withParams, type FieldKind, type FieldScene } from '../../engine/electromagnetism/scene';
import type { Body, Vec } from '../../engine/electromagnetism/static';

export const emptyScene = (kind: FieldKind): FieldScene => ({
  schemaVersion: 1, id: newId('scene'), name: FIELD_KINDS[kind].title, kind, params: defaultScene(kind), bodies: [], locked: [],
});

interface FieldState {
  scene: FieldScene;
  past: FieldScene[];
  future: FieldScene[];
  /** 読み込んだ回数。時刻を最初に戻す合図に使う。 */
  loadCount: number;
  selected: string | null;
  load: (scene: FieldScene) => void;
  /** 同じkeyの変更が続く間は、1回の操作として元に戻せるようにする。 */
  change: (f: (s: FieldScene) => FieldScene, key?: string) => void;
  set: (values: Record<string, number>) => void;
  move: (id: string, p: Vec) => void;
  add: () => void;
  remove: (id: string) => void;
  select: (id: string | null) => void;
  undo: () => void;
  redo: () => void;
}

const SNAP = 0.01;
const snap = (v: number, min: number, max: number) => Number(Math.min(max, Math.max(min, Math.round(v / SNAP) * SNAP)).toFixed(3));
let last: { key: string; at: number } | null = null;

/** 条件を変えられるか。問題の設定で固定した項目は変更しない。 */
export const isLocked = (scene: FieldScene, key: string): boolean => scene.locked.includes(key.split('.')[0]!);

/** 空いている番号のうち、最も小さいものを付ける。 */
function nextBody(scene: FieldScene): Body {
  const spec = FIELD_KINDS[scene.kind].body!;
  const n = Array.from({ length: MAX_BODIES }, (_, k) => k + 1).find((k) => !scene.bodies.some((b) => b.label === `${spec.prefix}${k}`))!;
  const spots = [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.15], [0, -0.15], [0.2, 0.15], [-0.2, 0.15], [0.3, -0.2], [-0.3, -0.2]] as const;
  const [x, y] = spots.find(([a, b]) => !scene.bodies.some((o) => Math.hypot(o.x - a, o.y - b) < 0.02)) ?? [0.4, 0.2];
  return { id: newId('b'), label: `${spec.prefix}${n}`, x, y, value: spec.default };
}

export const useField = create<FieldState>((set, get) => ({
  scene: emptyScene('charges'),
  past: [],
  future: [],
  loadCount: 0,
  selected: null,
  load: (scene) => {
    last = null;
    set((s) => ({ scene, past: [], future: [], selected: null, loadCount: s.loadCount + 1 }));
  },
  change: (f, key) => {
    const { scene, past } = get();
    const next = f(scene);
    if (next === scene) return;
    const now = Date.now();
    const joined = key !== undefined && last?.key === key && now - last.at < 800;
    last = key === undefined ? null : { key, at: now };
    set({ scene: next, past: joined ? past : [...past.slice(-99), scene], future: [] });
  },
  set: (values) => {
    const allowed = Object.fromEntries(Object.entries(values).filter(([key]) => !isLocked(get().scene, key)));
    const keys = Object.keys(allowed);
    if (keys.length > 0) get().change((s) => withParams(s, allowed), keys.join());
  },
  move: (id, p) => {
    const [x, y] = [snap(p.x, STAGE.x0, STAGE.x1), snap(p.y, STAGE.y0, STAGE.y1)];
    get().set(id === 'probe' ? { probeX: x, probeY: y } : { [`${id}.x`]: x, [`${id}.y`]: y });
  },
  add: () => {
    const { scene } = get();
    if (!FIELD_KINDS[scene.kind].body || isLocked(scene, 'bodies') || scene.bodies.length >= MAX_BODIES) return;
    const body = nextBody(scene);
    get().change((s) => ({ ...s, bodies: [...s.bodies, body] }));
    set({ selected: body.id });
  },
  remove: (id) => {
    const { scene } = get();
    if (isLocked(scene, 'bodies') || isLocked(scene, id)) return;
    get().change((s) => ({ ...s, bodies: s.bodies.filter((b) => b.id !== id) }));
    set({ selected: null });
  },
  select: (selected) => set({ selected }),
  undo: () => {
    const { past, scene, future } = get();
    const previous = past.at(-1);
    last = null;
    if (previous) set({ scene: previous, past: past.slice(0, -1), future: [scene, ...future] });
  },
  redo: () => {
    const { past, scene, future } = get();
    last = null;
    if (future[0]) set({ scene: future[0], past: [...past, scene], future: future.slice(1) });
  },
}));
