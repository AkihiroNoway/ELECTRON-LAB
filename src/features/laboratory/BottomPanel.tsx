import { useMemo, useState } from 'react';
import { createRow, type MeasurementRow } from '../../assessment/evaluate';
import { Chart, type ChartSeries } from '../../components/Chart';
import { Formula } from '../../components/Math';
import { newId } from '../../engine/circuit/build';
import { hasAcSource, isDynamic, type SimulationResult } from '../../engine/circuit/types';
import type { AcResult } from '../../engine/ac/simulateAc';
import type { TransientResult } from '../../engine/transient/simulateTransient';
import { formatSI, type Unit } from '../../engine/units/si';
import { db } from '../../storage/db';
import { dateStamp, downloadText } from '../../utils/download';
import { AcPanel } from './AcPanel';
import { buildColumns, isEffective, linearFit, toCsv, type Column } from './columns';
import { CharacteristicPanel } from './CharacteristicPanel';
import { ComparePanel } from './ComparePanel';
import { quantitiesOf } from './device';
import { ScopePanel } from './ScopePanel';
import { useLab } from './store';
import { SweepPanel } from './SweepPanel';

type Tab = 'curve' | 'scope' | 'ac' | 'records' | 'graph' | 'compare' | 'sweep' | 'diagnostics' | 'basis';

export function BottomPanel({ conceal, sim, run, time, ac, rows, context, stepId }: { conceal: boolean; sim: SimulationResult | null; run: TransientResult | null; time: number | null; ac: AcResult | null; rows: MeasurementRow[]; context: string; stepId: string | null }) {
  const dynamic = useLab((s) => isDynamic(s.doc));
  const alternating = useLab((s) => hasAcSource(s.doc));
  const curved = useLab((s) => s.doc.components.some((c) => c.enabled && quantitiesOf(c) !== null && c.kind !== 'opamp'));
  const [chosen, setTab] = useState<Tab | null>(null);
  // 波形の欄は、時間変化のある回路だけに出す。
  const tab: Tab = chosen === null || (chosen === 'scope' && !dynamic) || (chosen === 'ac' && !alternating) || (chosen === 'curve' && !curved) ? (dynamic ? 'scope' : 'records') : chosen;
  const problems = sim?.diagnostics ?? [];
  const columns = useMemo(() => buildColumns(rows), [rows]);
  const tabs: Array<[Tab, string]> = [
    ...(dynamic ? [['scope', '波形'] as [Tab, string]] : []),
    ...(alternating ? [['ac', 'フェーザと電力'] as [Tab, string]] : []),
    ...(curved ? [['curve', '特性曲線'] as [Tab, string]] : []),
    ['records', `測定記録(${rows.length})`],
    ['graph', 'グラフ'],
    ['compare', '記録の比較'],
    ['sweep', '掃引'],
    ['diagnostics', `診断(${problems.length})`],
    ['basis', '計算の根拠'],
  ];

  const record = async () => {
    if (sim?.status !== 'ok') return;
    await db.measurements.put(createRow(newId('m'), Date.now(), context, stepId, useLab.getState().doc, sim, time, ac));
  };

  return (
    <div className="bottom-panel">
      <div className="tabs" role="tablist" aria-label="実験結果">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
        ))}
        <span className="spacer" />
        <button type="button" className="primary" onClick={record} disabled={sim?.status !== 'ok'}>現在の値を記録</button>
      </div>
      <div className="tab-body" role="tabpanel">
        {tab === 'scope' && (conceal ? <p className="empty">予測を記録すると、波形と時間の操作を使えます。</p> : <ScopePanel run={run} />)}
        {tab === 'ac' && (conceal ? <p className="empty">予測を記録すると、フェーザ図と電力を見られます。</p> : <AcPanel ac={ac} />)}
        {tab === 'curve' && (conceal ? <p className="empty">予測を記録すると、特性曲線を見られます。</p> : <CharacteristicPanel point={ac ? dcPoint(ac, sim) : sim} />)}
        {tab === 'records' && <Records rows={rows} columns={columns} />}
        {tab === 'graph' && <Graph rows={rows} columns={columns} />}
        {tab === 'compare' && <ComparePanel rows={rows} columns={columns} />}
        {tab === 'sweep' && <SweepPanel />}
        {tab === 'diagnostics' && <Diagnostics sim={sim} />}
        {tab === 'basis' && <Basis sim={sim} run={run} ac={ac} />}
      </div>
    </div>
  );
}

