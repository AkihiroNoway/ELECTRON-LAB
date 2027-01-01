import { parallelResonance, part, resonantCircuit } from '../presets';

const F0 = 1 / (2 * Math.PI * Math.sqrt(0.01 * 1e-6));
const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2];
const RESISTORS = [10, 100].flatMap((k) => E12.map((x) => Number((x * k).toPrecision(3)))).concat(1000);
const CAPACITORS = [1e-9, 1e-8, 1e-7].flatMap((k) => E12.map((x) => Number((x * k).toPrecision(3))));
const atResonance = resonantCircuit(1000, 50, 1e-6);
const tank = parallelResonance(F0);

/** 22 nFと3.3 nFを並列にして、ねらいの値に近づけた別解。 */
const trimmed = resonantCircuit(1e4, 82, 2.2e-8, [part('capacitor', 'C2', 500, 180, 0, { params: { capacitance: 3.3e-9 } })], [['C1.a', 'C2.a'], ['C1.b', 'C2.b']]);

export const m014 = {
  id: 'M014',
  version: 1,
  title: '共振周波数を探し、狙った信号を取り出せ',
  world: 'W04',
  difficulty: 4,
  prerequisites: ['M012', 'M013'],
  objectives: [
    '周波数の掃引から、共振周波数と帯域幅を読み取れる。',
    '直列共振と並列共振の違いを、電流から説明できる。',
    'Q値を考えて、特定の周波数だけを通す回路を設計できる。',
  ],
  background: 'ラジオのアンテナには、多くの放送局の電波が同時に届く。その中から1つの局だけを選び出せるのは、特定の周波数にだけ強く応答する回路があるからである。',
  fixedConditions: ['L1 = 10 mHで、巻線抵抗は0とする。', '電源の振幅は10 Vで一定とする。'],
  variables: ['周波数', '静電容量', '抵抗'],
  estimatedMinutes: 40,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '電流が最大になる周波数を探す',
      lessonStep: 4,
      required: true,
      skills: ['measurement', 'ac'],
      circuit: atResonance,
      body: 'V1の周波数を変え、A1の電流が最大になるところを探そう。5種類以上の周波数で記録する。\n見当を付けるには「掃引」が便利である。周波数を変える量に選び、A1の電流を縦軸にすると、山の位置が分かる。',
      records: [{ label: '周波数を5種類以上記録', component: 'V1', param: 'frequency', distinct: 5, minMeters: 2 }],
      hints: [
        '1 kHzと2 kHzの電流を比べ、間に山があるかを調べる。',
        'コイルとコンデンサのリアクタンスは、周波数に対して逆向きに変わる。',
        '$2\\pi fL = \\frac{1}{2\\pi fC}$ のとき、2つが打ち消し合う。',
        '$f_0 = \\frac{1}{2\\pi\\sqrt{0.01 \\times 10^{-6}}}$。',
        '約1.59 kHzで、電流の実効値が最大の約141 mAになる。',
      ],
    },
    {
      type: 'numeric',
      id: 's2',
      title: '直列共振の電流と電圧',
      lessonStep: 10,
      required: true,
      skills: ['ac', 'math'],
      body: '電源の振幅は10 V(実効値7.07 V)、R1 = 50 Ω、L1 = 10 mH、C1 = 1 μFとする。',
      questions: [
        {
          id: 'q1', prompt: '共振周波数', unit: 'Hz', expected: F0, tolerance: 0.01,
          solution: '$\\frac{1}{2\\pi\\sqrt{10^{-8}}} = \\frac{10^4}{2\\pi} = 1.59$ kHz。',
          pitfalls: [{ value: 1e4, feedback: '角周波数[rad/s]の値である。$2\\pi$ で割ると周波数になる。' }],
        },
        {
          id: 'q2', prompt: '共振しているときの、C1の電圧の実効値', unit: 'V', expected: 20 / Math.SQRT2, tolerance: 0.01,
          solution: '電流は $7.07/50 = 141$ mA。C1のリアクタンスは100 Ωなので $0.141 \\times 100 = 14.1$ V。電源のQ倍(2倍)になる。',
          pitfalls: [
            { value: 10 / Math.SQRT2, feedback: '電源と同じ値である。C1の電圧は、L1の電圧と打ち消し合うので、電源を超えられる。' },
            { value: 20, feedback: '最大値で計算している。実効値で答えよう。' },
          ],
          simulate: { circuit: atResonance, overrides: [{ component: 'V1', param: 'frequency', value: F0 }], quantity: { kind: 'elementVoltage', component: 'C1' } },
        },
      ],
      hints: [
        '共振すると、回路全体のインピーダンスは抵抗だけになる。',
        '電流を先に求め、リアクタンスを掛ける。',
        '$f_0 = \\frac{1}{2\\pi\\sqrt{LC}}$、$V_C = \\frac{I}{\\omega_0 C}$。',
        '$\\sqrt{LC} = 10^{-4}$ s、$\\frac{1}{\\omega_0 C} = 100$ Ω。',
        '1.59 kHzと14.1 V。',
      ],
    },
    {
      type: 'predict',
      id: 's3',
      title: '並列にしたときの電流を予測する',
      lessonStep: 6,
      required: true,
      skills: ['ac'],
      circuit: parallelResonance(500),
      body: '同じL1とC1を、1 kΩの抵抗と並列につなぐ。電源の周波数が共振周波数(1.59 kHz)のときの電流を予測しよう。表示中の回路は500 Hzである。',
      questions: [
        {
          id: 'q1', prompt: '共振周波数での、電源の電流(A1)の実効値', unit: 'A', expected: 0.01 / Math.SQRT2, tolerance: 0.02,
          solution: 'L1とC1の電流は、大きさが等しく向きが逆なので打ち消し合う。残るのはR1の電流 $7.07/1000 = 7.07$ mA。',
          pitfalls: [{ value: (0.01 + 0.2) / Math.SQRT2, feedback: '3本の枝の大きさをそのまま足している。L1とC1の電流は、位相が180°ずれている。' }],
          simulate: { circuit: tank, quantity: { kind: 'elementCurrent', component: 'A1' } },
        },
        {
          id: 'q2', prompt: '共振周波数での、コイルの電流(A2)の実効値', unit: 'A', expected: 0.1 / Math.SQRT2, tolerance: 0.02,
          solution: 'L1のリアクタンスは100 Ω。$7.07/100 = 70.7$ mAで、電源の電流の10倍になる。',
          pitfalls: [{ value: 0, feedback: '打ち消し合うのは電源から見た合計であり、L1とC1の間では大きな電流が行き来する。' }],
          simulate: { circuit: tank, quantity: { kind: 'elementCurrent', component: 'A2' } },
        },
      ],
    },
    {
      type: 'compare',
      id: 's4',
      title: '予測と結果を比べる',
      lessonStep: 8,
      required: true,
      skills: ['ac'],
      body: 'V1の周波数を1.592 kHzに変え、A1、A2、A3の電流を比べよう。「フェーザと電力」で、A2とA3の矢印が逆向きになることも確かめる。',
      predictStep: 's3',
      commentary:
        '並列の回路では、電圧が共通なので、電流の流れやすさ(アドミタンス)を足す。$Y = \\frac{1}{R} + j\\left(\\omega C - \\frac{1}{\\omega L}\\right)$ の虚部が0になると、電源の電流は最小になる。直列共振で電流が最大になることと、ちょうど逆である。',
    },
    {
      type: 'design',
      id: 's5',
      title: '10 kHzの信号だけを取り出す',
      lessonStep: 11,
      required: true,
      skills: ['design', 'ac'],
      circuit: resonantCircuit(1e4, 1000, 1e-8),
      body: '5 kHz、10 kHz、20 kHzの信号から、10 kHzだけをOUTに取り出したい。C1とR1を選び、必要ならコンデンサや抵抗を追加しよう。\n利得は、電源に対するOUTの大きさの比である。-1 dBは約0.89倍、-20 dBは0.1倍に当たる。「掃引」でOUTの利得を見ながら調整するとよい。',
      requirements: ['10 kHzの利得が-1 dB以上', '5 kHzと20 kHzの利得が-20 dB以下', '抵抗は10 Ω～1 kΩ、コンデンサは1 nF～820 nFのE12系列から選ぶ'],
      allowedKinds: ['resistor', 'capacitor', 'junction'],
      partDefaults: [{ kind: 'resistor', params: { resistance: 100 }, locked: false }, { kind: 'capacitor', params: { capacitance: 1e-9 }, locked: false }],
      conditions: [
        {
          label: '10 kHz(取り出す信号)', overrides: [{ component: 'V1', param: 'frequency', value: 1e4 }],
          checks: [
            { type: 'quantity', label: 'OUTの利得', quantity: { kind: 'portGain', port: 'OUT' }, unit: 'dB', min: -1 },
            { type: 'allParams', label: '抵抗の値', kind: 'resistor', param: 'resistance', allowed: RESISTORS },
            { type: 'allParams', label: 'コンデンサの値', kind: 'capacitor', param: 'capacitance', allowed: CAPACITORS },
          ],
        },
        {
          label: '5 kHz(除く信号)', overrides: [{ component: 'V1', param: 'frequency', value: 5e3 }],
          checks: [{ type: 'quantity', label: 'OUTの利得', quantity: { kind: 'portGain', port: 'OUT' }, unit: 'dB', max: -20 }],
        },
        {
          label: '20 kHz(除く信号)', overrides: [{ component: 'V1', param: 'frequency', value: 2e4 }],
          checks: [{ type: 'quantity', label: 'OUTの利得', quantity: { kind: 'portGain', port: 'OUT' }, unit: 'dB', max: -20 }],
        },
      ],
      metrics: [{ label: '現在の周波数での、C1の電圧(実効値)', quantity: { kind: 'elementVoltage', component: 'C1' }, unit: 'V' }],
      modelDesign: 'C1 = 27 nF、R1 = 82 Ω。共振周波数は9.69 kHz、Q値は7.4。10 kHzの利得は約-0.9 dB、5 kHzは約-20.5 dB、20 kHzは約-21.4 dB。',
      alternatives:
        '22 nFと3.3 nFを並列にすると共振周波数が10.0 kHzに近づき、10 kHzの利得はほぼ0 dBになる。R1を小さくするとQ値が上がって不要な信号をよく除けるが、山が狭くなり、共振周波数のずれに弱くなる。27 nFのままR1を10 Ωにすると、10 kHzの利得は約-12 dBまで下がる。',
      solutions: [resonantCircuit(1e4, 82, 2.7e-8), trimmed],
      hints: [
        'まず山の位置を10 kHzに合わせ、次に山の鋭さを決める。',
        '山の位置はL1とC1、鋭さはR1で決まる。',
        '$C = \\frac{1}{(2\\pi f_0)^2L}$、利得は $-10\\log_{10}\\left(1 + Q^2\\left(\\frac{f}{f_0} - \\frac{f_0}{f}\\right)^2\\right)$。',
        '必要な静電容量は25.3 nF。2倍の周波数で-20 dBにするには $Q \\ge 6.6$、つまりR1は約95 Ω以下。',
        'C1 = 27 nF、R1 = 82 Ω。',
      ],
    },
    {
      type: 'choice',
      id: 's6',
      title: 'Q値を上げた影響',
      lessonStep: 12,
      required: true,
      skills: ['ac', 'design'],
      body: '',
      question: {
        prompt: '直列共振回路のR1を半分にした。共振周波数と帯域幅はどうなるか。',
        options: [
          { text: '共振周波数は変わらず、帯域幅は半分になる', correct: true, feedback: '正しい。$f_0$ はLとCだけで決まり、帯域幅は $R/(2\\pi L)$ に比例する。' },
          { text: '共振周波数が2倍になり、帯域幅は変わらない', correct: false, feedback: '共振周波数の式 $1/(2\\pi\\sqrt{LC})$ に、抵抗は含まれない。' },
          { text: 'どちらも半分になる', correct: false, feedback: '共振周波数は抵抗によらない。' },
        ],
      },
      explanation: 'Q値は2倍になる。選ぶ力は強まるが、部品の値のばらつきで共振周波数がずれたときに、必要な信号まで失いやすくなる。',
    },
    {
      type: 'explain',
      id: 's7',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['ac'],
      body: '',
      prompts: ['直列共振のとき、コンデンサの電圧が電源の電圧より大きくなれるのはなぜか。エネルギー保存と矛盾しないことも説明せよ。', 'Q値を大きくする利点と欠点を述べよ。'],
      keywords: ['打ち消し', 'エネルギー', 'Q値', '帯域幅', '共振周波数'],
      rubric: [
        'コイルとコンデンサの電圧が逆の位相で打ち消し合うことを述べた。',
        'エネルギーが2つの部品の間を行き来し、電源は抵抗の損失だけを補うことを述べた。',
        '選択の鋭さと、ずれへの弱さの両方を述べた。',
      ],
      modelAnswer:
        'コイルとコンデンサの電圧は位相が180°ずれており、共振では大きさが等しく打ち消し合う。そのため、個々の電圧が電源より大きくても電圧則は成り立つ。エネルギーは2つの部品の間を行き来しており、電源は抵抗で失われる分だけを供給するので、エネルギー保存とも矛盾しない。Q値を大きくすると不要な周波数をよく除けるが、帯域幅が狭くなり、部品のばらつきや温度による共振周波数のずれに弱くなる。',
    },
  ],
  explanation: {
    summary: 'コイルとコンデンサのリアクタンスは、共振周波数で大きさが等しくなり打ち消し合う。直列では電流が最大、並列では電源の電流が最小になる。',
    levels: {
      intuitive: 'ブランコは、決まった間隔で押したときだけ大きく揺れる。共振も同じで、回路が自然に振動する周期と電源の周期が合うと、少しずつ加えたエネルギーがたまって大きな振動になる。摩擦に当たる抵抗が、揺れの大きさの上限を決める。',
      highSchool: '直列回路では $Z = \\sqrt{R^2 + (\\omega L - \\frac{1}{\\omega C})^2}$。かっこの中が0のとき電流が最大になり、$f_0 = \\frac{1}{2\\pi\\sqrt{LC}}$。',
      undergraduate: '伝達関数は $H(j\\omega) = \\frac{1}{1 + jQ\\left(\\frac{\\omega}{\\omega_0} - \\frac{\\omega_0}{\\omega}\\right)}$。$|H| = 1/\\sqrt{2}$ となる2点の間隔が帯域幅で、$Q = \\omega_0/\\Delta\\omega$ となる。',
      advanced: 'Q値は、$2\\pi \\times$(蓄えたエネルギー)/(1周期に失うエネルギー)とも定義できる。過渡応答の減衰比とは $Q = \\frac{1}{2\\zeta}$ の関係にあり、鋭い共振ほど立ち上がりと減衰に時間がかかる。',
      practice: '実際のコイルには巻線抵抗があり、達成できるQ値に上限がある。共振時のコンデンサには電源のQ倍の電圧がかかるため、耐圧の確認が必要になる。',
    },
    example: [
      '問い: 1 mHのコイルで100 kHzに共振させるコンデンサを求める。抵抗が20 ΩのときのQ値も求める。',
      '1. $C = \\frac{1}{(2\\pi f_0)^2L} = \\frac{1}{(6.28 \\times 10^5)^2 \\times 10^{-3}} = 2.53$ nF。',
      '2. リアクタンスは $2\\pi f_0L = 628$ Ω。',
      '3. $Q = 628/20 = 31.4$。',
      '4. 帯域幅は $100/31.4 = 3.18$ kHz。',
    ],
    formulas: ['resonance', 'impedance'],
  },
  commonMistakes: [
    '角周波数と周波数を取り違え、$2\\pi$ 倍ずれる。',
    '共振時のコンデンサの電圧が、電源の電圧を超えないと考える。',
    'Q値を上げるほどよいと考え、共振周波数のずれの影響を見落とす。',
  ],
  advanced: '設計したフィルタのコイルに、巻線抵抗20 Ωを加えてみよう(自由実験室の「直列共振」を使う)。10 kHzの利得はどれだけ下がるか。R1との分圧として説明しよう。',
  relatedUnits: ['W03', 'W04', 'W10', 'W16'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '1 mHと1 nFの直列回路の共振周波数はいくらか。', unit: 'Hz', expected: 1e6 / (2 * Math.PI), tolerance: 0.01,
      solution: '$\\frac{1}{2\\pi\\sqrt{10^{-12}}} = 159$ kHz。',
      pitfalls: [{ value: 1e6, feedback: '角周波数の値である。$2\\pi$ で割ろう。' }],
    },
    {
      id: 'r2', prompt: '共振周波数1 MHz、帯域幅20 kHzの回路のQ値はいくらか。', unit: '', expected: 50, tolerance: 0.01,
      solution: '$10^6/(2 \\times 10^4) = 50$。',
      pitfalls: [{ value: 0.02, feedback: '割り算が逆である。' }],
    },
  ],
};
