import { createDocument } from '../../engine/circuit/build';
import type { CircuitComponent } from '../../engine/circuit/types';
import { part, sourceUnderTest } from '../presets';

/** 値を伏せた電源。起電力6 V、内部抵抗10 Ω。 */
const blackBox = sourceUnderTest(6, 10, 50, true);

/** 12 V、6 kΩ、3 kΩの分圧回路の先に、2 kΩを直列に入れた回路網。 */
const network = (extra: CircuitComponent[] = [], wires: Array<[string, string]> = []) =>
  createDocument(
    'network',
    '等価回路に置き換える回路',
    [
      part('vsource', 'V1', 160, 260, 90, { params: { voltage: 12 }, fixed: true, lockedParams: ['voltage', 'internalResistance'] }),
      part('resistor', 'R1', 280, 120, 0, { params: { resistance: 6000 }, fixed: true, lockedParams: ['resistance'] }),
      part('resistor', 'R2', 400, 260, 90, { params: { resistance: 3000 }, fixed: true, lockedParams: ['resistance'] }),
      part('resistor', 'R3', 520, 120, 0, { params: { resistance: 2000 }, fixed: true, lockedParams: ['resistance'] }),
      part('port', 'OUT', 640, 120, 0, { params: { name: 'OUT' }, fixed: true }),
      part('ground', 'GND1', 160, 400, 0, { fixed: true }),
      ...extra,
    ],
    [['V1.p', 'R1.a'], ['R1.b', 'R2.a'], ['R2.a', 'R3.a'], ['R3.b', 'OUT.t'], ['R2.b', 'V1.n'], ['V1.n', 'GND1.g'], ...wires],
  );
const shorted = network([part('ammeter', 'A1', 640, 260, 90)], [['OUT.t', 'A1.p'], ['A1.n', 'GND1.g']]);

/** 等価回路を組み立てる台。負荷RLは試験条件ごとに変える。 */
const equivalentBench = (extra: CircuitComponent[] = [], wires: Array<[string, string]> = []) =>
  createDocument(
    'equivalent',
    '等価回路の組立て',
    [
      part('port', 'OUT', 520, 120, 0, { params: { name: 'OUT' }, fixed: true }),
      part('resistor', 'RL', 600, 260, 90, { params: { resistance: 4000 }, fixed: true, lockedParams: ['resistance'] }),
      part('voltmeter', 'VM1', 720, 260, 90, { fixed: true }),
      part('ground', 'GND1', 600, 400, 0, { fixed: true }),
      ...extra,
    ],
    [['OUT.t', 'RL.a'], ['RL.b', 'GND1.g'], ['OUT.t', 'VM1.p'], ['VM1.n', 'RL.b'], ...wires],
  );
const thevenin = equivalentBench(
  [part('vsource', 'V1', 240, 260, 90, { params: { voltage: 4 } }), part('resistor', 'R1', 380, 120, 0, { params: { resistance: 4000 } })],
  [['V1.p', 'R1.a'], ['R1.b', 'OUT.t'], ['V1.n', 'GND1.g']],
);
const norton = equivalentBench(
  [part('isource', 'I1', 240, 260, 90, { params: { current: 0.001 } }), part('resistor', 'R1', 380, 260, 90, { params: { resistance: 4000 } })],
  [['I1.p', 'OUT.t'], ['R1.a', 'OUT.t'], ['R1.b', 'GND1.g'], ['I1.n', 'GND1.g']],
);
const loadTest = (load: number, voltage: number) => ({
  label: `負荷${load / 1000} kΩ`,
  overrides: [{ component: 'RL', param: 'resistance', value: load }],
  checks: [
    { type: 'quantity', label: 'OUTの電圧', quantity: { kind: 'portVoltage', port: 'OUT' }, unit: 'V', target: voltage, tolerance: 0.01 },
    { type: 'partCount', label: '抵抗の本数(負荷RLを含む)', kind: 'resistor', max: 2 },
  ],
});

