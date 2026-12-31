import type { StepOf } from '../content/schema';
import { METER_KINDS, type CircuitDocument, type Fault } from '../engine/circuit/types';
import { simulateDc } from '../engine/dc/simulate';
import { formatSI } from '../engine/units/si';

/** 故障の仮説と、これまでの測定で見つかった矛盾。矛盾がなければnull。 */
export type Findings = Record<string, string | null>;

/** 測定値と仮説の予測値が異なるとみなす、相対的な差と最小の差。 */
const RELATIVE_DIFFERENCE = 0.01;
const ABSOLUTE_DIFFERENCE = 1e-9;

const withFault = (doc: CircuitDocument, component: string | null, fault: Fault | null): CircuitDocument => ({
  ...doc,
  components: doc.components.map(({ fault: _actual, ...c }) => (c.id === component && fault ? { ...c, fault } : c)),
});

/**
 * 現在つないでいる測定器の指示を、各仮説から計算した値と比べる。
 * 正解の一覧とは比べず、「その故障なら、この測定点で何が見えるはずか」だけで判断する。
 * 回路を解析できず、測定値がない場合はnullを返す。
 */
export function compareWithHypotheses(step: StepOf<'diagnose'>, doc: CircuitDocument): Findings | null {
  const observed = simulateDc(doc);
  if (observed.status !== 'ok') return null;
  const meters = doc.components.filter((c) => c.enabled && METER_KINDS.includes(c.kind) && observed.elements[c.id]);
  if (meters.length === 0) return null;

  return Object.fromEntries(
    step.candidates.map((candidate) => {
      const predicted = simulateDc(withFault(doc, candidate.component, candidate.fault));
      if (predicted.status !== 'ok') return [candidate.id, 'この仮説では、回路の値を計算できない状態になるはずである。'];
      for (const m of meters) {
        const [key, unit] = m.kind === 'ammeter' ? (['i', 'A'] as const) : (['v', 'V'] as const);
        const actual = observed.elements[m.id]![key];
        const expected = predicted.elements[m.id]?.[key] ?? null;
        if (actual === null || expected === null) {
          if (actual !== expected) return [candidate.id, `${m.label}の指示の有無が、実際と異なる。`];
          continue;
        }
        const allowed = RELATIVE_DIFFERENCE * Math.max(Math.abs(actual), Math.abs(expected)) + ABSOLUTE_DIFFERENCE;
        if (Math.abs(actual - expected) > allowed) {
          return [candidate.id, `${m.label}は${formatSI(expected, unit)}になるはずだが、測定値は${formatSI(actual, unit)}だった。`];
        }
      }
      return [candidate.id, null];
    }),
  );
}

/** 一度見つかった矛盾は残したまま、新しい測定の結果を加える。 */
export const mergeFindings = (before: Findings, added: Findings): Findings =>
  Object.fromEntries(Object.keys(added).map((id) => [id, before[id] ?? added[id] ?? null]));

export const remaining = (findings: Findings): string[] => Object.keys(findings).filter((id) => findings[id] === null);

export type Verdict =
  | { status: 'correct' }
  /** 測定値と矛盾しないが、ほかの仮説も残っている。 */
  | { status: 'insufficient'; others: number }
  | { status: 'contradicted'; reason: string };

/** 測定値だけを根拠に判定する。当て推量の正解は、根拠が足りないものとして区別する。 */
export function judgeDiagnosis(findings: Findings, choice: string): Verdict {
  const reason = findings[choice];
  if (reason) return { status: 'contradicted', reason };
  const others = remaining(findings).length - 1;
  return others > 0 ? { status: 'insufficient', others } : { status: 'correct' };
}
