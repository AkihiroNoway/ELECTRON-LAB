import { rcCircuit } from '../presets';

const base = rcCircuit(5, 10000, 1e-4, 5);
const doubled = rcCircuit(5, 20000, 1e-4, 10);

export const m009 = {
  id: 'M009',
  version: 1,
  title: 'コンデンサの充電時間を予測せよ',
  world: 'W03',
  difficulty: 3,
  prerequisites: ['M001', 'M003'],
  objectives: [
    '充電中の電圧と電流の変化を、波形を使って説明できる。',
    '抵抗と静電容量から時定数を求め、任意の時刻の電圧を計算できる。',
    '充電で供給されるエネルギーと、蓄えられるエネルギーの違いを説明できる。',
  ],
  background:
    'カメラのフラッシュは、撮影の後しばらく待たないと次の光を出せない。コンデンサにエネルギーをためるには時間がかかるからである。その時間は何で決まり、どうすれば予測できるだろうか。',
  fixedConditions: ['時刻0に電源をつないだとし、そのときコンデンサは空(0 V)である。', '電源、測定器、コンデンサは理想的なものとする。'],
  variables: ['電源V1の電圧', '抵抗R1', '静電容量C1', '時刻'],
  estimatedMinutes: 30,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '充電の様子を観察する',
      lessonStep: 4,
      required: true,
      skills: ['measurement', 'transient'],
      circuit: base,
      body: '「再生」を押して、電圧計VM1と電流計A1の変化を見よう。次に、時刻のつまみか「波形」のグラフで時刻を選び、R1 = 10 kΩ、C1 = 100 μFのまま、5つ以上の異なる時刻で記録する。\n0 s、1 s、2 sのように等間隔で記録すると、変わり方の特徴が見つけやすい。',
      records: [
        {
          label: 'R1 = 10 kΩ、C1 = 100 μFで、5つ以上の時刻を記録', component: 't', param: 'time', distinct: 5,
          where: [
            { component: 'R1', param: 'resistance', value: 10000 },
            { component: 'C1', param: 'capacitance', value: 1e-4 },
          ],
        },
      ],
      hints: [
        '電圧が増える速さと、電流の大きさを、同じ時刻で見比べる。',
        '電圧[V]、電流[A]、時刻[s]の3つを見る。',
        '電流が大きいほど、電荷が速くたまり、電圧が速く増える: $i = C\\,dv/dt$。',
        '1 sごとに、最終値5 Vまでの残りの電圧を計算して、比をとる。',
        '残りの電圧は5 V、1.84 V、0.68 V、0.25 Vと、1 sごとに約0.368倍になる。',
      ],
    },
    {
      type: 'predict',
      id: 's2',
      title: '抵抗を2倍にしたときを予測する',
      lessonStep: 6,
      required: true,
      skills: ['transient'],
      body: '電源5 V、C1 = 100 μFのまま、R1を20 kΩに変える。実験する前に予測しよう。',
      questions: [
        {
          id: 'q1', prompt: '時刻0の直後の電流', unit: 'A', expected: 2.5e-4, tolerance: 0.02,
          solution: '空のコンデンサの電圧は0なので、5 Vは全部R1にかかる。$5/20000 = 0.25$ mA。',
          pitfalls: [{ value: 5e-4, feedback: 'R1が10 kΩのままの値である。' }],
          simulate: { circuit: doubled, quantity: { kind: 'elementCurrentAt', component: 'A1', time: 0 } },
        },
        {
          id: 'q2', prompt: '電圧が3.16 V(最終値の63.2 %)に達する時刻', unit: 's', expected: 2, tolerance: 0.02,
          solution: '時定数は $RC = 20000 \\times 10^{-4} = 2$ s。最終値の63.2 %に達する時刻は、時定数に等しい。',
          pitfalls: [
            { value: 1, feedback: 'R1が10 kΩのときの値である。抵抗が大きいと、電流が減って充電は遅くなる。' },
            { value: 0.5, feedback: '抵抗を大きくすると速くなると考えた値である。電流が半分になると、電荷がたまる速さも半分になる。' },
          ],
          simulate: { circuit: doubled, quantity: { kind: 'portReaches', port: 'OUT', level: 5 * (1 - Math.exp(-1)) } },
        },
        {
          id: 'q3', prompt: '十分に時間がたった後の電圧', unit: 'V', expected: 5, tolerance: 0.02,
          solution: '電流が0になるとR1の電圧も0になり、コンデンサの電圧は電源と同じ5 Vになる。',
          pitfalls: [{ value: 2.5, feedback: '抵抗と電圧を分け合うのは、電流が流れている間だけである。' }],
          simulate: { circuit: doubled, quantity: { kind: 'elementVoltage', component: 'VM1' } },
        },
      ],
    },
    {
      type: 'observe',
      id: 's3',
      title: '抵抗と静電容量を変えて確かめる',
      lessonStep: 7,
      required: true,
      skills: ['measurement', 'transient'],
      body: '波形の欄の「この波形を残して比べる」を押してからR1を20 kΩに変えると、2つの波形を重ねて比べられる。必要に応じて時刻のつまみの右にある「長さ」(計算する時間)を10 sにしよう。\nR1とC1をそれぞれ2種類以上の値で記録する。',
      records: [
        { label: 'C1 = 100 μFで、R1を2種類以上記録', component: 'R1', param: 'resistance', distinct: 2, where: [{ component: 'C1', param: 'capacitance', value: 1e-4 }] },
        { label: 'C1を2種類以上記録', component: 'C1', param: 'capacitance', distinct: 2 },
      ],
      hints: [
        '電圧が3.16 Vになる時刻を、条件ごとに読み取る。',
        '抵抗[Ω]と静電容量[F]の積の単位を考える。',
        '$\\tau = RC$。1 Ω×1 F = 1 sである。',
        '10 kΩ×100 μF = 1 s、20 kΩ×100 μF = 2 s。',
        'R1を2倍にしてもC1を2倍にしても、同じ電圧に達する時刻は2倍になる。',
      ],
    },
    {
      type: 'compare',
      id: 's4',
      title: '予測と結果を比べる',
      lessonStep: 8,
      required: true,
      skills: ['transient'],
      body: '',
      predictStep: 's2',
      commentary:
        '抵抗を変えても、最後の電圧は変わらない。変わるのは、そこへ達するまでの速さである。\n充電が進むと、コンデンサの電圧が電源の電圧に近づき、抵抗にかかる電圧と電流が減る。「残りが少ないほど遅くなる」ため、変化は指数関数になる。',
    },
    {
      type: 'numeric',
      id: 's5',
      title: '任意の時刻を計算する',
      lessonStep: 10,
      required: true,
      skills: ['transient', 'math'],
      body: '電源5 V、R1 = 10 kΩ、C1 = 100 μF、時刻0で0 Vとする。',
      questions: [
        {
          id: 'q1', prompt: '時刻2 sの電圧', unit: 'V', expected: 5 * (1 - Math.exp(-2)), tolerance: 0.01,
          solution: '$5(1 - e^{-2}) = 5 \\times 0.8647 = 4.32$ V。',
          pitfalls: [
            { value: 5 * Math.exp(-2), feedback: '残りの電圧(抵抗にかかる電圧)を求めている。5 Vから引こう。' },
            { value: 5, feedback: '時定数の2倍では、まだ約13.5 %が残っている。' },
          ],
          simulate: { circuit: base, quantity: { kind: 'portVoltageAt', port: 'OUT', time: 2 } },
        },
        {
          id: 'q2', prompt: '電圧が4 Vに達する時刻', unit: 's', expected: Math.log(5), tolerance: 0.01,
          solution: '$t = \\tau\\ln\\frac{5}{5 - 4} = 1 \\times \\ln 5 = 1.61$ s。',
          pitfalls: [
            { value: 0.8, feedback: '電圧が時間に比例して増えると考えた値である。増え方は次第に遅くなる。' },
            { value: Math.log(1.25), feedback: '4 Vまで放電するときの式になっている。残りの電圧5 - 4 = 1 Vに注目しよう。' },
          ],
          simulate: { circuit: base, quantity: { kind: 'portReaches', port: 'OUT', level: 4 } },
        },
      ],
      hints: [
        '最終値までの「残りの電圧」が、どう減るかに注目する。',
        '最終値5 V、時定数1 s、時刻を使う。',
        '$v = V(1 - e^{-t/\\tau})$。時刻について解くと $t = \\tau\\ln\\frac{V}{V - v}$。',
        '1問目は $5(1 - e^{-2})$、2問目は $\\ln\\frac{5}{1}$。',
        '4.32 Vと1.61 s。',
      ],
    },
    {
      type: 'choice',
      id: 's6',
      title: '電源の電圧を2倍にすると',
      lessonStep: 12,
      required: true,
      skills: ['transient'],
      body: '',
      question: {
        prompt: '電源の電圧を5 Vから10 Vにした。最終値の63.2 %に達する時刻はどうなるか。',
        options: [
          { text: '半分になる。電流が2倍になるからである。', correct: false, feedback: '電流は2倍になるが、ためる必要のある電荷も2倍になる。' },
          { text: '変わらない。電流も必要な電荷も2倍になるからである。', correct: true, feedback: '正しい。時定数は $RC$ だけで決まる。' },
          { text: '2倍になる。高い電圧までためるからである。', correct: false, feedback: '必要な電荷は2倍だが、電流も2倍になる。' },
        ],
      },
      explanation:
        '最終値に対する割合で見ると、充電の速さは電源の電圧によらない。ただし「3.16 Vに達する時刻」のように決まった電圧で比べると、電源の電圧が高いほど早く達する。何を基準に比べるかを区別しよう。',
    },
    {
      type: 'numeric',
      id: 's7',
      title: 'エネルギーの行き先',
      lessonStep: 13,
      required: true,
      skills: ['transient', 'basics'],
      body: '100 μFのコンデンサを、5 Vの電源で0 Vから5 Vまで充電する。波形の欄の「エネルギーの収支」でも確かめられる。',
      questions: [
        {
          id: 'q1', prompt: 'コンデンサに蓄えられるエネルギー', unit: 'J', expected: 1.25e-3, tolerance: 0.01,
          solution: '$\\frac{1}{2}CV^2 = 0.5 \\times 10^{-4} \\times 25 = 1.25$ mJ。',
          pitfalls: [],
        },
        {
          id: 'q2', prompt: '電源が供給するエネルギー', unit: 'J', expected: 2.5e-3, tolerance: 0.01,
          solution: '電源は、電荷 $CV$ を一定の電圧 $V$ で送り出す。$CV^2 = 2.5$ mJ。',
          pitfalls: [{ value: 1.25e-3, feedback: '蓄えられる分だけの値である。抵抗で熱になる分が加わる。' }],
        },
      ],
      hints: [
        '抵抗が熱として失うエネルギーを忘れずに考える。',
        '電荷 $q = CV$ と、電源の電圧を使う。',
        '蓄えるエネルギーは $\\frac{1}{2}CV^2$、供給するエネルギーは $qV$。',
        '$q = 10^{-4} \\times 5 = 0.5$ mC。',
        '蓄える分は1.25 mJ、供給する分は2.5 mJ。差の1.25 mJは、抵抗の大きさによらず熱になる。',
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
      prompts: ['充電が進むほど、電圧の増え方が遅くなるのはなぜか。', '時定数を大きくする方法を2つ挙げ、それぞれ充電が遅くなる理由を述べよ。'],
      keywords: ['電荷', '電流', '時定数', '抵抗', '静電容量', '指数関数'],
      rubric: [
        'コンデンサの電圧が増えると、抵抗にかかる電圧と電流が減ることを述べた。',
        '電流が電荷のたまる速さであることを述べた。',
        '抵抗は電流を減らし、静電容量は必要な電荷を増やすことを区別した。',
      ],
      modelAnswer:
        'コンデンサの電圧が増えると、抵抗に残る電圧 $V - v$ が減り、電流も減る。電流は電荷のたまる速さなので、電圧の増え方も遅くなる。抵抗を大きくすると電流が減り、静電容量を大きくすると同じ電圧までに必要な電荷が増えるため、どちらも時定数 $RC$ が大きくなる。',
    },
  ],
  explanation: {
    summary: 'コンデンサの電圧は、最終値との差が時定数 $\\tau = RC$ ごとに約0.368倍になるように変わる。',
    levels: {
      intuitive:
        '細い管を通して、水槽から空の容器へ水を移すことに似ている。水位の差が大きいほど速く流れ、差が小さくなると流れも遅くなる。\n管の細さが抵抗、容器の底面積が静電容量、水位が電圧に対応する。ただし、コンデンサ全体の電荷は0のままで、一方の極板から他方へ電荷が移る点は、容器とは異なる。',
      highSchool: 'たまる電荷は $q = CV$。時定数の約5倍の時間がたつと、99 %以上充電される。',
      undergraduate: '電圧則と $i = C\\,dv/dt$ から $RC\\frac{dv}{dt} + v = V$。変数分離で解くと $v = V + (V_0 - V)e^{-t/RC}$。',
      advanced:
        '回路の状態は、コンデンサの電圧という1つの状態変数で表される。$\\dot{v} = -v/\\tau + V/\\tau$ の固有値 $-1/\\tau$ が、応答の速さを決める。抵抗が複数ある場合は、コンデンサから見たテブナンの等価回路に直せば同じ式になる。',
      practice:
        '電解コンデンサの静電容量には±20 %程度の公差があり、温度や経年でも変わる。時間の精度が必要な場合は、専用のタイマーICや水晶発振を使う。充電開始の電流は最大になるため、電源とスイッチの定格も確認する。',
    },
    example: [
      '問い: 12 Vの電源で、4.7 kΩを通して220 μFを充電する。6 Vに達する時刻を求める。',
      '1. 時定数は $4700 \\times 220 \\times 10^{-6} = 1.034$ s。',
      '2. 残りの電圧の割合は $(12 - 6)/12 = 0.5$。',
      '3. $e^{-t/\\tau} = 0.5$ より $t = \\tau\\ln 2$。',
      '4. $1.034 \\times 0.693 = 0.717$ s。',
    ],
    formulas: ['rc-transient', 'capacitor'],
  },
  commonMistakes: [
    '電圧が時間に比例して増えると考え、時定数で100 %になるとする。',
    'μFやkΩの接頭語を落として、時定数の桁を間違える。',
    '電源の電圧を上げると、最終値の63.2 %に達する時刻も早くなると考える。',
  ],
  advanced: '自由実験室の「充電と放電」を開き、充電のときと放電のときで時定数が違う理由を、コンデンサから見た抵抗を求めて説明しよう。',
  relatedUnits: ['W02', 'W03', 'W04'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '47 kΩと10 μFの直列回路の時定数はいくらか。', unit: 's', expected: 0.47, tolerance: 0.01,
      solution: '$47000 \\times 10 \\times 10^{-6} = 0.47$ s。',
      pitfalls: [],
    },
    {
      id: 'r2', prompt: '時定数10 msの回路で、8 Vに充電したコンデンサを0 Vに向けて放電する。10 ms後の電圧はいくらか。', unit: 'V', expected: 8 * Math.exp(-1), tolerance: 0.01,
      solution: '$8e^{-1} = 2.94$ V。',
      pitfalls: [{ value: 8 * (1 - Math.exp(-1)), feedback: '充電の式を使っている。放電では $V_0e^{-t/\\tau}$ である。' }],
    },
  ],
};
