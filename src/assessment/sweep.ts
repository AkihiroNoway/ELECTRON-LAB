import type { Quantity } from '../content/schema';
import { COMPONENT_LIBRARY, isParamUsed, type NumberParamSpec } from '../engine/circuit/library';
import { hasAcSource, METER_KINDS, type CircuitDocument } from '../engine/circuit/types';
import { simulateSteady } from '../engine/ac/simulateAc';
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
  /** 大きさと並べて描く、位相。 */
  phase?: Quantity;
}

/** 課題で固定された定数は、条件を変えないように除く。 */
export function sweepTargets(doc: CircuitDocument): SweepTarget[] {
  return doc.components.flatMap((c) =>
    !c.enabled || c.hidden || c.kind === 'switch'
      ? []
      : COMPONENT_LIBRARY[c.kind].params.flatMap((spec) =>
          spec.type === 'number' && !spec.key.startsWith('initial') && isParamUsed(c, spec.key) && !c.lockedParams?.includes(spec.key)
            // 理想測定器の内部抵抗は計算に使われないため、変えても結果が変わらない。
            && !(METER_KINDS.includes(c.kind) && c.params.ideal === true)
            ? [{ key: `${c.id}.${spec.key}`, component: c.id, param: spec.key, label: `${c.label} ${spec.label}`, unit: spec.unit, spec }]
            : [],
        ),
  );
}

export function sweepOutputs(doc: CircuitDocument): SweepOutput[] {
  const ac = hasAcSource(doc);
  return doc.components.flatMap((c): SweepOutput[] => {
    if (!c.enabled) return [];
    const make = (kind: 'elementVoltage' | 'elementCurrent' | 'elementPower' | 'sourceCurrent' | 'sourcePower', name: string, unit: Unit): SweepOutput => ({
      key: `${kind}:${c.id}`, label: `${c.label} ${name}${ac && unit !== 'W' ? '(実効値)' : ''}`, unit, quantity: { kind, component: c.id },
      ...(ac && unit !== 'W' ? { phase: { kind: unit === 'V' ? 'voltagePhase' : 'currentPhase', component: c.id } } : {}),
    });
    const acPower = (role: string): SweepOutput[] => [
      { key: `reactivePower:${c.id}`, label: `${c.label} ${role}無効電力`, unit: 'var', quantity: { kind: 'reactivePower', component: c.id } },
      { key: `apparentPower:${c.id}`, label: `${c.label} 皮相電力`, unit: 'VA', quantity: { kind: 'apparentPower', component: c.id } },
      { key: `powerFactor:${c.id}`, label: `${c.label} 力率`, unit: '', quantity: { kind: 'powerFactor', component: c.id } },
    ];
    switch (c.kind) {
      case 'port': {
        const port = String(c.params.name);
        const potential: SweepOutput = { key: `portVoltage:${c.id}`, label: `${port} 電位${ac ? '(実効値)' : ''}`, unit: 'V', quantity: { kind: 'portVoltage', port } };
        if (!ac) return [potential];
        const phase: Quantity = { kind: 'portPhase', port };
        return [{ key: `portGain:${c.id}`, label: `${port} 利得`, unit: 'dB', quantity: { kind: 'portGain', port }, phase }, { ...potential, phase }];
      }
      case 'ammeter':
        return [make('elementCurrent', '電流', 'A')];
      case 'voltmeter':
        return [make('elementVoltage', '電圧', 'V')];
      case 'acsource':
        return [make('sourceCurrent', '供給電流', 'A'), make('sourcePower', '供給する有効電力', 'W'), ...acPower('供給する')];
      case 'vsource':
      case 'isource':
        return [make('elementVoltage', '端子電圧', 'V'), make('sourceCurrent', '供給電流', 'A'), make('sourcePower', '供給電力', 'W')];
      case 'resistor':
      case 'led':
      case 'diode':
      case 'zener':
      case 'capacitor':
      case 'inductor':
        return [make('elementVoltage', '電圧', 'V'), make('elementCurrent', '電流', 'A'), make('elementPower', '電力', 'W')];
      case 'npn':
      case 'pnp':
        return [make('elementVoltage', 'VCE', 'V'), make('elementCurrent', 'IC', 'A'), make('elementPower', '電力', 'W')];
      case 'nmos':
      case 'pmos':
        return [make('elementVoltage', 'VDS', 'V'), make('elementCurrent', 'ID', 'A'), make('elementPower', '電力', 'W')];
      case 'opamp':
        return [make('elementVoltage', '出力電圧', 'V'), make('sourceCurrent', '出力電流', 'A')];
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
    const sim = simulateSteady(varied);
    const y = sim.status === 'ok' ? measureQuantity(varied, sim, quantity) : null;
    if (y === null || !Number.isFinite(y)) skipped++;
    else points.push({ x, y });
  }
  return { points, skipped };
}
