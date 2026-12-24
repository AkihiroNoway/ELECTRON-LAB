import { describe, expect, it } from 'vitest';
import { compileCircuit } from '../../src/engine/circuit/netlist';
import { equivalentResistance } from '../../src/engine/dc/equivalent';
import { simulateDc } from '../../src/engine/dc/simulate';
import { AM, circuit, divider, G, I, OM, R, V, VM } from '../helpers';

/**
 * 期待値は仕様書の数値、または手計算した分数値を直接書く。
 * 実装と同じ式をテスト内で再計算しない。
 * 許容誤差: 条件数が10^4以下の回路では倍精度の丸め誤差は相対1e-12程度なので、余裕を見て相対1e-9とする。
 */
const near = (actual: number | null | undefined, expected: number) => {
  expect(actual).not.toBeNull();
  expect(Math.abs(actual! - expected)).toBeLessThanOrEqual(1e-9 * Math.max(Math.abs(expected), 1e-9));
};

describe('オームの法則と電力(Mission 001)', () => {
  const single = (vs: number, r: number) =>
    simulateDc(circuit([V('V1', vs), R('R1', r), G()], [['V1.p', 'R1.a'], ['R1.b', 'V1.n'], ['V1.n', 'G.g']]));

  it('5 V・1000 Ωで5 mA・25 mW', () => {
    const r = single(5, 1000);
    expect(r.status).toBe('ok');
    near(r.elements.R1!.i, 0.005);
    near(r.elements.R1!.p, 0.025);
  });

  it('電圧を2倍にすると電流は2倍、電力は4倍', () => {
    const r = single(10, 1000);
    near(r.elements.R1!.i, 0.01);
    near(r.elements.R1!.p, 0.1);
  });

  it('受動符号規約: 電源の電力は負(供給)、電流は正極から外へ出る', () => {
    const r = single(5, 1000);
    near(r.elements.V1!.i, -0.005);
    near(r.elements.V1!.p, -0.025);
  });
});

describe('直列・並列', () => {
  it('直列: 100 Ω + 200 Ω + 300 Ωに6 Vで10 mA、電圧は1 V・2 V・3 V', () => {
    const r = simulateDc(
      circuit(
        [V('V1', 6), R('R1', 100), R('R2', 200), R('R3', 300), G()],
        [['V1.p', 'R1.a'], ['R1.b', 'R2.a'], ['R2.b', 'R3.a'], ['R3.b', 'V1.n'], ['V1.n', 'G.g']],
      ),
    );
    near(r.elements.R1!.i, 0.01);
    near(r.elements.R1!.v, 1);
    near(r.elements.R2!.v, 2);
    near(r.elements.R3!.v, 3);
  });

  it('並列とKCL(Mission 006の数値): 12 Vに1k・2k・3kで12・6・4 mA、合計22 mA・264 mW', () => {
    const r = simulateDc(
      circuit(
        [V('V1', 12), R('R1', 1000), R('R2', 2000), R('R3', 3000), G()],
        [
          ['V1.p', 'R1.a'], ['R1.a', 'R2.a'], ['R2.a', 'R3.a'],
          ['V1.n', 'R1.b'], ['R1.b', 'R2.b'], ['R2.b', 'R3.b'], ['V1.n', 'G.g'],
        ],
      ),
    );
    near(r.elements.R1!.i, 0.012);
    near(r.elements.R2!.i, 0.006);
    near(r.elements.R3!.i, 0.004);
    near(r.elements.V1!.i, -0.022);
    near(r.elements.V1!.p, -0.264);
  });

  it('抵抗計: 100 Ω 2本の並列は50 Ω、1k・2k・3kの並列は6000/11 Ω', () => {
    const two = simulateDc(
      circuit([R('R1', 100), R('R2', 100), OM('M')], [['M.p', 'R1.a'], ['R1.a', 'R2.a'], ['M.n', 'R1.b'], ['R1.b', 'R2.b']]),
    );
    expect(two.status).toBe('ok');
    expect(two.ohmReadings.M!.status).toBe('value');
    near((two.ohmReadings.M as { ohms: number }).ohms, 50);

    const three = simulateDc(
      circuit(
        [R('R1', 1000), R('R2', 2000), R('R3', 3000), OM('M')],
        [['M.p', 'R1.a'], ['R1.a', 'R2.a'], ['R2.a', 'R3.a'], ['M.n', 'R1.b'], ['R1.b', 'R2.b'], ['R2.b', 'R3.b']],
      ),
    );
    near((three.ohmReadings.M as { ohms: number }).ohms, 6000 / 11);
  });
});