/** 交流の計算の基準にした、直流の動作点。 */
function dcPoint(ac: AcResult, sim: SimulationResult | null): SimulationResult | null {
  if (!sim || ac.status !== 'ok') return null;
  return { ...sim, elements: Object.fromEntries(Object.entries(ac.dc.elements).map(([id, s]) => [id, { ...s, p: null }])) };
}

export function Records({ rows, columns }: { rows: MeasurementRow[]; columns: Column[] }) {
  if (rows.length === 0) {
    return <p className="empty">まだ記録がありません。条件を決めて「現在の値を記録」を押すと、ここに並びます。</p>;
  }
  return (
    <>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>番号</th>
              {columns.map((c) => <th key={c.key}>{c.label}<br /><small>[{c.unit}]</small></th>)}
              <th><span className="visually-hidden">操作</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row.id}>
                <td>{i + 1}</td>
                {columns.map((c) => {
                  const value = c.get(row);
                  return <td key={c.key} className="num">{value === null ? '-' : formatSI(value, c.unit)}</td>;
                })}
                <td>
                  <button type="button" className="link" onClick={() => db.measurements.delete(row.id)} aria-label={`記録${i + 1}を削除`}>削除</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" onClick={() => downloadText(`electron-lab-${dateStamp()}.csv`, toCsv(rows), 'text/csv;charset=utf-8')}>
        CSVで保存
      </button>
    </>
  );
}

const slopeUnit = (y: Unit, x: Unit): Unit | null => {
  if (y === 'A' && x === 'V') return 'S';
  if (y === 'V' && x === 'A') return 'Ω';
  return y === x ? '' : null;
};

export function Graph({ rows, columns, initial }: {
  rows: MeasurementRow[];
  columns: Column[];
  /** 最初に選ぶ軸。指定すると系列を分けず、近似直線も引かない。 */
  initial?: { x: string; y: string };
}) {
  const [fitted, setFitted] = useState(!initial);
  const pick = (test: (c: Column) => boolean) => columns.find(test)?.key ?? '';
  const [chosen, setChosen] = useState<{ x?: string; y?: string; group?: string }>({});
  const swept = rows.some(isEffective) ? pick((c) => c.key.endsWith('.frequency')) : '';
  const xKey = chosen.x ?? initial?.x ?? (swept || undefined) ?? (pick((c) => c.key.startsWith('v:')) || pick(() => true));
  const yKey = chosen.y ?? initial?.y ?? (pick((c) => /^i:/i.test(c.key)) || pick((c) => c.key !== xKey));
  const groupKey = chosen.group ?? (initial ? '' : undefined) ?? pick((c) => c.role === 'condition' && c.unit === 'Ω');
  const x = columns.find((c) => c.key === xKey);
  const y = columns.find((c) => c.key === yKey);
  const group = columns.find((c) => c.key === groupKey);

  if (rows.length === 0 || !x || !y) return <p className="empty">記録が2件以上あると、関係をグラフで確認できます。</p>;

  const groups = new Map<string, Array<{ x: number; y: number }>>();
  for (const row of rows) {
    const px = x.get(row);
    const py = y.get(row);
    if (px === null || py === null) continue;
    const g = group?.get(row);
    const label = group ? `${group.label.split(' ')[0]} = ${formatSI(g, group.unit)}` : '測定値';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push({ x: px, y: py });
  }
  const unit = slopeUnit(y.unit, x.unit);
  const series: ChartSeries[] = [...groups].map(([label, points]) => ({ label, points, markers: true, fit: (fitted && linearFit(points)) || undefined }));

  const selector = (label: string, value: string, key: 'x' | 'y' | 'group', none = false) => (
    <label className="field inline">
      {label}
      <select value={value} onChange={(e) => setChosen({ ...chosen, [key]: e.target.value })}>
        {none && <option value="">分けない</option>}
        {columns.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
      </select>
    </label>
  );

  return (
    <div className="graph">
      <div className="graph-controls">
        {selector('横軸', xKey, 'x')}
        {selector('縦軸', yKey, 'y')}
        {selector('系列', groupKey, 'group', true)}
        <button type="button" onClick={() => setChosen({ ...chosen, x: yKey, y: xKey })}>軸を入れ替える</button>
        <label className="check"><input type="checkbox" checked={fitted} onChange={(e) => setFitted(e.target.checked)} />近似直線</label>
        {fitted && <dl className="slopes">
          {series.map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>
                {s.fit
                  ? unit === null ? `傾き ${Number(s.fit.slope.toPrecision(4))} ${y.unit}/${x.unit}` : `傾き ${formatSI(s.fit.slope, unit)}`
                  : '傾きを求めるには、横軸の値が2種類以上必要'}
              </dd>
              {s.fit && <dd>縦軸の切片 {formatSI(s.fit.intercept, y.unit)}</dd>}
            </div>
          ))}
        </dl>}
        {fitted && <p className="note">直線は最小二乗法による近似です。</p>}
      </div>
      <Chart title={`${x.label}と${y.label}の関係`} x={{ label: x.label, unit: x.unit }} y={{ label: y.label, unit: y.unit }} series={series} />
    </div>
  );
}

