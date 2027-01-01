import { beforeEach, describe, expect, it } from 'vitest';
import { PRESETS } from '../../src/content/presets';
import { simulateDc as simulate } from '../../src/engine/dc/simulate';
import { computeWireCurrents } from '../../src/engine/circuit/wireCurrents';
import { COMPONENT_LIBRARY } from '../../src/engine/circuit/library';
import { settledWaveform, simulateAc } from '../../src/engine/ac/simulateAc';
import { simulateTransient, snapshot } from '../../src/engine/transient/simulateTransient';
import { hasAcSource, terminalKey } from '../../src/engine/circuit/types';
import { emptyDocument, useLab } from '../../src/features/laboratory/store';
import { junctionDots, rotate, routeWires, terminalPosition } from '../../src/features/laboratory/geometry';

const lab = () => useLab.getState();
beforeEach(() => lab().load(emptyDocument()));

/** 1 kΩに5 Vを加える回路を、画面と同じ操作で組み立てる。 */
function buildOhm() {
  const v = lab().addComponent('vsource', { x: 100, y: 200 })!;
  const r = lab().addComponent('resistor', { x: 300, y: 100 })!;
  const g = lab().addComponent('ground', { x: 100, y: 320 })!;
  lab().setParam(v, 'voltage', 5);
  lab().setParam(r, 'resistance', 1000);
  lab().connect({ component: v, terminal: 'p' }, { component: r, terminal: 'a' });
  lab().connect({ component: r, terminal: 'b' }, { component: v, terminal: 'n' });
  lab().connect({ component: v, terminal: 'n' }, { component: g, terminal: 'g' });
  return { v, r, g };
}

describe('編集操作', () => {
  it('配置と配線で作った回路を計算でき、移動・回転で結果が変わらない', () => {
    const { r } = buildOhm();
    const current = () => simulate(lab().doc).elements[r]!.i!;
    expect(current()).toBeCloseTo(0.005, 12);
    lab().select([r]);
    lab().moveSelection(140, -60);
    lab().rotateSelection();
    expect(current()).toBeCloseTo(0.005, 12);
  });

  it('元に戻す・やり直しで回路が正確に復元される', () => {
    const { r } = buildOhm();
    const before = lab().doc;
    lab().select([r]);
    lab().deleteSelection();
    expect(lab().doc.wires).toHaveLength(1);
    lab().undo();
    expect(lab().doc).toEqual(before);
    lab().redo();
    expect(lab().doc.components.some((c) => c.id === r)).toBe(false);
  });

  it('連続した値の変更は1回で元に戻り、同じ端子どうしの二重配線は作らない', () => {
    const { v, r } = buildOhm();
    for (const x of [6, 7, 8, 9]) lab().setParam(v, 'voltage', x, true);
    lab().undo();
    expect(lab().doc.components.find((c) => c.id === v)!.params.voltage).toBe(5);
    const count = lab().doc.wires.length;
    lab().connect({ component: r, terminal: 'a' }, { component: v, terminal: 'p' });
    lab().connect({ component: r, terminal: 'a' }, { component: r, terminal: 'a' });
    expect(lab().doc.wires).toHaveLength(count);
  });

  it('配線を分割しても電気的な接続は変わらない', () => {
    const { r } = buildOhm();
    lab().splitWire(lab().doc.wires[0]!.id, { x: 200, y: 100 });
    expect(lab().doc.wires).toHaveLength(4);
    expect(simulate(lab().doc).elements[r]!.i).toBeCloseTo(0.005, 12);
  });

  it('固定された部品と、使用が制限された部品を守る', () => {
    const id = lab().addComponent('vsource', { x: 0, y: 0 })!;
    lab().change((d) => ({ ...d, components: d.components.map((c) => ({ ...c, fixed: true, lockedParams: ['voltage'] })) }));
    lab().setRestriction({ allowedKinds: ['resistor'], partDefaults: [{ kind: 'resistor', params: { resistance: 100 }, locked: true }] });
    const before = lab().doc.components[0]!.params.voltage;
    lab().setParam(id, 'voltage', 99);
    lab().select([id]);
    lab().deleteSelection();
    expect(lab().doc.components[0]!.params.voltage).toBe(before);
    expect(lab().addComponent('vsource', { x: 0, y: 0 })).toBeNull();
    const r = lab().addComponent('resistor', { x: 0, y: 0 })!;
    lab().setParam(r, 'resistance', 5);
    expect(lab().doc.components.find((c) => c.id === r)!.params.resistance).toBe(100);
  });

  it('値を2,000回変えても毎回正しく計算できる', () => {
    const { v, r } = buildOhm();
    for (let k = 1; k <= 2000; k++) {
      lab().setParam(v, 'voltage', k / 10, true);
      expect(simulate(lab().doc).elements[r]!.i).toBeCloseTo(k / 10_000, 10);
    }
  });
});

