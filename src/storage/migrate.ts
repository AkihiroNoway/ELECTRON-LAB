import { defaultParams } from '../engine/circuit/library';

/** 版4までの進捗には、場の実験の作業内容がない。空の一覧を補う。 */
export const addScenes = <T extends object>(progress: T): T & { scenes: Record<string, unknown> } => ({ scenes: {}, ...progress });

/**
 * 版2までのスイッチには、切替え時刻の設定がない。既定値(切り替えない)を補い、ほかの値は変えない。
 * 保存データのどの階層に回路があっても処理できるよう、スイッチの形をした項目を探して直す。
 */
export function addSwitchSchedules<T>(value: T): T {
  if (Array.isArray(value)) return value.map(addSwitchSchedules) as T;
  if (typeof value !== 'object' || value === null) return value;
  const copy = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, addSwitchSchedules(v)]));
  if (copy.kind === 'switch' && typeof copy.params === 'object' && copy.params !== null) {
    copy.params = { ...defaultParams('switch'), ...copy.params };
  }
  return copy as T;
}
