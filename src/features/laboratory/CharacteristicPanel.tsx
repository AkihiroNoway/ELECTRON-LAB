import { useMemo, useState } from 'react';
import { Chart, type ChartSeries } from '../../components/Chart';
import { isBlind } from '../../engine/circuit/types';
import type { SimulationResult } from '../../engine/circuit/types';
import { characteristicOf } from '../../engine/nonlinear/characteristic';
import { formatSI } from '../../engine/units/si';
import { quantitiesOf, regionText } from './device';
import { useLab } from './store';

/** 素子の特性曲線に、負荷線と今の動作点を重ねる。pointは、瞬時値か直流の動作点。 */
export function CharacteristicPanel({ point }: { point: SimulationResult | null }) {
  const doc = useLab((s) => s.doc);
  const selection = useLab((s) => s.selection);
  const [chosen, setChosen] = useState<string | null>(null);
  const parts = useMemo(() => doc.components.filter((c) => c.enabled && quantitiesOf(c) !== null && c.kind !== 'opamp'), [doc]);
  // 回路図で選んだ部品を優先する。
  const component = parts.find((c) => c.id === selection[0]) ?? parts.find((c) => c.id === chosen) ?? parts[0];
  const state = component && point?.status === 'ok' ? point.elements[component.id] : undefined;
  const at = state && state.v !== null && state.i !== null
    ? { v: state.v, i: state.i, ...(state.control ? { control: { v: state.control.v ?? 0, i: state.control.i } } : {}) } : null;
  const result = useMemo(() => (component && !isBlind(doc) ? characteristicOf(doc, component.id, at) : null),
    // 動作点の値が変わったときだけ計算し直す。
    [doc, component, at?.v, at?.i, at?.control?.v, at?.control?.i]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!component) return <p className="empty">ダイオードかトランジスタを配置すると、特性曲線を調べられます。</p>;
  if (isBlind(doc)) return <p className="empty">値を伏せた部品か故障のある回路では、特性曲線を使えません。</p>;
  const names = quantitiesOf(component)!;
  const select = (
    <label className="field inline">
      部品
      <select value={component.id} onChange={(e) => { setChosen(e.target.value); useLab.getState().select([e.target.value]); }}>
        {parts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    </label>
  );
  if (!result) return <div className="graph"><div className="graph-controls">{select}<p className="empty">特性曲線は、指数関数モデルで表示します。右欄の「モデル」を切り替えてください。</p></div></div>;

  const transistor = result.device.kind !== 'diode';
  const conditionUnit = result.device.kind === 'bjt' ? 'A' : 'V';
  const conditionName = result.device.kind === 'bjt' ? names.ci! : names.cv!;
  const series: ChartSeries[] = [
    ...result.curves.map((c): ChartSeries => ({
      label: c.control === null ? '特性曲線' : `${conditionName} = ${formatSI(c.control, conditionUnit, 3)}`,
      points: c.points, markers: false, slot: 0, muted: transistor && !c.current,
    })),
    ...(result.load.length > 0 ? [{ label: '直流の負荷線', points: result.load, markers: false, slot: 1 }] : []),
    ...(at ? [{ label: '今の動作点', points: [{ x: at.v, y: at.i }], markers: true }] : []),
  ];
  const region = state ? regionText(component, state) : null;
  return (
    <div className="graph">
      <div className="graph-controls">
        {select}
        {at && (
          <dl className="readouts" data-testid="operating-point">
            <div><dt>{names.v}</dt><dd>{formatSI(at.v, 'V')}</dd></div>
            <div><dt>{names.i}</dt><dd>{formatSI(at.i, 'A')}</dd></div>
            {region && <div><dt>動作領域</dt><dd>{region}</dd></div>}
          </dl>
        )}
        <p className="note">
          負荷線は、この部品以外の回路が許す電圧と電流の組です。{component.kind === 'npn' || component.kind === 'pnp' ? 'ベース電流を今の値に保って求めます。' : ''}
          直流の動作点は、特性曲線と負荷線の交点になります。
        </p>
      </div>
      <Chart title={`${component.label}の特性曲線`} x={{ label: names.v, unit: 'V' }} y={{ label: names.i, unit: 'A' }} series={series} />
    </div>
  );
}
