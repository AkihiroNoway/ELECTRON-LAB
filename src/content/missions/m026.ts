import { relaxationOscillator, wienCircuit } from '../presets';

const relaxation = relaxationOscillator(10000, 1e-7);
const wien = wienCircuit(20500, 10000, 1e-8);

export const m026 = {
  id: 'M026',
  version: 1,
  title: '1 kHzで振動し続ける発振回路を設計せよ',
  world: 'W07',
  difficulty: 5,
  prerequisites: ['M012', 'M025'],
  objectives: [
    '正弦波の発振に必要な、増幅率と位相の条件を説明できる。',
    '抵抗と静電容量から、発振の周期を予測できる。',
    '振動が育つ条件と、振幅が決まる仕組みを区別できる。',
  ],
  background:
    '時計、無線機、マイコンは、外から信号を加えなくても、自分で規則正しい信号を作る。直流の電源だけで動く回路から、どうして振動が生まれ、続くのだろうか。',
  fixedConditions: ['オペアンプの出力範囲は-12～12 V、利得帯域幅積は1 MHz。', '振動のきっかけとして、C2に最初から0.1 Vを与える。'],
  variables: ['増幅率', '抵抗', '静電容量'],
  estimatedMinutes: 45,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '増幅率を変えて、振動が育つ境目を探す',
      lessonStep: 4,
      required: true,
      skills: ['analog', 'measurement'],
      circuit: wienCircuit(19000, 16000, 1e-8),
      body: 'この回路は、出力をR1、C1、R2、C2を通して+入力へ戻している。増幅率は $1 + \\mathrm{RF}/10\\,\\mathrm{k\\Omega}$ である。\nRFを19～22 kΩの範囲で3種類以上変え、「波形」でOUTを見て記録しよう。振動が消えるときと育つときの境目はどこだろうか。',
      records: [{ label: 'RFを3種類以上記録', component: 'RF', param: 'resistance', distinct: 3 }],
      hints: [
        '19 kΩ、20.5 kΩ、22 kΩなどで、振幅の変化を比べる。',
        '+入力へ戻る信号は、出力の何倍かを考える。',
        '$f = 1/(2\\pi RC)$ では、戻る信号は出力のちょうど1/3で、位相のずれがない。',
        '増幅率が3倍なら、1周して同じ大きさになる。',
        'RFが約20 kΩより小さいと消え、大きいと育つ。育った振動は±12 Vで頭打ちになる。',
      ],
    },
    {
      type: 'predict',
      id: 's2',
      title: '発振の周期を予測する',
      lessonStep: 6,
      required: true,
      skills: ['analog', 'ac'],
      circuit: wienCircuit(19000, 10000, 1e-8),
      body: 'R1とR2を10 kΩ、C1とC2を10 nFにする。位相のずれがなくなる周波数は $1/(2\\pi RC)$ である。',
      questions: [
        {
          id: 'q1', prompt: '振動の周期', unit: 's', expected: 2 * Math.PI * 1e-4, tolerance: 0.03, estimate: 0.012,
          solution: '$2\\pi RC = 6.28 \\times 10^4 \\times 10^{-8} = 628$ μs。実際のオペアンプの遅れと、波形の頭打ちのため、計算結果はこれより約1 %長い。',
          pitfalls: [
            { value: 1e-4, feedback: '時定数RCを答えている。周期には2πが掛かる。' },
            { value: 2e-4 * Math.log(3), feedback: '弛張発振回路の式を使っている。' },
          ],
          simulate: { circuit: wien, quantity: { kind: 'portPeriod', port: 'OUT' } },
        },
      ],
    },
    {
      type: 'compare',
      id: 's3',
      title: '予測と結果を比べる',
      lessonStep: 8,
      required: true,
      skills: ['analog'],
      body: 'RFを20.5 kΩにして、「波形」で周期を読み取ろう。RFを30 kΩにすると、波形と周期はどう変わるだろうか。',
      predictStep: 's2',
      commentary:
        '増幅率が3をわずかに超えると、正弦波に近い振動がゆっくり育つ。大きく超えると、すぐに頭打ちになり、角ばった波形になって周期も延びる。振幅を決めているのは、増幅率そのものではなく、出力の限界による頭打ちである。',
    },
    {
      type: 'numeric',
      id: 's4',
      title: '別の仕組みの発振回路',
      lessonStep: 10,
      required: true,
      skills: ['analog', 'transient'],
      circuit: relaxation,
      body: '弛張発振回路では、出力が上限か下限に張り付き、C1をR1 = 10 kΩで充電する。C1 = 0.1 μF。C1の電圧が出力の半分に達すると、出力が反対側へ切り替わる。',
      questions: [
        {
          id: 'q1', prompt: '発振の周期', unit: 's', expected: 2e-3 * Math.log(3), tolerance: 0.05, estimate: 0.03,
          solution: 'C1は-6 Vから始まり、+12 Vへ向かう途中の+6 Vで切り替わる。$t = RC\\ln\\frac{12+6}{12-6} = RC\\ln 3$。往復で $2RC\\ln 3 = 2.20$ ms。スルーレートが有限で、切替えに時間がかかるため、計算結果は約3 %長くなる。',
          pitfalls: [
            { value: 1e-3 * Math.log(3), feedback: '半周期を答えている。上りと下りの両方を数えよう。' },
            { value: 2 * Math.PI * 1e-3, feedback: 'ウィーンブリッジ発振回路の式を使っている。' },
          ],
          simulate: { circuit: relaxation, quantity: { kind: 'portPeriod', port: 'OUT' } },
        },
      ],
      hints: [
        'C1の電圧の、始まりの値、目標の値、切り替わる値を書き出す。',
        '始まりは-6 V、目標は+12 V、切り替わるのは+6 V。',
        '指数関数の変化で、目標までの残りは18 Vから6 Vへ減る。',
        '$t = RC\\ln 3$ が半周期である。',
        '$2 \\times 10^{-3} \\times 1.0986 = 2.20$ ms。',
      ],
    },
    {
      type: 'design',
      id: 's5',
      title: '1 kHzの正弦波発振回路を作る',
      lessonStep: 11,
      required: true,
      skills: ['design', 'analog'],
      circuit: wienCircuit(19000, 10000, 1e-8),
      body: 'RF、R1、R2、C1、C2を選び、周期1 msで発振を始め、続く回路にしよう。増幅率が大きすぎると、波形が角ばり、周期も延びる。',
      requirements: ['周期が0.97～1.03 ms', '40 ms以降の出力の最大値が10 V以上', '最初の0.1 Vから自力で育つこと'],
      allowedKinds: ['resistor', 'capacitor', 'junction'],
      conditions: [
        {
          label: '電源を入れてから50 ms',
          overrides: [{ component: 'C1', param: 'initialVoltage', value: 0 }, { component: 'C2', param: 'initialVoltage', value: 0.1 }],
          checks: [
            { type: 'quantity', label: '周期', quantity: { kind: 'portPeriod', port: 'OUT' }, unit: 's', min: 0.97e-3, max: 1.03e-3 },
            { type: 'quantity', label: '40 ms以降の最大値', quantity: { kind: 'portHighest', port: 'OUT', from: 0.04 }, unit: 'V', min: 10 },
          ],
        },
      ],
      modelDesign: 'R1 = R2 = 16 kΩ、C1 = C2 = 10 nF、RF = 20.5 kΩ(増幅率3.05倍)。周期は約1.01 ms。',
      alternatives: 'R1 = R2 = 1.6 kΩ、C1 = C2 = 0.1 μF、RF = 21 kΩでも合格する。RFが24 kΩでは、頭打ちの影響で周期が1.03 msを超える。RFを20 kΩに近づけるほどひずみは減るが、育つまでの時間が長くなる。',
      solutions: [wienCircuit(20500, 16000, 1e-8), wienCircuit(21000, 1600, 1e-7)],
      hints: [
        '周期の条件から、RCの値を決める。',
        '$2\\pi RC = 1$ msなので、$RC = 159$ μs。',
        'C = 10 nFなら、R = 15.9 kΩになる。',
        '増幅率は、3をわずかに超える値にする。',
        'R = 16 kΩ、C = 10 nF、RF = 20.5 kΩ。',
      ],
    },
    {
      type: 'choice',
      id: 's6',
      title: '振動のエネルギー',
      lessonStep: 12,
      required: true,
      skills: ['analog'],
      body: '',
      question: {
        prompt: 'RLC回路の振動は自然に消えるのに、発振回路の振動が続くのはなぜか。',
        options: [
          { text: '抵抗で失われる分を、電源のエネルギーで補い続けているから', correct: true, feedback: '正しい。増幅器が、ちょうどよい時刻に、失われた分を補っている。' },
          { text: '正帰還により、エネルギーが作り出されるから', correct: false, feedback: 'エネルギーは作り出されない。オペアンプの電源から供給される。', misconception: 'amplifier-creates-energy' },
          { text: 'コンデンサが、電流を失わないから', correct: false, feedback: 'R1、R2、RF、RGでは電力が失われ続けている。' },
        ],
      },
      explanation: '補う分が失う分より多ければ振動は育ち、少なければ消える。ちょうど等しい状態を保つには、振幅に応じて増幅率を下げる仕組みが必要になる。この回路では、出力の頭打ちがその役割を果たす。',
    },
    {
      type: 'explain',
      id: 's7',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['analog'],
      body: '',
      prompts: ['発振が始まり、続くための条件を、1周した信号の大きさと位相を使って説明しよう。', '増幅率をちょうど3にすれば、ひずみのない正弦波になるはずである。実際の回路では、なぜそれだけでは足りないのか。'],
      keywords: ['正帰還', '増幅率', '位相', '1周', '振幅', '周波数'],
      rubric: [
        '1周した信号の位相がそろうことを述べた。',
        '始めるには、1周の倍率が1より大きい必要があることを述べた。',
        '部品のばらつきのため、ちょうど3倍を保てず、振幅を安定させる仕組みが必要なことを述べた。',
      ],
      modelAnswer:
        '出力から出た信号が、CとRの回路と増幅器を1周して、同じ位相で、同じかそれより大きく戻ってくると、振動は続くか育つ。位相がそろう周波数はRとCで決まり、そのとき戻る信号は1/3なので、3倍の増幅が必要になる。ちょうど3倍では、部品のわずかなずれや温度の変化で、振動が消えるか育ち続ける。そのため、最初は3倍より大きくし、振幅が大きくなると増幅率が下がる仕組みを入れる。',
    },
  ],
  explanation: {
    summary: '発振回路は、特定の周波数の信号を、同じ位相で自分に戻して維持する。周波数は時定数で、振幅は非線形性で決まる。',
    levels: {
      intuitive: 'ブランコを、揺れに合わせて少しずつ押すと、振れ幅は大きくなる。押す時機が合わなければ止まる。\n発振回路には押す人がおらず、回路自身が出力から時機を決めている。',
      highSchool: '増幅器の出力の一部を入力へ戻す。1周して元より大きくなれば振動が育ち、小さくなれば消える。',
      undergraduate: '帰還回路の伝達関数は $\\beta(j\\omega) = \\frac{1}{3 + j(\\omega RC - 1/\\omega RC)}$。$\\omega = 1/RC$ で $\\beta = 1/3$、位相は0になる。特性方程式 $s^2 + \\frac{3-K}{RC}s + \\frac{1}{(RC)^2} = 0$ の根の実部は $\\frac{K-3}{2RC}$ で、$K > 3$ なら振動が育つ。',
      advanced: '定常の振幅は、増幅器の非線形性を含む記述関数で見積もれる。周波数の安定度は、帰還回路の位相が周波数によってどれだけ急に変わるか(実効的なQ)で決まり、水晶振動子を使う発振器はこの点で大きく優れる。',
      practice: 'ウィーンブリッジ発振回路では、ランプ、サーミスタ、FETなどで振幅に応じて増幅率を変え、低いひずみを実現する。実際の回路は、熱雑音や電源を入れた瞬間の変化をきっかけに発振を始める。増幅器を作ったつもりが、意図せず発振することもある。',
    },
    example: [
      '問い: 増幅率3.1倍、R = 10 kΩ、C = 10 nFのとき、振幅が0.1 Vから10 Vに育つ時間を求める。',
      '1. 増える割合は $\\frac{K-3}{2RC} = \\frac{0.1}{2 \\times 10^{-4}} = 500$ /s。',
      '2. 100倍になる時間は $\\ln 100/500 = 9.2$ ms。',
      '3. 周期は628 μsなので、約15周期かかる。',
    ],
    formulas: ['oscillator-frequency', 'opamp-gain', 'rc-transient'],
  },
  commonMistakes: [
    '正帰還があれば、いつでも正弦波が出ると考える。',
    '増幅率を大きくするほど、よい発振回路になると考える。',
    '発振の周期と時定数を混同する。',
  ],
  advanced: '自由実験室の「弛張発振回路」で、U1のスルーレートを50 V/μs、利得帯域幅積を100 MHzにし、周期が2RC ln 3に近づくことを確かめよう。次に、周期を1 msにするC1を予測して試そう。',
  relatedUnits: ['W03', 'W04', 'W07', 'W10', 'W13'],
  reviewQuestions: [
    {
      id: 'r1', prompt: 'ウィーンブリッジ発振回路で、R = 15 kΩ、C = 1 nFとする。発振の周波数はいくらか。', unit: 'Hz', expected: 1 / (2 * Math.PI * 1.5e-5), tolerance: 0.02,
      solution: '$1/(2\\pi \\times 15000 \\times 10^{-9}) = 10.6$ kHz。',
      pitfalls: [{ value: 1 / 1.5e-5, feedback: '2πで割っていない。これは角周波数である。' }],
    },
    {
      id: 'r2', prompt: '増幅器の出力の1/5が、同じ位相で入力へ戻る。発振を始めるには、増幅率を何倍より大きくする必要があるか。', unit: '', expected: 5, tolerance: 0.01,
      solution: '1周の倍率が1を超えるには、5倍より大きくする。',
      pitfalls: [{ value: 0.2, feedback: '戻る割合を答えている。1周の倍率は、増幅率と戻る割合の積である。' }],
    },
  ],
};