function Diagnostics({ sim }: { sim: SimulationResult | null }) {
  const select = useLab((s) => s.select);
  if (!sim) return <p className="empty">シミュレーションは停止中です。</p>;
  if (sim.diagnostics.length === 0) return <p className="empty">問題は見つかっていません。</p>;
  return (
    <ul className="diagnostics">
      {sim.diagnostics.map((d, i) => (
        <li key={i} className={d.severity}>
          <strong>{d.severity === 'error' ? 'エラー' : '注意'}: {d.message}</strong>
          <p>{d.advice}</p>
          {d.componentIds.length > 0 && (
            <button type="button" onClick={() => select(d.componentIds)}>関係する部品を選択</button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Basis({ sim, run, ac }: { sim: SimulationResult | null; run: TransientResult | null; ac: AcResult | null }) {
  const q = sim?.quality;
  return (
    <div className="basis">
      <dl className="about">
        <dt>分類</dt><dd>理想化された物理モデルの数値解析({ac ? '交流の定常状態' : run ? '時間変化' : '直流定常状態'})</dd>
        <dt>解析方法</dt><dd>修正節点解析(MNA)。各節点の電流則と、電圧源の式を連立して解く。定電圧降下モデルのLEDとダイオードは、導通と非導通を仮定して解き、仮定と矛盾しない解だけを採用する。指数関数モデルとトランジスタは、特性を接線で置き換えて解くことをくり返す(ニュートン法)。</dd>
        {ac && (
          <>
            <dt>交流の計算</dt>
            <dd>正弦波を大きさと位相を持つ複素数(フェーザ)で表し、コンデンサを1/(jωC)、コイルをjωLのインピーダンスとして、複素数の連立方程式を解く。周波数の異なる電源と直流電源は、成分ごとに解いて重ね合わせる。トランジスタ、指数関数モデルのダイオードは、直流の動作点での接線の傾きで置き換えた小信号の近似である。</dd>
          </>
        )}
        {run && !ac && (
          <>
            <dt>時間変化の計算</dt>
            <dd>コンデンサとコイルを、短い時間ごとに抵抗と電圧源へ置き換えて解く(L安定な2次精度のSDIRK法)。刻みは、1歩の誤差の目安が最大値の0.02 %以下になるように自動で変える。{run.samples.length > 0 && `今回の計算は${run.samples.length}点。`}</dd>
          </>
        )}
        <dt>使用する方程式</dt>
        <dd>
          <Formula latex={'\\begin{bmatrix} G & B \\\\ C & D \\end{bmatrix}\\begin{bmatrix} v \\\\ i \\end{bmatrix} = \\begin{bmatrix} I_s \\\\ E \\end{bmatrix}'} block />
        </dd>
        <dt>仮定</dt><dd>抵抗値は温度や電圧によらず一定。導線と閉じたスイッチの抵抗は0。定電圧降下モデルのLEDとダイオードは、導通中の電圧が「順方向電圧 + 導通時の抵抗×電流」になる。オペアンプの入力電流と出力抵抗は0。</dd>
        <dt>無視している現象</dt><dd>温度上昇、公差、ノイズ、寄生容量と寄生インダクタンス、半導体の接合容量と自己発熱、スイッチの切替えにかかる時間、コンデンサの漏れ電流、コイルの磁気飽和。</dd>
        <dt>数値誤差</dt>
        <dd>
          {q
            ? `電流則の相対残差の最大値 ${q.maxRelativeKclResidual.toExponential(1)}、電力収支の相対残差 ${q.relativePowerResidual.toExponential(1)}、条件数の推定値 ${q.conditionEstimate.toExponential(1)}`
            : '有効な解析結果がありません。'}
        </dd>
        <dt>実機との違い</dt>
        <dd>実際の部品には公差、定格、発熱がある。このアプリの結果だけで、実機の安全性や定格への適合を判断してはならない。</dd>
      </dl>
    </div>
  );
}
