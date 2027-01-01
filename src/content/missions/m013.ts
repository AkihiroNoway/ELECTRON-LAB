import { acOhmCircuit, acRcCircuit, acRlCircuit } from '../presets';

const ohm = acOhmCircuit(10, 50, 100);
const rc = acRcCircuit(10, 1000, 1000, 1e-7);
const COIL = 0.06366;
const rl = acRlCircuit(10, 1000, 300, COIL);
const reactance = 2 * Math.PI * 1000 * COIL;

export const m013 = {
  id: 'M013',
  version: 1,
  title: '交流の大きさと位相のずれを測れ',
  world: 'W04',
  difficulty: 3,
  prerequisites: ['M009'],
  objectives: [
    '最大値と実効値を区別し、抵抗の平均電力を計算できる。',
    '周波数によって、コンデンサの電圧の大きさと位相が変わることを説明できる。',
    'RL回路の電流の大きさと位相の遅れを、インピーダンスから予測できる。',
  ],
  background:
    'コンセントの電圧は「100 V」だが、実際には約141 Vまで上がり、逆向きの約-141 Vまで下がることを繰り返している。時々刻々と変わる電圧を、1つの数で表すにはどうすればよいだろうか。',
  fixedConditions: ['電源は正弦波とし、十分に時間がたった後の状態を調べる。', 'コイルの巻線抵抗は0とする。'],
  variables: ['電源の振幅', '周波数'],
  estimatedMinutes: 35,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '抵抗に加えた交流を観察する',
      lessonStep: 4,
      required: true,
      skills: ['measurement', 'ac'],
      circuit: ohm,
      body: '「再生」を押し、VM1とA1の波形を見よう。電圧と電流は同じ時刻に最大になる。回路図の測定器は、実際の測定器と同じように実効値(rms)を示す。\nV1の振幅を3種類以上に変えて記録し、振幅と実効値の関係を調べる。',
      records: [{ label: '振幅を3種類以上記録', component: 'V1', param: 'amplitude', distinct: 3, minMeters: 2 }],
      hints: [
        '波形の最大値と、回路図のVM1の値を比べる。',
        '振幅と実効値の比が、振幅によらず一定かどうかを確かめる。',
        '$V_{\\mathrm{rms}} = V_m/\\sqrt{2}$。',
        '振幅10 Vなら $10/1.414$ を計算する。',
        '実効値は7.071 V。どの振幅でも、比は約0.707になる。',
      ],
    },
    {
      type: 'numeric',
      id: 's2',
      title: '実効値と平均電力を計算する',
      lessonStep: 10,
      required: true,
      skills: ['ac'],
      body: '振幅10 V、50 Hzの電源に、100 Ωの抵抗をつなぐ。',
      questions: [
        {
          id: 'q1', prompt: '電圧の実効値', unit: 'V', expected: 10 / Math.SQRT2, tolerance: 0.01,
          solution: '$10/\\sqrt{2} = 7.07$ V。',
          pitfalls: [{ value: 5, feedback: '2で割っている。2乗の平均が1/2になり、その平方根を取るので、$\\sqrt{2}$ で割る。' }],
          simulate: { circuit: ohm, quantity: { kind: 'elementVoltage', component: 'VM1' } },
        },
        {
          id: 'q2', prompt: '抵抗の平均電力', unit: 'W', expected: 0.5, tolerance: 0.01,
          solution: '$V_{\\mathrm{rms}}^2/R = 50/100 = 0.5$ W。',
          pitfalls: [
            { value: 1, feedback: '最大値で計算した、瞬間の最大の電力である。平均はその半分になる。' },
            { value: 0, feedback: '電流の平均は0だが、電力は電流の2乗に比例し、向きによらず正である。', misconception: 'ac-zero-average' },
          ],
          simulate: { circuit: ohm, quantity: { kind: 'elementPower', component: 'R1' } },
        },
      ],
      hints: [
        '波形の「R1 電力」を表示すると、0と最大値の間を変わることが分かる。',
        '「同じ発熱になる直流」の大きさを考える。',
        '$V_{\\mathrm{rms}} = V_m/\\sqrt{2}$、$P = V_{\\mathrm{rms}}^2/R$。',
        '$V_{\\mathrm{rms}}^2 = 100/2 = 50$。',
        '7.07 Vと0.5 W。',
      ],
    },
    {
      type: 'observe',
      id: 's3',
      title: '周波数を変えて、コンデンサの電圧を測る',
      lessonStep: 7,
      required: true,
      skills: ['measurement', 'ac'],
      circuit: rc,
      body: '抵抗とコンデンサの直列回路で、V1の周波数を100 Hz～10 kHzの範囲で4種類以上変えて記録しよう。\n「フェーザと電力」を開くと、大きさと位相を矢印で表したフェーザ図が見える。「時刻に合わせて回す」を選ぶと、矢印の先の高さが、波形の瞬時値と同じ動きをする。',
      records: [{ label: '周波数を4種類以上記録', component: 'V1', param: 'frequency', distinct: 4, minMeters: 2 }],
      hints: [
        '低い周波数と高い周波数で、VM1の大きさを比べる。',
        'コンデンサの充電が、電源の変化に追い付くかどうかを考える。',
        'コンデンサのリアクタンスの大きさは $1/(2\\pi fC)$。',
        '抵抗と等しくなる周波数は $1/(2\\pi RC) = 1.59$ kHz。',
        '100 Hzではほぼ電源と同じ大きさ、1.59 kHzで0.707倍で45°遅れ、10 kHzでは約0.16倍になる。',
      ],
    },
    {
      type: 'predict',
      id: 's4',
      title: 'RL回路の電流を予測する',
      lessonStep: 6,
      required: true,
      skills: ['ac'],
      circuit: rl,
      body: '振幅10 V、1 kHzの電源に、R1 = 300 ΩとL1 = 63.66 mHを直列につなぐ。このコイルのリアクタンスは、1 kHzで400 Ωである。測定器を見る前に計算しよう。',
      questions: [
        {
          id: 'q1', prompt: '電流の実効値', unit: 'A', expected: 10 / Math.SQRT2 / Math.hypot(300, reactance), tolerance: 0.02,
          solution: 'インピーダンスの大きさは $\\sqrt{300^2 + 400^2} = 500$ Ω。$7.07/500 = 14.1$ mA。',
          pitfalls: [
            { value: 10 / Math.SQRT2 / 700, feedback: '300 Ωと400 Ωをそのまま足している。抵抗とコイルの電圧は位相が90°ずれるので、直角三角形で合成する。', misconception: 'ac-voltage-sum' },
            { value: 0.02, feedback: '振幅の10 Vで計算している。実効値を使おう。' },
          ],
          simulate: { circuit: rl, quantity: { kind: 'elementCurrent', component: 'A1' } },
        },
        {
          id: 'q2', prompt: '電源の電圧から見た、電流の位相(遅れは負)', unit: '°', expected: (-Math.atan(reactance / 300) * 180) / Math.PI, tolerance: 0.02,
          solution: '$-\\arctan(400/300) = -53.1$°。コイルがあると、電流は電圧より遅れる。',
          pitfalls: [
            { value: -90, feedback: 'コイルだけの回路の値である。抵抗があるので、0°と-90°の間になる。' },
            { value: -36.87, feedback: '$\\arctan(300/400)$ を計算している。リアクタンスを抵抗で割ろう。' },
          ],
          simulate: { circuit: rl, quantity: { kind: 'currentPhase', component: 'A1' } },
        },
      ],
    },
    {
      type: 'compare',
      id: 's5',
      title: '予測と結果を比べる',
      lessonStep: 8,
      required: true,
      skills: ['ac'],
      body: '「フェーザと電力」で、V1、R1、L1の電圧の矢印を表示しよう。R1とL1の矢印は直角で、つなぎ合わせるとV1の矢印になる。',
      predictStep: 's4',
      commentary:
        'R1の電圧は4.24 V、L1の電圧は5.66 Vで、足すと9.9 Vになり、電源の7.07 Vを超える。電圧則が破れたのではなく、2つの電圧が最大になる時刻が違うためである。各瞬間の値を足せば、必ず電源の電圧に等しい。波形でも確かめよう。',
    },
    {
      type: 'choice',
      id: 's6',
      title: 'コイルの平均電力',
      lessonStep: 12,
      required: true,
      skills: ['ac'],
      body: '',
      question: {
        prompt: '理想的なコイルだけに正弦波の電圧を加えた。電流は流れているが、平均電力は0だった。理由として正しいものはどれか。',
        options: [
          { text: '電流の平均が0だから', correct: false, feedback: '抵抗でも電流の平均は0だが、平均電力は0にならない。', misconception: 'ac-zero-average' },
          { text: '電圧と電流の位相が90°ずれ、受け取ったエネルギーをすべて返すから', correct: true, feedback: '正しい。1周期の半分では受け取り、残りの半分では電源へ返す。' },
          { text: 'コイルの電圧が0だから', correct: false, feedback: '電流が変化している間、コイルには電圧が生じる。' },
        ],
      },
      explanation: '電力の波形は、正と負の面積が等しくなる。抵抗では電圧と電流の符号がいつも同じなので、電力は負にならない。',
    },
    {
      type: 'explain',
      id: 's7',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['ac'],
      body: '',
      prompts: ['実効値とは何か。なぜ平均値ではなく実効値を使うのか。', 'RL直列回路で、2つの電圧計の読みの和が電源の電圧を超える理由を説明せよ。'],
      keywords: ['2乗', '平均電力', '位相', 'フェーザ', 'インピーダンス'],
      rubric: [
        '実効値を、同じ平均電力になる直流の大きさとして説明した。',
        '平均値が0になることと、電力が0でないことを区別した。',
        '位相のずれと、各瞬間の電圧則を使って説明した。',
      ],
      modelAnswer:
        '実効値は、同じ抵抗に同じ平均電力を与える直流の大きさである。正弦波の平均値は0で、大きさの指標にならない。RL直列回路では、抵抗の電圧は電流と同相、コイルの電圧は電流より90°進むため、2つが最大になる時刻が異なる。電圧則は各瞬間の値について成り立ち、実効値では直角三角形の関係になる。',
    },
  ],
  explanation: {
    summary: '正弦波は、大きさと位相の2つで表せる。コイルとコンデンサは電流と電圧の位相を90°ずらすため、抵抗との合成は直角三角形で考える。',
    levels: {
      intuitive:
        'ブランコを押す力と速さの関係を考えよう。摩擦だけなら、力が最大のとき速さも最大になる。重い物体では、力を加えても速さが遅れて増える。コイルはこの重さに当たり、電流が電圧より遅れる。\n比喩は式の形が似ていることに基づく。電流に物体のような重さがあるわけではない。',
      highSchool: 'コイルのリアクタンスは $\\omega L$、コンデンサは $\\frac{1}{\\omega C}$。抵抗との直列では、インピーダンスの大きさは $\\sqrt{R^2 + X^2}$ になる。',
      undergraduate:
        '正弦波を $\\mathrm{Im}(\\dot V e^{j\\omega t})$ と表すと、微分方程式が代数方程式に変わる。$\\dot I = \\frac{\\dot V}{R + j\\omega L}$ の絶対値が大きさ、偏角が位相を与える。',
      advanced:
        'フェーザ法は、線形で時間によらない回路の、強制応答だけを求める方法である。過渡応答は別に存在し、抵抗があれば指数関数で消える。周波数の異なる成分は直交するため、平均電力は成分ごとの和になる。',
      practice:
        '安価な測定器には、平均値を測って正弦波と仮定して換算するものがある。波形がひずむと誤差が出るため、真の実効値を測れる測定器(True RMS)を使う。',
    },
    example: [
      '問い: 実効値100 V、50 Hzの電源に、80 Ωの抵抗と、リアクタンスが60 Ωのコイルを直列につなぐ。',
      '1. インピーダンスの大きさは $\\sqrt{80^2 + 60^2} = 100$ Ω。',
      '2. 電流の実効値は $100/100 = 1$ A。',
      '3. 電流の遅れは $\\arctan(60/80) = 36.9$°。',
      '4. 抵抗の平均電力は $80 \\times 1^2 = 80$ W。',
    ],
    formulas: ['rms', 'impedance'],
  },
  commonMistakes: [
    '最大値と実効値を混ぜて計算する。',
    '抵抗とリアクタンスを、そのまま足し算する。',
    '電流の遅れと進みを逆にする。コイルでは電流が遅れ、コンデンサでは電流が進む。',
  ],
  advanced: '自由実験室の「RC回路と周波数」で、「掃引」を開こう。縦軸にOUTの利得を選ぶと、大きさと位相のグラフ(ボード線図)が得られる。利得が-3 dBになる周波数と、そのときの位相を読み取ろう。',
  relatedUnits: ['W00', 'W03', 'W04', 'W10'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '実効値100 Vの正弦波の最大値はいくらか。', unit: 'V', expected: 100 * Math.SQRT2, tolerance: 0.01,
      solution: '$100\\sqrt{2} = 141$ V。',
      pitfalls: [{ value: 100 / Math.SQRT2, feedback: '割っている。最大値は実効値より大きい。' }],
    },
    {
      id: 'r2', prompt: '60 Ωの抵抗と、リアクタンスが80 Ωのコイルの直列回路の、インピーダンスの大きさはいくらか。', unit: 'Ω', expected: 100, tolerance: 0.01,
      solution: '$\\sqrt{60^2 + 80^2} = 100$ Ω。',
      pitfalls: [{ value: 140, feedback: 'そのまま足している。直角三角形で合成しよう。', misconception: 'ac-voltage-sum' }],
    },
  ],
};
