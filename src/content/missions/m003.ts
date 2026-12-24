import { dividerCircuit } from '../presets';

const base = dividerCircuit(3000, 2000);

export const m003 = {
  id: 'M003',
  version: 1,
  title: '5 Vから2 Vを生成せよ',
  world: 'W02',
  difficulty: 2,
  prerequisites: ['M002'],
  objectives: [
    '分圧回路の出力電圧を、2通りの方法(電流から、比から)で計算できる。',
    '目標電圧を満たす抵抗の組を、複数設計できる。',
    '出力電圧が同じでも、消費電力と出力抵抗が異なることを説明できる。',
  ],
  background:
    '5 Vの電源しかないが、センサーの基準として2 Vが必要になった。抵抗2本で電圧を分ければ作れる。ただし、抵抗値の選び方で消費電力も変わる。どの組合せを選ぶべきだろうか。',
  fixedConditions: ['電源電圧は5 V(理想電圧源)。', '出力OUTには何もつながない(無負荷)。'],
  variables: ['上側抵抗R1', '下側抵抗R2'],
  estimatedMinutes: 25,
  steps: [
    {
      type: 'predict',
      id: 's1',
      title: '出力電圧を予測する',
      lessonStep: 5,
      required: false,
      skills: ['dc'],
      circuit: base,
      body: 'R1 = 3 kΩ(上側)、R2 = 2 kΩ(下側)、電源5 V。表示を読む前に、自分で予測しよう。',
      questions: [
        {
          id: 'q1', prompt: '出力OUTの電圧', unit: 'V', expected: 2, tolerance: 0.02,
          solution: '$V_{OUT} = 5 \\times \\frac{2}{3+2} = 2$ V。',
          pitfalls: [
            { value: 3, feedback: '3 Vは上側の抵抗R1にかかる電圧である。OUTと基準電位の間にあるのはR2である。' },
            { value: 5, feedback: '電圧は回路全体に同じ値で「流れる」ものではない。抵抗ごとに電位が下がる。', misconception: 'voltage-flows' },
          ],
          simulate: { circuit: base, quantity: { kind: 'portVoltage', port: 'OUT' } },
        },
        {
          id: 'q2', prompt: '電源から流れる電流', unit: 'A', expected: 0.001, tolerance: 0.02,
          solution: '$I = 5/(3000 + 2000) = 0.001$ A = 1 mA。',
          pitfalls: [{ value: 0.0025, feedback: 'R2だけで計算している。電流はR1とR2の両方を通るので、合計5 kΩで割る。' }],
          simulate: { circuit: base, quantity: { kind: 'sourceCurrent', component: 'V1' } },
        },
      ],
    },
    {
      type: 'observe',
      id: 's2',
      title: '電源電圧を変えて比を調べる',
      lessonStep: 6,
      required: true,
      skills: ['measurement'],
      body: '抵抗値はそのままにして、電源V1を3種類以上の電圧に変えて記録しよう。5 Vの記録も含めること。\n出力電圧と電源電圧の比は、どうなるだろうか。',
      records: [
        {
          label: 'V1 = 5 V、R1 = 3 kΩ、R2 = 2 kΩで記録',
          component: 'V1', param: 'voltage', distinct: 1,
          where: [
            { component: 'V1', param: 'voltage', value: 5 },
            { component: 'R1', param: 'resistance', value: 3000 },
            { component: 'R2', param: 'resistance', value: 2000 },
          ],
        },
        {
          label: 'R1 = 3 kΩ、R2 = 2 kΩのまま、3種類以上の電源電圧を記録',
          component: 'V1', param: 'voltage', distinct: 3,
          where: [
            { component: 'R1', param: 'resistance', value: 3000 },
            { component: 'R2', param: 'resistance', value: 2000 },
          ],
        },
      ],
      hints: [
        '電圧計VM1の値と、電源V1の電圧を並べて見る。',
        '出力電圧÷電源電圧を計算する。',
        '$V_{OUT}/V_{in} = R_2/(R_1 + R_2)$ は、電源電圧を含まない。',
        '電源を5 V、10 V、15 Vにして記録する。',
        '出力は2 V、4 V、6 V。比はいつも0.4で、抵抗の比だけで決まる。',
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
      commentary: '電流1 mAがR1とR2に共通に流れる。R1で3 V、R2で2 V下がり、合計は電源電圧の5 Vに等しい。',
    },
    {
      type: 'design',
      id: 's4',
      title: '電流を半分以下にして2 Vを作る',
      lessonStep: 11,
      required: true,
      skills: ['dc', 'design'],
      circuit: base,
      body: 'R1とR2の値を変えて、出力2 Vを保ったまま電源電流を減らそう。\n判定では電源を10 Vにした場合も試験する。固定の電圧ではなく、比で2 Vを作れているかを確かめるためである。',
      requirements: ['電源5 VでOUTが2 V(±1 %)', '電源電流が0.5 mA以下', '電源10 VでOUTが4 V(±1 %)'],
      allowedKinds: ['resistor', 'junction'],
      conditions: [
        {
          label: '電源5 V',
          overrides: [{ component: 'V1', param: 'voltage', value: 5 }],
          checks: [
            { type: 'quantity', label: 'OUTの電圧', quantity: { kind: 'portVoltage', port: 'OUT' }, unit: 'V', target: 2, tolerance: 0.01 },
            { type: 'quantity', label: '電源電流', quantity: { kind: 'sourceCurrent', component: 'V1' }, unit: 'A', max: 0.0005 },
          ],
        },
        {
          label: '電源10 V',
          overrides: [{ component: 'V1', param: 'voltage', value: 10 }],
          checks: [
            { type: 'quantity', label: 'OUTの電圧', quantity: { kind: 'portVoltage', port: 'OUT' }, unit: 'V', target: 4, tolerance: 0.01 },
          ],
        },
      ],
      metrics: [
        { label: '電源の供給電力', quantity: { kind: 'sourcePower', component: 'V1' }, unit: 'W' },
        { label: '出力抵抗(OUTから見た抵抗)', quantity: { kind: 'resistanceBetween', a: 'OUT', b: 'GND' }, unit: 'Ω' },
      ],
      modelDesign: 'R1 = 30 kΩ、R2 = 20 kΩ。電流は0.1 mA、供給電力は0.5 mW、出力抵抗は12 kΩになる。',
      alternatives: 'R1 = 6 kΩ、R2 = 4 kΩでも満たす(0.5 mA)。R1:R2 = 3:2で、合計が10 kΩ以上であればよい。抵抗を大きくするほど消費電力は減るが、出力抵抗が増え、負荷の影響を受けやすくなる。',
      solutions: [dividerCircuit(30000, 20000), dividerCircuit(6000, 4000)],
      hints: [
        '出力電圧を決めているのは、2つの抵抗の何かを見る。',
        '比 $R_1:R_2$ が電圧を、和 $R_1+R_2$ が電流を決める。',
        '$V_{OUT} = V_{in}\\frac{R_2}{R_1+R_2}$、$I = \\frac{V_{in}}{R_1+R_2}$。',
        '電流0.5 mA以下より、$R_1 + R_2 \\ge 5/0.0005 = 10$ kΩ。比は3:2にする。',
        'R1 = 30 kΩ、R2 = 20 kΩとする。$5 \\times 20/50 = 2$ V、$5/50000 = 0.1$ mA。',
      ],
    },
    {
      type: 'numeric',
      id: 's5',
      title: '出力抵抗を求める',
      lessonStep: 8,
      required: true,
      skills: ['dc', 'math'],
      body: '出力抵抗は、電源の電圧を0にして(理想電圧源は導線に置き換えて)、OUTと基準電位の間を見たときの抵抗である。このとき、R1とR2は並列に見える。',
      questions: [
        {
          id: 'q1', prompt: 'R1 = 3 kΩ、R2 = 2 kΩのときの出力抵抗', unit: 'Ω', expected: 1200, tolerance: 0.01,
          solution: '$R_{out} = \\frac{3000 \\times 2000}{3000 + 2000} = 1200$ Ω。',
          pitfalls: [
            { value: 5000, feedback: '直列の和になっている。OUTから見ると、R1を通る道とR2を通る道の2本が、どちらも基準電位へ向かう。' },
            { value: 2000, feedback: 'R1を通る経路を忘れている。電圧源を導線に置き換えると、R1の上端も基準電位につながる。' },
          ],
        },
      ],
      hints: [
        'OUTから基準電位まで行く道を、すべて数える。',
        '電圧源を導線に置き換えて、回路を描き直す。',
        '並列の合成抵抗 $R_1R_2/(R_1+R_2)$ を使う。',
        '分子は $3000 \\times 2000 = 6\\,000\\,000$、分母は5000。',
        '1200 Ω(1.2 kΩ)。',
      ],
    },
    {
      type: 'choice',
      id: 's6',
      title: '抵抗値と発熱',
      lessonStep: 12,
      required: true,
      skills: ['basics', 'dc'],
      body: '',
      question: {
        prompt: '出力2 Vのまま、R1とR2を両方とも10倍にした。2本の抵抗の発熱の合計はどうなるか。',
        options: [
          { text: '10倍になる。抵抗が大きいほど発熱するから。', correct: false, misconception: 'bigger-r-more-heat', feedback: '「抵抗が大きいほど発熱する」が成り立つのは、電流が一定の場合である。ここで一定なのは何かを見直そう。' },
          { text: '1/10になる。電圧が一定で、電流が1/10になるから。', correct: true, feedback: '正しい。電圧一定では $P = V^2/R$ なので、抵抗が大きいほど発熱は小さい。' },
          { text: '変わらない。出力電圧が同じだから。', correct: false, feedback: '電力は電圧だけでなく電流でも決まる。電流がどう変わったかを確認しよう。' },
        ],
      },
      explanation: '発熱の大小は、電圧一定なら $V^2/R$、電流一定なら $RI^2$ で比べる。何が一定かを先に確認することが重要である。',
    },
    {
      type: 'explain',
      id: 's7',
      title: '設計案を比較して説明する',
      lessonStep: 14,
      required: false,
      skills: ['design', 'math'],
      body: '',
      prompts: ['3 kΩと2 kΩの組と、30 kΩと20 kΩの組を比べ、長所と短所を説明しよう。', '出力に機器をつなぐ場合、どちらが有利だと考えるか。理由も述べよう。'],
      keywords: ['比', '電流', '消費電力', '出力抵抗', '負荷'],
      rubric: [
        '出力電圧は抵抗の比で決まると述べた。',
        '抵抗を大きくすると、電流と消費電力が減ると述べた。',
        '抵抗を大きくすると出力抵抗が増え、負荷の影響を受けやすいと述べた。',
      ],
      modelAnswer:
        'どちらも比が3:2なので、無負荷の出力は2 Vで等しい。30 kΩと20 kΩの組は電流が1/10になり、消費電力も1/10になる。一方、出力抵抗は1.2 kΩから12 kΩへ10倍に増えるため、機器をつないで電流を取り出すと電圧が大きく下がる。負荷をつなぐなら抵抗の小さい組が有利だが、常に流れる電流が増える。',
    },
  ],
  explanation: {
    summary: '直列の抵抗には同じ電流が流れるので、電圧は抵抗値の比に分かれる。比が電圧を、和が電流と電力を決める。',
    levels: {
      intuitive:
        '5段の階段を、3段と2段に分けて下りると考える。途中の踊り場の高さは、段数の比で決まる。段を細かくしても(抵抗を両方10倍にしても)、比が同じなら踊り場の高さは同じである。\nこの比喩では、踊り場から人が横へ出ていく(負荷に電流を取り出す)と高さが変わることは表せない。それはMission 004で扱う。',
      highSchool: '電流 $I = \\frac{V_{in}}{R_1+R_2}$ が両方の抵抗に流れるので、$V_{OUT} = R_2 I = V_{in}\\frac{R_2}{R_1+R_2}$。',
      undergraduate:
        'OUTで電流則を立てる。$\\frac{V_{in}-V_{OUT}}{R_1} = \\frac{V_{OUT}}{R_2}$。これを解くと同じ式になる。これは節点電位法の最も簡単な例で、このアプリも同じ考え方で回路を解いている。',
      advanced:
        '出力端子から見たテブナン等価回路は、$V_{th} = V_{in}\\frac{R_2}{R_1+R_2}$、$R_{th} = R_1 \\parallel R_2$ である。抵抗の公差による出力の相対変化は、$\\frac{\\Delta V}{V} \\approx \\frac{R_1}{R_1+R_2}\\left(\\frac{\\Delta R_2}{R_2} - \\frac{\\Delta R_1}{R_1}\\right)$ と近似できる。同じ向きにずれる誤差は打ち消し合う。',
      practice:
        '分圧回路は、信号の減衰、A/D変換器の入力範囲合わせ、基準電圧の生成に使う。電力供給には向かない。負荷電流が変わると電圧が変わり、抵抗で常に電力を失うためである。標準抵抗値(E系列)から選ぶと、比が目標から少しずれることも考慮する。',
    },
    example: [
      '問い: 電源5 V、R1 = 3 kΩ、R2 = 2 kΩ。無負荷の出力電圧を求める。',
      '1. OUTから電流は出ないので、R1とR2には同じ電流が流れる(直列とみなせる条件)。',
      '2. 合成抵抗は $3 + 2 = 5$ kΩ。',
      '3. 電流は $5/5000 = 1$ mA。',
      '4. OUTの電位はR2の電圧に等しいので $2000 \\times 0.001 = 2$ V。',
      '5. 検算: R1の電圧は $3000 \\times 0.001 = 3$ V。$3 + 2 = 5$ Vで電源電圧に一致する。',
    ],
    formulas: ['divider', 'power', 'kvl'],
  },
  commonMistakes: [
    '分子をR1にして、上側の電圧を出力としてしまう。',
    '比だけを見て、電流や消費電力を確認しない。',
    '負荷をつないだ後も、無負荷の式をそのまま使う。',
  ],
  advanced: '抵抗値が±5 %ずれたとき、出力はどの範囲に入るだろうか。R1とR2を逆向きにずらした場合が最も厳しい。',
  relatedUnits: ['W02', 'W14', 'W18'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '電源12 V、上側9 kΩ、下側3 kΩ。無負荷の出力電圧はいくらか。', unit: 'V', expected: 3, tolerance: 0.01,
      solution: '$12 \\times 3/(9+3) = 3$ V。',
      pitfalls: [{ value: 9, feedback: '上側の電圧を答えている。出力は下側の抵抗の両端である。' }],
    },
    {
      id: 'r2', prompt: '電源9 Vから3 Vを作りたい。下側が10 kΩのとき、上側の抵抗値はいくらか。', unit: 'Ω', expected: 20000, tolerance: 0.01,
      solution: '下側に3 V、上側に6 Vかかる。比は6:3 = 2:1なので、上側は20 kΩ。',
      pitfalls: [{ value: 30000, feedback: '全体の抵抗値を答えている。上側だけの値を求めよう。' }],
    },
  ],
};
