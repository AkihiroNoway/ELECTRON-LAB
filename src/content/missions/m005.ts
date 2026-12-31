import { ledCircuit, part } from '../presets';

const E12 = [100, 120, 150, 180, 220, 270, 330, 390, 470, 560, 680, 820, 1000];
const experiment = ledCircuit(1, 1000);
const design = ledCircuit(5, 1000);

/** 150 Ωを2本直列にした別解。 */
const single = ledCircuit(5, 150);
const pair = {
  ...single,
  components: [...single.components, part('resistor', 'R2', 520, 40, 0, { params: { resistance: 150 } })],
  wires: single.wires.flatMap((w) =>
    w.from.component === 'R1' && w.to.component === 'LED1'
      ? [
          { id: 'w8', from: w.from, to: { component: 'R2', terminal: 'a' } },
          { id: 'w9', from: { component: 'R2', terminal: 'b' }, to: w.to },
        ]
      : [w],
  ),
};

const ledCurrent = { kind: 'elementCurrent', component: 'LED1' } as const;

export const m005 = {
  id: 'M005',
  version: 1,
  title: 'LEDを適切な電流で点灯させよ',
  world: 'W06',
  difficulty: 2,
  prerequisites: ['M001', 'M003'],
  objectives: [
    'LEDに電流が流れ始める条件を、測定値から説明できる。',
    '目標の電流から、電流制限抵抗の値と消費電力を計算できる。',
    '定電圧降下モデルの前提と、実際のLEDとの違いを説明できる。',
  ],
  background:
    'LEDを電源に直接つなぐと、一瞬で壊れることがある。同じ電源でも、抵抗を1本入れるだけで安全に点灯する。抵抗の役割は何か、値はどう決めればよいだろうか。',
  fixedConditions: ['LEDの順方向電圧は2 V、定格電流は20 mAとする。', 'LEDは定電圧降下モデルで表す。', '電源は理想電圧源とする。'],
  variables: ['電源V1の電圧', '電流制限抵抗R1'],
  estimatedMinutes: 25,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '電圧を上げながら、点灯する瞬間を探す',
      lessonStep: 4,
      required: true,
      skills: ['measurement', 'semiconductor'],
      circuit: experiment,
      body: 'R1 = 1 kΩのまま、電源V1を0 Vから6 Vまで変えて、6種類以上の電圧で記録しよう。2 V以下と2 V以上の両方を含める。\n下の「グラフ」で、横軸をV1の電圧設定、縦軸をA1の電流にすると、抵抗だけの回路との違いが分かる。',
      records: [
        {
          label: 'R1 = 1 kΩで、6種類以上の電圧を記録', component: 'V1', param: 'voltage', distinct: 6,
          where: [{ component: 'R1', param: 'resistance', value: 1000 }],
        },
        {
          label: 'LEDが点灯した状態を、3種類以上記録', component: 'V1', param: 'voltage', distinct: 3,
          where: [{ component: 'R1', param: 'resistance', value: 1000 }], minMeters: 2,
        },
      ],
      hints: [
        '電流計A1が0から変わる電圧と、電圧計VM1の値の変わり方を見る。',
        'LEDの電圧[V]と電流[A]の両方を見る。',
        'LEDの電圧が順方向電圧に達するまで、電流は流れない。達した後の余りの電圧は、すべて抵抗にかかる。',
        '例えば0.5 V、1 V、2 V、3 V、4 V、5 Vで記録する。',
        '3 Vで1 mA、4 Vで2 mA、5 Vで3 mA。2 V以下では0 mAで、電圧計は電源と同じ値を示す。',
      ],
    },
    {
      type: 'numeric',
      id: 's2',
      title: '目標の電流から抵抗を決める',
      lessonStep: 10,
      required: true,
      skills: ['dc', 'semiconductor'],
      body: '5 Vの電源で、LEDに10 mAを流したい。LEDの電圧は2 Vとする。',
      questions: [
        {
          id: 'q1', prompt: '必要な抵抗値', unit: 'Ω', expected: 300, tolerance: 0.01,
          solution: '抵抗にかかる電圧は $5 - 2 = 3$ V。$R = 3/0.01 = 300$ Ω。',
          pitfalls: [
            { value: 500, feedback: '抵抗に5 V全部がかかると考えた値である。LEDの電圧2 Vを引こう。' },
            { value: 200, feedback: 'LEDの電圧2 Vを使った値である。抵抗にかかる電圧で計算しよう。' },
          ],
        },
        {
          id: 'q2', prompt: 'そのときの抵抗の消費電力', unit: 'W', expected: 0.03, tolerance: 0.01,
          solution: '$3 \\times 0.01 = 0.03$ W = 30 mW。1/8 W(125 mW)品で足りる。',
          pitfalls: [{ value: 0.05, feedback: '電源が供給する電力の合計である。LEDの消費電力20 mWを含んでいる。' }],
          simulate: { circuit: ledCircuit(5, 300), quantity: { kind: 'elementPower', component: 'R1' } },
        },
      ],
      hints: [
        '電源、抵抗、LEDがひと回りにつながっている。どこに何Vかかるかを書き出す。',
        '必要なのは、抵抗にかかる電圧と、流したい電流である。',
        '電圧則より $V_1 = RI + V_F$。',
        '$R = (5 - 2)/0.01$。',
        '300 Ω。電力は $3 \\times 0.01 = 30$ mW。',
      ],
    },
    {
      type: 'design',
      id: 's3',
      title: '手に入る抵抗で設計する',
      lessonStep: 11,
      required: true,
      skills: ['design', 'semiconductor'],
      circuit: design,
      body: '300 Ωは、手元にあるE12系列の抵抗には含まれない。使える値から選び、必要なら抵抗を追加して組み合わせよう。電源電圧とLEDの順方向電圧がばらついても、条件を満たす必要がある。',
      requirements: [
        '標準の条件(5 V、順方向電圧2 V)で、LEDの電流が8 mA以上10 mA以下',
        '電流が最大になる条件(5.25 V、1.8 V)でも12 mA以下',
        '電流が最小になる条件(4.75 V、2.2 V)でも6 mA以上',
        '使う抵抗はE12系列の100 Ω～1 kΩだけ',
      ],
      allowedKinds: ['resistor', 'junction'],
      partDefaults: [{ kind: 'resistor', params: { resistance: 330 }, locked: false }],
      conditions: [
        {
          label: '標準(5 V、順方向電圧2 V)',
          overrides: [{ component: 'V1', param: 'voltage', value: 5 }],
          checks: [
            { type: 'quantity', label: 'LEDの電流', quantity: ledCurrent, unit: 'A', min: 0.008, max: 0.01 },
            { type: 'quantity', label: 'R1の消費電力', quantity: { kind: 'elementPower', component: 'R1' }, unit: 'W', max: 0.125 },
            { type: 'allParams', label: '抵抗の値', kind: 'resistor', param: 'resistance', allowed: E12 },
          ],
        },
        {
          label: '電流が最大(5.25 V、順方向電圧1.8 V)',
          overrides: [
            { component: 'V1', param: 'voltage', value: 5.25 },
            { component: 'LED1', param: 'forwardVoltage', value: 1.8 },
          ],
          checks: [{ type: 'quantity', label: 'LEDの電流', quantity: ledCurrent, unit: 'A', max: 0.012 }],
        },
        {
          label: '電流が最小(4.75 V、順方向電圧2.2 V)',
          overrides: [
            { component: 'V1', param: 'voltage', value: 4.75 },
            { component: 'LED1', param: 'forwardVoltage', value: 2.2 },
          ],
          checks: [{ type: 'quantity', label: 'LEDの電流', quantity: ledCurrent, unit: 'A', min: 0.006 }],
        },
      ],
      metrics: [
        { label: 'LEDの電流', quantity: ledCurrent, unit: 'A' },
        { label: 'LEDの消費電力', quantity: { kind: 'elementPower', component: 'LED1' }, unit: 'W' },
        { label: '電源の供給電力', quantity: { kind: 'sourcePower', component: 'V1' }, unit: 'W' },
      ],
      modelDesign: 'R1 = 330 Ωの1本。標準の条件で約9.09 mA、最大で約10.5 mA、最小で約7.73 mA。抵抗の消費電力は約27 mW。',
      alternatives: '150 Ωを2本直列にすると、ちょうど300 Ωで10 mAになる。目標には近いが、部品が1本増える。抵抗を電源側に入れてもカソード側に入れても、直列なので電流は同じである。',
      solutions: [ledCircuit(5, 330), pair],
      hints: [
        'R1を変えたときの、電流計A1の値を見る。',
        '抵抗にかかる3 Vと、流れる電流の関係を考える。',
        '$I = (V_1 - V_F)/R$。抵抗が大きいほど電流は小さくなる。',
        '8～10 mAにするには、$3/0.01 = 300$ Ωから $3/0.008 = 375$ Ωの範囲に入ればよい。',
        'R1 = 330 Ω。$3/330 = 9.09$ mA。',
      ],
    },
    {
      type: 'choice',
      id: 's4',
      title: '抵抗を省いてよいか',
      lessonStep: 12,
      required: true,
      skills: ['semiconductor', 'design'],
      body: '',
      question: {
        prompt: '電源の電圧を、順方向電圧と同じ2.0 Vにぴったり合わせれば、抵抗を省いてもよいだろうか。',
        options: [
          { text: 'よい。電圧が合っていれば、電流も自動的に適切な値になる。', correct: false, feedback: '順方向電圧は1つの決まった値ではない。個体差と温度で変わり、その差がそのまま電流の大きな変化になる。' },
          { text: 'よくない。順方向電圧は個体差と温度で変わり、わずかな電圧の差で電流が大きく変わるため、電流を定まった値に保てない。', correct: true, feedback: '正しい。抵抗は、電圧の余りを受け持って電流を安定させる。' },
          { text: 'よくない。抵抗がないと、LEDに電流がまったく流れないからである。', correct: false, feedback: '抵抗は電流を流すための部品ではなく、制限するための部品である。' },
        ],
      },
      explanation:
        '電源をLEDに直接つなぐと、このアプリでは「LEDの電流を決められません」というエラーになる。理想の電圧源と一定の順方向電圧の間には、電流を決めるものがないからである。現実には、LEDのわずかな内部抵抗だけで電流が決まり、定格を超えやすい。',
    },
    {
      type: 'numeric',
      id: 's5',
      title: 'モデルの前提が崩れると',
      lessonStep: 13,
      required: true,
      skills: ['semiconductor', 'math'],
      body: '電源が3.3 Vの場合を考える。順方向電圧2.0 Vで10 mAになるように130 Ωを選んだところ、実際のLEDの順方向電圧は2.2 Vだった。',
      questions: [
        {
          id: 'q1', prompt: '実際の電流(電源3.3 V、130 Ω、順方向電圧2.2 V)', unit: 'A', expected: 1.1 / 130, tolerance: 0.01,
          solution: '$(3.3 - 2.2)/130 = 8.46$ mA。目標より約15 %小さい。',
          pitfalls: [{ value: 0.01, feedback: '順方向電圧が2.0 Vのままの値である。抵抗にかかる電圧を計算し直そう。' }],
        },
        {
          id: 'q2', prompt: '比較: 電源5 V、300 Ω、順方向電圧2.2 Vの場合の電流', unit: 'A', expected: 2.8 / 300, tolerance: 0.01,
          solution: '$(5 - 2.2)/300 = 9.33$ mA。目標より約7 %小さいだけで済む。',
          pitfalls: [{ value: 0.01, feedback: '順方向電圧が2.0 Vのままの値である。' }],
        },
      ],
      hints: [
        '抵抗にかかる電圧の余りが、何Vあるかを比べる。',
        '電源電圧、順方向電圧、抵抗から電流を求める。',
        '$I = (V_1 - V_F)/R$。',
        '1問目は $(3.3 - 2.2)/130$、2問目は $(5 - 2.2)/300$。',
        '約8.46 mAと約9.33 mA。抵抗にかかる電圧が大きいほど、順方向電圧のばらつきの影響は小さい。その代わり、抵抗で失う電力は増える。',
      ],
    },
    {
      type: 'explain',
      id: 's6',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['semiconductor'],
      body: '',
      prompts: ['LEDに直列の抵抗が必要なのはなぜか。', '順方向電圧を一定とみなすモデルは、どのような場合に使えるか。使えないのはどのような場合か。'],
      keywords: ['順方向電圧', '電流', '制限', '個体差', '温度', 'モデル'],
      rubric: [
        'LEDはわずかな電圧の差で電流が大きく変わることを述べた。',
        '抵抗が電圧の余りを受け持ち、電流を決めることを述べた。',
        '順方向電圧が、電流、温度、個体差で変わることを述べた。',
      ],
      modelAnswer:
        'LEDは順方向電圧の付近で、わずかな電圧の増加に対して電流が急に増える。直列の抵抗は電源電圧と順方向電圧の差を受け持ち、$I = (V - V_F)/R$ で電流を決める。順方向電圧を一定とするモデルは、抵抗にかかる電圧が順方向電圧のばらつきより十分に大きいときの設計に使える。微小な電流、温度による変化、電源電圧と順方向電圧が近い場合には、誤差が大きくなる。',
    },
  ],
  explanation: {
    summary: 'LEDは順方向電圧に達すると電流が急に増える部品である。電流は、直列に入れた抵抗が受け持つ電圧で決まる。',
    levels: {
      intuitive:
        'LEDは、一定の高さ(順方向電圧)を超えると開く水門に似ている。開いた後の流れを絞るものがないため、直列の抵抗で流れを絞る。\n水門の比喩は「ある高さまで流れない」ことだけに対応する。光が出る仕組みとは対応しない。',
      highSchool: '電圧則 $V = RI + V_F$ から、$I = (V - V_F)/R$。$V < V_F$ のときは $I = 0$ とする。',
      undergraduate:
        '非線形な素子を「非導通(開放)」と「導通(一定電圧の電源)」の2つの状態に分ける。状態を仮定して解き、導通なら $I \\ge 0$、非導通なら $V \\le V_F$ が成り立つかを確かめる。矛盾したら仮定を変える。このアプリの解析も同じ方法を使い、矛盾しない解が1つに決まるときだけ値を表示する。',
      advanced:
        '実際のダイオードの電流は $I = I_S\\left(e^{qV/(nkT)} - 1\\right)$ に従う。同じ電流を流すとき、順方向電圧は温度が上がると下がる。そのため、電圧で駆動すると、発熱で電流が増え、さらに発熱する熱暴走が起こり得る。並列にしたLEDで、一部に電流が集中するのも同じ理由である。',
      practice:
        '順方向電圧は色によって異なり、赤で約2 V、青や白で約3 Vが目安になる。設計にはデータシートの最小値と最大値を使う。大きな電力のLEDでは、抵抗の損失を避けるため、定電流駆動回路を使う。並列にする場合は、LEDごとに抵抗を入れる。',
    },
    example: [
      '問い: 5 Vの電源で、順方向電圧2 VのLEDに10 mAを流す抵抗と、その消費電力を求める。',
      '1. 抵抗とLEDは直列なので、同じ10 mAが流れる。',
      '2. 抵抗にかかる電圧は $5 - 2 = 3$ V。',
      '3. $R = 3/0.01 = 300$ Ω。',
      '4. 抵抗の消費電力は $3 \\times 0.01 = 0.03$ W、LEDは $2 \\times 0.01 = 0.02$ W。',
      '5. 合計0.05 Wは、電源の供給電力 $5 \\times 0.01$ と一致する。',
    ],
    formulas: ['led-resistor', 'kvl', 'power'],
  },
  commonMistakes: [
    '電源電圧をそのまま使い、$R = 5/0.01 = 500$ Ωとする。',
    'LEDの向きを逆にし、点灯しない原因を抵抗値だと考える。',
    '抵抗を1本で済ませて複数のLEDを並列にし、明るさがそろわなくなる。',
  ],
  advanced: '自由実験室で、LEDの「導通時の抵抗」を0 Ωから20 Ωに変えてみよう。電流が増えるとLEDの電圧も少し上がり、実際の特性に近づく。電流の計算値は、どれだけ変わるだろうか。',
  relatedUnits: ['W02', 'W06', 'W07'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '12 Vの電源で、順方向電圧3 VのLEDに15 mAを流す。必要な抵抗値はいくらか。', unit: 'Ω', expected: 600, tolerance: 0.01,
      solution: '$(12 - 3)/0.015 = 600$ Ω。',
      pitfalls: [{ value: 800, feedback: 'LEDの電圧3 Vを引き忘れている。' }],
    },
    {
      id: 'r2', prompt: '9 Vの電源に、順方向電圧2 VのLEDを2個直列にし、250 Ωをつないだ。流れる電流はいくらか。', unit: 'A', expected: 0.02, tolerance: 0.01,
      solution: '$(9 - 2 - 2)/250 = 20$ mA。',
      pitfalls: [{ value: 0.028, feedback: 'LEDは2個あるので、順方向電圧は2個分を引く。' }],
    },
  ],
};
