import { MU_0 } from '../../engine/electromagnetism/constants';
import { fieldScene } from '../fieldPresets';

const slow = fieldScene('magnet', 'コイルを通り抜ける磁石');
const fast = fieldScene('magnet', '速い磁石と巻数の多いコイル', { speed: 1.5, turns: 400 });
/** 中心からa/2の位置で生じる最大の起電力。磁束の式を時間で微分して求めた。 */
const peak = (turns: number, speed: number) => (3 * MU_0 * turns * speed) / (4 * 0.05 ** 2 * 1.25 ** 2.5);
const turning = fieldScene('generator', '回転するコイル');
const design = (turns: number, area: number) => fieldScene('generator', '発電機の設計', { turns, area, b: 0.3, frequency: 50 }, [], ['b', 'frequency']);

export const m019 = {
  id: 'M019',
  version: 1,
  title: '磁束の変化から、ねらった電圧を作れ',
  world: 'W05',
  difficulty: 4,
  prerequisites: ['M017'],
  objectives: [
    '誘導起電力が、磁束そのものではなく磁束の変化の速さで決まることを説明できる。',
    '誘導電流の向きを、レンツの法則から判断できる。',
    '発電機の巻数と面積を、必要な電圧から決められる。',
  ],
  background:
    '発電所でも自転車のライトでも、電気は磁石とコイルの相対的な動きから生まれる。強い磁石をコイルの中に置いたままでは、電圧は生じない。何が電圧を決めているのだろうか。',
  fixedConditions: ['磁石は磁気双極子とみなし、コイルの軸に沿って一定の速さで動く。', 'コイルの端子は開放し、電流は流れない。'],
  variables: ['磁石の速さと強さ', 'コイルの巻数、半径、面積', '回転数'],
  estimatedMinutes: 40,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '磁石の速さと起電力の関係を調べる',
      lessonStep: 4,
      required: true,
      skills: ['em', 'measurement'],
      scene: slow,
      body: '「再生」を押し、磁石がコイルを通り抜ける様子と、下の2つのグラフを見比べよう。グラフを押すと、その時刻へ移動する。\n磁石の速さを3種類以上に変えて記録し、起電力の最大値と磁束の最大値がどう変わるかを調べる。',
      records: [{ label: '磁石の速さを3種類以上記録', component: 'scene', param: 'speed', distinct: 3 }],
      hints: [
        '磁束の最大値と、起電力の最大値を分けて比べる。',
        '起電力は、磁束のグラフの傾きに対応する。',
        '$e = -N\\,d\\Phi/dt$。',
        '速さを2倍にすると、同じ変化が半分の時間で起こる。',
        '起電力は速さに比例し、0.5 m/sで21.58 mV、1 m/sで43.16 mV。磁束の最大値は12.57 μWbのまま変わらない。',
      ],
    },
    {
      type: 'predict',
      id: 's2',
      title: '速さと巻数を変えたときを予測する',
      lessonStep: 6,
      required: true,
      skills: ['em'],
      scene: fast,
      body: '200巻のコイルで、磁石が0.5 m/sのとき、起電力の最大値は21.58 mV、1巻を貫く磁束の最大値は12.57 μWbだった。磁石の速さを1.5 m/s、巻数を400巻に変えるとどうなるか。',
      questions: [
        {
          id: 'q1', prompt: '起電力の最大値', unit: 'V', expected: peak(400, 1.5), tolerance: 0.02,
          solution: '速さが3倍、巻数が2倍なので、$21.58 \\times 6 = 129.5$ mV。',
          pitfalls: [
            { value: 3 * peak(200, 0.5), feedback: '巻数の変化を考えていない。各巻の起電力が直列に足される。' },
            { value: 5 * peak(200, 0.5), feedback: '3倍と2倍を足している。両方に比例するので、掛け算する。' },
          ],
          field: { scene: fast, measure: 'peak' },
        },
        {
          id: 'q2', prompt: '1巻を貫く磁束の最大値', unit: 'Wb', expected: MU_0 / 0.1, tolerance: 0.02,
          solution: '磁束は磁石の位置だけで決まる。速さにも巻数にもよらず12.57 μWbのまま。',
          pitfalls: [{ value: (6 * MU_0) / 0.1, feedback: '起電力と同じように6倍している。磁束そのものは、磁石が速く動いても変わらない。', misconception: 'flux-emf' }],
          field: { scene: fast, measure: 'maxFlux' },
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
      body: '起電力のグラフには、負の山と正の山がある。磁石が近づくときと遠ざかるときに当たる。',
      predictStep: 's2',
      commentary: '起電力のグラフと時間軸の間の面積は、負と正で等しい。磁束が0から増えて、また0へ戻るためである。磁石を速くすると、山は高く、幅は狭くなり、片側の面積は変わらない。',
    },
    {
      type: 'choice',
      id: 's4',
      title: '起電力が0になる瞬間',
      lessonStep: 12,
      required: true,
      skills: ['em'],
      body: '',
      question: {
        prompt: '磁石がコイルの中心を通る瞬間、磁束は最大になる。このときの起電力はどうなるか。',
        options: [
          { text: '磁束が最大なので、起電力も最大になる', correct: false, feedback: '起電力は、磁束の大きさではなく変化の速さで決まる。', misconception: 'flux-emf' },
          { text: '磁束の変化が一瞬止まるので、0になる', correct: true, feedback: '正しい。グラフの頂上では、傾きが0になる。' },
          { text: '磁石が最も近いので、正の最大値になる', correct: false, feedback: '最大になるのは、中心から半径の半分だけ離れた位置である。' },
        ],
      },
      explanation: '中心を通る前は磁束が増え、通った後は減る。起電力はその境目で0を横切り、符号が変わる。',
    },
    {
      type: 'choice',
      id: 's5',
      title: '誘導電流の向き',
      lessonStep: 12,
      required: true,
      skills: ['em'],
      body: '図の右下の表示は、端子をつないだときに電流が流れる向きを示している。',
      question: {
        prompt: 'コイルの端子をつなぎ、磁石のN極を近づけた。コイルに流れる電流が磁石に及ぼす力はどちら向きか。',
        options: [
          { text: '磁石を押し返す向き', correct: true, feedback: '正しい。コイルの磁石側がN極になり、近づく動きを妨げる。' },
          { text: '磁石を引き込む向き', correct: false, feedback: '引き込むと、磁石は速くなり、電流も増え続ける。エネルギーが無から生まれることになり、起こり得ない。' },
          { text: 'どちらの向きの力も働かない', correct: false, feedback: '端子を開いていれば電流が流れず、力も働かない。つなぐと電流が流れ、力が働く。' },
        ],
      },
      explanation: 'レンツの法則は、誘導電流が磁束の変化を妨げる向きに流れることを述べる。磁石を近づけるには、反発力に逆らって仕事をする必要があり、その仕事が電気エネルギーになる。',
    },
    {
      type: 'numeric',
      id: 's6',
      title: 'コイルを回して交流を作る',
      lessonStep: 10,
      required: true,
      skills: ['em', 'ac'],
      scene: turning,
      body: '0.2 Tの磁場の中で、面積0.01 m²、100巻のコイルを1秒間に50回転させる。',
      questions: [
        {
          id: 'q1', prompt: '起電力の最大値', unit: 'V', expected: 20 * Math.PI, tolerance: 0.02,
          solution: '$NBA\\omega = 100 \\times 0.2 \\times 0.01 \\times 2\\pi \\times 50 = 62.8$ V。',
          pitfalls: [{ value: 10, feedback: '回転数50をそのまま掛けている。1秒間に進む角度 $2\\pi f$ を使う。' }],
          field: { scene: turning, measure: 'peak' },
        },
        {
          id: 'q2', prompt: '起電力の実効値', unit: 'V', expected: (20 * Math.PI) / Math.SQRT2, tolerance: 0.02,
          solution: '正弦波なので、最大値を $\\sqrt{2}$ で割る。$62.8/1.414 = 44.4$ V。',
          pitfalls: [{ value: 10 * Math.PI, feedback: '2で割っている。実効値は、最大値の $1/\\sqrt{2}$ 倍である。' }],
          field: { scene: turning, measure: 'rms' },
        },
      ],
      hints: [
        '磁束のグラフと起電力のグラフは、1/4周期ずれている。',
        '磁束 $BA\\cos\\omega t$ を時間で微分する。',
        '最大値は $NBA\\omega$、$\\omega = 2\\pi f$。',
        '$NBA = 0.2$ Wb、$\\omega = 314$ rad/s。',
        '62.8 Vと44.4 V。',
      ],
    },
    {
      type: 'fieldDesign',
      id: 's7',
      title: '実効値100 Vの発電機を設計する',
      lessonStep: 11,
      required: true,
      skills: ['em', 'design'],
      scene: design(100, 0.04),
      body: '磁場0.3 T、1秒間に50回転の発電機を作る。コイルの巻数と面積を決めよう。',
      requirements: ['起電力の実効値を100 V(許容誤差3 %)にする。', '1巻を貫く磁束の最大値を6 mWb以下にする。', '磁場と回転数は変えられない。'],
      conditions: [{
        label: '0.3 T、50 Hz、端子開放',
        checks: [
          { label: '起電力の実効値', measure: 'rms', unit: 'V', target: 100, tolerance: 0.03 },
          { label: '1巻を貫く磁束の最大値', measure: 'maxFlux', unit: 'Wb', max: 6e-3 },
        ],
      }],
      modelDesign: '面積0.02 m²、75巻。磁束は $0.3 \\times 0.02 = 6$ mWb、最大値は $75 \\times 0.006 \\times 314 = 141$ V、実効値は100 V。',
      alternatives: '面積0.01 m²なら150巻で同じ電圧になる。巻数を増やすと導線が長くなり、抵抗が増える。このモデルでは導線の抵抗を無視しているため、実際の設計では負荷をつないだときの電圧低下も計算する。',
      solutions: [design(75, 0.02), design(150, 0.01)],
      hints: [
        '初期条件では、実効値も磁束も大きすぎる。',
        '電圧は巻数と面積の積で決まり、磁束は面積だけで決まる。',
        '$V_{\\mathrm{rms}} = NBA\\omega/\\sqrt{2}$、$\\Phi = BA$。',
        '$NA = 100\\sqrt{2}/(0.3 \\times 314) = 1.5$ m²。面積は $0.006/0.3 = 0.02$ m²以下。',
        '面積0.02 m²、75巻。',
      ],
    },
    {
      type: 'explain',
      id: 's8',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['em'],
      body: '',
      prompts: ['発電機に負荷をつなぐと、回すのに必要な力が増えるのはなぜか。レンツの法則とエネルギーの保存を使って説明せよ。'],
      keywords: ['誘導電流', '妨げる', '仕事', 'エネルギー'],
      rubric: [
        '負荷をつなぐと、コイルに電流が流れることを述べた。',
        'その電流が、回転を妨げる向きの力を生むことを説明した。',
        '回す仕事が、電気エネルギーに変わることを説明した。',
      ],
      modelAnswer:
        '負荷をつなぐとコイルに誘導電流が流れる。この電流は磁束の変化を妨げる向きなので、磁場から受ける力は回転を妨げる。同じ速さで回し続けるには、その力に逆らって仕事をする必要があり、その仕事が負荷で使われる電気エネルギーになる。',
    },
  ],
  explanation: {
    summary: 'コイルを貫く磁束が変化すると、変化の速さと巻数に比例した起電力が生じる。電流が流れるときは、磁束の変化を妨げる向きになる。',
    levels: {
      intuitive: '磁束をプールの水の量、起電力を水位の変わる速さと考えよう。満水でも、水位が動いていなければ速さは0である。ただし、起電力には符号があり、増えるときと減るときで逆になる。',
      highSchool: 'ファラデーの電磁誘導の法則は $V = -N\\frac{\\Delta\\Phi}{\\Delta t}$。負号は、変化を妨げる向き(レンツの法則)を表す。',
      undergraduate: '$\\oint \\vec E \\cdot d\\vec l = -\\frac{d}{dt}\\int \\vec B \\cdot d\\vec S$。磁石が動く場合も、コイルが動く場合も、起電力は同じ磁束の変化で計算できる。',
      advanced: 'コイルが動く場合の起電力は $q\\vec v \\times \\vec B$、磁場が変化する場合は誘導電場で説明される。見る人の動きによって説明が変わるが、結果は一致する。この事実は、特殊相対性理論につながった。',
      practice: '発電機、変圧器、IH調理器、非接触充電は、どれも電磁誘導を使う。電気回路のコイルに生じる電圧 $L\\,di/dt$ も、自分の電流が作る磁束の変化による起電力である。',
    },
    example: [
      '問い: 50巻のコイルを貫く磁束が、0.1秒間に4 mWbから1 mWbへ一定の割合で減った。起電力の大きさを求める。',
      '1. 磁束の変化は3 mWb。',
      '2. 変化の速さは $3 \\times 10^{-3}/0.1 = 0.03$ Wb/s。',
      '3. 起電力は $50 \\times 0.03 = 1.5$ V。電流が流れるときは、磁束を保とうとする向きになる。',
    ],
    formulas: ['induction'],
  },
  commonMistakes: [
    '磁束が大きいほど、起電力も大きいと考える。',
    '起電力の最大値と実効値を混同する。',
    '回転数[Hz]と角速度[rad/s]を混同し、$2\\pi$ を忘れる。',
  ],
  advanced: '「コイルを通り抜ける磁石」で、コイルの半径だけを半分にしてみよう。磁束の最大値と起電力の最大値は、それぞれ何倍になるか。磁束は $1/a$、起電力は $1/a^2$ に比例することを、記録とグラフで確かめよう。',
  relatedUnits: ['W03', 'W04', 'W05', 'W11'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '200巻のコイルを貫く磁束が、20 msの間に5 mWbだけ一定の割合で変化した。起電力の大きさは何Vか。', unit: 'V', expected: 50, tolerance: 0.01,
      solution: '$200 \\times 5 \\times 10^{-3}/0.02 = 50$ V。',
      pitfalls: [{ value: 0.25, feedback: '巻数を掛け忘れている。' }, { value: 1, feedback: '変化にかかった時間で割っていない。' }],
    },
    {
      id: 'r2', prompt: '起電力の最大値が30 Vの発電機の回転数を2倍にした。最大値は何Vになるか。', unit: 'V', expected: 60, tolerance: 0.01,
      solution: '磁束の変化の速さが2倍になるので、60 V。',
      pitfalls: [{ value: 30, feedback: '磁束の最大値は変わらないが、変化の速さが2倍になる。', misconception: 'flux-emf' }],
    },
  ],
};
