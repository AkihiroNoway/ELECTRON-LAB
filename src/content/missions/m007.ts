import { createDocument } from '../../engine/circuit/build';
import type { CircuitComponent } from '../../engine/circuit/types';
import { part } from '../presets';

/** 既知の抵抗R1と、値を伏せた抵抗RXの直列回路。 */
const seriesUnknown = (r1: number, rx: number, extra: CircuitComponent[] = [], wires: Array<[string, string]> = []) =>
  createDocument(
    'unknown',
    '未知の抵抗',
    [
      part('vsource', 'V1', 160, 260, 90, { params: { voltage: 9 }, fixed: true, lockedParams: ['internalResistance'] }),
      part('resistor', 'R1', 360, 120, 0, { params: { resistance: r1 }, fixed: true, lockedParams: ['resistance'] }),
      part('resistor', 'RX', 500, 260, 90, { params: { resistance: rx }, fixed: true, lockedParams: ['resistance'], hidden: true }),
      part('ground', 'GND1', 160, 400, 0, { fixed: true }),
      ...extra,
    ],
    [['V1.p', 'R1.a'], ['R1.b', 'RX.a'], ['RX.b', 'V1.n'], ['V1.n', 'GND1.g'], ...wires],
  );

const bench = seriesUnknown(1000, 2200);
/** 高抵抗の測定。内部抵抗10 MΩの電圧計をRXにつなぐ。 */
const highResistance = seriesUnknown(
  1e6,
  1e6,
  [part('voltmeter', 'VM1', 640, 260, 90, { params: { ideal: false, internalResistance: 1e7 }, fixed: true, lockedParams: ['ideal', 'internalResistance'] })],
  [['VM1.p', 'RX.a'], ['VM1.n', 'RX.b']],
);

