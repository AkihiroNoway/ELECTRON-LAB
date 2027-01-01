import { loadCircuit, part } from '../presets';

const bare = loadCircuit(null);
const UNITY = 160 / (100 * Math.PI * 1e4);
const CAPACITORS = [4.7e-6, 1e-5, 1.5e-5, 2.2e-5, 3.3e-5, 4.7e-5, 6.8e-5, 1e-4];

/** 33 μFと10 μFを並列にした別解。 */
const pair = loadCircuit(3.3e-5, [part('capacitor', 'C2', 640, 240, 90, { params: { capacitance: 1e-5 } })], [['C1.a', 'C2.a'], ['C1.b', 'C2.b']]);

export const m015 = {
  id: 'M015',
  version: 1,
  title: '力率を改善し、電源の電流を減らせ',
  world: 'W04',
  difficulty: 4,
  prerequisites: ['M013'],
  objectives: [
    '有効電力、無効電力、皮相電力を区別して計算できる。',
    'コンデンサを並列に入れると電源の電流が減る理由を説明できる。',
    '50 Hzと60 Hzの両方で条件を満たす静電容量を選べる。',
  ],
  background:
    'モーターのようにコイルを含む機器は、仕事に使う以上の電流を電線に流す。電線の発熱は電流の2乗で増えるため、工場ではコンデンサを使って電源の電流を減らす。電流は減るのに、機器の働きは変わらない。なぜだろうか。',
  fixedConditions: ['電源は実効値100 V。', '負荷は30 Ωの抵抗と、50 Hzでリアクタンスが40 Ωになるコイル(127.3 mH)の直列とする。'],
  variables: ['静電容量', '周波数'],
  estimatedMinutes: 35,
  steps: [
    {
      type: 'numeric',
      id: 's1',
      title: '負荷の電力を計算する',
      lessonStep: 10,
      required: true,
      skills: ['ac'],
      circuit: bare,
      body: '電源は実効値100 V、50 Hz。負荷のインピーダンスの大きさは $\\sqrt{30^2 + 40^2} = 50$ Ωである。「フェーザと電力」の表で、計算の結果を確かめよう。',
      questions: [
        {
          id: 'q1', prompt: '電源が供給する皮相電力', unit: 'VA', expected: 200, tolerance: 0.01,
          solution: '電流は $100/50 = 2$ A。$100 \\times 2 = 200$ VA。',
          pitfalls: [{ value: 400, feedback: '最大値どうしを掛けている。実効値の積で計算しよう。' }],
          simulate: { circuit: bare, quantity: { kind: 'apparentPower', component: 'V1' } },
        },
        {
          id: 'q2', prompt: '電源が供給する有効電力', unit: 'W', expected: 120, tolerance: 0.01,
          solution: '電力を消費するのは抵抗だけである。$30 \\times 2^2 = 120$ W。',
          pitfalls: [{ value: 200, feedback: '皮相電力の値である。コイルは平均するとエネルギーを消費しない。' }],
          simulate: { circuit: bare, quantity: { kind: 'sourcePower', component: 'V1' } },
        },
        {
          id: 'q3', prompt: '電源が供給する無効電力', unit: 'var', expected: 160, tolerance: 0.01,
          solution: '$40 \\times 2^2 = 160$ var。$\\sqrt{200^2 - 120^2} = 160$ とも一致する。',
          pitfalls: [{ value: 80, feedback: '皮相電力から有効電力を引いている。3つの電力は直角三角形の関係にある。' }],
          simulate: { circuit: bare, quantity: { kind: 'reactivePower', component: 'V1' } },
        },
      ],
      hints: [
        'まず電流の実効値を求める。',
        '有効電力は抵抗、無効電力はリアクタンスで決まる。',
        '$S = VI$、$P = RI^2$、$Q = XI^2$。',
        '$I = 2$ A。',
        '200 VA、120 W、160 var。力率は0.6になる。',
      ],
    },
    {
      type: 'observe',
      id: 's2',
      title: 'コンデンサを入れて電流の変化を見る',
      lessonStep: 4,
      required: true,
      skills: ['measurement', 'ac'],
      circuit: loadCircuit(4.7e-6),
      body: '負荷と並列にC1を入れた。C1を4種類以上変えて記録し、電源の電流A1が最も小さくなる値を探そう。10 μF～100 μFの範囲で変えると違いが分かりやすい。\n「フェーザと電力」で、R1の有効電力が変わらないことも確かめよう。',
      records: [{ label: 'C1を4種類以上記録', component: 'C1', param: 'capacitance', distinct: 4, minMeters: 2 }],
      hints: [
        '静電容量を増やし続けると、電流は減り続けるだろうか。',
        'コイルの電流とコンデンサの電流の向きを、フェーザ図で比べる。',
        'コンデンサの無効電力の大きさは $2\\pi fCV^2$。',
        '$2\\pi fCV^2 = 160$ varになる静電容量を求める。',
        '約51 μFで、A1は最小の1.2 Aになる。それ以上では再び増える。',
      ],
    },
    {
      type: 'predict',
      id: 's3',
      title: '無効電力を打ち消した後の電流を予測する',
      lessonStep: 6,
      required: true,
      skills: ['ac'],
      circuit: loadCircuit(4.7e-6),
      body: 'C1を50.93 μFにすると、コンデンサの電流は1.6 Aになり、無効電力をちょうど打ち消す。負荷の電流は2 Aのままである。',
      questions: [
        {
          id: 'q1', prompt: 'このときの、電源の電流(A1)の実効値', unit: 'A', expected: 1.2, tolerance: 0.02,
          solution: '電源は有効電力の120 Wだけを供給する。$120/100 = 1.2$ A。',
          pitfalls: [
            { value: 3.6, feedback: '2 Aと1.6 Aをそのまま足している。2つの電流は位相が違う。', misconception: 'ac-voltage-sum' },
            { value: 0.4, feedback: '差を取っている。打ち消し合うのは、負荷の電流のうち90°遅れた成分(1.6 A)だけである。' },
          ],
          simulate: { circuit: loadCircuit(UNITY), quantity: { kind: 'elementCurrent', component: 'A1' } },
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
      body: 'C1を50.93 μFにして、フェーザ図でL1とC1の電流の矢印を見よう。',
      predictStep: 's3',
      commentary:
        '負荷の電流2 Aは、電圧と同相の1.2 Aと、90°遅れた1.6 Aに分けられる。C1の電流は90°進んでいるので、遅れた成分だけを打ち消す。行き来するエネルギーは、電源との間ではなく、L1とC1の間でやり取りされるようになる。',
    },
    {
      type: 'design',
      id: 's5',
      title: '50 Hzでも60 Hzでも使えるコンデンサを選ぶ',
      lessonStep: 11,
      required: true,
      skills: ['design', 'ac'],
      circuit: loadCircuit(4.7e-6),
      body: '日本の電源は、東日本が50 Hz、西日本が60 Hzである。どちらの地域でも力率を0.95以上にしたい。C1を選び、必要ならコンデンサを並列に追加しよう。',
      requirements: ['50 Hzで、力率0.95以上', '60 Hzで、力率0.95以上', 'コンデンサは4.7、10、15、22、33、47、68、100 μFから選ぶ'],
      allowedKinds: ['capacitor', 'junction'],
      partDefaults: [{ kind: 'capacitor', params: { capacitance: 1e-5 }, locked: false }],
      conditions: [
        {
          label: '50 Hz', overrides: [{ component: 'V1', param: 'frequency', value: 50 }],
          checks: [
            { type: 'quantity', label: '電源から見た力率', quantity: { kind: 'powerFactor', component: 'V1' }, unit: '', min: 0.95 },
            { type: 'quantity', label: '負荷に加わる電圧', quantity: { kind: 'elementVoltage', component: 'VM1' }, unit: 'V', target: 100, tolerance: 0.01 },
            { type: 'allParams', label: 'コンデンサの値', kind: 'capacitor', param: 'capacitance', allowed: CAPACITORS },
          ],
        },
        {
          label: '60 Hz', overrides: [{ component: 'V1', param: 'frequency', value: 60 }],
          checks: [{ type: 'quantity', label: '電源から見た力率', quantity: { kind: 'powerFactor', component: 'V1' }, unit: '', min: 0.95 }],
        },
      ],
      metrics: [{ label: '現在の周波数での電源の電流', quantity: { kind: 'sourceCurrent', component: 'V1' }, unit: 'A' }],
      modelDesign: 'C1 = 47 μF。力率は50 Hzで約0.995、60 Hzで約0.96。60 Hzでは、コンデンサが少し大きすぎ、電流がわずかに進む。',
      alternatives: '33 μFと10 μFを並列にした43 μFでも合格し、60 Hzでの余裕が増える。68 μFでは、進みすぎて力率が0.95を下回る。大きければよいわけではない。',
      solutions: [loadCircuit(4.7e-5), pair],
      hints: [
        '50 Hzと60 Hzのそれぞれで、力率が1になる静電容量を調べる。',
        '60 Hzでは、コイルのリアクタンスが48 Ωに増え、コンデンサの電流も増える。',
        '力率0.95は、残る無効電力が有効電力の約0.33倍以下であることに当たる。',
        '50 Hzでは約38～63 μF、60 Hzでは約32～48 μFが条件を満たす。',
        'C1 = 47 μF。',
      ],
    },
    {
      type: 'choice',
      id: 's6',
      title: '力率を改善する効果',
      lessonStep: 12,
      required: true,
      skills: ['ac'],
      body: '',
      question: {
        prompt: 'コンデンサで力率を0.6から1に改善した。正しい説明はどれか。',
        options: [
          { text: '負荷の消費電力が減る', correct: false, feedback: '負荷に加わる電圧は同じなので、負荷の電流と消費電力は変わらない。' },
          { text: '電源から負荷までの電線の損失が減る', correct: true, feedback: '正しい。電線の電流が0.6倍になり、損失は0.36倍になる。' },
          { text: '負荷の電流が減る', correct: false, feedback: '減るのは電源の電流である。負荷の電流は2 Aのままである。' },
        ],
      },
      explanation: '電線や変圧器は、有効電力ではなく電流の大きさに合わせて選ぶ。力率が上がると、同じ設備でより多くの有効電力を送れる。',
    },
    {
      type: 'explain',
      id: 's7',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['ac'],
      body: '',
      prompts: ['無効電力とは何か。消費されないのに、なぜ問題になるのか。', 'コンデンサを入れすぎると、電源の電流が再び増えるのはなぜか。'],
      keywords: ['有効電力', '無効電力', '電流', '損失', '位相', '打ち消し'],
      rubric: [
        '無効電力を、行き来するだけで平均すると0のエネルギーの流れとして説明した。',
        '電流が増えて、電線の損失や設備の大きさに影響することを述べた。',
        '入れすぎると進みの無効電力が余ることを述べた。',
      ],
      modelAnswer:
        '無効電力は、電源とコイルやコンデンサの間を行き来するエネルギーの流れの大きさを表す。平均すると0で仕事はしないが、そのための電流は電線を流れるため、損失が増え、太い電線や大きな変圧器が必要になる。並列のコンデンサは進みの電流で遅れの成分を打ち消すが、入れすぎると進みの成分が余り、電源の電流は再び増える。',
    },
  ],
  explanation: {
    summary: '電流のうち、電圧と同相の成分だけが平均電力を運ぶ。90°ずれた成分はコンデンサで打ち消せ、電源の電流と電線の損失を減らせる。',
    levels: {
      intuitive: '荷車を真後ろから押せば、力はすべて前に進むために使われる。斜めに押すと、横向きの分は前進に役立たない。有効な成分と無効な成分は、この2つの向きに当たる。\n力と電流は別の量であり、似ているのは直角な2成分に分けられる点だけである。',
      highSchool: '平均電力は $VI\\cos\\varphi$。$\\cos\\varphi$ を力率という。位相差が0なら1、90°なら0になる。',
      undergraduate: '複素電力 $\\dot S = \\dot V\\dot I^* = P + jQ$ を使うと、回路全体で $\\dot S$ の和が0になる。並列のコンデンサは $Q$ だけを $-\\omega CV^2$ 変え、$P$ を変えない。',
      advanced: '$\\dot S$ の保存はテレゲンの定理から導かれ、電力則としてKCLとKVLだけに基づく。波形がひずむ負荷では、高調波の電流が平均電力を運ばないため、力率は $\\cos\\varphi$ より小さくなり、コンデンサだけでは改善できない。',
      practice: '工場では、負荷の変動に合わせてコンデンサを切り替える装置を使う。コンデンサと電源側のインダクタンスが高調波で共振することがあり、直列リアクトルを入れて防ぐ。商用電源の作業は、資格と安全対策が必要である。',
    },
    example: [
      '問い: 200 V、50 Hzで、有効電力800 W、力率0.8(遅れ)の負荷がある。力率を1にする静電容量を求める。',
      '1. 皮相電力は $800/0.8 = 1000$ VA。',
      '2. 無効電力は $\\sqrt{1000^2 - 800^2} = 600$ var。',
      '3. $C = \\frac{Q}{2\\pi fV^2} = \\frac{600}{314 \\times 4 \\times 10^4} = 47.7$ μF。',
      '4. 電源の電流は $1000/200 = 5$ Aから $800/200 = 4$ Aへ減る。',
    ],
    formulas: ['ac-power', 'impedance', 'rms'],
  },
  commonMistakes: [
    '皮相電力を、有効電力と無効電力のそのままの和とする。',
    '力率を改善すると、負荷の消費電力が減ると考える。',
    'コンデンサは大きいほどよいと考える。',
  ],
  advanced: '自由実験室の「三相交流」で、3つの電流の波形と、中性線の電流A0を調べよう。次にR1だけを50 Ωに変えて、つり合いが崩れたときの中性線の電流を測ろう。',
  relatedUnits: ['W04', 'W11', 'W17'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '100 Vで5 A、有効電力400 Wの負荷の力率はいくらか。', unit: '', expected: 0.8, tolerance: 0.01,
      solution: '$400/(100 \\times 5) = 0.8$。',
      pitfalls: [{ value: 1.25, feedback: '割り算が逆である。力率は1を超えない。' }],
    },
    {
      id: 'r2', prompt: '皮相電力500 VA、有効電力300 Wの負荷の、無効電力の大きさはいくらか。', unit: 'var', expected: 400, tolerance: 0.01,
      solution: '$\\sqrt{500^2 - 300^2} = 400$ var。',
      pitfalls: [{ value: 200, feedback: 'そのまま引いている。直角三角形の関係を使おう。' }],
    },
  ],
};
