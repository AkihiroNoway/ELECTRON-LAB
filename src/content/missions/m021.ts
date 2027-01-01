import { fieldScene } from '../fieldPresets';
import { diodeCircuit } from '../presets';

const junction = fieldScene('junction', 'PN接合と空乏層');
const reverse = fieldScene('junction', '逆方向の電圧を加えたPN接合', { bias: -2.142 });
const lopsided = fieldScene('junction', '不純物密度の違うPN接合', { acceptors: 1e24, donors: 1e22 });
const forward = diodeCircuit(10.66, 1000);

export const m021 = {
  id: 'M021',
  version: 1,
  title: 'PN接合の障壁から、ダイオードの特性を説明せよ',
  world: 'W06',
  difficulty: 3,
  prerequisites: ['M005', 'M016'],
  objectives: [
    '空乏層と拡散電位ができる理由を説明できる。',
    '加える電圧と不純物密度から、空乏層の幅の変化を予測できる。',
    'ダイオードの電圧が、電流と温度によって変わることを説明できる。',
  ],
  background:
    'ダイオードは、一方向にだけ電流を通す。中に弁があるわけではなく、性質の違う2種類のシリコンがつながっているだけである。何が電流を止め、何が流しているのだろうか。',
  fixedConditions: ['材料はシリコンとする。', '不純物密度は、接合面で階段状に変わる。', 'ダイオードは1 mA、27 ℃で0.6 Vになるものを使う。'],
  variables: ['不純物密度', '加える電圧', '温度'],
  estimatedMinutes: 40,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '加える電圧を変えて、空乏層を観察する',
      lessonStep: 4,
      required: true,
      skills: ['semiconductor', 'measurement'],
      scene: junction,
      body: 'p型の正孔とn型の電子は、境目を越えて相手側へ広がり、打ち消し合う。後には動けないイオンが残り、キャリアのない空乏層ができる。イオンの作る電場が、それ以上の広がりを止める。\n「加える電圧」を順方向(正)と逆方向(負)に3種類以上変えて記録しよう。下のバンド図で、障壁の高さの変化も見よう。',
      records: [{ label: '加える電圧を3種類以上記録', component: 'scene', param: 'bias', distinct: 3 }],
      hints: [
        '-5 V、0 V、0.4 Vのように、符号の違う値を比べる。',
        '空乏層の幅と、両端の電位差を記録から比べる。',
        '両端の電位差は、拡散電位から加えた電圧を引いた値である。',
        '逆方向の電圧は障壁を高くし、順方向の電圧は低くする。',
        '0 Vで幅430 nm、-5 Vで1.22 μm、0.4 Vでは約285 nmになる。',
      ],
    },
    {
      type: 'predict',
      id: 's2',
      title: '逆方向の電圧を加えたときの幅を予測する',
      lessonStep: 6,
      required: true,
      skills: ['semiconductor'],
      scene: reverse,
      body: '拡散電位は0.714 Vで、電圧を加えないときの空乏層の幅は430 nmだった。逆方向に2.142 V(拡散電位の3倍)を加える。幅は、両端の電位差の平方根に比例する。',
      questions: [
        {
          id: 'q1', prompt: '空乏層の幅', unit: 'm', expected: 8.6e-7, tolerance: 0.03, estimate: 0.005,
          solution: '両端の電位差は $0.714 + 2.142 = 2.856$ Vで、4倍になる。幅は $\\sqrt{4} = 2$ 倍の860 nm。',
          pitfalls: [
            { value: 1.72e-6, feedback: '電位差に比例するとしている。幅は平方根に比例する。' },
            { value: 7.45e-7, feedback: '加えた電圧だけで計算している。もともとある拡散電位を足そう。' },
          ],
          field: { scene: reverse, measure: 'width' },
        },
      ],
    },
    {
      type: 'compare',
      id: 's3',
      title: '予測と結果を比べる',
      lessonStep: 8,
      required: true,
      skills: ['semiconductor'],
      body: '記録したグラフの縦軸を「単位面積あたりの接合容量」に変えてみよう。',
      predictStep: 's2',
      commentary:
        '空乏層の外側から順にキャリアが引き出され、イオンが現れる。幅が広がるほど、同じ幅を増やすのに大きな電圧が必要になるため、平方根の関係になる。空乏層はコンデンサの誘電体のように働き、幅が2倍になると容量は半分になる。',
    },
    {
      type: 'choice',
      id: 's4',
      title: '空乏層はどちらに広がるか',
      lessonStep: 12,
      required: true,
      skills: ['semiconductor'],
      scene: lopsided,
      body: 'p型の不純物密度を、n型の100倍にした。図と「測定値」を見てから答えよう。',
      question: {
        prompt: '空乏層は、どちら側に広く広がるか。また、それはなぜか。',
        options: [
          { text: 'p型側。イオンが多いほど、広い範囲に及ぶから', correct: false, feedback: 'イオンの密度が高ければ、必要な電気量を狭い範囲でそろえられる。' },
          { text: 'n型側。両側のイオンの電気量が等しくなるには、密度の低い側が広くなる必要があるから', correct: true, feedback: '正しい。幅の比は、不純物密度の比の逆になる。' },
          { text: '両側に同じ幅で広がる。電子と正孔は1個ずつ打ち消し合うから', correct: false, feedback: '等しいのは電気量である。密度が違えば、同じ電気量に必要な幅も違う。' },
        ],
      },
      explanation: '接合全体は電気的に中性なので、$N_A x_p = N_D x_n$ が成り立つ。ここでは幅の比が1:100になり、ほとんどがn型側にある。',
    },
    {
      type: 'numeric',
      id: 's5',
      title: '電流と電圧の関係を計算する',
      lessonStep: 10,
      required: true,
      skills: ['semiconductor', 'math'],
      circuit: forward,
      body: '障壁が下がると、越えられるキャリアの数は指数関数で増える。ダイオードの電流は $i = I_S(e^{v/V_T} - 1)$ で、$V_T = 25.9$ mV(27 ℃)である。このダイオードは、1 mAのとき0.6 Vになる。「特性曲線」も開いてみよう。',
      questions: [
        {
          id: 'q1', prompt: '電流が約10 mAになる、この回路でのD1の電圧', unit: 'V', expected: 0.6 + 0.0258649 * Math.log(10), tolerance: 0.01, estimate: 0.001,
          solution: '電流が10倍になると、電圧は $V_T\\ln 10 = 59.6$ mV増える。$0.6 + 0.0596 = 0.660$ V。',
          pitfalls: [
            { value: 0.6, feedback: '電圧を一定とみなしている。変化は小さいが、0ではない。', misconception: 'led-constant-voltage' },
            { value: 6, feedback: '電流と電圧が比例するとしている。ダイオードは抵抗ではない。' },
          ],
          simulate: { circuit: forward, quantity: { kind: 'elementVoltage', component: 'D1' } },
        },
        {
          id: 'q2', prompt: '電圧が0.1 V高くなると、電流は何倍になるか', unit: '', expected: Math.exp(0.1 / 0.0258649), tolerance: 0.05,
          solution: '$e^{0.1/0.0259} \\approx 48$ 倍。わずかな電圧の差が、大きな電流の差になる。',
          pitfalls: [{ value: 0.7 / 0.6, feedback: '電流と電圧が比例するとしている。指数関数で計算しよう。' }],
        },
      ],
      hints: [
        '電流の比から、電圧の差を求める。',
        '1が無視できるほど大きな指数なので、$i \\approx I_S e^{v/V_T}$ としてよい。',
        '$v_2 - v_1 = V_T\\ln(i_2/i_1)$。',
        '$\\ln 10 = 2.303$。',
        '0.660 Vと約48倍。',
      ],
    },
    {
      type: 'observe',
      id: 's6',
      title: '温度を変えて電圧を測る',
      lessonStep: 11,
      required: true,
      skills: ['semiconductor', 'measurement'],
      circuit: diodeCircuit(5, 1000),
      body: 'D1の温度を3種類以上変え、電圧VM1と電流A1を記録しよう。1 ℃あたり、電圧は何mV変わるだろうか。',
      records: [{ label: '温度を3種類以上記録', component: 'D1', param: 'temperature', distinct: 3, minMeters: 2 }],
      hints: [
        '温度が上がると、障壁を越えるキャリアは増える。',
        '電流がほぼ一定なら、必要な電圧はどう変わるかを考える。',
        '「グラフ」で、横軸を温度、縦軸を電圧にして傾きを読む。',
        '傾きは負になる。',
        '27 ℃で0.638 V、77 ℃で0.545 V。1 ℃あたり約-1.9 mVである。',
      ],
    },
    {
      type: 'explain',
      id: 's7',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['semiconductor'],
      body: '',
      prompts: ['逆方向の電圧では電流がほとんど流れず、順方向では急に増えるのはなぜか。', '温度が上がると、同じ電流に必要な電圧が下がるのはなぜか。'],
      keywords: ['空乏層', '障壁', '拡散', '電子', '正孔', '温度'],
      rubric: [
        '加える電圧が障壁の高さを変えることを述べた。',
        '障壁を越えるキャリアの数が、高さに対して指数関数で変わることを述べた。',
        '温度が高いほど、障壁を越えるキャリアが増えることを述べた。',
      ],
      modelAnswer:
        'PN接合には、イオンの電場による障壁がある。逆方向の電圧は障壁を高くするため、越えられるキャリアがほとんどなくなる。順方向の電圧は障壁を低くし、越えられるキャリアの数は指数関数で増える。温度が上がると、熱のエネルギーで障壁を越えるキャリアと、真性キャリアが増えるため、同じ電流をより低い電圧で流せる。',
    },
  ],
  explanation: {
    summary: 'PN接合の電流は、障壁を越えるキャリアの数で決まる。障壁は加えた電圧の分だけ変わり、キャリアの数は指数関数で変わるため、電流も指数関数になる。',
    levels: {
      intuitive: '丘の両側に、さまざまな高さまで跳べる人が大勢いるとする。高く跳べる人ほど少ない。丘を少し低くすると越えられる人は急に増え、高くするとほとんどいなくなる。\n実際のキャリアは人のように分かれて並んでいるのではなく、熱運動のエネルギーの分布に従っている。',
      highSchool: 'p型には正孔、n型には電子が多い。境目では両者が結び付き、動けないイオンだけの空乏層が残る。順方向は障壁を下げる向き、逆方向は上げる向きである。',
      undergraduate: 'ポアソン方程式 $d^2\\phi/dx^2 = -\\rho/\\varepsilon$ を、空乏層の中で $\\rho = \\pm qN$ として2回積分すると、幅が $\\sqrt{V_{bi}-V}$ に比例する。空乏層の端の少数キャリアは $e^{qV/kT}$ 倍になり、その拡散がダイオードの電流になる。',
      advanced: '$V_{bi}$ は両側のフェルミ準位の差に当たる。電圧を加えると準フェルミ準位が $qV$ だけ分かれる。$I_S$ の温度依存は主に $n_i^2 \\propto T^3e^{-E_g/kT}$ による。空乏層での再結合が主になる小さな電流では、理想係数 $n$ が2に近づく。',
      practice: '温度によるベース・エミッタ間の電圧の変化は、温度センサーや基準電圧の回路に使われる。並列のダイオードでは、温かい素子ほど電流が増え、さらに温まるため、電流が偏ることがある。',
    },
    example: [
      '問い: $N_A = 10^{23}$、$N_D = 10^{21}$ m⁻³、27 ℃のシリコンの拡散電位を求める。$n_i = 10^{16}$ m⁻³とする。',
      '1. $N_AN_D/n_i^2 = 10^{44}/10^{32} = 10^{12}$。',
      '2. $\\ln 10^{12} = 27.6$。',
      '3. $V_{bi} = 0.0259 \\times 27.6 = 0.714$ V。',
      '4. 空乏層はほとんどn型側に広がる。',
    ],
    formulas: ['pn-depletion', 'diode-law'],
  },
  commonMistakes: [
    'ダイオードの順方向電圧を、決まった定数とみなす。',
    '空乏層には電荷がないと考える。ないのは動けるキャリアで、イオンの電荷はある。',
    '逆方向の電流が、完全に0だと考える。',
  ],
  advanced: '自由実験室の「太陽電池の等価回路」で、R1を掃引し、電力が最大になる抵抗を探そう。光による電流I1を半分にすると、その抵抗はどう変わるだろうか。',
  relatedUnits: ['W05', 'W06', 'W07'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '空乏層の両端の電位差が9倍になると、幅は何倍になるか。', unit: '', expected: 3, tolerance: 0.02,
      solution: '幅は電位差の平方根に比例する。$\\sqrt{9} = 3$ 倍。',
      pitfalls: [{ value: 9, feedback: '比例ではなく、平方根の関係である。' }],
    },
    {
      id: 'r2', prompt: '27 ℃で、1 mAのとき0.60 Vのダイオード(理想係数1)に100 mAを流す。電圧はいくらか。直列抵抗は無視する。', unit: 'V', expected: 0.6 + 0.0258649 * Math.log(100), tolerance: 0.01,
      solution: '電流が100倍なので、$2 \\times 59.6 = 119$ mV増える。0.719 V。',
      pitfalls: [{ value: 0.6, feedback: '電圧を一定とみなしている。10倍ごとに約60 mV増える。' }],
    },
  ],
};
