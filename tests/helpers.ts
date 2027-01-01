import { createComponent, createDocument } from '../src/engine/circuit/build';
import type { CircuitComponent, CircuitDocument, ParamValue } from '../src/engine/circuit/types';

const at = { x: 0, y: 0 };
type Params = Record<string, ParamValue>;

export const R = (id: string, resistance: number) =>
  createComponent('resistor', at, { id, label: id, params: { resistance } });
export const V = (id: string, voltage: number, internalResistance = 0) =>
  createComponent('vsource', at, { id, label: id, params: { voltage, internalResistance } });
export const AC = (id: string, amplitude: number, frequency: number, phase = 0, internalResistance = 0) =>
  createComponent('acsource', at, { id, label: id, params: { amplitude, frequency, phase, internalResistance } });
export const I = (id: string, current: number) =>
  createComponent('isource', at, { id, label: id, params: { current } });
export const G = (id = 'G') => createComponent('ground', at, { id, label: id });
export const SW = (id: string, closed: boolean) =>
  createComponent('switch', at, { id, label: id, params: { closed } });
export const AM = (id: string, params: Params = {}) => createComponent('ammeter', at, { id, label: id, params });
export const VM = (id: string, params: Params = {}) => createComponent('voltmeter', at, { id, label: id, params });
export const OM = (id: string) => createComponent('ohmmeter', at, { id, label: id });
export const C = (id: string, capacitance: number, initialVoltage = 0) =>
  createComponent('capacitor', at, { id, label: id, params: { capacitance, initialVoltage } });
export const L = (id: string, inductance: number, params: Params = {}) =>
  createComponent('inductor', at, { id, label: id, params: { inductance, ...params } });
/** 時刻switchTimeに1回切り替わるスイッチ。 */
export const timedSwitch = (id: string, closed: boolean, switchTime: number) =>
  createComponent('switch', at, { id, label: id, params: { closed, scheduled: true, switchTime } });
export const P = (id: string, name: string) => createComponent('port', at, { id, label: id, params: { name } });

export const circuit = (components: CircuitComponent[], wires: Array<[string, string]>): CircuitDocument =>
  createDocument('test', 'test', components, wires);

/** 分圧回路。V1 - R1 - (OUT) - R2 - GND */
export const divider = (vs: number, r1: number, r2: number): CircuitDocument =>
  circuit(
    [V('V1', vs), R('R1', r1), R('R2', r2), G(), P('OUT', 'OUT')],
    [
      ['V1.p', 'R1.a'],
      ['R1.b', 'R2.a'],
      ['R2.b', 'V1.n'],
      ['V1.n', 'G.g'],
      ['OUT.t', 'R2.a'],
    ],
  );

/** 再現性のある擬似乱数(線形合同法)。 */
export function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}
