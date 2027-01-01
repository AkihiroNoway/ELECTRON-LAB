import { createComponent, createDocument } from '../engine/circuit/build';
import type { CircuitComponent, CircuitDocument, ComponentKind, Fault, ParamValue, Rotation } from '../engine/circuit/types';

type Options = { params?: Record<string, ParamValue>; fixed?: boolean; lockedParams?: string[]; enabled?: boolean; hidden?: boolean; fault?: Fault };

/** IDとラベルをそろえて部品を作る。 */
export const part = (
  kind: ComponentKind,
  id: string,
  x: number,
  y: number,
  rotation: Rotation,
  options: Options = {},
): CircuitComponent => createComponent(kind, { x, y, rotation }, { id, label: id, ...options });

/** 電源、電流計、抵抗1本、電圧計からなる回路。 */
export const ohmCircuit = (voltage: number, resistance: number): CircuitDocument =>
  createDocument(
    'ohm',
    'オームの法則',
    [
      part('vsource', 'V1', 160, 220, 90, { params: { voltage }, fixed: true, lockedParams: ['internalResistance'] }),
      part('ammeter', 'A1', 300, 120, 0, { fixed: true }),
      part('resistor', 'R1', 460, 220, 90, { params: { resistance }, fixed: true }),
      part('voltmeter', 'VM1', 600, 220, 90, { fixed: true }),
      part('ground', 'GND1', 160, 360, 0, { fixed: true }),
    ],
    [
      ['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.a', 'VM1.p'],
      ['R1.b', 'VM1.n'], ['V1.n', 'R1.b'], ['V1.n', 'GND1.g'],
    ],
  );

/** 出力点OUTに電圧計を付けた分圧回路。 */
export const dividerCircuit = (r1: number, r2: number, extra: CircuitComponent[] = [], wires: Array<[string, string]> = []): CircuitDocument =>
  createDocument(
    'divider',
    '分圧回路',
    [
      part('vsource', 'V1', 160, 240, 90, { params: { voltage: 5 }, fixed: true, lockedParams: ['internalResistance'] }),
      part('ammeter', 'A1', 260, 80, 0, { fixed: true }),
      part('resistor', 'R1', 380, 160, 90, { params: { resistance: r1 }, fixed: true }),
      part('resistor', 'R2', 380, 320, 90, { params: { resistance: r2 }, fixed: true }),
      part('port', 'OUT', 460, 240, 0, { params: { name: 'OUT' }, fixed: true }),
      part('voltmeter', 'VM1', 560, 320, 90, { fixed: true }),
      part('ground', 'GND1', 160, 440, 0, { fixed: true }),
      ...extra,
    ],
    [
      ['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.b', 'R2.a'], ['R2.a', 'OUT.t'], ['OUT.t', 'VM1.p'],
      ['VM1.n', 'R2.b'], ['R2.b', 'GND1.g'], ['V1.n', 'GND1.g'],
      ...wires,
    ],
  );

/** 端子A-B間に抵抗計だけをつないだ、部品を追加するための回路。 */
export const resistanceBench = (extra: CircuitComponent[] = [], wires: Array<[string, string]> = []): CircuitDocument =>
  createDocument(
    'bench',
    '合成抵抗の測定',
    [
      part('port', 'A', 160, 240, 0, { params: { name: 'A' }, fixed: true }),
      part('port', 'B', 640, 240, 0, { params: { name: 'B' }, fixed: true }),
      part('ohmmeter', 'OM1', 400, 400, 0, { fixed: true }),
      ...extra,
    ],
    [['A.t', 'OM1.p'], ['B.t', 'OM1.n'], ...wires],
  );

const parallelCircuit = createDocument(
  'parallel',
  '並列回路と電流の分かれ方',
  [
    part('vsource', 'V1', 120, 240, 90, { params: { voltage: 12 } }),
    part('ammeter', 'A0', 220, 120, 0),
    part('ammeter', 'A1', 340, 200, 90),
    part('ammeter', 'A2', 480, 200, 90),
    part('ammeter', 'A3', 620, 200, 90),
    part('resistor', 'R1', 340, 320, 90, { params: { resistance: 1000 } }),
    part('resistor', 'R2', 480, 320, 90, { params: { resistance: 2000 } }),
    part('resistor', 'R3', 620, 320, 90, { params: { resistance: 3000 } }),
    part('ground', 'GND1', 120, 460, 0),
  ],
  [
    ['V1.p', 'A0.p'], ['A0.n', 'A1.p'], ['A1.p', 'A2.p'], ['A2.p', 'A3.p'],
    ['A1.n', 'R1.a'], ['A2.n', 'R2.a'], ['A3.n', 'R3.a'],
    ['R1.b', 'R2.b'], ['R2.b', 'R3.b'], ['V1.n', 'R1.b'], ['V1.n', 'GND1.g'],
  ],
);

const seriesMeters = createDocument(
  'series-meters',
  '抵抗の前後の電流比較',
  [
    part('vsource', 'V1', 120, 240, 90, { params: { voltage: 5 } }),
    part('ammeter', 'A1', 240, 120, 0),
    part('resistor', 'R1', 380, 120, 0, { params: { resistance: 1000 } }),
    part('ammeter', 'A2', 520, 120, 0),
    part('resistor', 'R2', 640, 240, 90, { params: { resistance: 1000 } }),
    part('voltmeter', 'VM1', 380, 220, 0),
    part('ground', 'GND1', 120, 380, 0),
  ],
  [
    ['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.b', 'A2.p'], ['A2.n', 'R2.a'], ['R2.b', 'V1.n'], ['V1.n', 'GND1.g'],
    ['VM1.p', 'R1.a'], ['VM1.n', 'R1.b'],
  ],
);

const switchCircuit = createDocument(
  'switch',
  '開いたスイッチと電圧',
  [
    part('vsource', 'V1', 120, 240, 90, { params: { voltage: 5 } }),
    part('switch', 'S1', 300, 120, 0, { params: { closed: false } }),
    part('voltmeter', 'VM1', 300, 220, 0),
    part('ammeter', 'A1', 440, 120, 0),
    part('resistor', 'R1', 560, 240, 90, { params: { resistance: 1000 } }),
    part('ground', 'GND1', 120, 380, 0),
  ],
  [
    ['V1.p', 'S1.a'], ['S1.b', 'A1.p'], ['A1.n', 'R1.a'], ['R1.b', 'V1.n'], ['V1.n', 'GND1.g'],
    ['VM1.p', 'S1.a'], ['VM1.n', 'S1.b'],
  ],
);

