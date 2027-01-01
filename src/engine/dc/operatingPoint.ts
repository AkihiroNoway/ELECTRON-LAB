import { steadyState, type Netlist } from '../circuit/netlist';
import type { Diagnostic } from '../circuit/types';
import { isUnstable } from '../nonlinear/stability';
import type { NetSolution } from './solveNetlist';
import { solveWithLeds } from './solveWithLeds';

/**
 * 十分に時間がたった後の直流の動作点。
 * 方程式の解でも、わずかなずれで離れていく状態には実際の回路は留まらないため、安定性を確かめてから返す。
 */
export function operatingPoint(netlist: Netlist): NetSolution {
  const steady = steadyState(netlist);
  const solution = solveWithLeds(steady);
  const active = netlist.elements.some((e) => e.type === 'A' || (e.type === 'N' && e.device.kind !== 'diode'));
  if (!active || solution.status === 'error') return solution;

  const amps = netlist.elements.filter((e) => e.type === 'A');
  const ids = amps.map((e) => e.id);
  const unstable = isUnstable(netlist, solution);
  const storage = netlist.elements.some((e) => e.type === 'C' || e.type === 'L');
  const limited = amps.filter((e) => !e.ideal);
  if (!storage && limited.length > 0) {
    // 出力が上限と下限のどちらから始まっても、同じ状態に落ち着くかを調べる。
    const settled = [true, false].map((top) => solveWithLeds(steady, undefined, new Map(limited.map((e) => [e.id, top ? e.high : e.low]))))
      .filter((s) => s.status === 'ok' && !isUnstable(netlist, s));
    const different = (a: NetSolution, b: NetSolution) => limited.some((e) => Math.abs(a.nodeVoltages[e.n1]! - b.nodeVoltages[e.n1]!) > 1e-3 * (e.high - e.low));
    const shown = unstable ? settled[0] : solution;
    if (shown && settled.some((s) => different(s, shown))) {
      const warning: Diagnostic = {
        code: 'MULTIPLE_STATES', severity: 'warning', message: 'この条件では、オペアンプの出力が2通りの状態のどちらにもなります。',
        advice: '+入力へ戻る経路(正帰還)があり、どちらになるかは直前の状態で決まります(ヒステリシス)。表示しているのは、そのうちの1つです。', componentIds: ids,
      };
      return { ...shown, diagnostics: [...shown.diagnostics, warning] };
    }
    if (shown && !isUnstable(netlist, shown)) return shown;
  }
  if (!unstable) return solution;
  const error: Diagnostic = {
    code: 'UNSTABLE', severity: 'error', message: 'この回路は、一定の状態に落ち着きません。',
    advice: storage
      ? '発振するか、値が大きくなり続けます。発振回路なら「定常状態」を外して波形を調べてください。意図しない場合は、帰還が-入力へ戻っているかを確認してください。'
      : '出力が+入力へ戻っています。+入力と-入力が逆でないかを確認してください。', componentIds: ids,
  };
  return { ...solution, status: 'error', diagnostics: [...solution.diagnostics, error] };
}
