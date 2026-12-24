import { create } from 'zustand';
import { createDocument, newId, nextLabel } from '../../engine/circuit/build';
import { COMPONENT_LIBRARY, defaultParams } from '../../engine/circuit/library';
import type {
  CircuitComponent,
  CircuitDocument,
  ComponentKind,
  ParamValue,
  Rotation,
  TerminalRef,
} from '../../engine/circuit/types';
import { snap, type Point } from './geometry';

export interface PartDefault {
  kind: ComponentKind;
  params: Record<string, number>;
  locked: boolean;
}

/** 課題で使える部品の制限。nullは制限なし。 */
export interface Restriction {
  allowedKinds: ComponentKind[] | null;
  partDefaults: PartDefault[];
}

const UNRESTRICTED: Restriction = { allowedKinds: null, partDefaults: [] };
const HISTORY_LIMIT = 100;

interface LabState {
  doc: CircuitDocument;
  past: CircuitDocument[];
  future: CircuitDocument[];
  /** 同じキーの連続した変更は、1回の「元に戻す」にまとめる。 */
  coalesceKey: string | null;
  selection: string[];
  selectedWire: string | null;
  placing: ComponentKind | null;
  wiring: TerminalRef | null;
  clipboard: CircuitComponent[];
  restriction: Restriction;
  running: boolean;
  /** 値が変わると、画面を回路全体に合わせ直す。 */
  loadCount: number;

  load: (doc: CircuitDocument, restriction?: Restriction) => void;
  setRestriction: (restriction: Restriction) => void;
  change: (update: (doc: CircuitDocument) => CircuitDocument, coalesceKey?: string) => void;
  endCoalescing: () => void;
  undo: () => void;
  redo: () => void;
  select: (ids: string[]) => void;
  selectWire: (id: string | null) => void;
  setPlacing: (kind: ComponentKind | null) => void;
  setWiring: (terminal: TerminalRef | null) => void;
  setRunning: (running: boolean) => void;

  addComponent: (kind: ComponentKind, at: Point) => string | null;
  setParam: (id: string, key: string, value: ParamValue, coalesce?: boolean) => void;
  setEnabled: (id: string, enabled: boolean) => void;
  moveSelection: (dx: number, dy: number, coalesceKey?: string) => void;
  rotateSelection: () => void;
  deleteSelection: () => void;
  copy: () => void;
  paste: () => void;
  connect: (from: TerminalRef, to: TerminalRef) => void;
  /** 配線の途中に接続点を作り、2本に分ける。 */
  splitWire: (wireId: string, at: Point) => TerminalRef | null;
  clear: () => void;
  rename: (name: string) => void;
}

export const emptyDocument = (name = '新しい回路'): CircuitDocument => createDocument(newId('circuit'), name);

const sameTerminal = (a: TerminalRef, b: TerminalRef) => a.component === b.component && a.terminal === b.terminal;

export const isAllowed = (restriction: Restriction, kind: ComponentKind): boolean =>
  restriction.allowedKinds === null || restriction.allowedKinds.includes(kind);

