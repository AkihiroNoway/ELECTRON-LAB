import { COMPONENT_LIBRARY, defaultParams } from './library';
import type { CircuitComponent, CircuitDocument, ComponentKind, ParamValue, Rotation, TerminalRef } from './types';

export const newId = (prefix: string): string =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** 既存のラベルと重ならない番号を付ける。 */
export function nextLabel(kind: ComponentKind, components: CircuitComponent[]): string {
  const { prefix } = COMPONENT_LIBRARY[kind];
  const used = new Set(components.map((c) => c.label));
  let n = 1;
  while (used.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}

export function createComponent(
  kind: ComponentKind,
  position: { x: number; y: number; rotation?: Rotation },
  overrides: Partial<Omit<CircuitComponent, 'kind' | 'params'>> & { params?: Record<string, ParamValue> } = {},
): CircuitComponent {
  const { params, ...rest } = overrides;
  return {
    id: rest.id ?? newId(kind),
    kind,
    label: rest.label ?? COMPONENT_LIBRARY[kind].prefix,
    x: position.x,
    y: position.y,
    rotation: position.rotation ?? COMPONENT_LIBRARY[kind].defaultRotation,
    enabled: true,
    ...rest,
    params: { ...defaultParams(kind), ...params },
  };
}

/** "R1.a" 形式の文字列を端子参照へ変換する。教材データとテストを簡潔に書くために使う。 */
export function ref(text: string): TerminalRef {
  const [component, terminal] = text.split('.');
  if (!component || !terminal) throw new Error(`端子参照が不正です: ${text}`);
  return { component, terminal };
}

export function createDocument(
  id: string,
  name: string,
  components: CircuitComponent[] = [],
  wires: Array<[string, string]> = [],
): CircuitDocument {
  return {
    schemaVersion: 1,
    id,
    name,
    components,
    wires: wires.map(([from, to], i) => ({ id: `w${i + 1}`, from: ref(from), to: ref(to) })),
  };
}
