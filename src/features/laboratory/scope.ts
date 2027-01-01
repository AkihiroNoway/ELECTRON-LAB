import { numParam, paramUnit } from '../../engine/circuit/library';
import { isBlind, METER_KINDS, terminalKey, type CircuitDocument } from '../../engine/circuit/types';
import type { TransientResult, TransientSample } from '../../engine/transient/simulateTransient';
import { quantitiesOf } from './device';
import type { Unit } from '../../engine/units/si';

/** 波形として表示できる量。 */
export interface Channel {
  key: string;
  label: string;
  unit: Unit;
  read: (sample: TransientSample) => number | null;
}

export function scopeChannels(doc: CircuitDocument, run: TransientResult): Channel[] {
  const blind = isBlind(doc);
  return doc.components.flatMap((c): Channel[] => {
    if (!c.enabled || (blind && !METER_KINDS.includes(c.kind))) return [];
    const element = (key: 'v' | 'i' | 'p', name: string, unit: Unit, sign = 1): Channel => ({
      key: `${key}:${c.id}`,
      label: `${c.label} ${name}`,
      unit,
      read: (s) => {
        const value = s.elements[c.id]?.[key];
        return value === null || value === undefined ? null : sign * value;
      },
    });
    const energy = (param: 'capacitance' | 'inductance', key: 'v' | 'i'): Channel => ({
      key: `w:${c.id}`,
      label: `${c.label} 蓄えたエネルギー`,
      unit: 'J',
      read: (s) => {
        const value = s.elements[c.id]?.[key];
        return value === null || value === undefined ? null : 0.5 * numParam(c, param) * value * value;
      },
    });
    const control = (key: 'v' | 'i', name: string, unit: Unit): Channel => ({
      key: `c${key}:${c.id}`,
      label: `${c.label} ${name}`,
      unit,
      read: (s) => s.elements[c.id]?.control?.[key] ?? null,
    });
    const names = quantitiesOf(c);
    switch (c.kind) {
      case 'npn':
      case 'pnp':
      case 'nmos':
      case 'pmos':
        return [element('v', names!.v, 'V'), element('i', names!.i, 'A'), control('v', names!.cv!, 'V'), ...(names!.ci ? [control('i', names!.ci, 'A')] : []), element('p', '電力', 'W')];
      case 'opamp': return [element('v', '出力電圧', 'V'), element('i', '出力電流', 'A', -1), control('v', '入力の差', 'V')];
      case 'voltmeter': return [element('v', '電圧', 'V')];
      case 'ammeter': return [element('i', '電流', 'A')];
      case 'port': {
        const node = run.terminalNode[terminalKey(c.id, 't')];
        return [{ key: `n:${c.id}`, label: `${String(c.params.name)} 電位`, unit: 'V', read: (s) => (node === undefined ? null : (s.nodeVoltages[node] ?? null)) }];
      }
      case 'capacitor': return [element('v', '電圧', 'V'), element('i', '電流', 'A'), energy('capacitance', 'v')];
      case 'inductor': return [element('v', '電圧', 'V'), element('i', '電流', 'A'), energy('inductance', 'i')];
      case 'resistor':
      case 'diode':
      case 'zener':
      case 'led': return [element('v', '電圧', 'V'), element('i', '電流', 'A'), element('p', '電力', 'W')];
      case 'acsource':
      case 'vsource':
      case 'isource': return [element('v', '端子電圧', 'V'), element('i', '供給電流', 'A', -1), element('p', '供給電力', 'W', -1)];
      default: return [];
    }
  }).filter((ch) => run.samples.some((s) => ch.read(s) !== null));
}

/** 最初に表示する波形。測定器、オペアンプ、トランジスタの出力を優先し、なければコンデンサの電圧とコイルの電流を選ぶ。 */
export function defaultChannels(channels: Channel[], doc: CircuitDocument, limit: number): string[] {
  const kindOf = new Map(doc.components.map((c) => [c.id, c.kind]));
  const rank = (ch: Channel) => {
    const [quantity, id] = [ch.key.slice(0, ch.key.indexOf(':')), ch.key.slice(ch.key.indexOf(':') + 1)];
    const kind = kindOf.get(id);
    if (kind === 'voltmeter') return 0;
    if (kind === 'ammeter') return 1;
    if (kind === 'opamp' && quantity === 'v') return 1.5;
    if ((kind === 'npn' || kind === 'pnp' || kind === 'nmos' || kind === 'pmos') && quantity === 'v') return 1.7;
    if ((kind === 'capacitor' && quantity === 'v') || (kind === 'inductor' && quantity === 'i')) return 2;
    return 9;
  };
  const ranked = channels.map((ch) => ({ ch, r: rank(ch) })).filter((x) => x.r < 9).sort((a, b) => a.r - b.r);
  const meters = ranked.filter((x) => x.r < 2);
  return (meters.length > 0 ? meters : ranked).slice(0, limit).map((x) => x.ch.key);
}

/** 時刻tまでのエネルギーの出入り。値を伏せた回路では使わない。 */
export function energyBalance(doc: CircuitDocument, run: TransientResult, t: number): { supplied: number; stored: number; lost: number } {
  const kindOf = new Map(doc.components.map((c) => [c.id, c]));
  const samples = run.samples.filter((s) => s.t <= t);
  const total = { supplied: 0, stored: 0, lost: 0 };
  const [start, end] = [samples[0], samples[samples.length - 1]];
  if (!start || !end) return total;
  for (const id of Object.keys(end.elements)) {
    const c = kindOf.get(id);
    if (!c) continue;
    let absorbed = 0;
    for (let k = 1; k < samples.length; k++) {
      absorbed += (((samples[k - 1]!.elements[id]?.p ?? 0) + (samples[k]!.elements[id]?.p ?? 0)) / 2) * (samples[k]!.t - samples[k - 1]!.t);
    }
    if (c.kind === 'vsource' || c.kind === 'isource' || c.kind === 'acsource' || c.kind === 'opamp') {
      total.supplied -= absorbed;
      continue;
    }
    const [param, key] = c.kind === 'capacitor' ? (['capacitance', 'v'] as const) : (['inductance', 'i'] as const);
    if (c.kind === 'capacitor' || c.kind === 'inductor') {
      const energy = (s: TransientSample) => 0.5 * numParam(c, param) * (s.elements[id]![key] ?? 0) ** 2;
      const gain = energy(end) - energy(start);
      total.stored += gain;
      // 巻線抵抗で失う分。コンデンサでは0になる。
      if (c.kind === 'inductor' && numParam(c, 'windingResistance') > 0) total.lost += absorbed - gain;
    } else total.lost += absorbed;
  }
  return total;
}

/** 2つの回路で異なる、主な部品定数の説明。残した波形の条件を示すために使う。 */
export function describeDifference(before: CircuitDocument, after: CircuitDocument, format: (value: number, unit: Unit) => string): string {
  const now = new Map(after.components.map((c) => [c.id, c]));
  return before.components.flatMap((c) =>
    Object.entries(c.params).flatMap(([key, value]) => {
      const unit = paramUnit(c.kind, key);
      return unit !== null && typeof value === 'number' && now.get(c.id)?.params[key] !== value ? [`${c.label} = ${format(value, unit)}`] : [];
    }),
  ).slice(0, 2).join('、');
}
