import type { StaticElement, StaticNetlist } from '../circuit/netlist';
import type { Diagnostic } from '../circuit/types';
import { solveNetlist, type NetElement, type NetSolution } from './solveNetlist';

type Led = Extract<StaticElement, { type: 'D' }>;

/** 導通と非導通の組合せを全部調べるため、個数を制限する(2の8乗で256通り)。 */
export const MAX_LEDS = 8;

/** 境界(i = 0、v = VF)の近くで、丸め誤差により誤判定しないための余裕。 */
const RELATIVE_SLACK = 1e-9;
const VOLTAGE_SLACK = 1e-12;
const CURRENT_SLACK = 1e-15;

/**
 * 定電圧降下モデルのLEDを含む回路を解く。
 * 各LEDの導通・非導通を仮定して線形回路として解き、仮定と矛盾しない解だけを採用する。
 * 解がない、または2つ以上ある場合は、値を1つに決めずエラーを返す。
 *
 * previousは、時間変化の計算で直前の時刻の解。導通していたLEDと、反復の初期値に使う電位を引き継ぐ。
 * 同じ状態のまま矛盾がなければ、その解を続ける(ほかの組合せは、状態が変わるときだけ調べる)。
 */
export function solveWithLeds(netlist: StaticNetlist, previous?: Pick<NetSolution, 'conducting' | 'localVoltages'>, outputs?: ReadonlyMap<string, number>): NetSolution {
  const leds = netlist.elements.filter((e): e is Led => e.type === 'D');
  const linear = (on: ReadonlySet<string>) =>
    solveNetlist({
      ...netlist,
      elements: netlist.elements.map((e): NetElement =>
        e.type !== 'D'
          ? e
          : on.has(e.id)
            ? { id: e.id, type: 'V', n1: e.n1, n2: e.n2, emf: e.vf, rs: e.rd }
            : { id: e.id, type: 'OPEN', n1: e.n1, n2: e.n2 },
      ),
    }, { start: previous?.localVoltages, ...(outputs ? { outputs } : {}) });

  if (previous?.conducting && leds.length > 0) {
    const same = linear(previous.conducting);
    if (same.status === 'ok' && isConsistent(leds, previous.conducting, same)) return { ...same, conducting: previous.conducting };
  }

  const allOff = linear(new Set());
  if (leds.length === 0) return { ...allOff, conducting: new Set() };

  const fail = (code: Diagnostic['code'], message: string, advice: string): NetSolution => ({
    status: 'error',
    diagnostics: [{ code, severity: 'error', message, advice, componentIds: leds.map((d) => d.id) }],
    nodeVoltages: allOff.nodeVoltages.map(() => null),
    elements: {},
    islandOf: allOff.islandOf,
    localVoltages: [],
    quality: null,
  });
  if (leds.length > MAX_LEDS) {
    return fail('LED_TOO_MANY', `定電圧降下モデルのLEDとダイオードが${leds.length}個あります。計算できるのは${MAX_LEDS}個までです。`, '数を減らすか、指数関数モデルに切り替えてください。');
  }

  let found: NetSolution | null = null;
  let solvable = false;
  let unconverged: NetSolution | null = null;
  for (let mask = 0; mask < 2 ** leds.length; mask++) {
    const on = new Set(leds.filter((_, k) => mask & (1 << k)).map((d) => d.id));
    const solution = mask === 0 ? allOff : linear(on);
    if (solution.status === 'error') {
      if (solution.diagnostics.some((d) => d.code === 'NOT_CONVERGED')) unconverged = solution;
      continue;
    }
    solvable = true;
    if (!isConsistent(leds, on, solution)) continue;
    if (found === null) found = { ...solution, conducting: on };
    else if (!sameState(found, solution)) {
      return fail(
        'LED_NOT_UNIQUE',
        'ダイオードどうしの電流の分かれ方を1つに決められません。',
        '順方向電圧が同じダイオードかLEDを並列にしています。1個ごとに抵抗を直列に入れてください。現実の回路でも、わずかな特性の差で電流が一方に偏ります。',
      );
    }
  }
  if (found) return found;
  // 計算の失敗を、「解がない回路」と取り違えない。
  if (unconverged) return unconverged;
  // LEDの状態に関係なく解けない回路では、短絡などの本来の原因を示す。
  if (!solvable && allOff.status === 'error') return allOff;
  return fail(
    'LED_NO_SOLUTION',
    'LEDまたはダイオードの電流を決められません。',
    '直列に、電流を制限する抵抗を入れてください。電流源を使う場合は、向き(アノードからカソード)を確認してください。',
  );
}

function isConsistent(leds: Led[], on: ReadonlySet<string>, solution: NetSolution): boolean {
  const currents = Object.values(solution.elements).map((s) => Math.abs(s.i ?? 0));
  const currentSlack = CURRENT_SLACK + RELATIVE_SLACK * currents.reduce((max, i) => Math.max(max, i), 0);
  const floating: Array<{ from: number; to: number; limit: number }> = [];
  for (const d of leds) {
    const { v, i } = solution.elements[d.id]!;
    if (on.has(d.id)) {
      if (i! < -currentSlack) return false;
    } else if (v !== null) {
      if (v > d.vf * (1 + RELATIVE_SLACK) + VOLTAGE_SLACK) return false;
    } else {
      floating.push({ from: d.n2, to: d.n1, limit: d.vf });
    }
  }
  return floating.length === 0 || floatingVoltagesExist(floating, solution);
}

/**
 * 非導通のLEDだけでつながった部分どうしの電位差は、1つに決まらない。
 * すべてのLEDでv <= VFとなる電位の割り当てがあるかを、差分制約の負閉路の有無で調べる。
 */
function floatingVoltagesExist(leds: Array<{ from: number; to: number; limit: number }>, solution: NetSolution): boolean {
  const { islandOf, localVoltages } = solution;
  const edges = leds.map(({ from, to, limit }) => ({
    from: islandOf[from]!,
    to: islandOf[to]!,
    // 島の基準電位どうしの差に対する上限へ直す。
    limit: limit - (localVoltages[to]! - localVoltages[from]!),
  }));
  const distance = new Map<number, number>();
  for (const e of edges) distance.set(e.from, 0).set(e.to, 0);
  const slack = VOLTAGE_SLACK + RELATIVE_SLACK * leds.reduce((max, d) => Math.max(max, d.limit), 0);
  for (let round = 0; round <= distance.size; round++) {
    let changed = false;
    for (const e of edges) {
      const candidate = distance.get(e.from)! + e.limit;
      if (candidate < distance.get(e.to)! - slack) {
        distance.set(e.to, candidate);
        changed = true;
      }
    }
    if (!changed) return true;
  }
  return false;
}

function sameState(a: NetSolution, b: NetSolution): boolean {
  const scale = (key: 'v' | 'i') =>
    Math.max(...[a, b].flatMap((s) => Object.values(s.elements).map((e) => Math.abs(e[key] ?? 0))), 0);
  const [v, i] = [scale('v') * 1e-7 + 1e-10, scale('i') * 1e-7 + 1e-13];
  return Object.keys(a.elements).every((id) => {
    const [x, y] = [a.elements[id]!, b.elements[id]!];
    // 非導通で電圧が定まらない状態と、導通して電流が0の状態は、電流が同じなら同じ動作とみなす。
    return Math.abs((x.i ?? 0) - (y.i ?? 0)) <= i && (x.v === null || y.v === null || Math.abs(x.v - y.v) <= v);
  });
}
