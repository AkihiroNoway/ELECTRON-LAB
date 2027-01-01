import { bridgeRectifier, rectifierCircuit } from '../presets';

const bare = rectifierCircuit(null);
const smooth = rectifierCircuit(1e-3);
const CAPACITORS = [1e-4, 2.2e-4, 3.3e-4, 4.7e-4, 6.8e-4, 1e-3, 2.2e-3];
const VT = 0.0258649;

export const m022 = {
  id: 'M022',
  version: 1,
  title: '交流から直流を作り、電圧の変動を抑えよ',
  world: 'W07',
  difficulty: 3,
  prerequisites: ['M009', 'M013', 'M021'],
  objectives: [
    '整流回路の出力の波形を、ダイオードの向きと電圧から予測できる。',
    '平滑コンデンサの静電容量から、出力の変動(リップル)を見積もれる。',
    '変動を小さくすることと、ダイオードの電流のピークとの関係を説明できる。',
  ],
  background:
    'コンセントの電圧は1秒間に50回または60回、向きを変える。一方、電子機器の多くは一定の向きの電圧を必要とする。ダイオードとコンデンサだけで、どこまで直流に近づけられるだろうか。',
  fixedConditions: ['電源は振幅10 V、50 Hzの正弦波。', 'ダイオードは1 mA、27 ℃で0.6 Vになるものを使う。', '電源の内部抵抗は0とする。'],
  variables: ['静電容量', '負荷抵抗'],
  estimatedMinutes: 40,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '平滑コンデンサを変えて波形を見る',
      lessonStep: 4,
      required: true,
      skills: ['measurement', 'analog'],
      circuit: rectifierCircuit(1e-4),
      body: '「波形」で、出力VM1と電源V1の電圧を重ねて表示しよう。C1を3種類以上変え、時刻を95 ms付近(次の充電の直前)に合わせて記録しよう。',
      records: [{ label: 'C1を3種類以上記録', component: 'C1', param: 'capacitance', distinct: 3, minMeters: 1 }],
      hints: [
        'ダイオードが導通するのは、電源の電圧が出力より高い間だけである。',
        '導通していない間、負荷に電流を流しているのは何かを考える。',
        'C1を大きくすると、電圧の下がり方はゆるやかになる。',
        '「波形」の一覧で、D1の電流も表示してみる。',
        '100 μFでは約7.8～9.3 V、1 mFでは約9.1～9.3 Vの間で変動する。',
      ],
    },
    {
      type: 'predict',
      id: 's2',
      title: 'コンデンサがないときの最大値を予測する',
      lessonStep: 6,
      required: true,
      skills: ['analog', 'semiconductor'],
      circuit: bare,
      body: 'C1を外し、負荷を1 kΩにした。電源の最大値は10 Vである。電流は約9 mAなので、ダイオードの電圧は0.6 Vより少し大きい。',
      questions: [
        {
          id: 'q1', prompt: '出力(OUT)の最大値', unit: 'V', expected: 10 - (0.6 + VT * Math.log(9.34)), tolerance: 0.01, estimate: 5e-4,
          solution: '電流を約9.3 mAとすると、ダイオードの電圧は $0.6 + 0.0259\\ln 9.3 = 0.658$ V。$10 - 0.658 = 9.34$ V。',
          pitfalls: [
            { value: 10, feedback: 'ダイオードの電圧を引いていない。' },
            { value: 7.07 - 0.66, feedback: '実効値から計算している。波形の頂点は振幅で決まる。' },
          ],
          simulate: { circuit: bare, quantity: { kind: 'portPeak', port: 'OUT' } },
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
      body: '「波形」で、電源の電圧が負の間の出力と、ダイオードにかかる電圧を確かめよう。',
      predictStep: 's2',
      commentary:
        '電源が正の半周期だけ出力が現れ、負の半周期ではダイオードが電流を止める。止めている間、ダイオードには最大で約10 Vの逆方向の電圧がかかる。平滑コンデンサがあると、逆方向の電圧は振幅の約2倍になるため、部品はそれに耐えるものを選ぶ。',
    },
    {
      type: 'numeric',
      id: 's4',
      title: '変動の大きさを見積もる',
      lessonStep: 10,
      required: true,
      skills: ['analog', 'transient'],
      circuit: smooth,
      body: 'C1 = 1 mF、負荷1 kΩとする。充電の時間は短いので、負荷はほぼ1周期(20 ms)の間、コンデンサから電流をもらうとみなす。充電直後の出力は約9.3 V、負荷の電流は約9.3 mAである。',
      questions: [
        {
          id: 'q1', prompt: '次の充電の直前の、出力の電圧', unit: 'V', expected: 9.3 - (9.3e-3 * 0.02) / 1e-3, tolerance: 0.01, estimate: 0.003,
          solution: '失う電気量は $9.3\\,\\mathrm{mA} \\times 20\\,\\mathrm{ms} = 186$ μC。電圧は $186\\,\\mu\\mathrm{C}/1\\,\\mathrm{mF} = 0.186$ V下がり、約9.11 Vになる。放電の時間は1周期より少し短いので、実際の低下はこの見積もりよりわずかに小さい。',
          pitfalls: [
            { value: 9.3 * Math.exp(-0.02 / 0.1), feedback: '静電容量を1/10の100 μFとして計算している。単位の換算を確かめよう。' },
            { value: 9.3 - 0.0186, feedback: '静電容量の桁を1つ大きく取っている。' },
          ],
          simulate: { circuit: smooth, quantity: { kind: 'portLowest', port: 'OUT', from: 0.06 } },
        },
      ],
      hints: [
        'コンデンサから出ていく電気量を求める。',
        '電気量 = 電流 × 時間。',
        '電圧の変化 = 電気量 ÷ 静電容量。',
        '$\\Delta V = IT/C$。',
        '$\\Delta V = 0.186$ V、電圧は約9.11 V。',
      ],
    },
    {
      type: 'design',
      id: 's5',
      title: '変動と電流のピークの両方を抑える',
      lessonStep: 11,
      required: true,
      skills: ['design', 'analog'],
      circuit: rectifierCircuit(1e-4, 470),
      body: '負荷を470 Ωに変えた。出力を8.5 V以上に保ちたい。ただし、電源を入れたときに流れる充電電流を含めて、ダイオードの電流のピークを2.5 A以下にする。C1を選ぼう。',
      requirements: ['60 ms以降の出力が8.5 V以上', 'ダイオードの電流のピークが2.5 A以下', '負荷は470 Ω', 'コンデンサは100、220、330、470、680、1000、2200 μFから選ぶ'],
      allowedKinds: ['capacitor', 'junction'],
      partDefaults: [{ kind: 'capacitor', params: { capacitance: 1e-4 }, locked: false }],
      conditions: [
        {
          label: '振幅10 V、50 Hz', overrides: [{ component: 'V1', param: 'amplitude', value: 10 }, { component: 'V1', param: 'frequency', value: 50 }, { component: 'R1', param: 'resistance', value: 470 }],
          checks: [
            { type: 'quantity', label: '出力の最低値', quantity: { kind: 'portLowest', port: 'OUT', from: 0.06 }, unit: 'V', min: 8.5 },
            { type: 'quantity', label: 'ダイオードの電流のピーク', quantity: { kind: 'currentPeak', component: 'D1' }, unit: 'A', max: 2.5 },
            { type: 'allParams', label: 'コンデンサの値', kind: 'capacitor', param: 'capacitance', allowed: CAPACITORS },
          ],
        },
      ],
      metrics: [{ label: '出力の最高値', quantity: { kind: 'portHighest', port: 'OUT', from: 0.06 }, unit: 'V' }],
      modelDesign: 'C1 = 470 μF。出力の最低値は約8.56 V、電流のピークは約1.47 A。',
      alternatives: '680 μFでも合格し、最低値は約8.77 Vになるが、電流のピークは約2.1 Aに増える。1 mFでは約3.1 Aとなり、条件を超える。どちらの余裕を大きく取るかは、負荷と部品の定格で決める。',
      solutions: [rectifierCircuit(4.7e-4, 470), rectifierCircuit(6.8e-4, 470)],
      hints: [
        '負荷の電流は、9.3 V ÷ 470 Ωで約20 mAになる。',
        '$\\Delta V = IT/C$ で、許される低下から静電容量の下限を見積もる。',
        '電源を入れた直後の電流は、およそ $2\\pi fCV$ になる。',
        '静電容量は、約450 μF以上、800 μF以下が目安になる。',
        'C1 = 470 μFまたは680 μF。',
      ],
    },
    {
      type: 'choice',
      id: 's6',
      title: '全波整流の利点',
      lessonStep: 12,
      required: true,
      skills: ['analog'],
      circuit: bridgeRectifier(1e-4),
      body: '4個のダイオードを使うと、交流の両方の向きを利用できる。「波形」でOUTの電位を見てから答えよう。',
      question: {
        prompt: '同じ静電容量と負荷で、半波整流と比べて正しいのはどれか。',
        options: [
          { text: '充電の間隔が半分になり、変動が小さくなる。ただし、最大値はダイオード1個分だけ低くなる', correct: true, feedback: '正しい。電流は、いつも2個のダイオードを直列に通る。' },
          { text: '最大値が2倍になり、変動は変わらない', correct: false, feedback: '両方の向きを順番に使うだけで、電圧は足し合わされない。' },
          { text: 'ダイオードが4個あるので、電圧の低下も4個分になる', correct: false, feedback: '同時に導通するのは2個である。' },
        ],
      },
      explanation: '最大値は約8.7 Vで、半波整流の約9.3 Vより低い。変動は約1.5 Vから約0.7 Vへ、ほぼ半分になる。',
    },
    {
      type: 'explain',
      id: 's7',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['analog'],
      body: '',
      prompts: ['平滑コンデンサを大きくすると、変動が小さくなる一方で、ダイオードの電流のピークが大きくなるのはなぜか。'],
      keywords: ['充電', '放電', '電気量', '導通', '時間', 'ピーク'],
      rubric: [
        '変動が、放電する電気量と静電容量で決まることを述べた。',
        '充電する時間が短くなることを述べた。',
        '平均の電流は同じなので、短い時間に大きな電流が必要になることを述べた。',
      ],
      modelAnswer:
        '1周期に負荷が使う電気量はほぼ一定なので、静電容量が大きいほど電圧の低下は小さい。電圧があまり下がらないと、電源の電圧が出力を上回る時間が短くなる。その短い時間に、1周期分の電気量をまとめて充電するため、電流のピークは大きくなる。電源を入れた直後は、空のコンデンサを充電するため、さらに大きな電流が流れる。',
    },
  ],
  explanation: {
    summary: 'ダイオードは一方の向きの電流だけを通し、コンデンサは電源の電圧が低い間の電流を補う。変動はおよそ IT/C で決まる。',
    levels: {
      intuitive: '時々しか水が来ない水道に、タンクを付けたと考える。タンクが大きいほど水位の変化は小さいが、水が来ている短い時間に、使った分をまとめて入れる必要がある。\n水と違い、電流の大きさは、電源とコンデンサの電圧の差で決まる。',
      highSchool: 'コンデンサが失う電気量は $Q = It$、電圧の低下は $\\Delta V = Q/C$。全波整流では、充電の間隔が半分になる。',
      undergraduate: '放電中は $v = V_pe^{-t/RC}$。$RC \\gg T$ なら $\\Delta V \\approx V_pT/(RC)$ と近似できる。充電の区間は $\\cos^{-1}(1 - \\Delta V/V_p)$ の位相に当たり、変動が小さいほど狭くなる。',
      advanced: '電流のピークは、電源のインピーダンスとダイオードの特性で決まる。短いパルスの電流は多くの高調波を含み、力率を下げる。このため、大きな電力の機器には、力率を改善する回路を入れる。',
      practice: '電解コンデンサの静電容量には大きな公差があり、許されるリップル電流にも上限がある。突入電流を抑えるため、温度で抵抗が変わる素子などを直列に入れる。商用電源に直接つなぐ回路は、感電の危険があるため、資格のある人の指導なしに作らない。',
    },
    example: [
      '問い: 全波整流(50 Hz)で、0.5 Aの負荷の電圧の変動を1 V以下にする静電容量を求める。',
      '1. 充電の間隔は、半周期の10 ms。',
      '2. 失う電気量は $0.5 \\times 0.01 = 5$ mC。',
      '3. $C \\ge 5\\,\\mathrm{mC}/1\\,\\mathrm{V} = 5$ mF。',
      '4. 公差を考えて、5 mFより大きい標準の値を選ぶ。',
    ],
    formulas: ['ripple', 'diode-law', 'capacitor'],
  },
  commonMistakes: [
    '出力の最大値を、電源の実効値から求める。',
    'コンデンサは大きいほどよいと考え、電流のピークを確かめない。',
    '逆方向の電圧の最大値を、振幅と同じとみなす。平滑コンデンサがあると約2倍になる。',
  ],
  advanced: '自由実験室の「定電圧回路」で、V1を9～15 Vに変え、ツェナーダイオードの電圧の変化を調べよう。R2を小さくしていくと、どこで電圧を保てなくなるだろうか。',
  relatedUnits: ['W03', 'W04', 'W06', 'W07', 'W12'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '半波整流(50 Hz)で、C = 2200 μF、負荷の電流0.11 Aとする。1周期の放電で、電圧はどれだけ下がるか。', unit: 'V', expected: 1, tolerance: 0.05,
      solution: '$0.11 \\times 0.02/2.2 \\times 10^{-3} = 1$ V。',
      pitfalls: [{ value: 0.5, feedback: '全波整流の放電時間(半周期)で計算している。' }],
    },
    {
      id: 'r2', prompt: '実効値12 Vの交流を、全波整流(ダイオード1個あたり0.7 V)した。コンデンサで平滑した後の最大値はいくらか。', unit: 'V', expected: 12 * Math.SQRT2 - 1.4, tolerance: 0.02,
      solution: '最大値は $12\\sqrt{2} = 17.0$ V。2個分の1.4 Vを引いて15.6 V。',
      pitfalls: [{ value: 10.6, feedback: '実効値から引いている。充電されるのは最大値の付近である。' }, { value: 12 * Math.SQRT2 - 0.7, feedback: '全波整流では、電流が2個のダイオードを直列に通る。' }],
    },
  ],
};
