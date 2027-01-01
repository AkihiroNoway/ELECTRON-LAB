import type { Quantity } from '../content/schema';
import { COMPONENT_LIBRARY, type NumberParamSpec } from '../engine/circuit/library';
import { METER_KINDS, type CircuitDocument } from '../engine/circuit/types';
import { simulateDc } from '../engine/dc/simulate';
import type { Unit } from '../engine/units/si';
import { applyOverrides, measureQuantity, type Override } from './evaluate';

/** 掃引できる部品定数。 */
export interface SweepTarget {
  key: string;
  component: string;
  param: string;
  label: string;
  unit: Unit;
  spec: NumberParamSpec;
}

/** 掃引の結果として読み取れる量。 */
export interface SweepOutput {
  key: string;
  label: string;
  unit: Unit;
  quantity: Quantity;
}

/** 課題で固定された定数は、条件を変えないように除く。 */
export function sweepTargets(doc: CircuitDocument): SweepTarget[] {
  return doc.components.flatMap((c) =>
    !c.enabled || c.hidden || c.kind === 'switch'
      ? []
      : COMPONENT_LIBRARY[c.kind].params.flatMap((spec) =>
          spec.type === 'number' && !spec.key.startsWith('initial') && !c.lockedParams?.includes(spec.key)
            // 理想測定器の内部抵抗は計算に使われないため、変えても結果が変わらない。
            && !(METER_KINDS.includes(c.kind) && c.params.ideal === true)
            ? [{ key: `${c.id}.${spec.key}`, component: c.id, param: spec.key, label: `${c.label} ${spec.label}`, unit: spec.unit, spec }]
            : [],
        ),
  );
}

export function sweepOutputs(doc: CircuitDocument): SweepOutput[] {
  return doc.components.flatMap((c): SweepOutput[] => {
    if (!c.enabled) return [];
    const make = (kind: 'elementVoltage' | 'elementCurrent' | 'elementPower' | 'sourceCurrent' | 'sourcePower', name: string, unit: Unit): SweepOutput => ({
      key: `${kind}:${c.id}`, label: `${c.label} ${name}`, unit, quantity: { kind, component: c.id },
    });
    switch (c.kind) {
      case 'port':
        return [{ key: `portVoltage:${c.id}`, label: `${String(c.params.name)} 電位`, unit: 'V', quantity: { kind: 'portVoltage', port: String(c.params.name) } }];
      case 'ammeter':
        return [make('elementCurrent', '電流', 'A')];
      case 'voltmeter':
        return [make('elementVoltage', '電圧', 'V')];
      case 'vsource':
      case 'isource':
        return [make('elementVoltage', '端子電圧', 'V'), make('sourceCurrent', '供給電流', 'A'), make('sourcePower', '供給電力', 'W')];
      case 'resistor':
      case 'led':
      case 'capacitor':
      case 'inductor':
        return [make('elementVoltage', '電圧', 'V'), make('elementCurrent', '電流', 'A'), make('elementPower', '電力', 'W')];
      default:
        return [];
    }
  });
}

export type SweepScale = 'linear' | 'log';

/** 両端を含むcount個の値。対数の場合は比が一定になる。 */
export function sweepValues(from: number, to: number, count: number, scale: SweepScale): number[] {
  return Array.from({ length: count }, (_, k) => {
    if (k === 0) return from;
    if (k === count - 1) return to;
    const t = k / (count - 1);
    return scale === 'log' ? from * (to / from) ** t : from + (to - from) * t;
  });
}

export interface SweepResult {
  points: Array<{ x: number; y: number }>;
  /** 解析できない、または値が決まらないために除いた点の数。 */
  skipped: number;
}

/** 部品定数を1つずつ置き換えて解析する。元の回路は変更しない。 */
export function runSweep(doc: CircuitDocument, target: SweepTarget, values: number[], quantity: Quantity, fixed: Override[] = []): SweepResult {
  const points: SweepResult['points'] = [];
  let skipped = 0;
  for (const x of values) {
    const varied = applyOverrides(doc, [...fixed, { component: target.component, param: target.param, value: x }]);
    const sim = simulateDc(varied);
    const y = sim.status === 'ok' ? measureQuantity(varied, sim, quantity) : null;
    if (y === null || !Number.isFinite(y)) skipped++;
    else points.push({ x, y });
  }
  return { points, skipped };
}