export const m007 = {
  id: 'M007',
  version: 1,
  title: '未知の抵抗値を特定せよ',
  world: 'W02',
  difficulty: 3,
  prerequisites: ['M003'],
  objectives: [
    '既知の電源と抵抗を使い、未知の抵抗値を測定値から求められる。',
    '測定点と測定器を自分で選び、方法による違いを説明できる。',
    '電圧計の内部抵抗が測定に与える影響を計算し、補正できる。',
  ],
  background:
    '表示の消えた抵抗が1本ある。抵抗計は手元になく、あるのは9 Vの電源、値の分かっている1 kΩの抵抗、電圧計、電流計である。測定点は自分で選んでよい。どう測れば、値を特定できるだろうか。',
  fixedConditions: ['R1 = 1 kΩは正確な値とする。', '最初の課題では、測定器は理想とする。', 'RXの値は表示されない。'],
  variables: ['測定器の種類とつなぐ場所', '電源V1の電圧'],
  estimatedMinutes: 25,
  steps: [
    {
      type: 'choice',
      id: 's1',
      title: '測定の計画を立てる',
      lessonStep: 3,
      required: true,
      skills: ['measurement', 'dc'],
      circuit: bench,
      body: '電源電圧とR1の値は分かっている。測定する前に、必要な測定を考えよう。',
      question: {
        prompt: 'RXの値を求めるには、最低で何か所を測ればよいか。',
        options: [
          { text: '1か所。R1かRXの電圧、または回路の電流のどれか1つが分かれば計算できる。', correct: true, feedback: '正しい。電源電圧とR1が既知なので、残りの未知数は1つである。' },
          { text: '2か所。RXの電圧と電流の両方を、必ず測らなければならない。', correct: false, feedback: 'RXの電圧と電流は、確かに必要である。しかし片方が分かれば、もう片方は電源電圧とR1から計算できる。' },
          { text: '測定では分からない。値の表示がないと計算できない。', correct: false, feedback: '抵抗値は電圧と電流の比である。どちらも測定と計算で求められる。' },
        ],
      },
      explanation:
        '未知数の数だけ、独立な式が必要になる。直列回路では電流が共通なので、$V_1 = R_1 I + R_X I$ の1本の式に、測定値を1つ加えれば $R_X$ が決まる。2か所以上を測ると、結果を互いに検算できる。',
    },
    {
      type: 'observe',
      id: 's2',
      title: '測定点を決めて測る',
      lessonStep: 6,
      required: true,
      skills: ['measurement'],
      tools: ['voltmeter', 'ammeter', 'junction'],
      circuit: bench,
      body: '左の部品ライブラリから電圧計または電流計を置き、配線して測る。電流計を直列に入れるときは、先にその場所の配線をクリックして削除する。\nV1の電圧を変えて、3種類以上の条件で記録しよう。',
      records: [
        { label: '測定器をつなぎ、V1の電圧を変えて3種類以上を記録', component: 'V1', param: 'voltage', distinct: 3, minMeters: 1 },
      ],
      hints: [
        'RXの両端、またはR1の両端に注目する。',
        '電圧計を使うなら、2点間の電圧を測る。電流計を使うなら、回路を切ってその間に入れる。',
        '電圧計は並列、電流計は直列につなぐ。',
        '電圧計を1つ置き、+をRXの上側(端子1)、-を下側(端子2)につなぐ。',
        'V1を3 V、6 V、9 Vにして記録する。RXの電圧は約2.06 V、4.13 V、6.19 Vになる。',
      ],
    },
    {
      type: 'numeric',
      id: 's3',
      title: 'RXの値を求める',
      lessonStep: 10,
      required: true,
      skills: ['measurement', 'dc'],
      tools: ['voltmeter', 'ammeter', 'junction'],
      body: '測定値からRXを計算しよう。どの方法でもよい。真の値との差が2 %以内なら合格とする。',
      questions: [
        {
          id: 'q1', prompt: 'RXの推定値', unit: 'Ω', expected: 2200, tolerance: 0.02,
          solution:
            'RXの電圧 $V_X$ を測った場合は $R_X = R_1\\frac{V_X}{V_1 - V_X}$。9 Vでは $1000 \\times 6.1875/2.8125 = 2200$ Ω。電流を測った場合は $V_1/I - R_1 = 9/0.0028125 - 1000 = 2200$ Ω。',
          pitfalls: [
            { value: 3200, feedback: 'R1とRXの合計である。電源電圧÷電流からR1を引こう。' },
            { value: 454.5, feedback: '分圧の比が逆になっている。$V_X$ が大きいほど、$R_X$ も大きいはずである。' },
          ],
        },
      ],
      hints: [
        '測ったのが、RXの電圧、R1の電圧、電流のどれかを確認する。',
        'RXの電圧と、RXに流れる電流が必要である。直列なので、電流はR1と同じである。',
        '$I = (V_1 - V_X)/R_1$、$R_X = V_X/I$。',
        'V1 = 9 VでRXの電圧が6.19 Vなら、R1の電圧は2.81 V、電流は2.81 mA。',
        '$6.19/0.00281 \\approx 2200$ Ω。',
      ],
    },
    {
      type: 'choice',
      id: 's4',
      title: '誤差の小さい測り方',
      lessonStep: 12,
      required: true,
      skills: ['measurement', 'math'],
      body: '',
      question: {
        prompt: '既知の抵抗R1を1 kΩではなく10 Ωにした。RX(約2.2 kΩ)の電圧だけを測って求めると、どうなるか。',
        options: [
          { text: 'R1が小さいほど回路が単純になり、正確に求められる。', correct: false, feedback: 'RXの電圧は電源電圧とほとんど同じになる。電流を決めるのはどの電圧かを考えよう。' },
          { text: 'RXの電圧が電源電圧とほぼ等しくなり、わずかな読取り誤差がRXの大きな誤差になる。', correct: true, feedback: '正しい。電流は $V_1 - V_X$ から求めるので、近い値どうしの引き算で精度を失う。' },
          { text: 'どのR1でも、求められる精度は同じである。', correct: false, feedback: '計算式は正しくても、測定値の誤差の影響は回路の条件で変わる。' },
        ],
      },
      explanation:
        '$R_X = R_1 V_X/(V_1 - V_X)$ では、分母が小さいほど、読取り誤差が大きく拡大される。R1とRXが同じ程度のとき、電圧の誤差の影響が最も小さい。この考え方は、センサの分圧抵抗を選ぶときにも使う。',
    },
    {
      type: 'numeric',
      id: 's5',
      title: '測定器が回路を変える場合',
      lessonStep: 11,
      required: true,
      skills: ['measurement', 'dc'],
      circuit: highResistance,
      body: '今度はR1 = 1 MΩで、RXも高抵抗である。電圧計VM1の内部抵抗は10 MΩとする。電圧計をつなぐと、RXと並列に10 MΩが入る。',
      questions: [
        {
          id: 'q1', prompt: '電圧計の影響を無視して計算したRX', unit: 'Ω', expected: 1e7 / 11, tolerance: 0.01,
          solution: 'VM1の値は約4.286 V。$1\\,\\text{M} \\times 4.286/(9 - 4.286) \\approx 909$ kΩ。これはRXと10 MΩの並列の値である。',
          pitfalls: [{ value: 1e6, feedback: '影響を補正した後の値である。まずは測定値をそのまま使って計算しよう。' }],
        },
        {
          id: 'q2', prompt: '電圧計の内部抵抗を補正したRX', unit: 'Ω', expected: 1e6, tolerance: 0.01,
          solution: '$\\frac{1}{R_X} = \\frac{1}{909\\,\\text{k}} - \\frac{1}{10\\,\\text{M}}$ より $R_X \\approx 1$ MΩ。補正しないと約9 %小さく見積もる。',
          pitfalls: [
            { value: 1e7 / 11, feedback: 'RXと電圧計の並列の値である。電圧計の分のコンダクタンスを引こう。' },
            { value: 833333.3, feedback: '電圧計の影響を、もう一度加えている。並列から元の抵抗へ戻すには、逆数の引き算をする。' },
          ],
        },
      ],
      hints: [
        'VM1の値と、電圧計がどの部品と並列かを見る。',
        '測定値から求まるのは、RXと電圧計の内部抵抗を合わせた抵抗である。',
        '並列の式 $\\frac{1}{R\'} = \\frac{1}{R_X} + \\frac{1}{R_V}$ を、$R_X$ について解く。',
        '$R\' = 10^6 \\times 4.286/4.714 \\approx 909$ kΩ。',
        '$1/R_X = 1/909\\,\\text{k} - 1/10\\,\\text{M} \\approx 1.0$ μSなので、$R_X \\approx 1$ MΩ。',
      ],
    },
    {
      type: 'explain',
      id: 's6',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['measurement'],
      body: '',
      prompts: ['自分が使った方法と、その理由を説明しよう。', '別の方法を1つ挙げ、どのような場合に有利かを述べよう。', '電圧計が測定値を変えてしまうのは、どのような回路か。'],
      keywords: ['直列', '並列', '内部抵抗', '電流', '誤差', '補正'],
      rubric: [
        '測定した量から、RXの電圧と電流を求める手順を述べた。',
        '別の方法と比べて、測定回数や回路の変更の有無に触れた。',
        '測る抵抗が、電圧計の内部抵抗に近いほど影響が大きいことを述べた。',
      ],
      modelAnswer:
        'RXの電圧を測り、電源電圧との差をR1で割って電流を求め、電圧÷電流でRXを計算した。電圧計は回路を切らずにつなげる。電流計で電流を直接測る方法は計算が簡単だが、回路を切って入れる必要がある。測る抵抗が電圧計の内部抵抗に近いと、並列に入った電圧計が回路の抵抗を下げるので、補正が必要になる。',
    },
  ],
  explanation: {
    summary: '抵抗値は電圧と電流の比である。直列にした既知の抵抗を使えば、電圧の測定だけで電流も分かる。測定器も回路の一部として扱う。',
    levels: {
      intuitive: '同じ流れの中に、値の分かっている抵抗と分からない抵抗を並べる。電圧の配分が、そのまま抵抗の配分を表す。\n天びんで、重さの分かる分銅と品物を比べるのに似ている。釣り合いの条件が、この回路では「電流が等しいこと」に当たる。',
      highSchool: '直列なので $\\frac{V_X}{R_X} = \\frac{V_1 - V_X}{R_1}$。これを $R_X$ について解く。',
      undergraduate:
        '求める値を測定値の関数とみなし、誤差の伝わり方を調べる。$R_X = R_1\\frac{V_X}{V_1-V_X}$ を微分すると $\\frac{dR_X}{R_X} = \\frac{V_1}{V_X(V_1 - V_X)}dV_X$。係数は $V_X = V_1/2$、つまり $R_X = R_1$ で最小になる。',
      advanced:
        '電圧計の内部抵抗 $R_V$ による相対誤差は、$R_1$ と $R_X$ の並列抵抗を $R_{th}$ として、読みの低下が $\\frac{R_{th}}{R_{th}+R_V}$ となる。低い抵抗では、逆に導線と接触の抵抗が問題になり、電流用と電圧用の端子を分ける4端子法を使う。高い精度が必要なら、平衡点を探すブリッジを使い、電圧計の目盛りの誤差を避ける。',
      practice:
        '電流検出用のシャント抵抗、サーミスタなどのセンサの読取りは、この課題と同じ分圧回路である。基板上の抵抗を抵抗計で測ると、並列につながる他の部品の影響で小さく表示されることがある。片側を外して測るのが確実である。',
    },
    example: [
      '問い: 9 Vの電源に1 kΩとRXを直列につないだ。RXの電圧は6.1875 Vだった。RXを求める。',
      '1. R1の電圧は、電圧則より $9 - 6.1875 = 2.8125$ V。',
      '2. 電流は $2.8125/1000 = 2.8125$ mA。直列なので、RXにも同じ電流が流れる。',
      '3. $R_X = 6.1875/0.0028125 = 2200$ Ω。',
      '4. 検算: 合計の抵抗は3200 Ωで、$9/3200 = 2.8125$ mAとなり一致する。',
    ],
    formulas: ['ohm', 'divider', 'parallel'],
  },
  commonMistakes: [
    '電源電圧÷電流を、そのままRXとする(R1を引き忘れる)。',
    '電流計を並列につなぎ、電源を短絡する。',
    '電圧計の内部抵抗を考えずに、高抵抗の値を小さく見積もる。',
  ],
  advanced: '自由実験室の「ブリッジ回路」で、中央の電流が0になる条件を探そう。R1とR2の比と、R3とR4の比が等しいとき、未知の1本を、電流計の目盛りの正確さによらずに求められる。',
  relatedUnits: ['W02', 'W14'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '12 Vの電源に2 kΩと未知の抵抗を直列につなぐと、4 mAが流れた。未知の抵抗はいくらか。', unit: 'Ω', expected: 1000, tolerance: 0.01,
      solution: '合計は $12/0.004 = 3$ kΩ。$3 - 2 = 1$ kΩ。',
      pitfalls: [{ value: 3000, feedback: '回路全体の抵抗である。2 kΩを引こう。' }],
    },
    {
      id: 'r2', prompt: '5 Vの電源に、10 kΩ(電源側)と未知の抵抗を直列につないだ。未知の抵抗の電圧は3 Vだった。値はいくらか。', unit: 'Ω', expected: 15000, tolerance: 0.01,
      solution: '電流は $(5 - 3)/10000 = 0.2$ mA。$3/0.0002 = 15$ kΩ。',
      pitfalls: [{ value: 6666.7, feedback: '電圧の比が逆になっている。電圧が大きい方が、抵抗も大きい。' }],
    },
  ],
};
