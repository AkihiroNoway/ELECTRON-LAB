import { createComponent, createDocument } from '../engine/circuit/build';
import type { CircuitComponent, CircuitDocument, ComponentKind, ParamValue, Rotation } from '../engine/circuit/types';

type Options = { params?: Record<string, ParamValue>; fixed?: boolean; lockedParams?: string[]; enabled?: boolean };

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
  { id: 'bridge', title: 'ブリッジ回路', description: '平衡条件と中央の電流を調べる。', circuit: bridgeCircuit },
  { id: 'bench', title: '合成抵抗の測定', description: '抵抗を追加してA-B間の抵抗を測る。', circuit: unlock(resistanceBench()) },
];
