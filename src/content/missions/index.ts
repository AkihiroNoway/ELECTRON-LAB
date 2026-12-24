import { missionSchema, type Mission } from '../schema';
import { m001 } from './m001';
import { m002 } from './m002';
import { m003 } from './m003';
import { m004 } from './m004';

/** 教材の追加はこの配列への登録だけで済む。スキーマに合わない教材は起動時に検出する。 */
export const MISSIONS: Mission[] = [m001, m002, m003, m004].map((m) => missionSchema.parse(m));

export const missionById = (id: string): Mission | undefined => MISSIONS.find((m) => m.id === id);
