import { coilSwitchCircuit, part, rlCircuit, rlcCircuit } from '../presets';

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82].flatMap((r) => [r, r * 10]).concat(1000);
const rl = rlCircuit(5, 100, 0.01, 5e-4);
const opened = coilSwitchCircuit(1000);

/** 82 Ωと68 Ωを直列にした別解。 */
const pair = rlcCircuit(
  82,
  [part('resistor', 'R2', 240, 180, 180, { params: { resistance: 68 } })],
  [['V1.p', 'R2.b'], ['R2.a', 'R1.a'], ['R1.b', 'L1.a']],
);

export const m012 = {
  id: 'M012',
  version: 1,
  title: 'コイルの電流を読み、振動を抑えよ',
  world: 'W03',
  difficulty: 4,
  prerequisites: ['M009'],
  objectives: [
    'コイルが電流の変化を妨げることを、波形から説明できる。',
    'スイッチを開いたときに生じる電圧を計算できる。',
    'RLC回路の抵抗を選び、行き過ぎと立ち上がりの速さを両立できる。',
  ],
  background:
    'リレーやモーターを切った瞬間に、電源よりはるかに高い電圧が生じて部品を壊すことがある。また、コイルとコンデンサを組み合わせると、電圧が振動して目標を行き過ぎる。どちらも、蓄えたエネルギーの行き先を考えると予測できる。',
  fixedConditions: ['コイルの巻線抵抗は0、コンデンサは空の状態から始める。', '時刻0に電源をつないだとする。'],
  variables: ['抵抗', '時刻'],
  estimatedMinutes: 35,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: 'コイルの電流の立ち上がりを観察する',
      lessonStep: 4,
      required: true,
      skills: ['measurement', 'transient'],
      circuit: rl,
      body: '「再生」を押し、電流計A1と、コイルの電圧を測るVM1の波形を見よう。R1 = 100 Ωのまま4つ以上の時刻で記録し、次にR1を200 Ωに変えて記録する。\n抵抗を大きくすると、最後の電流と、立ち上がりの速さはそれぞれどうなるだろうか。',
      records: [
        { label: 'R1 = 100 Ωで、4つ以上の時刻を記録', component: 't', param: 'time', distinct: 4, where: [{ component: 'R1', param: 'resistance', value: 100 }] },
        { label: 'R1を2種類以上記録', component: 'R1', param: 'resistance', distinct: 2 },
      ],
      hints: [
        '時刻0の直後と、最後の時刻で、コイルの電圧を比べる。',
        '電流[A]と、電流の変化の速さ[A/s]の両方に注目する。',
        '$v = L\\,di/dt$。電流が変わらなくなると、コイルの電圧は0になる。',
        '時定数は $L/R$。100 Ωなら $0.01/100 = 0.1$ ms。',
        '200 Ωでは最後の電流が25 mAに半減し、時定数も0.05 msに半減する。',
      ],
    },
    {
      type: 'numeric',
      id: 's2',
      title: '電流とエネルギーを計算する',
      lessonStep: 10,
      required: true,
      skills: ['transient'],
      body: '電源5 V、R1 = 100 Ω、L1 = 10 mHとする。',
      questions: [
        {
          id: 'q1', prompt: '時刻0.1 msの電流', unit: 'A', expected: 0.05 * (1 - Math.exp(-1)), tolerance: 0.01,
          solution: '時定数は $L/R = 0.1$ ms。$0.05(1 - e^{-1}) = 31.6$ mA。',
          pitfalls: [{ value: 0.05, feedback: '最後の電流である。時定数の時間では、まだ63.2 %である。' }],
          simulate: { circuit: rl, quantity: { kind: 'elementCurrentAt', component: 'A1', time: 1e-4 } },
        },
        {
          id: 'q2', prompt: '十分に時間がたった後に、コイルが蓄えているエネルギー', unit: 'J', expected: 1.25e-5, tolerance: 0.01,
          solution: '$\\frac{1}{2}LI^2 = 0.5 \\times 0.01 \\times 0.05^2 = 12.5$ μJ。',
          pitfalls: [],
        },
      ],
      hints: [
        '最後の電流と、立ち上がりの速さを別々に求める。',
        '最後の電流は電源の電圧と抵抗、時定数はインダクタンスと抵抗で決まる。',
        '$i = \\frac{V}{R}(1 - e^{-Rt/L})$、$W = \\frac{1}{2}Li^2$。',
        '最後の電流は50 mA、時定数は0.1 ms。',
        '31.6 mAと12.5 μJ。',
      ],
    },
    {
      type: 'predict',
      id: 's3',
      title: 'スイッチを開いた瞬間を予測する',
      lessonStep: 6,
      required: true,
      skills: ['transient'],
      circuit: opened,
      body: 'コイルに50 mAが流れている状態で、時刻1 msにスイッチS1が開く。コイルの電流は、並列の抵抗R2(1 kΩ)を通るしかなくなる。波形を再生する前に予測しよう。\nこの回路は、S1が開くまでの間に、コイルの電流がほぼ50 mAになるように選んである。',
      questions: [
        {
          id: 'q1', prompt: 'S1が開いた直後の、コイルの電流', unit: 'A', expected: 0.05, tolerance: 0.02,
          solution: 'コイルの電流は連続で、直前の50 mAのままである。',
          pitfalls: [
            { value: 0, feedback: 'コイルの電流は、急には0にならない。', misconception: 'inductor-current-jump' },
            { value: 0.005, feedback: '電源の5 VがR2にかかると考えた値である。S1が開くと、電源はR2につながっていない。' },
          ],
          simulate: { circuit: opened, quantity: { kind: 'elementCurrentAt', component: 'A1', time: 1e-3 } },
        },
        {
          id: 'q2', prompt: 'S1が開いた直後の、OUTの電位(GND基準、符号も考える)', unit: 'V', expected: -50, tolerance: 0.02,
          solution: '50 mAがコイルの下端から出て、R2を下から上へ流れる。OUTは低い側になり、$-0.05 \\times 1000 = -50$ V。電源の10倍の大きさである。',
          pitfalls: [
            { value: 5, feedback: '電源の電圧である。S1が開いた後の電圧は、コイルの電流とR2で決まる。' },
            { value: 0, feedback: '電流が流れ続けるので、R2には電圧が生じる。' },
          ],
          simulate: { circuit: opened, quantity: { kind: 'portVoltageAt', port: 'OUT', time: 1e-3 } },
        },
      ],
    },
    {
      type: 'compare',
      id: 's4',
      title: '予測と結果を比べる',
      lessonStep: 8,
      required: true,
      skills: ['transient'],
      body: '波形を再生し、1 msの前後を見よう。「1コマ進む」で少しずつ時刻を進めると、切替えの直後の変化を追える。',
      predictStep: 's3',
      commentary:
        'コイルは、それまでの電流を保つために必要なだけの電圧を生じる。R2が大きいほど電圧は高くなり、R2がなければ理論上は無限大になる。このアプリでは、R2を外すと「電流の行き場がない」というエラーになる。\n実際の回路では、コイルと並列にダイオードを入れ、電圧を1 V程度に抑える。',
    },
    {
      type: 'observe',
      id: 's5',
      title: 'RLC回路の振動を観察する',
      lessonStep: 7,
      required: true,
      skills: ['measurement', 'transient'],
      circuit: rlcCircuit(20),
      body: 'コンデンサを加えると、エネルギーがコイルとコンデンサの間を行き来し、電圧が振動する。R1を3種類以上変えて、波形を比べて記録しよう。20 Ω、200 Ω、1 kΩを試すと違いが分かりやすい。\n「表示する波形」でL1とC1の「蓄えたエネルギー」を選ぶと、行き来の様子が見える。',
      records: [{ label: 'R1を3種類以上記録', component: 'R1', param: 'resistance', distinct: 3 }],
      hints: [
        'OUTの電圧が5 Vを超えるかどうかと、落ち着くまでの時間を見る。',
        '抵抗が失うエネルギーと、コイルとコンデンサの間を行き来するエネルギーを区別する。',
        '減衰比 $\\zeta = \\frac{R}{2}\\sqrt{\\frac{C}{L}}$ が1より小さいと振動する。',
        '10 mHと1 μFでは $\\zeta = R/200$。',
        '20 Ωでは $\\zeta = 0.1$ で大きく振動し、200 Ωで臨界制動、1 kΩでは $\\zeta = 5$ でゆっくり近づく。',
      ],
    },
    {
      type: 'numeric',
      id: 's6',
      title: '振動の周期と境目の抵抗',
      lessonStep: 10,
      required: true,
      skills: ['transient', 'math'],
      body: 'L1 = 10 mH、C1 = 1 μFの直列回路を考える。',
      questions: [
        {
          id: 'q1', prompt: '抵抗がごく小さいときの、振動の周期', unit: 's', expected: 2 * Math.PI * 1e-4, tolerance: 0.01,
          solution: '$T = 2\\pi\\sqrt{LC} = 2\\pi\\sqrt{10^{-8}} = 0.628$ ms。',
          pitfalls: [{ value: 1e-4, feedback: '$\\sqrt{LC}$ の値である。$2\\pi$ を掛けよう。' }],
        },
        {
          id: 'q2', prompt: '振動しなくなる境目(臨界制動)の抵抗', unit: 'Ω', expected: 200, tolerance: 0.01,
          solution: '$R = 2\\sqrt{L/C} = 2\\sqrt{10^4} = 200$ Ω。',
          pitfalls: [{ value: 100, feedback: '$\\sqrt{L/C}$ の値である。減衰比が1になる条件を確かめよう。' }],
        },
      ],
      hints: [
        '波形の山から次の山までの時間を読む。',
        'インダクタンスと静電容量の積と比を使う。',
        '$T = 2\\pi\\sqrt{LC}$、$R = 2\\sqrt{L/C}$。',
        '$LC = 10^{-8}$、$L/C = 10^4$。',
        '0.628 msと200 Ω。',
      ],
    },
    {
      type: 'design',
      id: 's7',
      title: '行き過ぎを抑えて速く立ち上げる',
      lessonStep: 11,
      required: true,
      skills: ['design', 'transient'],
      circuit: rlcCircuit(20),
      body: '5 Vの部品を守るため、OUTの行き過ぎを5 %以内に抑えたい。一方で、立ち上がりが遅すぎても困る。R1を選び、必要なら抵抗を追加しよう。',
      requirements: ['OUTの最大値が5.25 V以下', 'OUTが4.5 V(90 %)に0.3 ms以内に達する', '抵抗はE12系列の10 Ω～1 kΩから選ぶ'],
      allowedKinds: ['resistor', 'junction'],
      partDefaults: [{ kind: 'resistor', params: { resistance: 100 }, locked: false }],
      conditions: [
        {
          label: '電源5 Vをつないだとき',
          checks: [
            { type: 'quantity', label: 'OUTの最大値', quantity: { kind: 'portPeak', port: 'OUT' }, unit: 'V', max: 5.25 },
            { type: 'quantity', label: 'OUTが4.5 Vに達する時刻', quantity: { kind: 'portReaches', port: 'OUT', level: 4.5 }, unit: 's', max: 3e-4 },
            { type: 'allParams', label: '抵抗の値', kind: 'resistor', param: 'resistance', allowed: E12 },
            { type: 'partCount', label: 'コイルの数', kind: 'inductor', min: 1, max: 1 },
          ],
        },
      ],
      metrics: [
        { label: 'OUTの最大値', quantity: { kind: 'portPeak', port: 'OUT' }, unit: 'V' },
        { label: '電流の最大値', quantity: { kind: 'currentPeak', component: 'A1' }, unit: 'A' },
      ],
      modelDesign: 'R1 = 150 Ω。減衰比は0.75で、行き過ぎは約2.8 %(約5.14 V)、4.5 Vに達する時刻は約0.28 ms。',
      alternatives:
        '200 Ωの臨界制動なら行き過ぎは0だが、4.5 Vに達するまで約0.39 msかかり、時間の条件を外れる。わずかな行き過ぎを許すと、かえって速く目標に近づく。82 Ωと68 Ωを直列にしても、同じ150 Ωになる。',
      solutions: [rlcCircuit(150), pair],
      hints: [
        'R1を変え、最大値と4.5 Vに達する時刻が、逆向きに変わることを確かめる。',
        '減衰比と、行き過ぎの割合の関係を考える。',
        '行き過ぎの割合は $e^{-\\pi\\zeta/\\sqrt{1 - \\zeta^2}}$。',
        '5 %以下にするには $\\zeta \\ge 0.69$、つまり $R \\ge 138$ Ω。',
        'R1 = 150 Ω。',
      ],
    },
    {
      type: 'explain',
      id: 's8',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['transient'],
      body: '',
      prompts: ['コイルの電流を急に止めると高い電圧が生じる理由を、エネルギーを使って説明せよ。', 'RLC回路の抵抗を大きくすると、振動が収まるのはなぜか。大きくしすぎると何が困るか。'],
      keywords: ['磁場', 'エネルギー', '電流の変化', '減衰', '臨界制動', '行き過ぎ'],
      rubric: [
        'コイルが磁場としてエネルギーを蓄え、電流が連続に変わることを述べた。',
        '抵抗が、行き来するエネルギーを熱に変えることを述べた。',
        '抵抗が大きすぎると、目標に達するのが遅くなることを述べた。',
      ],
      modelAnswer:
        'コイルは磁場としてエネルギー $\\frac{1}{2}Li^2$ を蓄えており、電流を瞬時に0にはできない。電流を急に減らそうとすると $L\\,di/dt$ の大きな電圧が生じ、別の経路へ電流を流そうとする。RLC回路では、エネルギーがコイルとコンデンサの間を行き来するたびに、抵抗が一部を熱に変える。抵抗を大きくすると早く減衰するが、大きすぎるとコンデンサの充電が遅くなり、目標に達するまでの時間が延びる。',
    },
  ],
  explanation: {
    summary: 'コイルは電流の変化を、コンデンサは電圧の変化を妨げる。両方があるとエネルギーが行き来して振動し、抵抗がそれを減衰させる。',
    levels: {
      intuitive:
        'コイルの電流は、動いている重い物体の速さに似ている。急には動き出さず、急には止まれない。コンデンサはばね、抵抗は摩擦に対応し、3つを組み合わせると、摩擦のあるばね振り子と同じ動きになる。\n比喩は式の形が同じことに基づく。電流に物体のような重さがあるわけではない。',
      highSchool: '自己誘導起電力は $L\\frac{\\Delta I}{\\Delta t}$。電流を短い時間で変えるほど、大きな電圧が生じる。',
      undergraduate:
        '直列回路の式は $LC\\ddot{v} + RC\\dot{v} + v = V$。$\\omega_0 = 1/\\sqrt{LC}$、$\\zeta = \\frac{R}{2}\\sqrt{C/L}$ とおくと、$\\zeta < 1$ で減衰振動、$\\zeta = 1$ で臨界制動、$\\zeta > 1$ で過制動になる。',
      advanced:
        '状態変数を $(v_C, i_L)$ とすると、状態方程式の固有値が $s = -\\zeta\\omega_0 \\pm \\omega_0\\sqrt{\\zeta^2 - 1}$ になる。全エネルギー $\\frac{1}{2}Cv^2 + \\frac{1}{2}Li^2$ の変化は、電源からの供給から $Ri^2$ を引いたものに等しい。',
      practice:
        'リレーやモーターの駆動では、コイルと並列に還流ダイオードを入れる。電流が減る速さと、許せる電圧は両立しないため、用途に応じてツェナーダイオードなども使う。電源回路では、配線のインダクタンスとコンデンサの共振による行き過ぎが、部品の耐圧を超えないかを確かめる。',
    },
    example: [
      '問い: 20 mHのコイルに0.2 Aが流れている。並列の抵抗150 Ωへ電流を逃がすとき、最大の電圧と時定数を求める。',
      '1. スイッチを開いた直後も、電流は0.2 A。',
      '2. 電圧は $0.2 \\times 150 = 30$ V。',
      '3. 時定数は $0.02/150 = 0.133$ ms。',
      '4. 抵抗で熱になるエネルギーは $\\frac{1}{2} \\times 0.02 \\times 0.2^2 = 0.4$ mJ。',
    ],
    formulas: ['inductor', 'rl-transient', 'rlc-damping'],
  },
  commonMistakes: [
    'RL回路の時定数を $RL$ とする。抵抗が大きいほど、時定数は小さくなる。',
    'スイッチを開いた後の電圧が、電源の電圧を超えないと考える。',
    '振動を抑えるには抵抗が大きいほどよいと考え、立ち上がりの遅れを見落とす。',
  ],
  advanced: '自由実験室の「スイッチを開いたコイル」で、R2の代わりにLEDを並列に入れてみよう(アノードを下側に向ける)。電圧がどこで止まり、電流がどのような形で減るかを、抵抗の場合と比べよう。',
  relatedUnits: ['W03', 'W04', 'W09'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '50 mHのコイルと250 Ωの抵抗の直列回路の時定数はいくらか。', unit: 's', expected: 2e-4, tolerance: 0.01,
      solution: '$L/R = 0.05/250 = 0.2$ ms。',
      pitfalls: [{ value: 12.5, feedback: '積を計算している。RL回路の時定数は $L/R$ である。' }],
    },
    {
      id: 'r2', prompt: 'L = 1 mH、C = 0.1 μFの直列回路を、臨界制動にする抵抗はいくらか。', unit: 'Ω', expected: 200, tolerance: 0.01,
      solution: '$2\\sqrt{10^{-3}/10^{-7}} = 2 \\times 100 = 200$ Ω。',
      pitfalls: [{ value: 100, feedback: '2を掛け忘れている。' }],
    },
  ],
};