const bridgeCircuit = createDocument(
  'bridge',
  'ホイートストンブリッジ',
  [
    part('vsource', 'V1', 120, 240, 90, { params: { voltage: 10 } }),
    part('resistor', 'R1', 320, 140, 90, { params: { resistance: 1000 } }),
    part('resistor', 'R2', 320, 340, 90, { params: { resistance: 2000 } }),
    part('resistor', 'R3', 560, 140, 90, { params: { resistance: 1500 } }),
    part('resistor', 'R4', 560, 340, 90, { params: { resistance: 3000 } }),
    part('ammeter', 'A1', 440, 240, 0, { params: { ideal: false, internalResistance: 100 } }),
    part('ground', 'GND1', 120, 460, 0),
  ],
  [
    ['V1.p', 'R1.a'], ['R1.a', 'R3.a'], ['R1.b', 'R2.a'], ['R3.b', 'R4.a'], ['R2.b', 'R4.b'],
    ['V1.n', 'R2.b'], ['V1.n', 'GND1.g'], ['A1.p', 'R1.b'], ['A1.n', 'R3.b'],
  ],
);

const batteryCircuit = createDocument(
  'battery',
  '内部抵抗のある電源',
  [
    part('vsource', 'V1', 160, 240, 90, { params: { voltage: 9, internalResistance: 10 } }),
    part('ammeter', 'A1', 300, 120, 0),
    part('resistor', 'R1', 460, 240, 90, { params: { resistance: 80 } }),
    part('voltmeter', 'VM1', 600, 240, 90),
    part('ground', 'GND1', 160, 380, 0),
  ],
  [
    ['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.a', 'VM1.p'], ['R1.b', 'VM1.n'], ['V1.n', 'R1.b'], ['V1.n', 'GND1.g'],
  ],
);

/** LEDと電流制限抵抗。電圧計はLEDの両端につなぐ。 */
export const ledCircuit = (voltage: number, resistance: number): CircuitDocument =>
  createDocument(
    'led',
    'LEDと電流制限抵抗',
    [
      part('vsource', 'V1', 160, 240, 90, { params: { voltage }, fixed: true, lockedParams: ['internalResistance'] }),
      part('ammeter', 'A1', 260, 100, 0, { fixed: true }),
      part('resistor', 'R1', 400, 100, 0, { params: { resistance }, fixed: true }),
      part('led', 'LED1', 520, 240, 90, { fixed: true, lockedParams: ['forwardVoltage', 'onResistance', 'ratedCurrent'] }),
      part('voltmeter', 'VM1', 640, 240, 90, { fixed: true }),
      part('ground', 'GND1', 160, 380, 0, { fixed: true }),
    ],
    [
      ['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.b', 'LED1.a'], ['LED1.a', 'VM1.p'],
      ['LED1.k', 'VM1.n'], ['V1.n', 'LED1.k'], ['V1.n', 'GND1.g'],
    ],
  );

/** 2つの電源が1本の抵抗R3に電流を供給する回路。直列と並列だけでは解けない。 */
export const twoSourceCircuit = (v1: number, v2: number, closed: boolean): CircuitDocument =>
  createDocument(
    'two-sources',
    '2つの電源と3本の抵抗',
    [
      part('vsource', 'V1', 120, 280, 90, { params: { voltage: v1 }, fixed: true, lockedParams: ['internalResistance'] }),
      part('switch', 'S1', 200, 120, 0, { params: { closed }, fixed: true }),
      part('resistor', 'R1', 300, 120, 0, { params: { resistance: 1000 }, fixed: true }),
      part('ammeter', 'A1', 400, 120, 0, { fixed: true }),
      part('ammeter', 'A3', 480, 220, 90, { fixed: true }),
      part('resistor', 'R3', 480, 340, 90, { params: { resistance: 1000 }, fixed: true }),
      part('ammeter', 'A2', 560, 120, 180, { fixed: true }),
      part('resistor', 'R2', 660, 120, 180, { params: { resistance: 1000 }, fixed: true }),
      part('switch', 'S2', 760, 120, 180, { params: { closed }, fixed: true }),
      part('vsource', 'V2', 840, 280, 90, { params: { voltage: v2 }, fixed: true, lockedParams: ['internalResistance'] }),
      part('ground', 'GND1', 480, 460, 0, { fixed: true }),
    ],
    [
      ['V1.p', 'S1.a'], ['S1.b', 'R1.a'], ['R1.b', 'A1.p'], ['A1.n', 'A3.p'], ['A2.n', 'A3.p'],
      ['A3.n', 'R3.a'], ['R2.b', 'A2.p'], ['S2.b', 'R2.a'], ['V2.p', 'S2.a'],
      ['R3.b', 'GND1.g'], ['V1.n', 'GND1.g'], ['V2.n', 'GND1.g'],
    ],
  );

/** 負荷RLを変えて、電源の端子電圧と電流を測る回路。 */
export const sourceUnderTest = (voltage: number, internalResistance: number, load: number, hidden: boolean): CircuitDocument =>
  createDocument(
    'source-test',
    '電源の外部特性の測定',
    [
      part('vsource', 'V1', 160, 240, 90, {
        params: { voltage, internalResistance }, fixed: true, lockedParams: ['voltage', 'internalResistance'],
        ...(hidden ? { hidden: true } : {}),
      }),
      part('ammeter', 'A1', 300, 120, 0, { fixed: true }),
      part('resistor', 'RL', 460, 240, 90, { params: { resistance: load }, fixed: true }),
      part('voltmeter', 'VM1', 600, 240, 90, { fixed: true }),
      part('ground', 'GND1', 160, 380, 0, { fixed: true }),
    ],
    [
      ['V1.p', 'A1.p'], ['A1.n', 'RL.a'], ['RL.a', 'VM1.p'], ['RL.b', 'VM1.n'], ['V1.n', 'RL.b'], ['V1.n', 'GND1.g'],
    ],
  );

const lasting = (doc: CircuitDocument, duration: number): CircuitDocument => ({ ...doc, transient: { duration } });

/** 抵抗を通してコンデンサを充電する回路。時刻0に電源をつないだとみなす。 */
export const rcCircuit = (
  voltage: number, resistance: number, capacitance: number, duration: number,
  extra: CircuitComponent[] = [], wires: Array<[string, string]> = [],
): CircuitDocument =>
  lasting(createDocument(
    'rc',
    'コンデンサの充電',
    [
      part('vsource', 'V1', 160, 240, 90, { params: { voltage }, fixed: true, lockedParams: ['internalResistance'] }),
      part('ammeter', 'A1', 260, 100, 0, { fixed: true }),
      part('resistor', 'R1', 400, 100, 0, { params: { resistance }, fixed: true }),
      part('capacitor', 'C1', 520, 240, 90, { params: { capacitance }, fixed: true, lockedParams: ['initialVoltage'] }),
      part('port', 'OUT', 600, 200, 0, { params: { name: 'OUT' }, fixed: true }),
      part('voltmeter', 'VM1', 680, 240, 90, { fixed: true }),
      part('ground', 'GND1', 160, 380, 0, { fixed: true }),
      ...extra,
    ],
    [
      ['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.b', 'C1.a'], ['C1.a', 'OUT.t'], ['OUT.t', 'VM1.p'],
      ['C1.b', 'VM1.n'], ['V1.n', 'C1.b'], ['V1.n', 'GND1.g'], ...wires,
    ],
  ), duration);