export const useLab = create<LabState>((set, get) => ({
  doc: emptyDocument(),
  past: [],
  future: [],
  coalesceKey: null,
  selection: [],
  selectedWire: null,
  placing: null,
  wiring: null,
  clipboard: [],
  restriction: UNRESTRICTED,
  running: true,
  loadCount: 0,

  load: (doc, restriction = UNRESTRICTED) =>
    set((s) => ({
      doc: structuredClone(doc),
      past: [],
      future: [],
      coalesceKey: null,
      selection: [],
      selectedWire: null,
      placing: null,
      wiring: null,
      restriction,
      loadCount: s.loadCount + 1,
    })),
  setRestriction: (restriction) => set({ restriction }),

  change: (update, coalesceKey) =>
    set((s) => {
      const doc = update(s.doc);
      if (doc === s.doc) return s;
      const merge = coalesceKey !== undefined && coalesceKey === s.coalesceKey;
      return {
        doc,
        past: merge ? s.past : [...s.past, s.doc].slice(-HISTORY_LIMIT),
        future: [],
        coalesceKey: coalesceKey ?? null,
      };
    }),
  endCoalescing: () => set({ coalesceKey: null }),

  undo: () =>
    set((s) => {
      const previous = s.past[s.past.length - 1];
      if (!previous) return s;
      return { doc: previous, past: s.past.slice(0, -1), future: [s.doc, ...s.future], coalesceKey: null, wiring: null, ...keepSelection(s, previous) };
    }),
  redo: () =>
    set((s) => {
      const next = s.future[0];
      if (!next) return s;
      return { doc: next, past: [...s.past, s.doc], future: s.future.slice(1), coalesceKey: null, wiring: null, ...keepSelection(s, next) };
    }),

  select: (selection) => set({ selection, selectedWire: null }),
  selectWire: (selectedWire) => set({ selectedWire, selection: [] }),
  setPlacing: (placing) => set({ placing, wiring: null }),
  setWiring: (wiring) => set({ wiring, placing: null }),
  setRunning: (running) => set({ running }),

  addComponent: (kind, at) => {
    const { restriction, doc, change } = get();
    if (!isAllowed(restriction, kind)) return null;
    const preset = restriction.partDefaults.find((p) => p.kind === kind);
    const component: CircuitComponent = {
      id: newId(kind),
      kind,
      label: nextLabel(kind, doc.components),
      x: snap(at.x),
      y: snap(at.y),
      rotation: COMPONENT_LIBRARY[kind].defaultRotation,
      params: { ...defaultParams(kind), ...preset?.params },
      enabled: true,
      ...(preset?.locked ? { lockedParams: Object.keys(preset.params) } : {}),
    };
    change((d) => ({ ...d, components: [...d.components, component] }));
    set({ selection: [component.id], selectedWire: null, placing: null });
    return component.id;
  },

  setParam: (id, key, value, coalesce = false) =>
    get().change(
      (d) => ({
        ...d,
        components: d.components.map((c) =>
          c.id === id && !c.lockedParams?.includes(key) && c.params[key] !== value
            ? { ...c, params: { ...c.params, [key]: value } }
            : c,
        ),
      }),
      coalesce ? `param:${id}:${key}` : undefined,
    ),

  setEnabled: (id, enabled) =>
    get().change((d) => ({
      ...d,
      components: d.components.map((c) => (c.id === id && !c.fixed ? { ...c, enabled } : c)),
    })),

  moveSelection: (dx, dy, coalesceKey) => {
    if (dx === 0 && dy === 0) return;
    const { selection, change } = get();
    change(
      (d) => ({
        ...d,
        components: d.components.map((c) => (selection.includes(c.id) ? { ...c, x: c.x + dx, y: c.y + dy } : c)),
      }),
      coalesceKey,
    );
  },

  rotateSelection: () => {
    const { selection, change } = get();
    if (selection.length === 0) return;
    change((d) => ({
      ...d,
      components: d.components.map((c) =>
        selection.includes(c.id) ? { ...c, rotation: ((c.rotation + 90) % 360) as Rotation } : c,
      ),
    }));
  },

  deleteSelection: () => {
    const { selection, selectedWire, change } = get();
    if (selectedWire) {
      change((d) => ({ ...d, wires: d.wires.filter((w) => w.id !== selectedWire) }));
      set({ selectedWire: null });
      return;
    }
    if (selection.length === 0) return;
    change((d) => {
      const removed = new Set(d.components.filter((c) => selection.includes(c.id) && !c.fixed).map((c) => c.id));
      if (removed.size === 0) return d;
      return {
        ...d,
        components: d.components.filter((c) => !removed.has(c.id)),
        wires: d.wires.filter((w) => !removed.has(w.from.component) && !removed.has(w.to.component)),
      };
    });
    set((s) => ({ ...keepSelection(s, s.doc), wiring: null }));
  },

  copy: () => {
    const { doc, selection } = get();
    set({ clipboard: doc.components.filter((c) => selection.includes(c.id)) });
  },

  paste: () => {
    const { clipboard, restriction, change } = get();
    const usable = clipboard.filter((c) => isAllowed(restriction, c.kind));
    if (usable.length === 0) return;
    const ids: string[] = [];
    change((d) => {
      const components = [...d.components];
      for (const source of usable) {
        const { fixed: _fixed, ...rest } = source;
        const preset = restriction.partDefaults.find((p) => p.kind === source.kind && p.locked);
        const id = newId(source.kind);
        ids.push(id);
        components.push({
          ...rest,
          id,
          label: nextLabel(source.kind, components),
          x: source.x + 40,
          y: source.y + 40,
          params: { ...source.params, ...preset?.params },
        });
      }
      return { ...d, components };
    });
    set((s) => ({ selection: ids, selectedWire: null, clipboard: s.clipboard.map((c) => ({ ...c, x: c.x + 40, y: c.y + 40 })) }));
  },

  connect: (from, to) => {
    set({ wiring: null });
    if (sameTerminal(from, to)) return;
    get().change((d) => {
      const exists = d.wires.some(
        (w) => (sameTerminal(w.from, from) && sameTerminal(w.to, to)) || (sameTerminal(w.from, to) && sameTerminal(w.to, from)),
      );
      return exists ? d : { ...d, wires: [...d.wires, { id: newId('w'), from, to }] };
    });
  },

  splitWire: (wireId, at) => {
    const { doc, change } = get();
    const wire = doc.wires.find((w) => w.id === wireId);
    if (!wire) return null;
    const junction: CircuitComponent = {
      id: newId('junction'),
      kind: 'junction',
      label: nextLabel('junction', doc.components),
      x: snap(at.x),
      y: snap(at.y),
      rotation: 0,
      params: {},
      enabled: true,
    };
    const terminal = { component: junction.id, terminal: 't' };
    change((d) => ({
      ...d,
      components: [...d.components, junction],
      wires: [
        ...d.wires.filter((w) => w.id !== wireId),
        { id: newId('w'), from: wire.from, to: terminal },
        { id: newId('w'), from: terminal, to: wire.to },
      ],
    }));
    set({ selectedWire: null });
    return terminal;
  },

  clear: () => {
    get().change((d) => ({ ...d, components: d.components.filter((c) => c.fixed), wires: [] }));
    set({ selection: [], selectedWire: null, wiring: null, placing: null });
  },
  rename: (name) => get().change((d) => ({ ...d, name }), 'rename'),
}));

function keepSelection(s: LabState, doc: CircuitDocument): Pick<LabState, 'selection' | 'selectedWire'> {
  const ids = new Set(doc.components.map((c) => c.id));
  return {
    selection: s.selection.filter((id) => ids.has(id)),
    selectedWire: doc.wires.some((w) => w.id === s.selectedWire) ? s.selectedWire : null,
  };
}
