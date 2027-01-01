import { useMemo, useState } from 'react';
import { runSweep, sweepOutputs, sweepTargets, sweepValues, type SweepScale } from '../../assessment/sweep';
import { Chart } from '../../components/Chart';
import { validateParam } from '../../engine/circuit/library';
import { hasAcSource, isBlind, isDynamic } from '../../engine/circuit/types';
import { formatSI, parseQuantity } from '../../engine/units/si';
import { dateStamp, downloadText } from '../../utils/download';
import { tableCsv } from './columns';
import { useLab } from './store';

const POINTS = 61;
/** グラフで記号と線種を区別できる系列の数。 */
const MAX_FAMILY = 3;

interface Settings {
  target?: string;
  output?: string;
  from?: string;
  to?: string;
  scale?: SweepScale;
  family?: string;
  familyValues?: string;
}

/** 部品定数を連続的に変えて、結果の変化を調べる。回路を編集すると結果も更新される。 */
export function SweepPanel() {
  const doc = useLab((s) => s.doc);
  const [set, setSettings] = useState<Settings>({});
  const change = (next: Settings) => setSettings((s) => ({ ...s, ...next }));
  const blind = isBlind(doc);
  const targets = useMemo(() => sweepTargets(doc), [doc]);
  const outputs = useMemo(() => sweepOutputs(doc), [doc]);
  const target = targets.find((t) => t.key === set.target) ?? targets.find((t) => t.param === 'frequency') ?? targets.find((t) => t.param === 'resistance') ?? targets[0];
  const output = outputs.find((o) => o.key === set.output) ?? outputs.find((o) => o.unit === 'dB') ?? outputs.find((o) => o.unit === 'A') ?? outputs[0];

  if (blind) return <p className="empty">値を伏せた部品か故障のある回路では、掃引を使えません。測定器で調べてください。</p>;
  if (!target || !output) return <p className="empty">変えられる部品がありません。抵抗や電源を配置すると、掃引できます。</p>;

  const { slider } = target.spec;
  const scale = set.scale ?? slider.scale;
  const fromText = set.from ?? formatSI(slider.min, target.unit);
  const toText = set.to ?? formatSI(slider.max, target.unit);
  const others = targets.filter((t) => t.key !== target.key);
  const family = others.find((t) => t.key === set.family);

  const read = (text: string, t: typeof target): number | string => {
    const parsed = parseQuantity(text, t.unit);
    return parsed.ok ? (validateParam(t.spec, parsed.value) ?? parsed.value) : parsed.error;
  };
  const from = read(fromText, target);
  const to = read(toText, target);
  const familyTexts = (set.familyValues ?? '').split(/[,、]/).map((s) => s.trim()).filter(Boolean);
  const familyValues = family ? familyTexts.map((s) => read(s, family)) : [];
  const problem =
    typeof from === 'string' ? from
      : typeof to === 'string' ? to
        : from >= to ? '終わりの値は、始めの値より大きくしてください。'
          : scale === 'log' && from <= 0 ? '対数目盛りでは、始めの値を0より大きくしてください。'
            : familyValues.length > MAX_FAMILY ? `重ねる値は${MAX_FAMILY}個までにしてください。`
              : familyValues.find((v): v is string => typeof v === 'string') ?? null;

  const values = problem === null ? sweepValues(from as number, to as number, POINTS, scale) : [];
  const runs = problem === null
    ? (family && familyValues.length > 0 ? (familyValues as number[]) : [null]).map((v) => ({
        label: v === null ? output.label : `${family!.label} = ${formatSI(v, family!.unit)}`,
        ...runSweep(doc, target, values, output.quantity, v === null ? [] : [{ component: family!.component, param: family!.param, value: v }]),
        phase: output.phase ? runSweep(doc, target, values, output.phase, v === null ? [] : [{ component: family!.component, param: family!.param, value: v }]).points : [],
      }))
    : [];
  const skipped = runs.reduce((sum, r) => sum + r.skipped, 0);
  const usable = runs.filter((r) => r.points.length > 0);

  const select = (label: string, value: string, items: Array<{ key: string; label: string }>, onChange: (value: string) => void, none?: string) => (
    <label className="field inline">
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {none && <option value="">{none}</option>}
        {items.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}
      </select>
    </label>
  );
  const input = (label: string, value: string, onChange: (value: string) => void, placeholder?: string) => (
    <label className="field inline">
      {label}
      <input type="text" size={8} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );

  const save = () => {
    const sets = [
      ...runs.map((r) => ({ name: `${r.label} ${output.label}[${output.unit}]`, points: r.points })),
      ...(output.phase ? runs.map((r) => ({ name: `${r.label} 位相[°]`, points: r.phase })) : []),
    ];
    const header = [`${target.label}[${target.unit}]`, ...sets.map((s) => s.name)];
    const maps = sets.map((s) => new Map(s.points.map((p) => [p.x, p.y])));
    downloadText(`electron-lab-sweep-${dateStamp()}.csv`, tableCsv([header, ...values.map((x) => [x, ...maps.map((m) => m.get(x))])]), 'text/csv;charset=utf-8');
  };

  return (
    <div className="graph sweep">
      <div className="graph-controls">
        {/* 対象を変えたら、範囲もその部品定数の標準に戻す。 */}
        {select('変える量', target.key, targets, (key) => setSettings({ target: key, ...(set.output ? { output: set.output } : {}) }))}
        {input('始め', fromText, (v) => change({ from: v }))}
        {input('終わり', toText, (v) => change({ to: v }))}
        {select('間隔', scale, [{ key: 'linear', label: '等間隔' }, { key: 'log', label: '等比(対数目盛り)' }], (v) => change({ scale: v as SweepScale }))}
        {select('縦軸', output.key, outputs, (key) => change({ output: key }))}
        {select('重ねる条件', family?.key ?? '', others, (key) => change({ family: key, familyValues: '' }), 'なし')}
        {family && input('値(3個まで)', set.familyValues ?? '', (v) => change({ familyValues: v }), '例: 5, 10, 20')}
        {problem && <p className="error-text" role="alert">{problem}</p>}
        {usable.length > 0 && (
          <dl className="slopes">
            {usable.map((r) => {
              const max = r.points.reduce((a, b) => (b.y > a.y ? b : a));
              const min = r.points.reduce((a, b) => (b.y < a.y ? b : a));
              return (
                <div key={r.label}>
                  <dt>{r.label}</dt>
                  <dd>最大 {formatSI(max.y, output.unit)}({formatSI(max.x, target.unit, 3)}のとき)</dd>
                  <dd>最小 {formatSI(min.y, output.unit)}({formatSI(min.x, target.unit, 3)}のとき)</dd>
                </div>
              );
            })}
          </dl>
        )}
        <p className="note">現在の回路の値は変えずに、{POINTS}点を計算します。最大と最小は、計算した点の中の値です。</p>
        {hasAcSource(doc)
          ? <p className="note">交流の定常状態を計算しています。位相は、最初の交流電源を基準にします。</p>
          : isDynamic(doc) && <p className="note">コンデンサかコイルがあるため、十分に時間がたった後(定常状態)の値を計算しています。</p>}
        {skipped > 0 && <p className="note">計算できない点が{skipped}個あり、除いています。</p>}
        <button type="button" onClick={save} disabled={usable.length === 0}>CSVで保存</button>
      </div>
      {usable.length > 0 && (
        <Chart
          title={`${target.label}と${output.label}の関係(掃引)`}
          x={{ label: target.label, unit: target.unit }}
          y={{ label: output.label, unit: output.unit }}
          height={200}
          {...(output.phase ? { width: 400 } : {})}
          logX={scale === 'log'}
          series={usable.map((r) => ({ label: r.label, points: r.points, markers: false }))}
        />
      )}
      {output.phase && usable.some((r) => r.phase.length > 0) && (
        <Chart
          title={`${target.label}と位相の関係(掃引)`}
          x={{ label: target.label, unit: target.unit }}
          y={{ label: '位相', unit: '°' }}
          height={200}
          width={400}
          logX={scale === 'log'}
          series={usable.map((r) => ({ label: r.label, points: r.phase, markers: false }))}
        />
      )}
      {usable.length === 0 && problem === null && <p className="empty">この回路では値を計算できません。「診断」で原因を確認してください。</p>}
    </div>
  );
}
