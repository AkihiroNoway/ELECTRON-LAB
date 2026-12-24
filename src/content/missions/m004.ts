import { dividerCircuit, part } from '../presets';

const base = dividerCircuit(3000, 2000);
const loaded = dividerCircuit(
  3000,
  2000,
  [part('resistor', 'RL', 700, 320, 90, { params: { resistance: 2000 } })],
  [['OUT.t', 'RL.a'], ['RL.b', 'GND1.g']],
);

/** スイッチS1で2 kΩの負荷を着脱する回路。 */
const switched = (r1: number, r2: number) =>
  dividerCircuit(
    r1,
    r2,
    [
      part('switch', 'S1', 660, 240, 0, { params: { closed: true }, fixed: true }),
      part('resistor', 'RL', 740, 320, 90, { params: { resistance: 2000 }, fixed: true, lockedParams: ['resistance'] }),
    ],
    [['OUT.t', 'S1.a'], ['S1.b', 'RL.a'], ['RL.b', 'GND1.g']],
  );

export const m004 = {
  id: 'M004',
  version: 1,
  title: '分圧回路に負荷を接続せよ',
  world: 'W02',
  difficulty: 2,
  prerequisites: ['M003'],
  objectives: [
    '負荷をつないだ分圧回路の電圧と電流を計算できる。',
    '負荷で電圧が下がる理由を、並列合成と出力抵抗の両方から説明できる。',
    '負荷の有無によらず、電圧を許容範囲に収める分圧回路を設計できる。',
  ],
  background:
    'Mission 003で作った2 Vに、2 kΩの機器をつないだところ、機器が正しく動かなかった。測ってみると2 Vより低い。回路は壊れていない。何が起きたのだろうか。',
  fixedConditions: ['電源電圧は5 V(理想電圧源)。', '負荷は2 kΩの抵抗とみなす。'],
  variables: ['負荷の接続', '設計課題ではR1とR2'],
  estimatedMinutes: 30,
  steps: [
    {
      type: 'predict',
      id: 's1',
      title: '負荷をつなぐとどうなるか',
      lessonStep: 5,
      required: false,
      skills: ['dc'],
      circuit: base,
      body: 'R1 = 3 kΩ、R2 = 2 kΩの分圧回路で、OUTと基準電位の間に2 kΩの負荷をつなぐ。無負荷では2 Vだった。',
      questions: [
        {
          id: 'q1', prompt: '負荷をつないだときの出力電圧', unit: 'V', expected: 1.25, tolerance: 0.02,
          solution: 'R2と負荷の並列は1 kΩ。$5 \\times 1/(3+1) = 1.25$ V。',
          pitfalls: [
            { value: 2, feedback: '無負荷の式は、OUTから電流が出ないことが前提である。負荷をつなぐと、その前提が崩れる。' },
            { value: 1, feedback: '「負荷が同じ2 kΩだから半分」とはならない。並列にすると回路全体の電流も増えることを考えよう。' },
          ],
          simulate: { circuit: loaded, quantity: { kind: 'portVoltage', port: 'OUT' } },
        },
        {
          id: 'q2', prompt: '負荷に流れる電流', unit: 'A', expected: 0.000625, tolerance: 0.02,
          solution: '$1.25/2000 = 0.000625$ A = 0.625 mA。',
          pitfalls: [{ value: 0.001, feedback: '出力が2 Vのままと考えた値である。負荷をつないだ後の電圧を使おう。' }],
          simulate: { circuit: loaded, quantity: { kind: 'elementCurrent', component: 'RL' } },
        },
      ],
    },
    {
      type: 'design',
      id: 's2',
      title: '負荷を接続する',
      lessonStep: 6,
      required: true,
      skills: ['dc', 'measurement'],
      circuit: base,
      body: '抵抗を1本追加して2 kΩにし、OUTと基準電位の間(下側抵抗R2と並列)につなごう。配線しながら、電圧計と電流計の変化を見る。',
      requirements: ['OUTと基準電位の間に2 kΩの負荷を接続', 'OUTが1.25 V、電源電流が1.25 mAになることを確認'],
      allowedKinds: ['resistor', 'junction'],
      partDefaults: [{ kind: 'resistor', params: { resistance: 2000 }, locked: false }],
      conditions: [
        {
          label: '負荷2 kΩ',
          overrides: [
            { component: 'V1', param: 'voltage', value: 5 },
          ],
          checks: [
            { type: 'quantity', label: 'OUTの電圧', quantity: { kind: 'portVoltage', port: 'OUT' }, unit: 'V', target: 1.25, tolerance: 0.001 },
            { type: 'quantity', label: '電源電流', quantity: { kind: 'sourceCurrent', component: 'V1' }, unit: 'A', target: 0.00125, tolerance: 0.001 },
            { type: 'partCount', label: '抵抗の本数(R1、R2、負荷)', kind: 'resistor', min: 3, max: 3 },
          ],
        },
      ],
      metrics: [{ label: '電源の供給電力', quantity: { kind: 'sourcePower', component: 'V1' }, unit: 'W' }],
      modelDesign: '負荷の一端をOUT、もう一端を基準電位側の配線につなぐ。',
      alternatives: '負荷はR2と並列になっていれば、図の上のどこに置いてもよい。電気的な接続だけが結果を決める。',
      solutions: [loaded],
      hints: [
        '電圧計VM1は、どの2点につながっているかを見る。負荷も同じ2点につなぐ。',
        '負荷にかかる電圧は、OUTと基準電位の間の電圧である。',
        '並列接続では、2つの抵抗の両端がそれぞれ同じ節点につながる。',
        '抵抗を追加して2 kΩにし、一端をOUTへつなぐ。',
        'もう一端をR2の下側(または接地)へつなぐ。R2と負荷の並列は1 kΩ、出力は $5 \\times 1/4 = 1.25$ Vになる。',
      ],
    },
    {
      type: 'compare',
      id: 's3',
      title: '予測と結果を比べる',
      lessonStep: 7,
      required: false,
      skills: [],
      body: '',
      predictStep: 's1',
      commentary:
        '下側の合成抵抗が2 kΩから1 kΩに減ったため、分圧の比が2:5から1:4に変わった。電源電流は1 mAから1.25 mAに増え、R1での電圧降下が3 Vから3.75 Vに増えた。その分だけ出力が下がる。',
    },
    {
      type: 'choice',
      id: 's4',
      title: '電源電流はなぜ増えたか',
      lessonStep: 12,
      required: true,
      skills: ['basics', 'dc'],
      body: '',
      question: {
        prompt: '負荷をつなぐと、電源電流は1 mAから1.25 mAに増えた。正しい説明はどれか。',
        options: [
          { text: '電源は常に一定の電流を出すので、測定の誤りである。', correct: false, misconception: 'battery-constant-current', feedback: '電圧源が一定に保つのは電圧である。電流は、つながれた回路の抵抗で決まる。' },
          { text: '通り道が増えて全体の抵抗が5 kΩから4 kΩに減ったので、同じ5 Vで流れる電流が増えた。', correct: true, feedback: '正しい。$5/4000 = 1.25$ mAとなる。' },
          { text: '負荷が電流を作り出し、電源の電流に加わった。', correct: false, feedback: '抵抗は電流もエネルギーも作り出さない。電源が供給する電流が増えている。' },
        ],
      },
      explanation: '電圧源は電圧を決め、回路の抵抗が電流を決める。負荷を並列に追加すると、全体の抵抗は必ず小さくなり、電源電流は増える。',
    },
    {
      type: 'numeric',
      id: 's5',
      title: '等価回路で素早く計算する',
      lessonStep: 13,
      required: true,
      skills: ['dc', 'math'],
      body: 'この分圧回路は、OUTから見ると「2 Vの電源と1.2 kΩの直列」と同じ働きをする(テブナンの定理)。この等価回路を使って、別の負荷での出力電圧を求めよう。',
      questions: [
        {
          id: 'q1', prompt: '負荷が1.2 kΩのときの出力電圧', unit: 'V', expected: 1, tolerance: 0.01,
          solution: '$2 \\times \\frac{1.2}{1.2 + 1.2} = 1$ V。負荷が出力抵抗と等しいとき、出力は無負荷時の半分になる。',
          pitfalls: [{ value: 2, feedback: '負荷電流によって、出力抵抗1.2 kΩで電圧が下がることを忘れている。' }],
        },
        {
          id: 'q2', prompt: '負荷が10.8 kΩのときの出力電圧', unit: 'V', expected: 1.8, tolerance: 0.01,
          solution: '$2 \\times \\frac{10.8}{1.2 + 10.8} = 1.8$ V。',
          pitfalls: [{ value: 2, feedback: '低下は小さくなるが、0にはならない。' }],
        },
      ],
      hints: [
        '等価回路は、2 Vの電源、1.2 kΩ、負荷がひと回りにつながった回路である。',
        '求めるのは負荷にかかる電圧である。',
        'もう一度、分圧の式を使う。$V = V_{th}\\frac{R_L}{R_{th}+R_L}$。',
        '$V_{th} = 2$ V、$R_{th} = 1.2$ kΩを代入する。1問目は $R_L = 1.2$ kΩ。',
        '1問目: $2 \\times 1.2/2.4 = 1$ V。2問目: $2 \\times 10.8/12 = 1.8$ V。',
      ],
    },
    {
      type: 'design',
      id: 's6',
      title: '負荷に強い分圧回路を設計する',
      lessonStep: 11,
      required: true,
      skills: ['design', 'dc'],
      circuit: switched(3000, 2000),
      body: 'スイッチS1で負荷を着脱する。負荷があってもなくても、出力が1.8 Vから2.2 Vに収まるように、R1とR2を決めよう。\nただし、電源電流は15 mA以下とする。S1を開閉して両方の状態を確かめられる。',
      requirements: ['負荷なし(S1開)で1.8～2.2 V', '負荷あり(S1閉)で1.8～2.2 V', 'どちらの状態でも電源電流が15 mA以下'],
      allowedKinds: ['resistor', 'junction'],
      conditions: [
        {
          label: '負荷なし(S1開)',
          overrides: [
            { component: 'V1', param: 'voltage', value: 5 },
            { component: 'S1', param: 'closed', value: false },
          ],
          checks: [
            { type: 'quantity', label: 'OUTの電圧', quantity: { kind: 'portVoltage', port: 'OUT' }, unit: 'V', min: 1.8, max: 2.2 },
            { type: 'quantity', label: '電源電流', quantity: { kind: 'sourceCurrent', component: 'V1' }, unit: 'A', max: 0.015 },
          ],
        },
        {
          label: '負荷あり(S1閉)',
          overrides: [
            { component: 'V1', param: 'voltage', value: 5 },
            { component: 'S1', param: 'closed', value: true },
          ],
          checks: [
            { type: 'quantity', label: 'OUTの電圧', quantity: { kind: 'portVoltage', port: 'OUT' }, unit: 'V', min: 1.8, max: 2.2 },
            { type: 'quantity', label: '電源電流', quantity: { kind: 'sourceCurrent', component: 'V1' }, unit: 'A', max: 0.015 },
          ],
        },
      ],
      metrics: [
        { label: '電源の供給電力(現在の状態)', quantity: { kind: 'sourcePower', component: 'V1' }, unit: 'W' },
      ],
      modelDesign: 'R1 = 470 Ω、R2 = 330 Ω。無負荷2.06 V、負荷時1.88 V。電源電流は約6.3～6.6 mA。',
      alternatives: 'R1 = 300 Ω、R2 = 200 Ωでも満たす。電圧の変化は小さくなるが、電源電流は約10 mAに増える。電圧の安定と消費電力はトレードオフの関係にある。',
      solutions: [switched(470, 330), switched(300, 200)],
      hints: [
        'S1を開閉したときの、出力電圧の変化の大きさを見る。',
        '変化の大きさを決めるのは出力抵抗 $R_1 \\parallel R_2$ である。',
        '$V_{\\text{負荷時}} = V_{th}\\frac{2000}{R_{th}+2000}$。$R_{th}$ を2 kΩよりずっと小さくする。',
        '比をおよそ3:2に保ったまま、両方の抵抗を1/10程度(300 Ωと200 Ω前後)にする。電流が15 mA以下かも確認する。',
        'R1 = 470 Ω、R2 = 330 Ωとする。$V_{th} = 2.06$ V、$R_{th} = 194$ Ω、負荷時は1.88 V、電流は最大6.6 mA。',
      ],
    },
    {
      type: 'explain',
      id: 's7',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['math', 'design'],
      body: '',
      prompts: ['負荷をつなぐと出力電圧が下がるのはなぜか。', '電圧計で測るだけでも、回路の電圧が変わることがある。その理由は何か。', '電圧の安定と消費電力の間には、どのような関係があるか。'],
      keywords: ['並列', '合成抵抗', '電圧降下', '出力抵抗', '内部抵抗', 'トレードオフ'],
      rubric: [
        '負荷がR2と並列になり、下側の合成抵抗が減ることを述べた。',
        '電流が増え、R1での電圧降下が増えることを述べた。',
        '電圧計も内部抵抗を持つ負荷であることに触れた。',
        '安定性を高めると消費電力が増えることを述べた。',
      ],
      modelAnswer:
        '負荷は下側の抵抗と並列になり、下側の合成抵抗を小さくする。全体の電流が増えてR1での電圧降下が大きくなるので、出力電圧は下がる。実際の電圧計も大きな内部抵抗を持つ負荷なので、出力抵抗が大きい回路では測るだけで電圧が下がる。分圧抵抗を小さくすると出力抵抗が下がって電圧は安定するが、常に流れる電流と消費電力が増える。',
    },
  ],
  explanation: {
    summary: '負荷は下側抵抗と並列になり、分圧の比を変える。出力から見た抵抗(出力抵抗)が大きいほど、電圧低下は大きい。',
    levels: {
      intuitive:
        '踊り場(OUT)から横道を作ると、上の階段を通る人が増える。上側での「高低差の消費」が増え、踊り場の高さが下がる。\n階段の比喩は、電位の高低と電流の増加を対応させるためのものである。人の混雑や速度は、電子の動きとは対応しない。',
      highSchool: 'R2と負荷 $R_L$ の並列 $R\' = \\frac{R_2R_L}{R_2+R_L}$ を先に求め、$V_{OUT} = V_{in}\\frac{R\'}{R_1+R\'}$ とする。',
      undergraduate:
        'テブナンの定理により、分圧回路は $V_{th} = 2$ V、$R_{th} = 1.2$ kΩの直列回路と等価である。負荷電流 $I_L$ が流れると $V_{OUT} = V_{th} - R_{th}I_L$ となり、出力電圧は負荷電流に対して直線的に下がる。',
      advanced:
        '線形回路では、任意の2端子の外部特性が $V = V_{th} - R_{th}I$ で完全に表せる。これは重ね合わせの原理から導ける。負荷を接続したときの相対的な低下は $\\frac{R_{th}}{R_{th}+R_L}$ である。電圧低下を割合 $\\varepsilon$ 以下にするには、$R_L \\ge R_{th}\\frac{1-\\varepsilon}{\\varepsilon}$ が必要になる。',
      practice:
        '目安として、負荷抵抗が出力抵抗の10倍以上なら、低下は約9 %以下、100倍以上なら約1 %以下になる。負荷電流が大きい、または変動する場合は、分圧回路ではなく電圧レギュレータやボルテージフォロワを使う。A/D変換器の入力でも、信号源の抵抗が大きいと測定誤差の原因になる。',
    },
    example: [
      '問い: 5 V、R1 = 3 kΩ、R2 = 2 kΩの分圧回路に、2 kΩの負荷をつなぐ。出力電圧を求める。',
      '1. 負荷はOUTと基準電位の間にあるので、R2と並列である。',
      '2. 下側の合成抵抗は $\\frac{2 \\times 2}{2 + 2} = 1$ kΩ。',
      '3. 全体の抵抗は $3 + 1 = 4$ kΩ、電源電流は $5/4000 = 1.25$ mA。',
      '4. 出力電圧は $1000 \\times 0.00125 = 1.25$ V。',
      '5. 負荷電流は $1.25/2000 = 0.625$ mA。R2にも同じ0.625 mAが流れ、合計1.25 mAで電源電流と一致する。',
      '6. 別解: 等価回路から $2 \\times \\frac{2}{1.2+2} = 1.25$ V。同じ結果になる。',
    ],
    formulas: ['loaded-divider', 'parallel', 'kcl'],
  },
  commonMistakes: [
    '無負荷の分圧の式を、負荷をつないだ後も使う。',
    '負荷をR1と並列、またはOUTと直列につないでしまう。',
    '電圧を安定させようとして抵抗を小さくしすぎ、電源電流と発熱を増やす。',
  ],
  advanced: '電圧計VM1を「非理想」にして内部抵抗を10 kΩにしよう。測定するだけで、出力電圧はどれだけ下がるだろうか。',
  relatedUnits: ['W02', 'W07', 'W14', 'W18'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '無負荷で6 V、出力抵抗500 Ωの電圧源に、1 kΩの負荷をつないだ。負荷の電圧はいくらか。', unit: 'V', expected: 4, tolerance: 0.01,
      solution: '$6 \\times 1000/(500 + 1000) = 4$ V。',
      pitfalls: [
        { value: 6, feedback: '負荷電流による、出力抵抗での電圧降下を考えよう。' },
        { value: 2, feedback: '2 Vは出力抵抗での電圧降下である。負荷の電圧はその残りになる。' },
      ],
    },
    {
      id: 'r2', prompt: '12 V、上側2 kΩ、下側4 kΩの分圧回路に、4 kΩの負荷をつないだ。出力電圧はいくらか。', unit: 'V', expected: 6, tolerance: 0.01,
      solution: '下側の合成抵抗は2 kΩ。$12 \\times 2/(2+2) = 6$ V。',
      pitfalls: [{ value: 8, feedback: '無負荷の値である。負荷と下側抵抗の並列を先に計算しよう。' }],
    },
  ],
};
