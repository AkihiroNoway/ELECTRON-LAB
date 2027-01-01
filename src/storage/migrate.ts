import { defaultParams } from '../engine/circuit/library';

/** 保存データのどの階層に回路があっても処理できるよう、その種類の部品の形をした項目を探し、足りない定数を補う。 */
function fillParams<T>(value: T, kind: 'switch' | 'led', extra: () => Record<string, unknown>): T {
  if (Array.isArray(value)) return value.map((v: unknown) => fillParams(v, kind, extra)) as T;
  if (typeof value !== 'object' || value === null) return value;
  const copy = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fillParams(v, kind, extra)]));
  if (copy.kind === kind && typeof copy.params === 'object' && copy.params !== null) copy.params = { ...extra(), ...copy.params };
  return copy as T;
}

/** 版5までのLEDには、モデルの選択がない。それまでと同じ定電圧降下モデルを補い、計算結果を変えない。 */
export const addLedModels = <T>(value: T): T => fillParams(value, 'led', () => ({ exponential: false }));

/** 版4までの進捗には、場の実験の作業内容がない。空の一覧を補う。 */
export const addScenes = <T extends object>(progress: T): T & { scenes: Record<string, unknown> } => ({ scenes: {}, ...progress });

/**
 * 版2までのスイッチには、切替え時刻の設定がない。既定値(切り替えない)を補い、ほかの値は変えない。
 */
export const addSwitchSchedules = <T>(value: T): T => fillParams(value, 'switch', () => defaultParams('switch'));
