import { COULOMB, EPSILON_0 } from '../../engine/electromagnetism/constants';
import { fieldScene } from '../fieldPresets';

const single = fieldScene('charges', '1つの点電荷', { probeX: 0.1, probeY: 0 }, [['q1', 0, 0, 1e-9]]);
const oblique = fieldScene('charges', '斜めの測定点', { probeX: 0.12, probeY: 0.16 }, [['q1', 0, 0, 2e-9]]);
const dipole = fieldScene('charges', '正と負の点電荷', { probeX: 0, probeY: 0.1 }, [['q1', -0.1, 0, 1e-9], ['q2', 0.1, 0, -1e-9]]);
const pair = fieldScene('charges', '2つの正電荷', { probeX: 0, probeY: 0, radius: 0.03 }, [['q1', 0, 0, 2e-9], ['q2', 0.05, 0, 3e-9]]);
const nullPoint = (x: number, y: number, value: number) =>
  fieldScene('charges', '電場を打ち消す', { probeX: 0.1, probeY: 0 }, [['q1', -0.1, 0, 4e-9], ['q2', x, y, value]], ['q1', 'probeX', 'probeY', 'bodies']);

export const m016 = {
  id: 'M016',
  version: 1,
  title: '点電荷の電場と電位を予測し、電場を打ち消せ',
  world: 'W05',
  difficulty: 3,
  prerequisites: ['M001'],
  objectives: [
    '点電荷からの距離と、電場・電位の大きさの関係を説明できる。',
    '電場はベクトル、電位はスカラーとして重ね合わせられる。',
    '電位が0の場所でも、電場が0とは限らないことを説明できる。',
  ],
  background:
    'プリンタの感光体やタッチパネルは、離れた所に置いた電荷が及ぼす力を利用している。電荷に触れていない場所で、力の大きさと向きをどう予測すればよいだろうか。',
  fixedConditions: ['電荷は真空中に固定された点とする。', '電位の基準は無限遠とする。'],
  variables: ['電荷の位置と電気量', '測定点の位置'],
  estimatedMinutes: 35,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '距離を変えて電場と電位を測る',
      lessonStep: 4,
      required: true,
      skills: ['em', 'measurement'],
      scene: single,
      body: 'q1から出ている線が電気力線、囲んでいる破線が等電位線である。2種類の線は、どこでも直角に交わる。\n測定点を右へ動かし、位置を3種類以上に変えて「現在の値を記録」しよう。距離を2倍にすると、電場と電位はそれぞれ何倍になるだろうか。',
      records: [{ label: '測定点xを3種類以上記録', component: 'scene', param: 'probeX', distinct: 3 }],
      hints: [
        '5 cm、10 cm、20 cmのように、2倍ずつ変えると比べやすい。',
        '電場の大きさと電位を、別々に比べる。',
        '$E = kq/r^2$、$V = kq/r$。$k = 8.99 \\times 10^9$。',
        '距離が2倍なら、電場は1/4、電位は1/2になるはずである。',
        '10 cmでは898.8 V/mと89.88 V、20 cmでは224.7 V/mと44.94 V。',
      ],
    },
    {
      type: 'predict',
      id: 's2',
      title: '斜めの点の電場と電位を予測する',
      lessonStep: 6,
      required: true,
      skills: ['em'],
      scene: oblique,
      body: 'q1を2 nCに変え、測定点を x = 12 cm、y = 16 cm に置いた。測定値を見る前に計算しよう。',
      questions: [
        {
          id: 'q1', prompt: '測定点の電場の大きさ', unit: 'V/m', expected: (COULOMB * 2e-9) / 0.04, tolerance: 0.02,
          solution: '距離は $\\sqrt{0.12^2 + 0.16^2} = 0.2$ m。$8.99 \\times 10^9 \\times 2 \\times 10^{-9}/0.2^2 = 449$ V/m。',
          pitfalls: [
            { value: (COULOMB * 2e-9) / 0.2, feedback: '距離で1回だけ割っている。これは電位の値である。電場は距離の2乗に反比例する。' },
            { value: (COULOMB * 2e-9) / 0.0144, feedback: 'xだけを距離として使っている。電荷から測定点までの直線距離を求めよう。' },
          ],
          field: { scene: oblique, measure: 'E' },
        },
        {
          id: 'q2', prompt: '測定点の電位', unit: 'V', expected: (COULOMB * 2e-9) / 0.2, tolerance: 0.02,
          solution: '$8.99 \\times 10^9 \\times 2 \\times 10^{-9}/0.2 = 89.9$ V。',
          pitfalls: [{ value: (COULOMB * 2e-9) / 0.04, feedback: '距離の2乗で割っている。電位は距離に反比例する。' }],
          field: { scene: oblique, measure: 'V' },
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
      body: '図の測定点から出ている矢印が、電場の向きである。',
      predictStep: 's2',
      commentary:
        '電場の右向き成分と上向き成分は、269.6 V/mと359.5 V/mで、比は測定点の座標と同じ3:4になる。電位には向きがないため、1つの数で表せる。',
    },
    {
      type: 'choice',
      id: 's4',
      title: '電位が0の場所',
      lessonStep: 12,
      required: true,
      skills: ['em'],
      scene: dipole,
      body: '測定点は、+1 nCと-1 nCの電荷から等しい距離にある。「測定値」で電位と電場を確かめてから答えよう。',
      question: {
        prompt: 'この点に小さな正の電荷を置くと、どうなるか。',
        options: [
          { text: '電位が0なので、力を受けない', correct: false, feedback: '力を決めるのは電場である。電位の値は基準の選び方で変わる。', misconception: 'zero-potential' },
          { text: '電位は0だが、電場があるので右向きの力を受ける', correct: true, feedback: '正しい。電位は打ち消し合うが、電場は2つとも右向きの成分を持つ。' },
          { text: '電気力線が通らないので、力を受けない', correct: false, feedback: '電気力線は、見やすい本数だけを描いている。線のない場所にも電場はある。' },
        ],
      },
      explanation: '電場は、電位の値ではなく、場所による変化の割合で決まる。等電位線が密な場所ほど、電場は強い。',
    },
    {
      type: 'numeric',
      id: 's5',
      title: '電荷の間の力と、球面を貫く電束',
      lessonStep: 10,
      required: true,
      skills: ['em'],
      scene: pair,
      body: '2 nCと3 nCの電荷が5 cm離れている。図の「球面」を選ぶと、q1を中心とする半径3 cmの球面が表示される。',
      questions: [
        {
          id: 'q1', prompt: '2つの電荷の間に働く力の大きさ', unit: 'N', expected: (COULOMB * 6e-18) / 0.0025, tolerance: 0.02,
          solution: '$8.99 \\times 10^9 \\times 2 \\times 10^{-9} \\times 3 \\times 10^{-9}/0.05^2 = 21.6$ μN。',
          pitfalls: [{ value: (COULOMB * 6e-18) / 0.05, feedback: '距離で1回だけ割っている。クーロンの法則は逆二乗則である。' }],
          field: { scene: pair, measure: 'F:q1' },
        },
        {
          id: 'q2', prompt: '半径3 cmの球面を貫く電束(電場と面積の積の合計)', unit: 'V·m', expected: 2e-9 / EPSILON_0, tolerance: 0.02,
          solution: '球面の内側にあるのはq1だけである。$2 \\times 10^{-9}/8.85 \\times 10^{-12} = 226$ V·m。',
          pitfalls: [{ value: 5e-9 / EPSILON_0, feedback: '外側のq2も足している。外側の電荷が作る電場は、球面に入った分だけ出ていくため、合計には寄与しない。' }],
          field: { scene: pair, measure: 'flux' },
        },
      ],
      hints: [
        '力は「測定値」の「q1が受ける力の大きさ」で確かめられる。',
        '電束では、球面の内側にある電荷だけを数える。',
        '$F = kq_1q_2/r^2$、$\\Phi_E = Q/\\varepsilon_0$。$\\varepsilon_0 = 8.85 \\times 10^{-12}$ F/m。',
        '力の分子は $8.99 \\times 10^9 \\times 6 \\times 10^{-18} = 5.39 \\times 10^{-8}$。',
        '21.6 μNと226 V·m。',
      ],
    },
    {
      type: 'fieldDesign',
      id: 's6',
      title: '測定点の電場を打ち消す',
      lessonStep: 11,
      required: true,
      skills: ['em', 'design'],
      scene: nullPoint(0.2, 0.1, 1e-9),
      body: '4 nCの電荷q1が、測定点から20 cm左に固定されている。q2の位置と電気量を決め、測定点の電場を打ち消そう。',
      requirements: ['測定点の電場の大きさを5 V/m以下にする。', '測定点の電位は200 V以上に保つ。', 'q1と測定点は動かせない。'],
      conditions: [{
        label: '測定点 (10 cm, 0 cm)',
        checks: [
          { label: '電場の大きさ', measure: 'E', unit: 'V/m', max: 5 },
          { label: '電位', measure: 'V', unit: 'V', min: 200 },
        ],
      }],
      modelDesign: 'q2 = 1 nCを、測定点から10 cm右の (20 cm, 0 cm) に置く。q1の電場は $k \\times 4\\,\\mathrm{nC}/0.2^2 = 899$ V/m、q2の電場は $k \\times 1\\,\\mathrm{nC}/0.1^2 = 899$ V/mで、向きが逆になる。電位は180 + 90 = 270 V。',
      alternatives: 'q2 = 2.25 nCを、測定点から15 cm右に置いても打ち消せる。$q_2/r_2^2$ がq1の $4/0.2^2 = 100$ nC/m²と等しければよい。負の電荷を左側に置いても電場は0になるが、電位が下がるため、2つ目の条件を満たせない。',
      solutions: [nullPoint(0.2, 0, 1e-9), nullPoint(0.25, 0, 2.25e-9)],
      hints: [
        '測定点の矢印が、q2を動かすとどう変わるかを見る。',
        '2つの電場が、逆向きで同じ大きさになればよい。',
        '$q_1/r_1^2 = q_2/r_2^2$。',
        'q1は $4/0.2^2 = 100$ nC/m²。$r_2 = 10$ cmなら、$q_2 = 100 \\times 0.1^2 = 1$ nC。',
        'q2 = 1 nCを (20 cm, 0 cm) に置く。',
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
      prompts: ['電場と電位の違いを、力とエネルギーの言葉を使って説明せよ。', '同じ符号で同じ大きさの2つの電荷の中点では、電場と電位はどうなるか。'],
      keywords: ['単位電荷', '力', 'エネルギー', 'ベクトル', '重ね合わせ'],
      rubric: [
        '電場を、単位電荷が受ける力として説明した。',
        '電位を、単位電荷が持つ位置エネルギーとして説明した。',
        '中点では電場が0になり、電位は0にならないことを説明した。',
      ],
      modelAnswer:
        '電場は、その点に置いた単位電荷が受ける力で、向きを持つ。電位は、単位電荷を無限遠から運ぶのに必要な仕事で、向きを持たない。同じ符号の等しい電荷の中点では、2つの電場が逆向きで打ち消し合い0になるが、電位は同じ符号の値が足されるため0にならない。',
    },
  ],
  explanation: {
    summary: '電荷は周りの空間に電場を作り、ほかの電荷はその場所の電場から力を受ける。複数の電荷がある場合は、電場はベクトルとして、電位は数として足し合わせる。',
    levels: {
      intuitive:
        '電位は地形の高さ、電場は坂の急さと下る向きに当たる。等電位線は等高線であり、正の電荷は坂を下る向きに力を受ける。高さが0の場所でも、坂の途中なら物は転がる。\nただし、負の電荷は坂を上る向きに力を受ける。地形のたとえは、正の電荷について考えるときに使う。',
      highSchool: '点電荷の電場は $E = k\\frac{q}{r^2}$、電位は $V = k\\frac{q}{r}$。一様な電場では $V = Ed$ となる。',
      undergraduate: '$\\vec E = -\\nabla V$。ガウスの法則 $\\oint \\vec E \\cdot d\\vec S = Q/\\varepsilon_0$ は、逆二乗則と重ね合わせから導ける。対称性の高い配置では、電場を簡単に求められる。',
      advanced: '静電場では $\\nabla \\times \\vec E = 0$ なので、電位を定義できる。時間変化する磁場があると成り立たず、起電力は道筋によって変わる。導体や誘電体を含む問題では、境界条件を付けてポアソン方程式を解く。',
      practice: '静電気対策では、電荷の量だけでなく電場の強さを管理する。空気は約3 MV/mで絶縁が破れるとされ、とがった部分には電場が集中するため、高電圧の部品では角を丸くする。',
    },
    example: [
      '問い: +3 nCの電荷から30 cm離れた点の電場と電位を求める。',
      '1. 電場は $8.99 \\times 10^9 \\times 3 \\times 10^{-9}/0.3^2 = 300$ V/m。向きは電荷から離れる向き。',
      '2. 電位は $8.99 \\times 10^9 \\times 3 \\times 10^{-9}/0.3 = 89.9$ V。',
      '3. この点に-2 nCの電荷を置くと、力は $2 \\times 10^{-9} \\times 300 = 0.6$ μNで、+3 nCに引かれる向きになる。',
    ],
    formulas: ['point-charge', 'gauss'],
  },
  commonMistakes: [
    '電場を、向きを考えずに数として足し合わせる。',
    '電位の符号を落とし、負の電荷の電位を正として足す。',
    '電位が0なら電場も0だと考える。',
  ],
  advanced: '「電磁気実験」で「同じ符号の点電荷」を開き、電場が0になる場所を探そう。q2を4 nCに変えると、その場所はどちらへ動くだろうか。計算で位置を求めてから確かめよう。',
  relatedUnits: ['W01', 'W05', 'W06'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '点電荷から10 cmの位置の電場が800 V/mだった。20 cmの位置では何V/mか。', unit: 'V/m', expected: 200, tolerance: 0.01,
      solution: '距離が2倍なので、$800/4 = 200$ V/m。',
      pitfalls: [{ value: 400, feedback: '距離に反比例するのは電位である。電場は距離の2乗に反比例する。' }],
    },
    {
      id: 'r2', prompt: '点電荷から10 cmの位置の電位が80 Vだった。20 cmの位置では何Vか。', unit: 'V', expected: 40, tolerance: 0.01,
      solution: '電位は距離に反比例するので、$80/2 = 40$ V。',
      pitfalls: [{ value: 20, feedback: '距離の2乗に反比例するのは電場である。' }],
    },
  ],
};