/** S1が閉じている間に充電し、開いた後はR2を通して放電する回路。 */
const chargeAndDischarge = lasting(createDocument(
  'rc-switch',
  '充電と放電',
  [
    part('vsource', 'V1', 120, 240, 90, { params: { voltage: 5 } }),
    part('switch', 'S1', 220, 100, 0, { params: { closed: true, scheduled: true, switchTime: 0.1 } }),
    part('resistor', 'R1', 380, 100, 0, { params: { resistance: 100 } }),
    part('ammeter', 'A1', 520, 160, 90),
    part('capacitor', 'C1', 520, 280, 90, { params: { capacitance: 1e-4 } }),
    part('resistor', 'R2', 640, 240, 90, { params: { resistance: 1000 } }),
    part('voltmeter', 'VM1', 760, 240, 90),
    part('ground', 'GND1', 120, 400, 0),
  ],
  [
    ['V1.p', 'S1.a'], ['S1.b', 'R1.a'], ['R1.b', 'A1.p'], ['A1.n', 'C1.a'], ['A1.p', 'R2.a'], ['R2.a', 'VM1.p'],
    ['C1.b', 'R2.b'], ['R2.b', 'VM1.n'], ['V1.n', 'C1.b'], ['V1.n', 'GND1.g'],
  ],
), 0.5);

/** 抵抗とコイルの直列回路。 */
export const rlCircuit = (voltage: number, resistance: number, inductance: number, duration: number): CircuitDocument =>
  lasting(createDocument(
    'rl',
    'コイルの電流の立ち上がり',
    [
      part('vsource', 'V1', 160, 240, 90, { params: { voltage }, fixed: true, lockedParams: ['internalResistance'] }),
      part('ammeter', 'A1', 260, 100, 0, { fixed: true }),
      part('resistor', 'R1', 400, 100, 0, { params: { resistance }, fixed: true }),
      part('inductor', 'L1', 520, 240, 90, { params: { inductance }, fixed: true, lockedParams: ['initialCurrent'] }),
      part('voltmeter', 'VM1', 660, 240, 90, { fixed: true }),
      part('ground', 'GND1', 160, 380, 0, { fixed: true }),
    ],
    [
      ['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.b', 'L1.a'], ['L1.a', 'VM1.p'],
      ['L1.b', 'VM1.n'], ['V1.n', 'L1.b'], ['V1.n', 'GND1.g'],
    ],
  ), duration);

/** コイルに電流を流した後でスイッチを開き、電流をR2へ流す回路。 */
export const coilSwitchCircuit = (escape: number): CircuitDocument =>
  lasting(createDocument(
    'rl-switch',
    'スイッチを開いたコイル',
    [
      part('vsource', 'V1', 120, 240, 90, { params: { voltage: 5 }, fixed: true, lockedParams: ['internalResistance'] }),
      part('switch', 'S1', 220, 100, 0, { params: { closed: true, scheduled: true, switchTime: 1e-3 }, fixed: true }),
      part('resistor', 'R1', 380, 100, 0, { params: { resistance: 100 }, fixed: true }),
      part('ammeter', 'A1', 520, 160, 90, { fixed: true }),
      part('inductor', 'L1', 520, 280, 90, { params: { inductance: 0.01 }, fixed: true, lockedParams: ['initialCurrent'] }),
      part('resistor', 'R2', 640, 240, 90, { params: { resistance: escape }, fixed: true }),
      part('port', 'OUT', 720, 200, 0, { params: { name: 'OUT' }, fixed: true }),
      part('voltmeter', 'VM1', 800, 240, 90, { fixed: true }),
      part('ground', 'GND1', 120, 400, 0, { fixed: true }),
    ],
    [
      ['V1.p', 'S1.a'], ['S1.b', 'R1.a'], ['R1.b', 'A1.p'], ['A1.n', 'L1.a'], ['A1.p', 'R2.a'], ['R2.a', 'OUT.t'], ['OUT.t', 'VM1.p'],
      ['L1.b', 'R2.b'], ['R2.b', 'VM1.n'], ['V1.n', 'L1.b'], ['V1.n', 'GND1.g'],
    ],
  ), 1.2e-3);

/** 抵抗、コイル、コンデンサの直列回路。出力はコンデンサの電圧。 */
export const rlcCircuit = (resistance: number, extra: CircuitComponent[] = [], wires?: Array<[string, string]>): CircuitDocument =>
  lasting(createDocument(
    'rlc',
    'RLC直列回路',
    [
      part('vsource', 'V1', 120, 240, 90, { params: { voltage: 5 }, fixed: true, lockedParams: ['voltage', 'internalResistance'] }),
      part('resistor', 'R1', 240, 100, 0, { params: { resistance }, fixed: true }),
      part('inductor', 'L1', 400, 100, 0, { params: { inductance: 0.01 }, fixed: true, lockedParams: ['inductance', 'windingResistance', 'initialCurrent'] }),
      part('ammeter', 'A1', 520, 160, 90, { fixed: true }),
      part('capacitor', 'C1', 520, 280, 90, { params: { capacitance: 1e-6 }, fixed: true, lockedParams: ['capacitance', 'initialVoltage'] }),
      part('port', 'OUT', 600, 240, 0, { params: { name: 'OUT' }, fixed: true }),
      part('voltmeter', 'VM1', 700, 280, 90, { fixed: true }),
      part('ground', 'GND1', 120, 400, 0, { fixed: true }),
      ...extra,
    ],
    [
      ...(wires ?? ([['V1.p', 'R1.a'], ['R1.b', 'L1.a']] as Array<[string, string]>)),
      ['L1.b', 'A1.p'], ['A1.n', 'C1.a'], ['C1.a', 'OUT.t'], ['OUT.t', 'VM1.p'],
      ['C1.b', 'VM1.n'], ['V1.n', 'C1.b'], ['V1.n', 'GND1.g'],
    ],
  ), 3e-3);

/** 正弦波の3周期分の波形を表示する。 */
const threePeriods = (doc: CircuitDocument, frequency: number): CircuitDocument => ({ ...doc, transient: { duration: 3 / frequency } });