export const m011 = {
  id: 'M011',
  version: 1,
  title: '電源の中身を外から見抜け',
  world: 'W02',
  difficulty: 4,
  prerequisites: ['M004', 'M006'],
  objectives: [
    '負荷を変えた測定から、電源の起電力と内部抵抗を推定できる。',
    '抵抗と電源からなる回路を、テブナンとノートンの等価回路に置き換えられる。',
    '最大の電力を取り出す条件と、効率がよい条件の違いを説明できる。',
  ],
  background:
    '電池や電源装置の中身は見えないが、外からの測定だけで、任意の負荷をつないだときの動作を予測できる。電池が古くなるとモーターが回らなくなる理由も、同じ方法で説明できる。中身を開けずに、電源の性質を見抜こう。',
  fixedConditions: ['電源と抵抗は線形とする。', '測定器は理想とする。', '最初の課題では、V1の起電力と内部抵抗は表示されない。'],
  variables: ['負荷RL', '設計課題では等価回路の電源と抵抗'],
  estimatedMinutes: 40,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '負荷を変えて、電圧と電流を測る',
      lessonStep: 4,
      required: true,
      skills: ['measurement'],
      circuit: blackBox,
      body: '負荷RLを変えて、4種類以上の値で記録しよう。下の「グラフ」で、横軸をA1の電流、縦軸をVM1の電圧、系列を「分けない」にすると、点が1本の直線に並ぶ。',
      records: [{ label: 'RLを変えて、4種類以上を記録', component: 'RL', param: 'resistance', distinct: 4, minMeters: 2 }],
      hints: [
        '電流が増えたとき、電圧がどう変わるかを見る。',
        '端子電圧[V]と電流[A]の組を集める。',
        '端子電圧は $V = E - rI$ に従う。グラフは右下がりの直線になる。',
        '例えばRLを10 Ω、20 Ω、50 Ω、110 Ωにする。',
        '順に3 V・300 mA、4 V・200 mA、5 V・100 mA、5.5 V・50 mAになる。',
      ],
    },
    {
      type: 'numeric',
      id: 's2',
      title: '起電力と内部抵抗を求める',
      lessonStep: 10,
      required: true,
      skills: ['measurement', 'dc'],
      body: 'グラフの傾きと切片、または2組の測定値から計算しよう。',
      questions: [
        {
          id: 'q1', prompt: '起電力(電流が0のときの端子電圧)', unit: 'V', expected: 6, tolerance: 0.02,
          solution: '直線を電流0まで延ばした切片である。4 V・200 mAと5 V・100 mAから、100 mA減ると1 V増えるので、電流0では6 V。',
          pitfalls: [{ value: 5, feedback: '負荷をつないだときの端子電圧である。電流が0になるまで、直線を延ばそう。' }],
        },
        {
          id: 'q2', prompt: '内部抵抗', unit: 'Ω', expected: 10, tolerance: 0.02,
          solution: '傾きの大きさが内部抵抗である。$(5 - 4)/(0.2 - 0.1) = 10$ Ω。',
          pitfalls: [{ value: 20, feedback: '端子電圧÷電流は、負荷の抵抗である。電圧の変化÷電流の変化を求めよう。' }],
        },
        {
          id: 'q3', prompt: '出力端子を短絡したと仮定したときの電流', unit: 'A', expected: 0.6, tolerance: 0.02,
          solution: '$6/10 = 0.6$ A。直線を電圧0まで延ばした点に当たる。実際の電源を短絡して測ってはならない。',
          pitfalls: [{ value: 0.3, feedback: '負荷10 Ωのときの電流である。負荷を0 Ωと考えよう。' }],
        },
      ],
      hints: [
        'グラフの直線と、縦軸、横軸の交点を見る。',
        '電圧の変化[V]と電流の変化[A]を求める。',
        '$V = E - rI$。傾きは $-r$、切片は $E$。',
        '2組の値4 V・200 mAと5 V・100 mAを代入する。',
        '$r = 1/0.1 = 10$ Ω、$E = 5 + 10 \\times 0.1 = 6$ V、短絡電流は0.6 A。',
      ],
    },
    {
      type: 'numeric',
      id: 's3',
      title: '回路網を等価回路に置き換える',
      lessonStep: 11,
      required: true,
      skills: ['dc', 'math'],
      circuit: network(),
      body: '今度は中身の見える回路である。12 V、R1 = 6 kΩ、R2 = 3 kΩの分圧の先に、R3 = 2 kΩがある。OUTと接地の2点から見た等価回路を求めよう。OUTには何もつながっていない。',
      questions: [
        {
          id: 'q1', prompt: 'テブナン等価電圧(OUTを開放したときの電圧)', unit: 'V', expected: 4, tolerance: 0.01,
          solution: 'OUTから電流が流れ出ないので、R3の電圧降下は0。$12 \\times 3/(6+3) = 4$ V。',
          pitfalls: [{ value: 12, feedback: '電源の電圧である。R1とR2による分圧を考えよう。' }],
          simulate: { circuit: network(), quantity: { kind: 'portVoltage', port: 'OUT' } },
        },
        {
          id: 'q2', prompt: 'テブナン等価抵抗(電圧源を0 Vとみなして、OUTから見た抵抗)', unit: 'Ω', expected: 4000, tolerance: 0.01,
          solution: '電圧源を導線に置き換えると、R1とR2は並列で $6 \\parallel 3 = 2$ kΩ。R3を加えて4 kΩ。',
          pitfalls: [
            { value: 5000, feedback: 'R1を通る経路を忘れている。電圧源を導線に置き換えると、R1もR2と並列になる。' },
            { value: 2000, feedback: 'R1とR2の並列だけの値である。直列のR3を加えよう。' },
          ],
          simulate: { circuit: network(), quantity: { kind: 'resistanceBetween', a: 'OUT', b: 'GND' } },
        },
        {
          id: 'q3', prompt: 'ノートン等価電流(OUTを短絡したときの電流)', unit: 'A', expected: 0.001, tolerance: 0.01,
          solution: '$4/4000 = 1$ mA。直接計算しても、R2とR3の並列1.2 kΩから $12/7200 = 1.667$ mA、そのうち3/5がR3へ流れて1 mAとなり、一致する。',
          pitfalls: [{ value: 0.002, feedback: 'R3がない場合の値である。短絡電流はR3を通って流れる。' }],
          simulate: { circuit: shorted, quantity: { kind: 'elementCurrent', component: 'A1' } },
        },
      ],
      hints: [
        'OUTが開放のとき、R3に電流が流れるかを見る。',
        '必要なのは、開放電圧、OUTから見た抵抗、短絡電流の3つである。どれか2つから残りが求まる。',
        '$V_{th} = V_{\\text{開放}}$、$R_{th}$ は電源を0にした抵抗、$I_N = V_{th}/R_{th}$。',
        '$V_{th} = 12 \\times 3/9$、$R_{th} = (6 \\parallel 3) + 2$ kΩ。',
        '$V_{th} = 4$ V、$R_{th} = 4$ kΩ、$I_N = 1$ mA。',
      ],
    },
    {
      type: 'design',
      id: 's4',
      title: '同じ働きをする回路を組み立てる',
      lessonStep: 11,
      required: true,
      skills: ['design', 'dc'],
      circuit: equivalentBench(),
      body: '前の回路網と、外から見て区別できない回路を作ろう。使えるのは、電源と抵抗1本(負荷RLを除く)だけである。電圧源を使っても、電流源を使ってもよい。',
      requirements: ['負荷1 kΩで0.8 V', '負荷4 kΩで2 V', '負荷12 kΩで3 V', '抵抗は負荷RLを含めて2本以下'],
      allowedKinds: ['vsource', 'isource', 'resistor', 'junction'],
      conditions: [loadTest(1000, 0.8), loadTest(4000, 2), loadTest(12000, 3)],
      metrics: [{ label: 'OUTの電圧(負荷4 kΩ)', quantity: { kind: 'portVoltage', port: 'OUT' }, unit: 'V' }],
      modelDesign: 'テブナン等価回路: 4 Vの電圧源と4 kΩを直列にして、OUTと接地の間につなぐ。',
      alternatives: 'ノートン等価回路: 1 mAの電流源と4 kΩを並列にして、OUTと接地の間につなぐ。どの負荷でも、外からの測定では2つを区別できない。ただし内部の消費電力は異なる。無負荷では、テブナン型は0 W、ノートン型は4 mWを消費する。',
      solutions: [thevenin, norton],
      hints: [
        '負荷が大きくなると、OUTの電圧が何Vに近づくかを見る。',
        '前の手順で求めた $V_{th}$、$R_{th}$、$I_N$ を使う。',
        '電圧源なら抵抗を直列、電流源なら抵抗を並列につなぐ。',
        '電圧源を4 V、抵抗を4 kΩにする。電圧源の負極は接地につなぐ。',
        '電圧源の正極、抵抗、OUTの順につなぐ。負荷4 kΩで $4 \\times 4/(4+4) = 2$ Vになる。',
      ],
    },
    {
      type: 'observe',
      id: 's5',
      title: '取り出せる電力が最大になる負荷を探す',
      lessonStep: 13,
      required: true,
      skills: ['measurement', 'design'],
      circuit: sourceUnderTest(6, 10, 50, false),
      body: '最初の電源(6 V、内部抵抗10 Ω)に戻る。下の「掃引」で、RLの抵抗値を1 Ωから100 Ωまで変え、縦軸をRLの電力にしてみよう。最大になる負荷が見つかる。\nその負荷と、それより大きい負荷、小さい負荷の3種類以上を記録する。',
      records: [{ label: 'RLを変えて、3種類以上を記録', component: 'RL', param: 'resistance', distinct: 3, minMeters: 2 }],
      hints: [
        'RLの消費電力が、RLを大きくしたときに増え続けるかを見る。',
        'RLの電力は、RLの電圧と電流の積である。',
        '$P = \\frac{E^2 R_L}{(r + R_L)^2}$。RLが小さすぎると電圧が、大きすぎると電流が小さくなる。',
        '掃引の対象をRLの抵抗値、範囲を1 Ω～100 Ω、縦軸をRLの電力にして実行する。',
        'RL = 10 Ωで最大の900 mWになる。5 Ωでは800 mW、20 Ωでも800 mWである。',
      ],
    },
    {
      type: 'numeric',
      id: 's6',
      title: '最大電力と効率',
      lessonStep: 10,
      required: true,
      skills: ['dc', 'math'],
      body: '6 V、内部抵抗10 Ωの電源について答えよう。効率は、負荷の電力÷起電力が供給する電力とする。',
      questions: [
        {
          id: 'q1', prompt: '負荷に最大の電力を送る負荷抵抗', unit: 'Ω', expected: 10, tolerance: 0.02,
          solution: '$P = E^2R_L/(r+R_L)^2$ を $R_L$ で微分して0とおくと、$R_L = r = 10$ Ω。',
          pitfalls: [],
        },
        {
          id: 'q2', prompt: 'そのときの負荷の電力', unit: 'W', expected: 0.9, tolerance: 0.02,
          solution: '電流は $6/20 = 0.3$ A。$0.3^2 \\times 10 = 0.9$ W。',
          pitfalls: [{ value: 3.6, feedback: '負荷に6 V全部がかかると考えた値である。内部抵抗と半分ずつに分かれる。' }, { value: 1.8, feedback: '起電力が供給する電力の合計である。半分は内部抵抗で熱になる。' }],
          simulate: { circuit: sourceUnderTest(6, 10, 10, false), quantity: { kind: 'elementPower', component: 'RL' } },
        },
        {
          id: 'q3', prompt: '負荷を90 Ωにしたときの効率(0～1の数値)', unit: '', expected: 0.9, tolerance: 0.02,
          solution: '電流が共通なので、効率は $R_L/(r+R_L) = 90/100 = 0.9$。ただし負荷の電力は $0.06^2 \\times 90 = 0.324$ Wに減る。',
          pitfalls: [{ value: 0.5, feedback: '最大電力のときの効率である。負荷90 Ωで計算し直そう。', misconception: 'max-power-max-efficiency' }],
        },
      ],
      hints: [
        '掃引のグラフで、電力が最大になる点を見る。',
        '負荷の電力と、内部抵抗で失われる電力を分けて考える。',
        '$P = I^2R_L$、効率は $\\frac{R_L}{r + R_L}$。',
        '最大電力では $R_L = r$ なので、電流は $6/(10+10)$。',
        '10 Ω、0.9 W、0.9(90 %)。最大電力のときの効率は50 %しかない。',
      ],
    },
    {
      type: 'choice',
      id: 's7',
      title: '最大電力と最大効率',
      lessonStep: 12,
      required: true,
      skills: ['design', 'dc'],
      body: '',
      question: {
        prompt: '電池で動く機器の負荷抵抗を、電池の内部抵抗と等しくする設計が提案された。電池を長持ちさせる目的に合うか。',
        options: [
          { text: '合う。最大の電力を取り出せるので、無駄も最も少ない。', correct: false, misconception: 'max-power-max-efficiency', feedback: '取り出す電力が最大でも、同じ大きさの電力が電池の内部で熱になっている。' },
          { text: '合わない。電池のエネルギーの半分が内部で熱になる。負荷抵抗を内部抵抗より十分に大きくする方が効率がよい。', correct: true, feedback: '正しい。最大電力の条件と、効率のよい条件は異なる。' },
          { text: '合わない。負荷抵抗を内部抵抗より小さくする方が効率がよい。', correct: false, feedback: '負荷を小さくすると電流が増え、内部抵抗での損失の割合はさらに大きくなる。' },
        ],
      },
      explanation: '限られた信号から最大の電力を取り出したい場合(受信アンテナなど)は、抵抗をそろえる。エネルギーを無駄なく使いたい場合(電力の供給、電池)は、内部抵抗に比べて負荷抵抗を十分に大きくする。目的によって、最適な条件は変わる。',
    },
    {
      type: 'explain',
      id: 's8',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['design'],
      body: '',
      prompts: ['中身の分からない電源を、2回の測定だけで表せるのはなぜか。', 'テブナンとノートンの等価回路で、同じになるものと異なるものは何か。', '最大電力を取り出す条件が、効率の面で不利なのはなぜか。'],
      keywords: ['直線', '開放電圧', '内部抵抗', '短絡電流', '等価', '効率'],
      rubric: [
        '線形回路の外部特性が直線になり、直線は2点で決まることを述べた。',
        '端子の電圧と電流は同じだが、内部の消費電力は異なることを述べた。',
        '最大電力では、内部抵抗でも同じ電力が失われることを述べた。',
      ],
      modelAnswer:
        '線形な回路の端子電圧は、電流に対して直線的に変わる。直線は2点で決まるので、2組の測定値から開放電圧と内部抵抗が求まる。テブナンとノートンの等価回路は、どの負荷でも端子の電圧と電流が同じになるが、内部で消費する電力は異なる。負荷抵抗を内部抵抗と等しくすると負荷の電力は最大になるが、同じ電力が内部抵抗で失われ、効率は50 %になる。',
    },
  ],
  explanation: {
    summary: '線形な回路は、2端子から見ると「電圧源と直列抵抗」または「電流源と並列抵抗」と同じ働きをする。等価回路が分かれば、任意の負荷での動作を1回の計算で予測できる。',
    levels: {
      intuitive: '外から見えるのは、電流を多く取り出すほど電圧が下がるという性質だけである。その下がり方が同じなら、中身が違っていても外からは区別できない。',
      highSchool: '電池の端子電圧は $V = E - rI$。電流を変えて2回測れば、連立方程式から $E$ と $r$ が求まる。',
      undergraduate:
        '線形回路の2端子特性は $V = V_{th} - R_{th}I$ で表せる。$V_{th}$ は開放電圧、$R_{th}$ は独立電源を0(電圧源は短絡、電流源は開放)にしたときの抵抗である。ノートン等価回路とは $I_N = V_{th}/R_{th}$ の関係がある。負荷の電力 $P = \\frac{V_{th}^2R_L}{(R_{th}+R_L)^2}$ は $R_L = R_{th}$ で最大値 $\\frac{V_{th}^2}{4R_{th}}$ をとる。',
      advanced:
        '回路方程式 $G\\boldsymbol{v} = \\boldsymbol{i}$ が線形なので、端子電圧は内部電源による分と、端子電流による分の和になる(重ね合わせ)。これが定理の根拠である。従属電源を含む場合は、独立電源だけを0にして、試験電源で抵抗を求める。交流では抵抗をインピーダンスに置き換え、最大電力の条件は $Z_L = Z_{th}^*$ となる。非線形な素子を含む回路では、動作点の近くでだけ近似的に成り立つ。',
      practice:
        '電源装置のデータシートの「負荷変動」は、内部抵抗による電圧の変化を表す。電池は消耗すると内部抵抗が増えるため、無負荷の電圧だけでは残量を判断できない。負荷をつないで測る必要がある。推定のために端子を短絡することは、発熱や破損の危険があるため行わず、負荷を変えた2点の測定から求める。',
    },
    example: [
      '問い: 12 V、R1 = 6 kΩ、R2 = 3 kΩの分圧回路の出力に、R3 = 2 kΩを直列に入れた。負荷4 kΩをつないだときの負荷の電圧を求める。',
      '1. 負荷を外すと、R3に電流は流れない。開放電圧は $12 \\times 3/9 = 4$ V。',
      '2. 電圧源を短絡とみなすと、$R_{th} = (6 \\parallel 3) + 2 = 4$ kΩ。',
      '3. 負荷の電圧は $4 \\times \\frac{4}{4 + 4} = 2$ V。',
      '4. 検算: 元の回路で、R3と負荷の直列6 kΩはR2と並列で2 kΩ。分圧点は $12 \\times 2/8 = 3$ V。負荷は $3 \\times 4/6 = 2$ Vとなり一致する。',
    ],
    formulas: ['thevenin', 'max-power', 'loaded-divider'],
  },
  commonMistakes: [
    '等価抵抗を求めるとき、電圧源を開放(取り外し)と考えてしまう。正しくは短絡(0 V)である。',
    '開放電圧を求めるとき、電流の流れていないR3で電圧が下がると考える。',
    '最大電力の条件が、最も無駄の少ない条件だと考える。',
  ],
  advanced: '自由実験室で「負荷と取り出せる電力」を開き、内部抵抗を5 Ω、10 Ω、20 Ωに変えて掃引を重ねてみよう。最大になる負荷と、最大の電力は、内部抵抗とどのような関係にあるだろうか。',
  relatedUnits: ['W02', 'W04', 'W07', 'W18'],
  reviewQuestions: [
    {
      id: 'r1', prompt: 'ある電池の端子電圧は、0.5 A流すと8.5 V、1.5 A流すと7.5 Vだった。内部抵抗はいくらか。', unit: 'Ω', expected: 1, tolerance: 0.01,
      solution: '$(8.5 - 7.5)/(1.5 - 0.5) = 1$ Ω。起電力は9 V。',
      pitfalls: [{ value: 17, feedback: '端子電圧÷電流は、負荷の抵抗である。変化の比を求めよう。' }, { value: 5, feedback: '端子電圧÷電流は、負荷の抵抗である。変化の比を求めよう。' }],
    },
    {
      id: 'r2', prompt: '開放電圧10 V、等価抵抗50 Ωの回路から取り出せる最大の電力はいくらか。', unit: 'W', expected: 0.5, tolerance: 0.01,
      solution: '$V_{th}^2/(4R_{th}) = 100/200 = 0.5$ W。',
      pitfalls: [{ value: 2, feedback: '$V^2/R$ をそのまま使っている。最大電力のとき、負荷にかかるのは5 Vである。' }],
    },
  ],
};
