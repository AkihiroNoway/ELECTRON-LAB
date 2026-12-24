import { part, resistanceBench } from '../presets';

const r100 = (id: string, x: number, y: number) => part('resistor', id, x, y, 0, { params: { resistance: 100 } });

const parallel = resistanceBench(
  [r100('R1', 400, 180), r100('R2', 400, 280)],
  [['A.t', 'R1.a'], ['A.t', 'R2.a'], ['R1.b', 'B.t'], ['R2.b', 'B.t']],
);
const series = resistanceBench(
  [r100('R1', 320, 240), r100('R2', 480, 240)],
  [['A.t', 'R1.a'], ['R1.b', 'R2.a'], ['R2.b', 'B.t']],
);
/** 100 + (100 // 100) */
const three = resistanceBench(
  [r100('R1', 280, 240), r100('R2', 480, 180), r100('R3', 480, 300)],
  [['A.t', 'R1.a'], ['R1.b', 'R2.a'], ['R1.b', 'R3.a'], ['R2.b', 'B.t'], ['R3.b', 'B.t']],
);
/** (100 * 3) // (100 * 3) */
const six = resistanceBench(
  [
    r100('R1', 260, 180), r100('R2', 400, 180), r100('R3', 540, 180),
    r100('R4', 260, 300), r100('R5', 400, 300), r100('R6', 540, 300),
  ],
  [
    ['A.t', 'R1.a'], ['R1.b', 'R2.a'], ['R2.b', 'R3.a'], ['R3.b', 'B.t'],
    ['A.t', 'R4.a'], ['R4.b', 'R5.a'], ['R5.b', 'R6.a'], ['R6.b', 'B.t'],
  ],
);

const only100 = {
  type: 'allParams', label: '使用する抵抗はすべて100 Ω', kind: 'resistor', param: 'resistance', allowed: [100],
};
const partDefaults = [{ kind: 'resistor', params: { resistance: 100 }, locked: true }];

