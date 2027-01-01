import { ATOMIC_MASS, ELECTRON_MASS_U, ELEMENTARY_CHARGE } from '../../engine/electromagnetism/constants';
import { fieldScene } from '../fieldPresets';

const PROTON = 1.007276;
const unit = ATOMIC_MASS / ELEMENTARY_CHARGE;
const proton = fieldScene('particle', '磁場の中の陽子', { mass: PROTON, duration: 6.5e-7 });
const faster = fieldScene('particle', '速い陽子と強い磁場', { mass: PROTON, speed: 2e6, b: 0.2, duration: 3.2e-7 });
const selector = fieldScene('particle', '速度選別器', { charge: -1, mass: ELECTRON_MASS_U, speed: 2e6, b: 1e-3, e: 1000, duration: 1e-7 });
const analyzer = (speed: number, b: number) =>
  fieldScene('particle', '質量分析器', { charge: 1, mass: 12, speed, angle: 90, b, duration: 4e-6 }, [], ['charge', 'angle', 'e']);

export const m018 = {
  id: 'M018',
  version: 1,
  title: '磁場で粒子を曲げ、質量の違いを見分けよ',
  world: 'W05',
  difficulty: 4,
  prerequisites: ['M017'],
  objectives: [
    '磁場の中の荷電粒子の、半径と周期を予測できる。',
    '磁場が粒子の速さを変えない理由を説明できる。',
    '質量の違いを位置の違いに変える装置の、磁場と速さを決められる。',
  ],
  background:
    '考古学の年代測定では、質量がわずかに違う炭素の原子を数え分ける。原子は小さすぎて量れないが、イオンにして磁場の中を走らせると、質量によって着く場所が変わる。',
  fixedConditions: ['電場と磁場は一様とする。', '粒子は真空中を紙面に沿って動く。', '速さは光速より十分に小さい。'],
  variables: ['粒子の電荷、質量、初速', '電場と磁場の強さ'],
  estimatedMinutes: 40,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '速さを変えて、軌道の半径を調べる',
      lessonStep: 4,
      required: true,
      skills: ['em', 'measurement'],
      scene: proton,
      body: '手前向きの磁場の中で、陽子が右へ飛び出す。「再生」を押し、緑の矢印(力)と黒い矢印(速度)の関係を見よう。\n次に、初速を3種類以上に変えて記録する。図の縮尺は自動で変わるため、半径は数値で比べる。',
      records: [{ label: '初速を3種類以上記録', component: 'scene', param: 'speed', distinct: 3 }],
      hints: [
        '半径と、1周の時間を分けて比べる。',
        '力は、いつも速度に垂直である。',
        '$r = mv/(|q|B)$、$T = 2\\pi m/(|q|B)$。',
        '速さを2倍にすると、半径は2倍になる。1周の長さも2倍なので、時間は変わらない。',
        '$1 \\times 10^6$ m/sで半径は104.4 mm。1周の時間は、速さによらず656 ns。',
      ],
    },
    {
      type: 'predict',
      id: 's2',
      title: '磁場と速さを変えたときを予測する',
      lessonStep: 6,
      required: true,
      skills: ['em'],
      scene: faster,
      body: '陽子の初速を $2 \\times 10^6$ m/s、磁場を0.2 Tにした。陽子の質量は $1.673 \\times 10^{-27}$ kg、電荷は $1.602 \\times 10^{-19}$ Cである。',
      questions: [
        {
          id: 'q1', prompt: '軌道の半径', unit: 'm', expected: (PROTON * unit * 2e6) / 0.2, tolerance: 0.02,
          solution: '$1.673 \\times 10^{-27} \\times 2 \\times 10^6/(1.602 \\times 10^{-19} \\times 0.2) = 0.104$ m。',
          pitfalls: [{ value: (PROTON * unit * 2e6) / 0.1, feedback: '磁場を0.1 Tのままで計算している。' }],
          field: { scene: faster, measure: 'r' },
        },
        {
          id: 'q2', prompt: '1周の時間', unit: 's', expected: (2 * Math.PI * PROTON * unit) / 0.2, tolerance: 0.02,
          solution: '$2\\pi \\times 1.673 \\times 10^{-27}/(1.602 \\times 10^{-19} \\times 0.2) = 328$ ns。',
          pitfalls: [{ value: (PROTON * unit) / 0.2, feedback: '$2\\pi$ を掛け忘れている。1ラジアン回る時間になっている。' }],
          field: { scene: faster, measure: 'T' },
        },
      ],
    },
    {
      type: 'compare',
      id: 's3',
      title: '予測と結果を比べる',
      lessonStep: 8,
      required: true,
      skills: ['em'],
      body: '再生しながら「現在の速さ」と「現在の運動エネルギー」を見よう。',
      predictStep: 's2',
      commentary: '速さと磁場をどちらも2倍にしたため、半径は最初の実験と同じになる。周期は磁場だけで決まるので、半分になる。周期が速さによらないことは、粒子を一定の周波数の電圧で繰り返し加速する、サイクロトロンの原理になっている。',
    },
    {
      type: 'choice',
      id: 's4',
      title: '磁場は粒子を加速するか',
      lessonStep: 12,
      required: true,
      skills: ['em'],
      body: '',
      question: {
        prompt: '電場はなく、時間変化しない磁場の中を荷電粒子が動いている。磁場を強くすると、粒子の速さはどうなるか。',
        options: [
          { text: '力が強くなるので、速さが増える', correct: false, feedback: '磁場の力は速度に垂直で、向きを変えるだけである。', misconception: 'magnetic-work' },
          { text: '速さは変わらず、曲がり方だけが急になる', correct: true, feedback: '正しい。速度に垂直な力は仕事をしない。' },
          { text: '円運動の抵抗で、速さが減る', correct: false, feedback: '真空中では、抵抗になるものがない。このモデルでは、粒子が出す電磁波も無視している。' },
        ],
      },
      explanation: '仕事は、力のうち動く向きの成分だけで決まる。$\\vec F = q\\vec v \\times \\vec B$ は $\\vec v$ に垂直なので、運動エネルギーは変わらない。速さを変えるには電場が必要である。',
    },
    {
      type: 'numeric',
      id: 's5',
      title: '速さをそろえる',
      lessonStep: 10,
      required: true,
      skills: ['em'],
      scene: selector,
      body: '電子が、上向きの電場1 kV/mと、手前向きの磁場1 mTの中に右向きに入る。電場の力と磁場の力がつり合う速さの電子だけが直進する。',
      questions: [
        {
          id: 'q1', prompt: '直進する電子の速さ', unit: 'm/s', expected: 1e6, tolerance: 0.01,
          solution: '$qE = qvB$ より $v = E/B = 1000/0.001 = 1 \\times 10^6$ m/s。',
          pitfalls: [{ value: 1, feedback: '電場と磁場を掛けている。力のつり合い $E = vB$ から、割り算になる。' }],
        },
      ],
      hints: [
        '初速を変えて、軌道がまっすぐになる値を探す。',
        '2つの力の向きが逆で、大きさが等しくなる条件を考える。',
        '$qE = qvB$。',
        '$v = E/B$。電荷と質量は式から消える。',
        '$1 \\times 10^6$ m/s。電荷の符号を変えても、同じ速さで直進する。',
      ],
    },
    {
      type: 'fieldDesign',
      id: 's6',
      title: '炭素12と炭素14を分ける',
      lessonStep: 11,
      required: true,
      skills: ['em', 'design'],
      scene: analyzer(1e5, 0.2),
      body: '電子を1個失った炭素のイオンが、出発点から上向きに入る。磁場で半周した後、出発点から決まった距離にある検出器に着く。「粒子の質量」を12 uと14 uに変えて、両方の着く位置を確かめよう。',
      requirements: [
        '質量12 uのイオンは、出発点から24 cm～25 cmに着く。',
        '質量14.003 uのイオンは、出発点から28 cm～30 cmに着く。',
        '同じ初速と磁場で、両方を満たす。',
      ],
      conditions: [
        { label: '炭素12のイオン(12 u)', set: { mass: 12 }, checks: [{ label: '着く位置', measure: 'landing', unit: 'm', min: 0.24, max: 0.25 }] },
        { label: '炭素14のイオン(14.003 u)', set: { mass: 14.003 }, checks: [{ label: '着く位置', measure: 'landing', unit: 'm', min: 0.28, max: 0.3 }] },
      ],
      modelDesign: '初速 $1 \\times 10^5$ m/sのまま、磁場を0.1 Tにする。着く位置は $2mv/(qB)$ で、12 uが24.9 cm、14.003 uが29.0 cm。',
      alternatives: '初速と磁場の比が同じなら、軌道は同じになる。$5 \\times 10^4$ m/sと0.05 Tでもよいが、1周の時間が2倍になる。',
      solutions: [analyzer(1e5, 0.1), analyzer(5e4, 0.05)],
      hints: [
        '初期条件では、12 uのイオンは約12.4 cmに着く。',
        '着く位置は半径の2倍である。半径を変えるには、速さか磁場を変える。',
        '着く位置は $2mv/(qB)$。磁場に反比例する。',
        '12.4 cmを約2倍にしたいので、磁場を半分にする。',
        '初速はそのままで、磁場を0.1 Tにする。',
      ],
    },
    {
      type: 'explain',
      id: 's7',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['em'],
      body: '',
      prompts: ['質量分析器で、イオンの速さがそろっていないと何が困るか。速度選別器の役割と合わせて説明せよ。'],
      keywords: ['半径', '質量', '速さ', '電場', 'つり合い'],
      rubric: [
        '半径が、質量だけでなく速さにも比例することを述べた。',
        '速さのばらつきと、質量の違いを区別できなくなることを説明した。',
        '電場と磁場の力のつり合いで、決まった速さだけを通すことを説明した。',
      ],
      modelAnswer:
        '軌道の半径は質量と速さの積に比例するため、速さがばらつくと、着いた位置の違いが質量によるものか速さによるものか区別できない。そこで、電場と磁場の力がつり合う速さ $E/B$ の粒子だけが直進する速度選別器を先に通し、速さをそろえる。',
    },
  ],
  explanation: {
    summary: '荷電粒子が磁場から受ける力は、速度と磁場の両方に垂直である。そのため速さは変わらず、向きだけが変わり、一様な磁場の中では円を描く。',
    levels: {
      intuitive: 'ひもを付けたおもりを回すと、ひもは中心へ引くだけで、おもりを速くはしない。磁場の力も同じように、いつも中心を向く。ただし、磁場の力は速いほど強くなる点が、ひもとは違う。',
      highSchool: 'ローレンツ力 $f = qvB$ が向心力になる: $qvB = \\frac{mv^2}{r}$。よって $r = \\frac{mv}{qB}$、$T = \\frac{2\\pi m}{qB}$。',
      undergraduate: '$m\\dot{\\vec v} = q(\\vec E + \\vec v \\times \\vec B)$。一様な電場と磁場が直交すると、粒子は電場にも磁場にも垂直な向きへ、速さ $E/B$ で流れながら回る。',
      advanced: '速さが光速に近づくと、$m$ を $\\gamma m$ に置き換える必要があり、周期が速さによって変わる。この教材のモデルは、速さが光速の10 %を超えると警告を出す。加速度運動する荷電粒子は電磁波を放射するが、ここでは無視している。',
      practice: '質量分析計、電子顕微鏡、ホールセンサーは、ローレンツ力を利用している。ホールセンサーは、曲げられた電荷が作る横向きの電圧から、磁場や電流を測る。',
    },
    example: [
      '問い: 電子が $5.93 \\times 10^5$ m/sで、0.1 mTの磁場に垂直に入る。半径を求める。',
      '1. 電子の質量は $9.11 \\times 10^{-31}$ kg、電荷の大きさは $1.602 \\times 10^{-19}$ C。',
      '2. $r = 9.11 \\times 10^{-31} \\times 5.93 \\times 10^5/(1.602 \\times 10^{-19} \\times 10^{-4})$。',
      '3. 計算すると3.37 cm。同じ速さの陽子なら約1836倍の62 mになる。',
    ],
    formulas: ['gyration'],
  },
  commonMistakes: [
    '磁場の力で、粒子の速さが増えると考える。',
    '負の粒子の曲がる向きを、正の粒子と同じにする。',
    '速い粒子ほど、1周の時間が短いと考える。',
  ],
  advanced: '「電場と磁場の中の電子」で、初速を $1 \\times 10^6$ m/sの前後で変え、軌道の形を比べよう。平均して右へ進む速さは、初速によって変わるだろうか。',
  relatedUnits: ['W05', 'W06', 'W11', 'W14'],
  reviewQuestions: [
    {
      id: 'r1', prompt: 'ある粒子の軌道の半径は6 cmだった。磁場を3倍にすると、半径は何mになるか。', unit: 'm', expected: 0.02, tolerance: 0.01,
      solution: '半径は磁場に反比例する。$6/3 = 2$ cm。',
      pitfalls: [{ value: 0.18, feedback: '磁場が強いほど、急に曲がるため半径は小さくなる。' }],
    },
    {
      id: 'r2', prompt: '磁場の中で1周に2 μsかかる粒子がある。速さを2倍にすると、1周の時間は何sになるか。', unit: 's', expected: 2e-6, tolerance: 0.01,
      solution: '半径も2倍になるため、時間は変わらず2 μs。',
      pitfalls: [{ value: 1e-6, feedback: '半径が同じだと考えている。速さを2倍にすると、1周の長さも2倍になる。' }],
    },
  ],
};
