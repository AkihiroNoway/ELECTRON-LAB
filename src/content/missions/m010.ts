import { part, rcCircuit } from '../presets';

const E12_R = [1000, 1200, 1500, 1800, 2200, 2700, 3300, 3900, 4700, 5600, 6800, 8200].flatMap((r) => [r, r * 10, r * 100]);
const E6_C = [1e-7, 2.2e-7, 4.7e-7, 1e-6, 2.2e-6, 4.7e-6, 1e-5];

/** 出力に、次の段の入力抵抗1 MΩがつながった遅延回路。 */
const delay = (resistance: number, capacitance: number) => {
  const doc = rcCircuit(5, resistance, capacitance, 0.03, [
    part('resistor', 'RL', 800, 240, 90, { params: { resistance: 1e6 }, fixed: true, lockedParams: ['resistance'] }),
  ], [['VM1.p', 'RL.a'], ['VM1.n', 'RL.b']]);
  return { ...doc, id: 'delay', name: '遅延回路' };
};

const reach = { kind: 'portReaches', port: 'OUT', level: 3 } as const;

export const m010 = {
  id: 'M010',
  version: 1,
  title: '指定時間で閾値に到達せよ',
  world: 'W03',
  difficulty: 3,
  prerequisites: ['M009'],
  objectives: [
    '閾値と時間の要求から、必要な時定数を逆算できる。',
    '電流、負荷、部品の値の制約を満たす抵抗とコンデンサの組合せを選べる。',
    '電源の電圧が変わったときの、遅延時間への影響を説明できる。',
  ],
  background:
    'マイコンは、電源が安定してから動き始める必要がある。電源を入れてから少し遅れて「動作開始」の信号を出す回路は、抵抗とコンデンサで作れる。遅れの時間を、狙った値に合わせてみよう。',
  fixedConditions: [
    '時刻0に電源が入り、コンデンサは空(0 V)とする。',
    'OUTが3 Vに達した時刻を、信号が出た時刻とみなす。',
    'OUTには、次の段の入力抵抗RL = 1 MΩがつながっている。',
  ],
  variables: ['抵抗R1', '静電容量C1'],
  estimatedMinutes: 30,
  steps: [
    {
      type: 'numeric',
      id: 's1',
      title: '必要な時定数を逆算する',
      lessonStep: 10,
      required: true,
      skills: ['transient', 'math'],
      circuit: delay(10000, 1e-6),
      body: 'まず、RLを無視して考える。電源は5 V、閾値は3 V、目標の時間は10 msである。',
      questions: [
        {
          id: 'q1', prompt: '必要な時定数', unit: 's', expected: 0.01 / Math.log(2.5), tolerance: 0.01,
          solution: '$t = \\tau\\ln\\frac{5}{5 - 3} = 0.916\\tau$ より、$\\tau = 0.01/0.916 = 10.9$ ms。',
          pitfalls: [
            { value: 0.01, feedback: '時定数で達するのは63.2 %(3.16 V)である。閾値は3 Vなので、少し違う値になる。' },
            { value: 0.01 / Math.log(5 / 3), feedback: '残りの電圧ではなく、閾値の3 Vを分母に使っている。$V - v = 2$ Vを使おう。' },
          ],
        },
        {
          id: 'q2', prompt: 'C1 = 0.47 μFのとき、必要なR1', unit: 'Ω', expected: 0.01 / Math.log(2.5) / 4.7e-7, tolerance: 0.01,
          solution: '$R = \\tau/C = 0.01091/(0.47 \\times 10^{-6}) = 23.2$ kΩ。',
          pitfalls: [],
        },
      ],
      hints: [
        '充電の途中で、最終値までの残りが何Vになればよいかを考える。',
        '電源の電圧5 V、閾値3 V、時間10 msを使う。',
        '$t = \\tau\\ln\\frac{V}{V - v}$。',
        '$\\ln(5/2) = 0.916$。',
        '$\\tau = 10.9$ ms、R1は約23.2 kΩ。',
      ],
    },
    {
      type: 'design',
      id: 's2',
      title: '遅延回路を設計する',
      lessonStep: 11,
      required: true,
      skills: ['design', 'transient'],
      circuit: delay(10000, 1e-6),
      body: 'R1とC1の値を選び、OUTが約10 msで3 Vに達するようにしよう。電流、最終の電圧、電源の低下にも条件がある。部品は、手に入る値だけを使う。',
      requirements: [
        '電源5 Vで、OUTが3 Vに達する時刻が9.5 ms以上10.5 ms以下',
        '電源から流れ出る電流の最大値が1 mA以下',
        'RLがつながった状態で、最終の電圧が4.7 V以上',
        '電源が4.5 Vに下がっても、12.5 ms以内に3 Vに達する',
        '抵抗はE12系列の1 kΩ～820 kΩ、コンデンサは0.1、0.22、0.47、1、2.2、4.7、10 μFから選ぶ',
      ],
      allowedKinds: ['resistor', 'capacitor', 'junction'],
      partDefaults: [
        { kind: 'resistor', params: { resistance: 10000 }, locked: false },
        { kind: 'capacitor', params: { capacitance: 1e-6, initialVoltage: 0 }, locked: false },
      ],
      conditions: [
        {
          label: '標準(電源5 V)',
          overrides: [{ component: 'V1', param: 'voltage', value: 5 }],
          checks: [
            { type: 'quantity', label: 'OUTが3 Vに達する時刻', quantity: reach, unit: 's', min: 0.0095, max: 0.0105 },
            { type: 'quantity', label: '電流の最大値', quantity: { kind: 'currentPeak', component: 'A1' }, unit: 'A', max: 0.001 },
            { type: 'quantity', label: '最終の電圧', quantity: { kind: 'portVoltage', port: 'OUT' }, unit: 'V', min: 4.7 },
            { type: 'allParams', label: '抵抗の値', kind: 'resistor', param: 'resistance', allowed: [...E12_R, 1e6] },
            { type: 'allParams', label: 'コンデンサの値', kind: 'capacitor', param: 'capacitance', allowed: E6_C },
          ],
        },
        {
          label: '電源が低下(4.5 V)',
          overrides: [{ component: 'V1', param: 'voltage', value: 4.5 }],
          checks: [{ type: 'quantity', label: 'OUTが3 Vに達する時刻', quantity: reach, unit: 's', max: 0.0125 }],
        },
      ],
      metrics: [
        { label: 'OUTが3 Vに達する時刻', quantity: reach, unit: 's' },
        { label: '最終の電圧', quantity: { kind: 'portVoltage', port: 'OUT' }, unit: 'V' },
      ],
      modelDesign: 'R1 = 22 kΩ、C1 = 0.47 μF。3 Vに達する時刻は約9.61 ms、最大電流は約0.23 mA、最終の電圧は約4.89 V。4.5 Vでは約11.6 ms。',
      alternatives:
        '47 kΩと0.22 μFでも約9.77 msになり、電流はさらに小さい。ただし最終の電圧は約4.78 Vに下がり、漏れ電流やRLの影響を受けやすい。10 kΩと1 μFは約9.22 msで、時間の条件をわずかに外れる。4.7 kΩと2.2 μFは時間の条件を満たすが、最大電流が約1.06 mAになり条件を外れる。',
      solutions: [delay(22000, 4.7e-7), delay(47000, 2.2e-7)],
      hints: [
        '波形の欄でVM1の電圧が3 Vになる時刻を読み、目標と比べる。',
        '時定数、最大電流(時刻0)、最終の電圧の3つを同時に考える。',
        '最大電流は $V/R_1$、最終の電圧は分圧 $V\\frac{R_L}{R_1 + R_L}$、時間は $\\tau\\ln\\frac{V}{V - v}$。',
        '電流の条件から $R_1 \\ge 5$ kΩ、最終の電圧の条件から $R_1 \\le 63.8$ kΩ。この範囲で $R_1C_1 \\approx 10.9$ msになる組を探す。',
        '22 kΩと0.47 μF。積は10.3 ms。',
      ],
    },
    {
      type: 'choice',
      id: 's3',
      title: '電源が下がると遅れる理由',
      lessonStep: 12,
      required: true,
      skills: ['transient', 'design'],
      body: '',
      question: {
        prompt: '電源を5 Vから4.5 Vに下げると、3 Vに達する時刻が遅くなった。時定数はどうなったか。',
        options: [
          { text: '時定数が大きくなった。', correct: false, feedback: '抵抗も静電容量も変えていない。時定数は電源の電圧によらない。' },
          { text: '時定数は同じ。閾値が、最終値に対してより高い割合になった。', correct: true, feedback: '正しい。3 Vは、5 Vに対して60 %、4.5 Vに対して約67 %である。' },
          { text: '時定数が小さくなった。', correct: false, feedback: '時定数が小さくなれば、逆に早く達する。' },
        ],
      },
      explanation:
        '閾値を電源の電圧に比例させれば(例えば、常に電源の60 %)、電源が変わっても時間は変わらない。実際のタイマーICにも、閾値を電源の電圧から分圧で作り、この性質を利用するものがある。',
    },
    {
      type: 'numeric',
      id: 's4',
      title: '電源がすぐに戻ったら',
      lessonStep: 13,
      required: true,
      skills: ['transient'],
      body: '電源が一瞬だけ切れ、コンデンサに1.5 Vが残ったまま、すぐに5 Vへ戻った。R1 = 22 kΩ、C1 = 0.47 μFとし、RLは無視する。',
      questions: [
        {
          id: 'q1', prompt: '電源が戻ってから、OUTが3 Vに達するまでの時間', unit: 's', expected: 0.01034 * Math.log(3.5 / 2), tolerance: 0.01,
          solution: '残りの電圧は、始めが $5 - 1.5 = 3.5$ V、閾値で $5 - 3 = 2$ V。$t = 10.34 \\times \\ln(3.5/2) = 5.79$ ms。',
          pitfalls: [{ value: 0.01034 * Math.log(2.5), feedback: '0 Vから充電した場合の値である。始めの電圧1.5 Vを考えよう。' }],
        },
      ],
      hints: [
        '充電が始まるときの電圧が、いつもと違う。',
        '始めの残りの電圧と、閾値での残りの電圧を比べる。',
        '$t = \\tau\\ln\\frac{V - V_0}{V - v}$。',
        '$\\tau = 10.34$ ms、$\\frac{V - V_0}{V - v} = \\frac{3.5}{2}$。',
        '約5.79 ms。要求の約6割に短くなり、保護として足りない。',
      ],
    },
    {
      type: 'explain',
      id: 's5',
      title: '設計を説明する',
      lessonStep: 14,
      required: false,
      skills: ['design', 'transient'],
      body: '',
      prompts: ['選んだR1とC1の値を、要求の1つずつと対応させて説明せよ。', 'この回路だけでは遅延が不十分になるのは、どのような場合か。'],
      keywords: ['時定数', '閾値', '最大電流', '負荷', '初期電圧', '公差'],
      rubric: [
        '時間、電流、最終の電圧の条件が、それぞれR1とC1のどれを制限するかを述べた。',
        '選ばなかった組合せと比べた。',
        '電源の瞬断や部品の公差による影響を述べた。',
      ],
      modelAnswer:
        '時間の条件は積 $R_1C_1$ を約10.9 msに決める。最大電流の条件はR1の下限を、最終の電圧の条件はR1の上限を決める。その範囲で手に入る値を組み合わせ、22 kΩと0.47 μFを選んだ。電源が短い時間だけ切れると、コンデンサに電圧が残り、遅れが短くなる。部品の公差によっても時間は変わるため、確実さが必要ならリセットICを使う。',
    },
  ],
  explanation: {
    summary: '時間の要求は $RC$ の積を決め、電流と負荷の条件がRの範囲を決める。残る自由度で、手に入る部品を選ぶ。',
    levels: {
      intuitive: '水位が線に届くまでの時間は、管の太さと容器の大きさの組で決まる。同じ時間になる組はたくさんあり、流れの上限や漏れの条件で絞り込む。',
      highSchool: '閾値に達する条件は $V(1 - e^{-t/RC}) = v$。両辺の対数をとると、時間が求まる。',
      undergraduate:
        '負荷RLがある場合は、コンデンサから見たテブナンの等価回路を使う。$V_{th} = V\\frac{R_L}{R_1 + R_L}$、$R_{th} = R_1 \\parallel R_L$ として、$t = R_{th}C\\ln\\frac{V_{th}}{V_{th} - v}$。',
      advanced:
        '時間の相対的な変化は $\\frac{\\Delta t}{t} = \\frac{\\Delta R}{R} + \\frac{\\Delta C}{C}$ に、閾値と電源の電圧の影響が加わる。閾値が最終値に近いほど、対数の中の分母が小さくなり、閾値のわずかなずれが時間の大きな誤差になる。',
      practice:
        '電解コンデンサは公差と漏れ電流が大きいため、長い時間の正確な遅延には向かない。閾値の付近でゆっくり変わる電圧を論理回路に入れると誤動作しやすいので、シュミットトリガ入力を使う。電源の瞬断に備えて、放電用のダイオードを加えることもある。',
    },
    example: [
      '問い: 3.3 Vの電源で、閾値1.65 Vに50 msで達する回路を、1 μFで作る。',
      '1. 残りの電圧の割合は $(3.3 - 1.65)/3.3 = 0.5$。',
      '2. $t = \\tau\\ln 2$ より $\\tau = 0.05/0.693 = 72.1$ ms。',
      '3. $R = 0.0721/10^{-6} = 72.1$ kΩ。',
      '4. E12系列では68 kΩを選ぶ。時間は $0.068 \\times 0.693 = 47.1$ ms。',
    ],
    formulas: ['rc-transient', 'thevenin'],
  },
  commonMistakes: [
    '時定数をそのまま遅延時間とみなし、閾値との関係を考えない。',
    '時間だけを合わせ、時刻0の大きな電流を見落とす。',
    '負荷の抵抗を無視し、大きすぎるR1を選んで最終の電圧が足りなくなる。',
  ],
  advanced: 'RLを100 kΩに変えると、同じ回路の時間はどう変わるか。テブナンの等価回路で予測してから、自由実験室で確かめよう。閾値に永久に達しなくなるのは、RLが何Ωより小さいときだろうか。',
  relatedUnits: ['W02', 'W03', 'W08'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '10 Vの電源、時定数20 msの充電回路で、0 Vから5 Vに達する時間はいくらか。', unit: 's', expected: 0.02 * Math.LN2, tolerance: 0.01,
      solution: '$20 \\times \\ln 2 = 13.9$ ms。',
      pitfalls: [{ value: 0.01, feedback: '電圧が時間に比例して増えると考えた値である。' }],
    },
    {
      id: 'r2', prompt: '9 Vの電源から、突入電流を3 mA以下にしてコンデンサを充電したい。直列の抵抗は最低いくら必要か。', unit: 'Ω', expected: 3000, tolerance: 0.01,
      solution: '時刻0では9 Vが全部抵抗にかかる。$9/0.003 = 3$ kΩ。',
      pitfalls: [],
    },
  ],
};