export const m002 = {
  id: 'M002',
  version: 1,
  title: '指定された合成抵抗を作れ',
  world: 'W02',
  difficulty: 1,
  prerequisites: ['M001'],
  objectives: [
    '直列と並列の合成抵抗を計算できる。',
    '並列にすると合成抵抗が小さくなる理由を説明できる。',
    '限られた部品を組み合わせ、目標の抵抗値を複数の方法で実現できる。',
  ],
  background:
    '試作中に50 Ωの抵抗が必要になったが、手元には100 Ωしかない。部品を買い足さずに、手持ちの抵抗を組み合わせて目標の値を作る。',
  fixedConditions: ['使える抵抗は100 Ωだけである。', '導線の抵抗は0とする。', '抵抗計は理想測定器とする。'],
  variables: ['抵抗の本数', '接続のしかた'],
  estimatedMinutes: 20,
  steps: [
    {
      type: 'predict',
      id: 's1',
      title: '2本つなぐとどうなるか',
      lessonStep: 5,
      required: false,
      skills: ['dc'],
      circuit: resistanceBench(),
      body: '100 Ωの抵抗を2本使う。つなぎ方によって、全体の抵抗はどう変わるだろうか。',
      questions: [
        {
          id: 'q1', prompt: '直列につないだときの合成抵抗', unit: 'Ω', expected: 200, tolerance: 0.02,
          solution: '$R = 100 + 100 = 200$ Ω。',
          pitfalls: [],
          simulate: { circuit: series, quantity: { kind: 'resistanceBetween', a: 'A', b: 'B' } },
        },
        {
          id: 'q2', prompt: '並列につないだときの合成抵抗', unit: 'Ω', expected: 50, tolerance: 0.02,
          solution: '$1/R = 1/100 + 1/100 = 2/100$ より $R = 50$ Ω。',
          pitfalls: [
            { value: 200, feedback: '並列では電流の通り道が増えるので、全体としては流れやすくなり、合成抵抗は小さくなる。', misconception: 'parallel-increases' },
            { value: 0.02, feedback: '1/Rを求めたところで止まっている。最後に逆数を取ろう。' },
          ],
          simulate: { circuit: parallel, quantity: { kind: 'resistanceBetween', a: 'A', b: 'B' } },
        },
      ],
    },
    {
      type: 'design',
      id: 's2',
      title: '50 Ωを作る',
      lessonStep: 6,
      required: true,
      skills: ['dc', 'design'],
      circuit: resistanceBench(),
      body: '左の部品ライブラリから抵抗を2本配置し、端子Aと端子Bの間につなぐ。抵抗計OM1の値を見ながら配線しよう。',
      requirements: ['A-B間の合成抵抗が50 Ω', '100 Ωの抵抗をちょうど2本使う'],
      allowedKinds: ['resistor', 'junction'],
      partDefaults,
      conditions: [
        {
          label: '基本条件',
          checks: [
            { type: 'quantity', label: 'A-B間の合成抵抗', quantity: { kind: 'resistanceBetween', a: 'A', b: 'B' }, unit: 'Ω', target: 50, tolerance: 0.001 },
            { type: 'partCount', label: '抵抗の本数', kind: 'resistor', min: 2, max: 2 },
            only100,
          ],
        },
      ],
      modelDesign: '2本の抵抗を、どちらも一端をA、もう一端をBにつなぐ(並列)。',
      alternatives: '2本で50 Ωになる接続は並列だけである。直列では200 Ωになる。',
      solutions: [parallel],
      hints: [
        '電流がAからBへ行く通り道が何本あるかを見る。',
        '50 Ωは100 Ωより小さい。流れやすさ(コンダクタンス)を増やす必要がある。',
        '並列の合成抵抗: $1/R = 1/R_1 + 1/R_2$。',
        '両方の抵抗の一端をAに、もう一端をBにつなぐ。',
        '$1/R = 1/100 + 1/100 = 1/50$ なので $R = 50$ Ω。2本をA-B間に並列につなげば完成である。',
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
        '直列では電流が2つの抵抗を順に通るので、抵抗値が足される。並列では通り道が2本になり、同じ電圧で2倍の電流が流れるので、抵抗値は半分になる。',
    },
    {
      type: 'choice',
      id: 's4',
      title: '並列にさらに抵抗を足すと',
      lessonStep: 12,
      required: true,
      skills: ['dc'],
      body: '',
      question: {
        prompt: '100 Ω 2本の並列回路に、さらに1 MΩの抵抗を並列に追加する。合成抵抗はどうなるか。',
        options: [
          { text: '大きな抵抗を足すので、50 Ωより大きくなる。', correct: false, misconception: 'parallel-increases', feedback: '足す抵抗の大きさではなく、通り道が1本増えることに注目しよう。流れにくい通り道でも、増えれば全体は少し流れやすくなる。' },
          { text: '50 Ωよりわずかに小さくなる。', correct: true, feedback: '正しい。コンダクタンスは必ず増えるので、合成抵抗は必ず小さくなる。' },
          { text: '1 MΩは大きすぎるので、まったく変わらない。', correct: false, feedback: '実用上は無視できるが、厳密には約49.9975 Ωになる。「変わらない」と「無視できる」を区別しよう。' },
        ],
      },
      explanation: '正の抵抗を並列に追加すると、値によらず合成抵抗は必ず小さくなる。合成抵抗は、並列にしたどの抵抗よりも小さい。',
    },
    {
      type: 'design',
      id: 's5',
      title: '150 Ωを作る',
      lessonStep: 11,
      required: true,
      skills: ['dc', 'design'],
      circuit: resistanceBench(),
      body: '今度は正解が1つではない。まず作れる方法を見つけ、余裕があれば別の接続も試そう。',
      requirements: ['A-B間の合成抵抗が150 Ω', '100 Ωの抵抗を6本以内で使う'],
      allowedKinds: ['resistor', 'junction'],
      partDefaults,
      conditions: [
        {
          label: '基本条件',
          checks: [
            { type: 'quantity', label: 'A-B間の合成抵抗', quantity: { kind: 'resistanceBetween', a: 'A', b: 'B' }, unit: 'Ω', target: 150, tolerance: 0.001 },
            { type: 'partCount', label: '抵抗の本数', kind: 'resistor', min: 1, max: 6 },
            only100,
          ],
        },
      ],
      modelDesign: '1本の直列に、2本の並列をつなぐ。$100 + 50 = 150$ Ω。使う抵抗は3本である。',
      alternatives: '3本直列(300 Ω)を2組作って並列にしても150 Ωになる。部品は6本に増えるが、1本当たりの消費電力は小さくなり、発熱を分散できる。',
      solutions: [three, six],
      hints: [
        '150を、作れる値の和として見る。',
        '直列は抵抗値の足し算、並列は抵抗値を小さくする操作である。',
        '直列 $R = R_1 + R_2$ と、並列 $R = R_1R_2/(R_1+R_2)$ を組み合わせる。',
        '150 = 100 + 50 と分ける。50 Ωは前の課題で作った。',
        'Aから1本目の抵抗を通り、その先で2本の並列に分かれてBへ向かう。$100 + 50 = 150$ Ω。',
      ],
    },
    {
      type: 'numeric',
      id: 's6',
      title: '値の異なる並列',
      lessonStep: 13,
      required: true,
      skills: ['dc', 'math'],
      body: '300 Ωと600 Ωを並列につなぐ。',
      questions: [
        {
          id: 'q1', prompt: '合成抵抗', unit: 'Ω', expected: 200, tolerance: 0.01,
          solution: '$R = \\frac{300 \\times 600}{300 + 600} = \\frac{180000}{900} = 200$ Ω。',
          pitfalls: [
            { value: 900, feedback: 'これは直列の計算である。並列では、どちらの抵抗よりも小さくなるはずである。', misconception: 'parallel-increases' },
            { value: 450, feedback: '平均を取っている。並列の合成抵抗は、小さい方の300 Ωよりさらに小さくなる。' },
          ],
        },
      ],
      hints: [
        '答えは、小さい方の抵抗300 Ωより小さくなるはずである。',
        'それぞれの流れやすさ(1/R)を足す。',
        '$1/R = 1/300 + 1/600$。',
        '$1/300 = 2/600$ なので、$1/R = 3/600$。',
        '$R = 600/3 = 200$ Ω。',
      ],
    },
    {
      type: 'explain',
      id: 's7',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['math'],
      body: '',
      prompts: ['並列にすると合成抵抗が小さくなるのはなぜか。', '直列と並列で、共通になる量(電圧か電流か)は何か。'],
      keywords: ['電流', '電圧', '共通', '通り道', 'コンダクタンス'],
      rubric: [
        '並列では電圧が共通で、電流が足し合わされると述べた。',
        '直列では電流が共通で、電圧が足し合わされると述べた。',
        '通り道またはコンダクタンスの増加と、合成抵抗の減少を結び付けた。',
      ],
      modelAnswer:
        '並列では各抵抗に同じ電圧がかかり、それぞれに電流が流れる。全体の電流は各枝の和なので、1本のときより多く流れる。同じ電圧で電流が増えるので、合成抵抗は小さくなる。直列では電流が共通で、各抵抗の電圧が足し合わされるため、抵抗値の和になる。',
    },
  ],
  explanation: {
    summary: '直列では電流が共通なので抵抗が足され、並列では電圧が共通なのでコンダクタンス(抵抗の逆数)が足される。',
    levels: {
      intuitive:
        '抵抗を狭い通路と考える。通路を縦につなぐと通りにくくなり、横に並べると通りやすくなる。\nこの比喩は「通りやすさが増える、減る」という大小関係には使える。ただし、混雑による待ち時間のような効果は、抵抗回路には当てはまらない。',
      highSchool: '直列: $R = R_1 + R_2$。並列: $\\frac{1}{R} = \\frac{1}{R_1} + \\frac{1}{R_2}$。同じ抵抗n本なら、直列は $nR$、並列は $R/n$ になる。',
      undergraduate:
        '直列では電流 $I$ が共通で $V = V_1 + V_2 = (R_1 + R_2)I$(電圧則)。並列では電圧 $V$ が共通で $I = I_1 + I_2 = (G_1 + G_2)V$(電流則)。直列では抵抗、並列ではコンダクタンスが加法的になる。両者は電圧と電流を入れ替えた双対の関係にある。',
      advanced:
        '任意の抵抗回路網を2端子から見た等価抵抗は、節点アドミタンス行列から求められる。直列と並列に分解できない回路(ブリッジなど)でも、この方法や $\\Delta$-Y変換で計算できる。このアプリの抵抗計も、試験電流1 Aを流して節点方程式を解いている。',
      practice:
        '抵抗を組み合わせる目的は、値の実現だけではない。消費電力の分散、耐電圧の確保、ばらつきの平均化にも使う。一方で、部品点数と実装面積が増える。',
    },
    example: [
      '問い: 100 Ωの抵抗だけを使って150 Ωを作る。',
      '1. 目標は100 Ωより大きいので、少なくとも一部は直列になる。',
      '2. $150 = 100 + 50$ と分ける。',
      '3. 50 Ωは100 Ω 2本の並列で作れる。$\\frac{100 \\times 100}{100 + 100} = 50$ Ω。',
      '4. 100 Ωと、この50 Ωを直列につなぐ。合計150 Ω、使用本数は3本。',
      '5. 検算: 1.5 Vを加えると全電流は $1.5/150 = 10$ mA。並列部分では5 mAずつに分かれ、電圧は $1 + 0.5 = 1.5$ Vとなり矛盾しない。',
    ],
    formulas: ['series', 'parallel'],
  },
  commonMistakes: [
    '並列の計算で1/Rを求めたまま、逆数を取り忘れる。',
    '図の上で縦に並んでいるだけで直列、横に並んでいるだけで並列と判断する。判断の基準は、端子がどの節点を共有しているかである。',
  ],
  advanced: '100 Ωの抵抗だけで120 Ωは作れるだろうか。自由実験室の「合成抵抗の測定」で挑戦しよう。',
  relatedUnits: ['W02', 'W18'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '120 Ωの抵抗3本を並列につないだときの合成抵抗はいくらか。', unit: 'Ω', expected: 40, tolerance: 0.01,
      solution: '同じ抵抗3本の並列なので $120/3 = 40$ Ω。',
      pitfalls: [{ value: 360, feedback: 'これは直列の値である。', misconception: 'parallel-increases' }],
    },
    {
      id: 'r2', prompt: '200 Ωの抵抗に、ある抵抗を並列につないで50 Ωにしたい。必要な抵抗値はいくらか。', unit: 'Ω', expected: 66.6667, tolerance: 0.01,
      solution: '$1/R_x = 1/50 - 1/200 = 3/200$ より $R_x = 66.7$ Ω。',
      pitfalls: [{ value: 150, feedback: '抵抗値の引き算をしている。並列で引けるのは1/R(コンダクタンス)である。' }],
    },
  ],
};
