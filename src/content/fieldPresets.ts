import { ELECTRON_MASS_U } from '../engine/electromagnetism/constants';
import { defaultScene, type FieldKind, type FieldScene } from '../engine/electromagnetism/scene';

/** 物体は[名前, x, y, 値]で指定する。 */
export function fieldScene(
  kind: FieldKind, name: string, params: Record<string, number> = {}, bodies: Array<[string, number, number, number]> = [], locked: string[] = [],
): FieldScene {
  return {
    schemaVersion: 1, id: `${kind}-${name}`, name, kind, locked,
    params: { ...defaultScene(kind), ...params },
    bodies: bodies.map(([label, x, y, value]) => ({ id: label, label, x, y, value })),
  };
}

interface FieldPreset {
  id: string;
  title: string;
  description: string;
  scene: FieldScene;
}

const preset = (id: string, title: string, description: string, ...args: [FieldKind, Record<string, number>?, Array<[string, number, number, number]>?]): FieldPreset => ({
  id, title, description, scene: fieldScene(args[0], title, args[1], args[2]),
});

export const FIELD_PRESETS: FieldPreset[] = [
  preset('em-charge', '1つの点電荷', '距離と、電場、電位、電束の関係を調べる。', 'charges', { probeX: 0.1, probeY: 0 }, [['q1', 0, 0, 1e-9]]),
  preset('em-dipole', '正と負の点電荷', '電気力線と等電位線が直交することを確かめる。', 'charges', { probeX: 0, probeY: 0.1 }, [['q1', -0.1, 0, 1e-9], ['q2', 0.1, 0, -1e-9]]),
  preset('em-same', '同じ符号の点電荷', '中点で電場が0になるが、電位は0でないことを確かめる。', 'charges', { probeX: 0, probeY: 0 }, [['q1', -0.1, 0, 1e-9], ['q2', 0.1, 0, 1e-9]]),
  preset('em-wire', '1本の直線電流', '距離と磁場の関係を調べる。', 'wires', { probeX: 0.05, probeY: 0 }, [['I1', 0, 0, 10]]),
  preset('em-wires', '平行な2本の電流', '電流の向きと、導線どうしが引き合う向きを調べる。', 'wires', { probeX: 0, probeY: 0.1 }, [['I1', -0.05, 0, 10], ['I2', 0.05, 0, 10]]),
  preset('em-cyclotron', '磁場の中の陽子', '速さと半径、周期の関係を調べる。', 'particle', { duration: 6.5e-7 }),
  preset('em-selector', '電場と磁場の中の電子', '電場と磁場の力がつり合うと直進することを確かめる。', 'particle', { charge: -1, mass: ELECTRON_MASS_U, speed: 2e6, b: 1e-3, e: 1000, duration: 1e-7 }),
  preset('em-magnet', 'コイルを通り抜ける磁石', '磁石の速さと誘導起電力の関係を調べる。', 'magnet'),
  preset('em-generator', '回転するコイル(発電機)', '回転数と起電力の関係を調べる。', 'generator'),
  preset('em-wave', '平面電磁波', '周波数と媒質を変え、波長と速さを調べる。', 'wave'),
  preset('pn-junction', 'PN接合と空乏層', '不純物密度と加える電圧を変え、空乏層と障壁の変化を調べる。', 'junction'),
];

/** 実験の用意された条件を開く場所。回路と場の実験では画面が異なる。 */
export const presetPath = (id: string): [string, string, string] => [FIELD_PRESETS.some((p) => p.id === id) ? 'field' : 'lab', 'preset', id];