/** 直流電源V1を、交流電源に置き換えた回路。 */
const alternating = (doc: CircuitDocument, id: string, name: string, amplitude: number, frequency: number): CircuitDocument =>
  threePeriods({
    ...doc, id, name,
    components: doc.components.map((c) =>
      c.id === 'V1' ? part('acsource', 'V1', c.x, c.y, c.rotation, { params: { amplitude, frequency }, fixed: true, lockedParams: ['phase', 'internalResistance'] }) : c),
  }, frequency);

export const acOhmCircuit = (amplitude: number, frequency: number, resistance: number): CircuitDocument =>
  alternating(ohmCircuit(0, resistance), 'ac-ohm', '抵抗に加えた交流', amplitude, frequency);
export const acRcCircuit = (amplitude: number, frequency: number, resistance: number, capacitance: number): CircuitDocument =>
  alternating(rcCircuit(0, resistance, capacitance, 1), 'ac-rc', 'RC回路と周波数', amplitude, frequency);
export const acRlCircuit = (amplitude: number, frequency: number, resistance: number, inductance: number): CircuitDocument =>
  alternating(rlCircuit(0, resistance, inductance, 1), 'ac-rl', 'RL回路の位相のずれ', amplitude, frequency);

/** コイル、コンデンサ、抵抗の直列回路。出力は抵抗の電圧で、共振周波数の付近だけが大きくなる。 */
export const resonantCircuit = (
  frequency: number, resistance: number, capacitance: number, extra: CircuitComponent[] = [], wires: Array<[string, string]> = [],
): CircuitDocument =>
  threePeriods(createDocument(
    'ac-resonance',
    '直列共振',
    [
      part('acsource', 'V1', 120, 240, 90, { params: { amplitude: 10, frequency }, fixed: true, lockedParams: ['amplitude', 'phase', 'internalResistance'] }),
      part('ammeter', 'A1', 220, 100, 0, { fixed: true }),
      part('inductor', 'L1', 360, 100, 0, { params: { inductance: 0.01 }, fixed: true, lockedParams: ['inductance', 'windingResistance', 'initialCurrent'] }),
      part('capacitor', 'C1', 500, 100, 0, { params: { capacitance }, fixed: true, lockedParams: ['initialVoltage'] }),
      part('resistor', 'R1', 600, 240, 90, { params: { resistance }, fixed: true }),
      part('port', 'OUT', 660, 200, 0, { params: { name: 'OUT' }, fixed: true }),
      part('voltmeter', 'VM1', 740, 240, 90, { fixed: true }),
      part('ground', 'GND1', 120, 400, 0, { fixed: true }),
      ...extra,
    ],
    [
      ['V1.p', 'A1.p'], ['A1.n', 'L1.a'], ['L1.b', 'C1.a'], ['C1.b', 'R1.a'], ['R1.a', 'OUT.t'], ['OUT.t', 'VM1.p'],
      ['R1.b', 'VM1.n'], ['V1.n', 'R1.b'], ['V1.n', 'GND1.g'], ...wires,
    ],
  ), frequency);

/** 抵抗、コイル、コンデンサの並列回路。 */
export const parallelResonance = (frequency: number): CircuitDocument =>
  threePeriods(createDocument(
    'ac-parallel',
    '並列共振',
    [
      part('acsource', 'V1', 120, 240, 90, { params: { amplitude: 10, frequency } }),
      part('ammeter', 'A1', 220, 100, 0),
      part('resistor', 'R1', 320, 240, 90, { params: { resistance: 1000 } }),
      part('ammeter', 'A2', 460, 160, 90),
      part('inductor', 'L1', 460, 280, 90, { params: { inductance: 0.01 } }),
      part('ammeter', 'A3', 600, 160, 90),
      part('capacitor', 'C1', 600, 280, 90, { params: { capacitance: 1e-6 } }),
      part('ground', 'GND1', 120, 400, 0),
    ],
    [
      ['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.a', 'A2.p'], ['A2.p', 'A3.p'], ['A2.n', 'L1.a'], ['A3.n', 'C1.a'],
      ['V1.n', 'R1.b'], ['R1.b', 'L1.b'], ['L1.b', 'C1.b'], ['V1.n', 'GND1.g'],
    ],
  ), frequency);

/** 実効値100 Vの電源と、抵抗とコイルからなる負荷。capacitanceがあれば、負荷と並列にコンデンサを入れる。 */
export const loadCircuit = (capacitance: number | null, extra: CircuitComponent[] = [], wires: Array<[string, string]> = []): CircuitDocument =>
  threePeriods(createDocument(
    'ac-load',
    '力率の改善',
    [
      part('acsource', 'V1', 120, 240, 90, { params: { amplitude: 100 * Math.SQRT2, frequency: 50 }, fixed: true, lockedParams: ['amplitude', 'phase', 'internalResistance'] }),
      part('ammeter', 'A1', 220, 100, 0, { fixed: true }),
      part('resistor', 'R1', 340, 180, 90, { params: { resistance: 30 }, fixed: true, lockedParams: ['resistance'] }),
      part('inductor', 'L1', 340, 300, 90, { params: { inductance: 40 / (100 * Math.PI) }, fixed: true, lockedParams: ['inductance', 'windingResistance', 'initialCurrent'] }),
      ...(capacitance === null ? [] : [part('capacitor', 'C1', 520, 240, 90, { params: { capacitance }, fixed: true, lockedParams: ['initialVoltage'] })]),
      part('voltmeter', 'VM1', 760, 240, 90, { fixed: true }),
      part('ground', 'GND1', 120, 420, 0, { fixed: true }),
      ...extra,
    ],
    [
      ['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.b', 'L1.a'], ['V1.n', 'L1.b'], ['V1.n', 'GND1.g'],
      ...(capacitance === null
        ? ([['R1.a', 'VM1.p'], ['L1.b', 'VM1.n']] as Array<[string, string]>)
        : ([['R1.a', 'C1.a'], ['C1.a', 'VM1.p'], ['L1.b', 'C1.b'], ['C1.b', 'VM1.n']] as Array<[string, string]>)),
      ...wires,
    ],
  ), 50);

/** 位相が120°ずつ異なる3つの電源と、星形につないだ同じ大きさの負荷。A0は中性線の電流を測る。 */
const threePhase = threePeriods(createDocument(
  'three-phase',
  '三相交流',
  [
    ...[0, -120, 120].flatMap((phase, k) => {
      const y = 100 + 120 * k;
      return [
        part('acsource', `V${k + 1}`, 260, y, 180, { params: { amplitude: 100 * Math.SQRT2, frequency: 50, phase } }),
        part('ammeter', `A${k + 1}`, 400, y, 0),
        part('resistor', `R${k + 1}`, 540, y, 0, { params: { resistance: 100 } }),
      ];
    }),
    part('ammeter', 'A0', 400, 440, 180),
    part('ground', 'GND1', 160, 480, 0),
  ],
  [
    ...[1, 2, 3].flatMap((k): Array<[string, string]> => [[`V${k}.p`, `A${k}.p`], [`A${k}.n`, `R${k}.a`]]),
    ['V1.n', 'V2.n'], ['V2.n', 'V3.n'], ['V3.n', 'GND1.g'], ['R1.b', 'R2.b'], ['R2.b', 'R3.b'], ['R3.b', 'A0.p'], ['A0.n', 'GND1.g'],
  ],
), 50);