describe('配線の描画', () => {
  it('3つ以上の導体が集まる端子に黒丸を付け、2つだけの端子には付けない', () => {
    const doc = PRESETS.find((p) => p.id === 'ohm')!.circuit;
    const sim = simulate(doc);
    const net = (key: string) => String(sim.terminalNode[key] ?? key);
    const dots = junctionDots(routeWires(doc, net), doc, net);
    const at = (label: string, terminal: string) => terminalPosition(doc.components.find((c) => c.label === label)!, terminal);
    expect(dots).toContainEqual(at('R1', 'a')); // 電流計、R1、電圧計が集まる。
    expect(dots).not.toContainEqual(at('V1', 'p')); // 電源と電流計だけ。
  });

  it('4回の回転で元の座標に戻る', () => {
    let p = { x: 40, y: 20 };
    for (let i = 0; i < 4; i++) p = rotate(p, 90);
    expect(p).toEqual({ x: 40, y: 20 });
  });

  it.each(PRESETS.map((p) => [p.id, p] as const))('%s: 経路は両端の端子を水平・垂直の線で結ぶ', (_, preset) => {
    const doc = preset.circuit;
    const sim = simulate(doc);
    const routes = routeWires(doc, (key) => String(sim.terminalNode[key] ?? key));
    expect(routes).toHaveLength(doc.wires.length);
    const byId = new Map(doc.components.map((c) => [c.id, c]));
    for (const w of doc.wires) {
      const { points } = routes.find((r) => r.id === w.id)!;
      expect(points[0]).toEqual(terminalPosition(byId.get(w.from.component)!, w.from.terminal));
      expect(points.at(-1)).toEqual(terminalPosition(byId.get(w.to.component)!, w.to.terminal));
      for (let i = 1; i < points.length; i++) {
        expect(points[i]!.x === points[i - 1]!.x || points[i]!.y === points[i - 1]!.y).toBe(true);
      }
    }
  });

  it.each(PRESETS.map((p) => [p.id, p] as const))('%s: 導線の電流は各端子で部品の電流とつり合う', (_, preset) => {
    const doc = preset.circuit;
    // 実効値は足し算できないため、交流は1周期の途中の瞬時値で調べる。
    // 状態が切り替わる回路と発振回路には定常状態の解がないため、時間変化の途中の値で調べる。
    const sim = ['schmitt', 'relaxation', 'wien'].includes(preset.id)
      ? snapshot(simulateTransient(doc), doc, 0.00337)
      : hasAcSource(doc) ? snapshot(settledWaveform(simulateAc(doc), 0.01), doc, 0.00337) : simulate(doc);
    expect(sim.status).toBe('ok');
    const currents = computeWireCurrents(doc, sim);
    const leaving = (key: string) =>
      doc.wires.reduce((sum, w) => {
        if (terminalKey(w.from.component, w.from.terminal) === key) return sum + currents[w.id]!;
        if (terminalKey(w.to.component, w.to.terminal) === key) return sum - currents[w.id]!;
        return sum;
      }, 0);
    for (const c of doc.components) {
      if (c.kind === 'ground') continue; // 接地は電流の戻り道になり得るため対象外。
      const s = sim.elements[c.id];
      const i = s?.i ?? 0;
      const terminals = COMPONENT_LIBRARY[c.kind].terminals;
      // 3端子の部品では、残りの端子(エミッタかソース)から、流れ込んだ電流の合計が出る。オペアンプの入力には流れない。
      const control = s?.control?.i ?? 0;
      const expected = terminals.length === 2 ? [-i, i] : c.kind === 'opamp' ? [-i, 0, 0] : terminals.length === 3 ? [-i, -control, i + control] : [0];
      terminals.forEach((t, k) => expect(leaving(terminalKey(c.id, t.id))).toBeCloseTo(expected[k]!, 9));
    }
  });
});