describe('分圧と負荷効果', () => {
  it('Mission 003: 5 V・3 kΩ・2 kΩで2 V、1 mA', () => {
    const r = simulateDc(divider(5, 3000, 2000));
    near(r.elements.R2!.v, 2);
    near(r.elements.V1!.i, -0.001);
    near(r.nodeVoltages[r.terminalNode['OUT:t']!], 2);
  });

  it('Mission 004: 2 kΩの負荷で1.25 V、電源1.25 mA、負荷0.625 mA', () => {
    const doc = divider(5, 3000, 2000);
    doc.components.push(R('RL', 2000));
    doc.wires.push(
      { id: 'x1', from: { component: 'RL', terminal: 'a' }, to: { component: 'OUT', terminal: 't' } },
      { id: 'x2', from: { component: 'RL', terminal: 'b' }, to: { component: 'G', terminal: 'g' } },
    );
    const r = simulateDc(doc);
    near(r.elements.RL!.v, 1.25);
    near(r.elements.V1!.i, -0.00125);
    near(r.elements.RL!.i, 0.000625);
  });

  it('テブナン等価: 出力抵抗は1.2 kΩで、等価回路に負荷をつないだ結果が元の回路と一致する', () => {
    const { netlist } = compileCircuit(divider(5, 3000, 2000));
    const rth = equivalentResistance(netlist, netlist.terminalNode['OUT:t']!, netlist.ground!);
    expect(rth.status).toBe('value');
    near((rth as { ohms: number }).ohms, 1200);

    const equivalent = simulateDc(
      circuit([V('VT', 2, 1200), R('RL', 2000), G()], [['VT.p', 'RL.a'], ['RL.b', 'VT.n'], ['VT.n', 'G.g']]),
    );
    near(equivalent.elements.RL!.v, 1.25);
  });
});

describe('複数電源と一般的な回路網', () => {
  it('ブリッジ回路: 平衡時(100:200 = 150:300)は中央の電流が0', () => {
    const r = simulateDc(bridge(100, 200, 150, 300, 47));
    expect(Math.abs(r.elements.R5!.i!)).toBeLessThan(1e-15);
  });

  it('非平衡ブリッジ: 手計算した分数解と一致する', () => {
    // R1=1, R2=2, R3=2, R4=1, R5=1 Ω、7 V。節点方程式の解は Va=4 V, Vb=3 V、中央電流1 A、全電流5 A。
    const r = simulateDc(bridge(1, 2, 2, 1, 1, 7));
    near(r.elements.R5!.i, 1);
    near(r.elements.R2!.v, 4);
    near(r.elements.R4!.v, 3);
    near(r.elements.V1!.i, -5);
  });

  it('重ね合わせ: 2電源の結果が、電源を1つずつ残した結果の和になる', () => {
    const build = (v: number, i: number) =>
      simulateDc(
        circuit(
          [V('V1', v), I('I1', i), R('R1', 1000), R('R2', 2000), G()],
          [['V1.p', 'R1.a'], ['R1.b', 'R2.a'], ['R2.b', 'G.g'], ['V1.n', 'G.g'], ['I1.p', 'R2.a'], ['I1.n', 'G.g']],
        ),
      ).elements.R2!.v!;
    // 電圧源のみ: 9 * 2/3 = 6 V。電流源のみ: 3 mA * (2000/3) Ω = 2 V。
    near(build(9, 0), 6);
    near(build(0, 0.003), 2);
    near(build(9, 0.003), 8);
  });

  it('内部抵抗: 9 V・10 Ωの電源に80 Ωで、端子電圧8 V・100 mA', () => {
    const r = simulateDc(circuit([V('V1', 9, 10), R('R1', 80), G()], [['V1.p', 'R1.a'], ['R1.b', 'V1.n'], ['V1.n', 'G.g']]));
    near(r.elements.V1!.v, 8);
    near(r.elements.R1!.i, 0.1);
  });
});

describe('測定器', () => {
  const measured = (am: object, vm: object) =>
    simulateDc(
      circuit(
        [V('V1', 5), AM('A1', { ...am }), R('R1', 1000), VM('M1', { ...vm }), G()],
        [['V1.p', 'A1.p'], ['A1.n', 'R1.a'], ['R1.b', 'V1.n'], ['V1.n', 'G.g'], ['M1.p', 'R1.a'], ['M1.n', 'R1.b']],
      ),
    );

  it('理想測定器は回路に影響を与えない', () => {
    const r = measured({}, {});
    near(r.elements.A1!.i, 0.005);
    near(r.elements.M1!.v, 5);
    near(r.elements.M1!.i, 0);
  });

  it('非理想電流計: 内部抵抗250 Ωで5 mAが4 mAに減る', () => {
    near(measured({ ideal: false, internalResistance: 250 }, {}).elements.A1!.i, 0.004);
  });

  it('非理想電圧計: 1 kΩ・1 kΩの分圧を1 kΩの電圧計で測ると、1/2ではなく1/3になる', () => {
    const doc = divider(6, 1000, 1000);
    doc.components.push(VM('M1', { ideal: false, internalResistance: 1000 }));
    doc.wires.push(
      { id: 'x1', from: { component: 'M1', terminal: 'p' }, to: { component: 'R2', terminal: 'a' } },
      { id: 'x2', from: { component: 'M1', terminal: 'n' }, to: { component: 'R2', terminal: 'b' } },
    );
    near(simulateDc(doc).elements.M1!.v, 2);
  });
});

function bridge(r1: number, r2: number, r3: number, r4: number, r5: number, vs = 10) {
  return circuit(
    [V('V1', vs), R('R1', r1), R('R2', r2), R('R3', r3), R('R4', r4), R('R5', r5), G()],
    [
      ['V1.p', 'R1.a'], ['V1.p', 'R3.a'], ['R1.b', 'R2.a'], ['R3.b', 'R4.a'],
      ['R2.b', 'G.g'], ['R4.b', 'G.g'], ['V1.n', 'G.g'], ['R5.a', 'R1.b'], ['R5.b', 'R3.b'],
    ],
  );
}