/** 半波整流。capacitanceがあれば、負荷と並列に平滑コンデンサを入れる。 */
export const rectifierCircuit = (capacitance: number | null, load = 1000, extra: CircuitComponent[] = [], wires: Array<[string, string]> = []): CircuitDocument => ({
  ...createDocument(
    'rectifier', '半波整流回路',
    [
      part('acsource', 'V1', 120, 240, 90, { params: { amplitude: 10, frequency: 50 }, fixed: true, lockedParams: ['phase', 'internalResistance'] }),
      part('diode', 'D1', 260, 120, 0, { fixed: true, lockedParams: ['exponential', 'forwardVoltage', 'ideality', 'temperature'] }),
      ...(capacitance === null ? [] : [part('capacitor', 'C1', 380, 240, 90, { params: { capacitance }, fixed: true, lockedParams: ['initialVoltage'] })]),
      part('resistor', 'R1', 520, 240, 90, { params: { resistance: load }, fixed: true }),
      part('port', 'OUT', 600, 180, 0, { params: { name: 'OUT' }, fixed: true }),
      part('voltmeter', 'VM1', 680, 240, 90, { fixed: true }),
      part('ground', 'GND1', 120, 380, 0, { fixed: true }),
      ...extra,
    ],
    [
      ['V1.p', 'D1.a'], ...(capacitance === null ? [['D1.k', 'R1.a']] : [['D1.k', 'C1.a'], ['C1.a', 'R1.a'], ['R1.b', 'C1.b']]) as Array<[string, string]>,
      ['R1.a', 'OUT.t'], ['OUT.t', 'VM1.p'], ['VM1.n', 'R1.b'], [capacitance === null ? 'R1.b' : 'C1.b', 'GND1.g'], ['V1.n', 'GND1.g'], ...wires,
    ],
  ),
  transient: { duration: 0.1 },
});

/** 4個のダイオードによる全波整流。 */
export const bridgeRectifier = (capacitance: number | null, load = 1000): CircuitDocument => ({
  ...createDocument(
    'bridge-rectifier', '全波整流回路',
    [
      part('acsource', 'V1', 120, 220, 90, { params: { amplitude: 10, frequency: 50 } }),
      part('diode', 'D1', 260, 120, 270), part('diode', 'D2', 380, 120, 270),
      part('diode', 'D3', 260, 320, 270), part('diode', 'D4', 380, 320, 270),
      ...(capacitance === null ? [] : [part('capacitor', 'C1', 500, 220, 90, { params: { capacitance } })]),
      part('resistor', 'R1', 620, 220, 90, { params: { resistance: load } }),
      part('port', 'OUT', 620, 80, 0, { params: { name: 'OUT' } }),
      part('ground', 'GND1', 500, 400, 0),
    ],
    [
      ['V1.p', 'D1.a'], ['D1.a', 'D3.k'], ['V1.n', 'D4.k'], ['D2.a', 'D4.k'], ['D1.k', 'D2.k'], ['D2.k', 'OUT.t'], ['OUT.t', 'R1.a'],
      ['D3.a', 'D4.a'], ['D4.a', 'GND1.g'], ['GND1.g', 'R1.b'],
      ...(capacitance === null ? [] : [['C1.a', 'OUT.t'], ['C1.b', 'GND1.g']] as Array<[string, string]>),
    ],
  ),
  transient: { duration: 0.1 },
});

/** 電源と抵抗を通して、ダイオードに電流を流す回路。 */
export const diodeCircuit = (voltage: number, resistance: number, temperature = 27): CircuitDocument => createDocument(
  'diode', 'ダイオードの特性',
  [
    part('vsource', 'V1', 160, 220, 90, { params: { voltage }, fixed: true, lockedParams: ['internalResistance'] }),
    part('resistor', 'R1', 300, 120, 0, { params: { resistance }, fixed: true }),
    part('ammeter', 'A1', 440, 120, 0, { fixed: true }),
    part('diode', 'D1', 540, 220, 90, { params: { temperature }, fixed: true, lockedParams: ['exponential', 'forwardVoltage', 'ideality'] }),
    part('voltmeter', 'VM1', 680, 220, 90, { fixed: true }),
    part('ground', 'GND1', 160, 340, 0, { fixed: true }),
  ],
  [['V1.p', 'R1.a'], ['R1.b', 'A1.p'], ['A1.n', 'D1.a'], ['D1.a', 'VM1.p'], ['D1.k', 'VM1.n'], ['V1.n', 'D1.k'], ['V1.n', 'GND1.g']],
);

const zenerCircuit = createDocument(
  'zener', 'ツェナーダイオードによる定電圧回路',
  [
    part('vsource', 'V1', 120, 240, 90, { params: { voltage: 12 } }), part('resistor', 'R1', 240, 120, 0, { params: { resistance: 330 } }),
    part('zener', 'D1', 360, 240, 270), part('ammeter', 'A1', 460, 120, 0), part('resistor', 'R2', 560, 240, 90, { params: { resistance: 1000 } }),
    part('voltmeter', 'VM1', 700, 240, 90), part('ground', 'GND1', 120, 360, 0),
  ],
  [['V1.p', 'R1.a'], ['R1.b', 'D1.k'], ['D1.k', 'A1.p'], ['A1.n', 'R2.a'], ['R2.a', 'VM1.p'], ['V1.n', 'D1.a'], ['D1.a', 'R2.b'], ['R2.b', 'VM1.n'], ['V1.n', 'GND1.g']],
);

/** 太陽電池の等価回路。光で生じる電流源と、ダイオードの並列で表す。 */
const solarCircuit = createDocument(
  'solar', '太陽電池の等価回路',
  [
    part('isource', 'I1', 160, 220, 90, { params: { current: 0.03 } }), part('diode', 'D1', 300, 220, 90, { params: { forwardVoltage: 0.45, ideality: 1.3 } }),
    part('ammeter', 'A1', 400, 120, 0), part('resistor', 'R1', 500, 220, 90, { params: { resistance: 18 } }), part('voltmeter', 'VM1', 640, 220, 90), part('ground', 'GND1', 160, 340, 0),
  ],
  [['I1.p', 'D1.a'], ['D1.a', 'A1.p'], ['A1.n', 'R1.a'], ['R1.a', 'VM1.p'], ['I1.n', 'D1.k'], ['D1.k', 'R1.b'], ['R1.b', 'VM1.n'], ['I1.n', 'GND1.g']],
);

