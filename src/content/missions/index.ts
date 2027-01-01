import { missionSchema, type Mission } from '../schema';
import { m001 } from './m001';
import { m002 } from './m002';
import { m003 } from './m003';
import { m004 } from './m004';
import { m005 } from './m005';
import { m006 } from './m006';
import { m007 } from './m007';
import { m008 } from './m008';
import { m009 } from './m009';
import { m010 } from './m010';
import { m011 } from './m011';
import { m012 } from './m012';
import { m013 } from './m013';
import { m014 } from './m014';
import { m015 } from './m015';
import { m016 } from './m016';
import { m017 } from './m017';
import { m018 } from './m018';
import { m019 } from './m019';
import { m020 } from './m020';
import { m021 } from './m021';
import { m022 } from './m022';
import { m023 } from './m023';
import { m024 } from './m024';
import { m025 } from './m025';
import { m026 } from './m026';

/** 教材の追加はこの配列への登録だけで済む。スキーマに合わない教材は起動時に検出する。 */
export const MISSIONS: Mission[] = [m001, m002, m003, m004, m005, m006, m007, m008, m009, m010, m011, m012, m013, m014, m015, m016, m017, m018, m019, m020, m021, m022, m023, m024, m025, m026].map((m) => missionSchema.parse(m));

export const missionById = (id: string): Mission | undefined => MISSIONS.find((m) => m.id === id);
