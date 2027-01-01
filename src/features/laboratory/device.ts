import { elementDevice } from '../../engine/circuit/netlist';
import type { CircuitComponent, ElementState } from '../../engine/circuit/types';
import { regionOf } from '../../engine/nonlinear/devices';

/** 素子ごとの、電圧と電流の呼び名。cvとciは、制御側の電圧と電流。 */
interface Names {
  v: string;
  i: string;
  cv?: string;
  ci?: string;
}

const BJT: Names = { v: 'VCE', i: 'IC', cv: 'VBE', ci: 'IB' };
const MOS: Names = { v: 'VDS', i: 'ID', cv: 'VGS' };

export function quantitiesOf(c: CircuitComponent): Names | null {
  switch (c.kind) {
    case 'led': case 'diode': case 'zener': return { v: '電圧', i: '電流' };
    case 'npn': case 'pnp': return BJT;
    case 'nmos': case 'pmos': return MOS;
    case 'opamp': return { v: '出力電圧', i: '出力電流', cv: '入力の差' };
    default: return null;
  }
}

/** 瞬時値か直流の値から、動作している領域の名前を求める。実効値には使えない。 */
export function regionText(c: CircuitComponent, state: ElementState): string | null {
  if (state.v === null) return null;
  if (c.kind === 'opamp') {
    if (c.params.ideal === true) return null;
    return state.v >= (c.params.highLimit as number) ? '上限で飽和' : state.v <= (c.params.lowLimit as number) ? '下限で飽和' : '線形に動作';
  }
  const device = elementDevice(c);
  return device ? regionOf(device, state.v, state.control?.v ?? 0) : null;
}