/** NPNトランジスタで、12 Vの負荷を開閉する回路。 */
export const switchingCircuit = (input: number, base: number, beta = 100, load = 120): CircuitDocument => createDocument(
  'transistor-switch', 'トランジスタのスイッチ',
  [
    part('vsource', 'VIN', 100, 340, 90, { params: { voltage: input }, fixed: true, lockedParams: ['internalResistance'] }),
    part('resistor', 'RB', 180, 240, 0, { params: { resistance: base }, fixed: true }),
    part('ammeter', 'A2', 280, 240, 0, { fixed: true }),
    part('npn', 'Q1', 400, 240, 0, { params: { beta }, fixed: true, lockedParams: ['beta', 'baseVoltage', 'earlyVoltage', 'temperature'] }),
    part('resistor', 'RL', 420, 140, 90, { params: { resistance: load }, fixed: true, lockedParams: ['resistance'] }),
    part('ammeter', 'A1', 560, 60, 180, { fixed: true }),
    part('voltmeter', 'VM1', 580, 240, 90, { fixed: true }),
    part('vsource', 'VCC', 720, 240, 90, { params: { voltage: 12 }, fixed: true, lockedParams: ['voltage', 'internalResistance'] }),
    part('ground', 'GND1', 420, 420, 0, { fixed: true }),
  ],
  [
    ['VIN.p', 'RB.a'], ['RB.b', 'A2.p'], ['A2.n', 'Q1.b'], ['Q1.c', 'RL.b'], ['RL.a', 'A1.n'], ['A1.p', 'VCC.p'], ['Q1.c', 'VM1.p'], ['Q1.e', 'VM1.n'],
    ['Q1.e', 'GND1.g'], ['VIN.n', 'GND1.g'], ['VCC.n', 'GND1.g'],
  ],
);

const mosfetCircuit = createDocument(
  'mosfet', 'MOSFETの動作領域',
  [
    part('vsource', 'VG', 120, 320, 90, { params: { voltage: 3 } }), part('nmos', 'M1', 340, 240, 0), part('resistor', 'RD', 360, 140, 90, { params: { resistance: 200 } }),
    part('ammeter', 'A1', 480, 60, 180), part('voltmeter', 'VM1', 520, 240, 90), part('vsource', 'VDD', 660, 240, 90, { params: { voltage: 10 } }), part('ground', 'GND1', 360, 400, 0),
  ],
  [['VG.p', 'M1.g'], ['M1.d', 'RD.b'], ['RD.a', 'A1.n'], ['A1.p', 'VDD.p'], ['M1.d', 'VM1.p'], ['M1.s', 'VM1.n'], ['M1.s', 'GND1.g'], ['VG.n', 'GND1.g'], ['VDD.n', 'GND1.g']],
);

/** エミッタ接地増幅回路。degenerationは、CEで短絡しないエミッタ抵抗。0なら省く。bypassがfalseならCEを入れない。 */
export const commonEmitter = (amplitude: number, { bypass = true, degeneration = 0, collector = 4700 } = {}): CircuitDocument => ({
  ...createDocument(
    'common-emitter', 'エミッタ接地増幅回路',
    [
      part('acsource', 'VS', 80, 360, 90, { params: { amplitude, frequency: 1000 }, fixed: true, lockedParams: ['phase', 'internalResistance'] }),
      part('capacitor', 'C1', 180, 260, 0, { params: { capacitance: 1e-5 }, fixed: true, lockedParams: ['capacitance', 'initialVoltage'] }),
      part('resistor', 'R1', 280, 160, 90, { params: { resistance: 47000 }, fixed: true, lockedParams: ['resistance'] }),
      part('resistor', 'R2', 280, 360, 90, { params: { resistance: 10000 }, fixed: true, lockedParams: ['resistance'] }),
      part('npn', 'Q1', 400, 260, 0, { fixed: true, lockedParams: ['baseVoltage', 'earlyVoltage', 'temperature'] }),
      part('resistor', 'RC', 420, 140, 90, { params: { resistance: collector }, fixed: true, lockedParams: ['resistance'] }),
      ...(degeneration > 0 ? [part('resistor', 'RE1', 420, 360, 90, { params: { resistance: degeneration } })] : []),
      part('resistor', 'RE', 420, 460, 90, { params: { resistance: 1000 - degeneration }, fixed: degeneration === 0 }),
      ...(bypass ? [part('capacitor', 'CE', 540, 460, 90, { params: { capacitance: 1e-3 }, fixed: degeneration === 0 })] : []),
      part('port', 'OUT', 540, 220, 0, { params: { name: 'OUT' }, fixed: true }),
      part('vsource', 'VCC', 680, 260, 90, { params: { voltage: 12 }, fixed: true, lockedParams: ['voltage', 'internalResistance'] }),
      part('ground', 'GND1', 280, 560, 0, { fixed: true }),
    ],
    [
      ['VS.p', 'C1.a'], ['C1.b', 'Q1.b'], ['R1.b', 'Q1.b'], ['R2.a', 'Q1.b'], ['R1.a', 'RC.a'], ['RC.a', 'VCC.p'], ['RC.b', 'Q1.c'], ['Q1.c', 'OUT.t'],
      ...(degeneration > 0 ? [['Q1.e', 'RE1.a'], ['RE1.b', 'RE.a']] : [['Q1.e', 'RE.a']]) as Array<[string, string]>,
      ...(bypass ? [['CE.a', 'RE.a'], ['CE.b', 'RE.b']] as Array<[string, string]> : []),
      ['R2.b', 'GND1.g'], ['RE.b', 'GND1.g'], ['VS.n', 'GND1.g'], ['VCC.n', 'GND1.g'],
    ],
  ),
  transient: { duration: 3e-3, fromSteady: true },
});

/** 反転増幅回路。 */
export const invertingAmp = (amplitude: number, frequency: number, feedback: number, ideal: boolean): CircuitDocument => threePeriods(createDocument(
  'inverting', '反転増幅回路',
  [
    part('acsource', 'VS', 120, 300, 90, { params: { amplitude, frequency }, fixed: true, lockedParams: ['phase', 'internalResistance'] }),
    part('resistor', 'R1', 240, 180, 0, { params: { resistance: 1000 }, fixed: true, lockedParams: ['resistance'] }),
    part('resistor', 'R2', 400, 100, 0, { params: { resistance: feedback }, fixed: true }),
    part('opamp', 'U1', 400, 200, 0, { params: { ideal }, fixed: true }),
    part('port', 'OUT', 520, 200, 0, { params: { name: 'OUT' }, fixed: true }),
    part('voltmeter', 'VM1', 600, 300, 90, { fixed: true }),
    part('ground', 'GND1', 320, 400, 0, { fixed: true }),
  ],
  [['VS.p', 'R1.a'], ['R1.b', 'U1.m'], ['R2.a', 'U1.m'], ['R2.b', 'U1.o'], ['U1.o', 'OUT.t'], ['OUT.t', 'VM1.p'], ['U1.p', 'GND1.g'], ['VS.n', 'GND1.g'], ['VM1.n', 'GND1.g']],
), frequency);

