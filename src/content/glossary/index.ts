import { glossarySchema, type GlossaryEntry } from '../schema';

const seeds: Array<[string, string, string, string, string[]?]> = [
  ['voltage', '電圧', 'Voltage', '2点間の電位の差。単位はV(ボルト)。1 Cの電荷が1 Vの差を下がると、1 Jのエネルギーを失う。', ['電位差']],
  ['potential', '電位', 'Electric potential', '基準点に対する、その点の電気的な高さ。基準の選び方で値が変わる。'],
  ['current', '電流', 'Electric current', '単位時間に断面を通る電荷の量。単位はA(アンペア)。向きは正の電荷が動く向きと定める。'],
  ['resistance', '抵抗', 'Resistance', '電流の流れにくさ。電圧÷電流で定まる。単位はΩ(オーム)。', ['抵抗値']],
  ['conductance', 'コンダクタンス', 'Conductance', '電流の流れやすさ。抵抗の逆数。単位はS(ジーメンス)。'],
  ['power', '電力', 'Power', '単位時間に変換されるエネルギー。電圧と電流の積。単位はW(ワット)。', ['消費電力', '供給電力']],
  ['node', '節点', 'Node', '導線だけでつながり、電位が等しいひとまとまりの部分。'],
  ['ground', '接地', 'Ground (GND)', '回路の電位を測る基準点。必ずしも大地との接続を意味しない。', ['基準電位']],
  ['series', '直列', 'Series connection', '同じ電流が順に通るつなぎ方。'],
  ['parallel', '並列', 'Parallel connection', '両端がそれぞれ同じ節点につながり、同じ電圧がかかるつなぎ方。'],
  ['equivalent', '合成抵抗', 'Equivalent resistance', '複数の抵抗を、2端子から見て同じ働きをする1本に置き換えたときの抵抗。', ['等価抵抗']],
  ['divider', '分圧', 'Voltage division', '直列の抵抗によって電圧を分けること。', ['分圧回路']],
  ['load', '負荷', 'Load', '回路の出力につながり、電流を取り出すもの。'],
  ['no-load', '無負荷', 'No load', '出力に何もつながず、電流を取り出していない状態。'],
  ['output-resistance', '出力抵抗', 'Output resistance', '出力端子から見た回路の抵抗。電流を取り出したときの電圧低下を決める。'],
  ['internal-resistance', '内部抵抗', 'Internal resistance', '電源や測定器が内部に持つ抵抗。', ['入力抵抗']],
  ['drop', '電圧降下', 'Voltage drop', '電流が抵抗を通ることで、電位が下がること。またはその大きさ。'],
  ['thevenin', 'テブナンの定理', "Thevenin's theorem", '電源と抵抗からなる回路を、2端子から見て1つの電圧源と1つの直列抵抗に置き換えられるという定理。', ['テブナン等価回路']],
  ['mna', '修正節点解析', 'Modified Nodal Analysis (MNA)', '節点電位と一部の枝電流を未知数にして、回路の連立方程式を立てる方法。', ['MNA']],
  ['kcl', '電流則', "Kirchhoff's Current Law (KCL)", '節点に流れ込む電流の和と、流れ出る電流の和が等しいという法則。', ['KCL', 'キルヒホッフの電流則']],
  ['kvl', '電圧則', "Kirchhoff's Voltage Law (KVL)", '閉路を一周した電位差の和が0になるという法則。', ['KVL', 'キルヒホッフの電圧則']],
  ['short', '短絡', 'Short circuit', '2点が、ほぼ0 Ωでつながること。電源の短絡は大電流を生じ、現実には危険である。'],
  ['open', '開放', 'Open circuit', '電流の通り道がない状態。', ['断線']],
  ['ideal-source', '理想電圧源', 'Ideal voltage source', '電流によらず、端子電圧が一定の仮想的な電源。', ['理想電源']],
  ['tolerance', '公差', 'Tolerance', '部品の値として許されるずれの範囲。'],
  ['rating', '定格', 'Rating', '部品を安全に使える電圧、電流、電力などの限度。', ['定格電力']],
  ['tradeoff', 'トレードオフ', 'Trade-off', '一方を良くすると、他方が悪くなる関係。'],
  ['dmm', '測定器', 'Measuring instrument', '電圧計、電流計、抵抗計など。DMMはDigital Multimeter(デジタルマルチメーター)の略。'],
];

export const GLOSSARY: GlossaryEntry[] = seeds.map(([id, term, english, definition, aliases]) =>
  glossarySchema.parse({ id, term, english, definition, aliases }),
);
