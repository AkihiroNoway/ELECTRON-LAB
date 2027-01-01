import { defaultParams } from '../engine/circuit/library';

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