/** 非反転増幅回路。gainsは各段の帰還抵抗(1 kΩに対する値)。 */
export const sensorAmp = (frequency: number, feedbacks: number[]): CircuitDocument => threePeriods(createDocument(
  'sensor-amp', 'センサーの信号の増幅',
  [
    part('acsource', 'VS', 80, 260, 90, { params: { amplitude: 0.01, frequency }, fixed: true, lockedParams: ['amplitude', 'phase', 'internalResistance'] }),
    ...feedbacks.flatMap((feedback, k) => {
      const [x, n] = [260 + 280 * k, k + 1];
      return [
        part('opamp', `U${n}`, x, 200, 0, { lockedParams: ['ideal', 'gain', 'bandwidth', 'slewRate', 'highLimit', 'lowLimit', 'offsetVoltage'] }),
        part('resistor', `RF${n}`, x, 120, 0, { params: { resistance: feedback } }),
        part('resistor', `RG${n}`, x - 80, 340, 90, { params: { resistance: 1000 } }),
      ];
    }),
    part('port', 'OUT', 380 + 280 * (feedbacks.length - 1), 200, 0, { params: { name: 'OUT' }, fixed: true }),
    part('ground', 'GND1', 260, 440, 0, { fixed: true }),
  ],
  [
    ['VS.n', 'GND1.g'], ['VS.p', 'U1.p'],
    ...feedbacks.flatMap((_, k): Array<[string, string]> => {
      const n = k + 1;
      return [[`RF${n}.a`, `U${n}.m`], [`RF${n}.b`, `U${n}.o`], [`RG${n}.a`, `U${n}.m`], [`RG${n}.b`, 'GND1.g'], [`U${n}.o`, n < feedbacks.length ? `U${n + 1}.p` : 'OUT.t']];
    }),
  ],
), frequency);

/** ヒステリシスのある比較器。出力が+入力へ戻る。 */
const schmittCircuit: CircuitDocument = threePeriods(createDocument(
  'schmitt', 'ヒステリシスのあるコンパレータ',
  [
    part('acsource', 'VS', 120, 300, 90, { params: { amplitude: 5, frequency: 100 } }), part('port', 'IN', 220, 180, 0, { params: { name: 'IN' } }), part('opamp', 'U1', 360, 200, 0),
    part('resistor', 'R1', 360, 300, 0, { params: { resistance: 30000 } }), part('resistor', 'R2', 280, 380, 90, { params: { resistance: 10000 } }),
    part('port', 'OUT', 500, 200, 0, { params: { name: 'OUT' } }), part('ground', 'GND1', 280, 460, 0),
  ],
  [['VS.p', 'IN.t'], ['IN.t', 'U1.m'], ['U1.p', 'R1.a'], ['R1.a', 'R2.a'], ['R1.b', 'U1.o'], ['U1.o', 'OUT.t'], ['R2.b', 'GND1.g'], ['VS.n', 'GND1.g']],
), 100);

/** 弛張発振回路。 */
export const relaxationOscillator = (resistance: number, capacitance: number): CircuitDocument => ({
  ...createDocument(
    'relaxation', '弛張発振回路',
    [
      part('resistor', 'R1', 320, 100, 0, { params: { resistance } }), part('opamp', 'U1', 320, 200, 0), part('capacitor', 'C1', 200, 300, 90, { params: { capacitance, initialVoltage: 0.1 } }),
      part('resistor', 'R2', 320, 300, 0, { params: { resistance: 10000 } }), part('resistor', 'R3', 260, 380, 90, { params: { resistance: 10000 } }),
      part('port', 'OUT', 460, 200, 0, { params: { name: 'OUT' } }), part('port', 'VC', 140, 180, 0, { params: { name: 'VC' } }), part('ground', 'GND1', 200, 460, 0),
    ],
    [
      ['C1.a', 'U1.m'], ['R1.a', 'U1.m'], ['R1.b', 'U1.o'], ['U1.o', 'OUT.t'], ['R2.b', 'U1.o'], ['R2.a', 'U1.p'], ['R3.a', 'U1.p'], ['VC.t', 'C1.a'], ['C1.b', 'GND1.g'], ['R3.b', 'GND1.g'],
    ],
  ),
  transient: { duration: 10 * resistance * capacitance },
});

/** ウィーンブリッジ発振回路。増幅率は 1 + feedback/10 kΩ。 */
export const wienCircuit = (feedback: number, resistance: number, capacitance: number, duration = 0.05): CircuitDocument => ({
  ...createDocument(
    'wien', 'ウィーンブリッジ発振回路',
    [
      part('resistor', 'RG', 160, 180, 180, { params: { resistance: 10000 }, fixed: true, lockedParams: ['resistance'] }),
      part('resistor', 'RF', 340, 80, 0, { params: { resistance: feedback }, fixed: true }),
      part('opamp', 'U1', 340, 200, 0, { fixed: true, lockedParams: ['ideal', 'gain', 'bandwidth', 'slewRate', 'highLimit', 'lowLimit', 'offsetVoltage'] }),
      part('resistor', 'R1', 340, 300, 0, { params: { resistance }, fixed: true }), part('capacitor', 'C1', 460, 300, 0, { params: { capacitance }, fixed: true, lockedParams: ['initialVoltage'] }),
      part('resistor', 'R2', 260, 400, 90, { params: { resistance }, fixed: true }), part('capacitor', 'C2', 160, 400, 90, { params: { capacitance, initialVoltage: 0.1 }, fixed: true, lockedParams: ['initialVoltage'] }),
      part('port', 'OUT', 560, 200, 0, { params: { name: 'OUT' }, fixed: true }), part('ground', 'GND1', 80, 480, 0, { fixed: true }),
    ],
    [
      ['RG.b', 'GND1.g'], ['RG.a', 'U1.m'], ['RF.a', 'U1.m'], ['RF.b', 'U1.o'], ['U1.o', 'OUT.t'], ['C1.b', 'OUT.t'], ['R1.b', 'C1.a'], ['R1.a', 'U1.p'],
      ['R2.a', 'R1.a'], ['C2.a', 'R2.a'], ['R2.b', 'GND1.g'], ['C2.b', 'GND1.g'],
    ],
  ),
  transient: { duration },
});

export interface Preset {
  id: string;
  title: string;
  description: string;
  circuit: CircuitDocument;
}

const unlock = (doc: CircuitDocument): CircuitDocument => ({
  ...doc,
  components: doc.components.map(({ fixed: _fixed, lockedParams: _locked, ...rest }) => rest),
});

/** 自由実験室ですぐ試せる回路。 */
export const PRESETS: Preset[] = [
  { id: 'ohm', title: 'オームの法則', description: '抵抗1本の電圧と電流を測る。', circuit: unlock(ohmCircuit(5, 1000)) },
  { id: 'series-meters', title: '直列回路と電流', description: '抵抗の前後で電流が同じことを確かめる。', circuit: seriesMeters },
  { id: 'parallel', title: '並列回路と分流', description: '3本の枝に分かれる電流と、その合計を比べる。', circuit: parallelCircuit },
  { id: 'divider', title: '分圧回路', description: '2本の抵抗で電圧を分ける。', circuit: unlock(dividerCircuit(3000, 2000)) },
  { id: 'switch', title: 'スイッチと電圧', description: '電流が0でも電圧が現れることを確かめる。', circuit: switchCircuit },
  { id: 'battery', title: '電源の内部抵抗', description: '負荷を変えて端子電圧の低下を見る。', circuit: batteryCircuit },
  { id: 'led', title: 'LEDと電流制限抵抗', description: '抵抗と電圧を変えて、LEDの電流を調べる。', circuit: unlock(ledCircuit(5, 330)) },
  { id: 'two-sources', title: '2つの電源', description: '電流則と電圧則を、測定値で確かめる。', circuit: unlock(twoSourceCircuit(12, 9, true)) },
  { id: 'max-power', title: '負荷と取り出せる電力', description: '負荷を変えて、電力と効率を比べる。', circuit: unlock(sourceUnderTest(6, 10, 30, false)) },
  { id: 'rc', title: 'コンデンサの充電', description: '抵抗と静電容量を変えて、充電の速さを比べる。', circuit: unlock(rcCircuit(5, 10000, 1e-4, 5)) },
  { id: 'rc-switch', title: '充電と放電', description: 'スイッチの切替えの前後で、電圧と電流を比べる。', circuit: chargeAndDischarge },
  { id: 'rl', title: 'コイルの電流の立ち上がり', description: '電流がゆっくり増える様子を見る。', circuit: unlock(rlCircuit(5, 100, 0.01, 5e-4)) },
  { id: 'rl-switch', title: 'スイッチを開いたコイル', description: '電流を急に減らしたときの高い電圧を調べる。', circuit: unlock(coilSwitchCircuit(1000)) },
  { id: 'rlc', title: 'RLC回路の振動', description: '抵抗を変えて、振動の収まり方を比べる。', circuit: unlock(rlcCircuit(20)) },
  { id: 'ac-ohm', title: '抵抗に加えた交流', description: '最大値と実効値、電力の変化を見る。', circuit: unlock(acOhmCircuit(10, 50, 100)) },
  { id: 'ac-rc', title: 'RC回路と周波数', description: '周波数を変えて、出力の大きさと位相を測る。', circuit: unlock(acRcCircuit(10, 1000, 1000, 1e-7)) },
  { id: 'ac-rl', title: 'RL回路の位相のずれ', description: '電流が電圧より遅れる様子を、フェーザ図で見る。', circuit: unlock(acRlCircuit(10, 1000, 300, 0.06366)) },
  { id: 'ac-resonance', title: '直列共振', description: '周波数を掃引して、電流が最大になる点を探す。', circuit: unlock(resonantCircuit(1000, 50, 1e-6)) },
  { id: 'ac-parallel', title: '並列共振', description: '電源の電流が最小になる周波数を探す。', circuit: parallelResonance(1000) },
  { id: 'ac-load', title: '力率の改善', description: 'コンデンサを並列に入れて、電源の電流を減らす。', circuit: unlock(loadCircuit(1e-5)) },
  { id: 'three-phase', title: '三相交流', description: '3つの電流の合計が0になることを確かめる。', circuit: threePhase },
  { id: 'diode', title: 'ダイオードの特性', description: '電圧、電流、温度の関係を、特性曲線と負荷線で見る。', circuit: unlock(diodeCircuit(5, 1000)) },
  { id: 'rectifier', title: '半波整流', description: '交流の片側だけを取り出す。', circuit: unlock(rectifierCircuit(null)) },
  { id: 'smoothing', title: '平滑回路', description: 'コンデンサで、整流した電圧の変動を小さくする。', circuit: unlock(rectifierCircuit(1e-4)) },
  { id: 'bridge-rectifier', title: '全波整流', description: '4個のダイオードで、交流の両側を使う。', circuit: bridgeRectifier(1e-4) },
  { id: 'zener', title: '定電圧回路', description: '電源と負荷を変えても、出力がほぼ一定になることを確かめる。', circuit: zenerCircuit },
  { id: 'solar', title: '太陽電池の等価回路', description: '負荷を掃引して、取り出せる電力が最大になる点を探す。', circuit: solarCircuit },
  { id: 'transistor-switch', title: 'トランジスタのスイッチ', description: '小さなベース電流で、大きな電流を開閉する。', circuit: unlock(switchingCircuit(3.3, 470)) },
  { id: 'mosfet', title: 'MOSFETの動作領域', description: 'ゲート電圧を変えて、線形領域と飽和領域を比べる。', circuit: mosfetCircuit },
  { id: 'common-emitter', title: 'エミッタ接地増幅回路', description: '動作点、増幅率、波形のひずみを調べる。', circuit: unlock(commonEmitter(0.005)) },
  { id: 'inverting', title: '反転増幅回路', description: '増幅率、周波数特性、出力の飽和を調べる。', circuit: unlock(invertingAmp(0.5, 1000, 10000, false)) },
  { id: 'schmitt', title: 'ヒステリシスのあるコンパレータ', description: '入力が上がるときと下がるときの、切り替わる電圧を比べる。', circuit: schmittCircuit },
  { id: 'relaxation', title: '弛張発振回路', description: '抵抗と静電容量を変えて、周期の変化を調べる。', circuit: relaxationOscillator(10000, 1e-7) },
  { id: 'wien', title: 'ウィーンブリッジ発振回路', description: '増幅率3を境に、振動が消えるか育つかを調べる。', circuit: unlock(wienCircuit(21000, 16000, 1e-8)) },
  { id: 'bridge', title: 'ブリッジ回路', description: '平衡条件と中央の電流を調べる。', circuit: bridgeCircuit },
  { id: 'bench', title: '合成抵抗の測定', description: '抵抗を追加してA-B間の抵抗を測る。', circuit: unlock(resistanceBench()) },
];
