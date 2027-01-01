import { MU_0 } from '../../engine/electromagnetism/constants';
import { fieldScene } from '../fieldPresets';

const K = MU_0 / (2 * Math.PI);
const single = fieldScene('wires', '1本の直線電流', { probeX: 0.05, probeY: 0 }, [['I1', 0, 0, 10]]);
const parallel = fieldScene('wires', '同じ向きの2本の電流', { probeX: 0.1, probeY: 0 }, [['I1', -0.05, 0, 10], ['I2', 0.05, 0, 10]]);
const loop = fieldScene('wires', '円周に沿った合計', { probeX: 0, probeY: 0, radius: 0.1 }, [['I1', -0.03, 0, 10], ['I2', 0.04, 0.02, -4], ['I3', 0.25, 0, 20]]);
const cancel = (x: number, y: number, value: number) =>
  fieldScene('wires', '磁場を打ち消す', { probeX: 0.1, probeY: 0 }, [['I1', -0.1, 0, 20], ['I2', x, y, value]], ['I1', 'probeX', 'probeY', 'bodies']);

export const m017 = {
  id: 'M017',
  version: 1,
  title: '電流が作る磁場を測り、導線の力を予測せよ',
  world: 'W05',
  difficulty: 3,
  prerequisites: ['M016'],
  objectives: [
    '直線電流の周りの磁場の大きさと向きを予測できる。',
    '平行な電流の間に働く力の向きを説明できる。',
    '円周に沿った磁場の合計が、内側の電流だけで決まることを確かめられる。',
  ],
  background:
    '方位磁針を電線に近づけると、電流を流した瞬間に針が振れる。電源コードの行きと帰りの線を束ねるのは、外に漏れる磁場を減らすためでもある。磁場はどのように打ち消し合うのだろうか。',
  fixedConditions: ['導線は紙面に垂直で、無限に長く、太さがない。', '電流は時間によらず一定とし、手前向きを正とする。'],
  variables: ['電流の大きさと向き', '導線と測定点の位置'],
  estimatedMinutes: 35,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '導線からの距離と磁場の関係を調べる',
      lessonStep: 4,
      required: true,
      skills: ['em', 'measurement'],
      scene: single,
      body: '◎は手前に向かって流れる電流を表す。磁力線は導線を囲む円になり、電荷の電気力線のような始点も終点もない。\n「向きの矢印」を表示して、磁場の回る向きを確かめよう。次に、測定点xを3種類以上に変えて記録する。',
      records: [{ label: '測定点xを3種類以上記録', component: 'scene', param: 'probeX', distinct: 3 }],
      hints: [
        '5 cm、10 cm、20 cmのように、2倍ずつ変える。',
        '点電荷の電場と、減り方を比べる。',
        '$B = \\mu_0 I/(2\\pi r)$。$\\mu_0/(2\\pi) = 2 \\times 10^{-7}$。',
        '距離が2倍になると、磁場は1/2になる。',
        '5 cmで40 μT、10 cmで20 μT、20 cmで10 μT。右手の親指を電流の向きに向けると、残りの指の向きが磁場の向きになる。',
      ],
    },
    {
      type: 'predict',
      id: 's2',
      title: '2本の電流が作る磁場と力を予測する',
      lessonStep: 6,
      required: true,
      skills: ['em'],
      scene: parallel,
      body: '手前向きの10 Aが2本、10 cm離れて平行に流れている。測定点はI2の5 cm右、I1の15 cm右にある。',
      questions: [
        {
          id: 'q1', prompt: '測定点の磁場の大きさ', unit: 'T', expected: K * 10 * (1 / 0.15 + 1 / 0.05), tolerance: 0.02,
          solution: 'どちらの磁場も上向きなので足し合わせる。$2 \\times 10^{-6}/0.15 + 2 \\times 10^{-6}/0.05 = 13.3 + 40 = 53.3$ μT。',
          pitfalls: [
            { value: K * 10 * (1 / 0.05 - 1 / 0.15), feedback: '引き算している。測定点は2本とも右側にあり、磁場は同じ向きになる。' },
            { value: K * 200, feedback: '近いほうの導線だけを計算している。' },
          ],
          field: { scene: parallel, measure: 'B' },
        },
        {
          id: 'q2', prompt: '導線1 mあたりに働く力', unit: 'N/m', expected: (K * 100) / 0.1, tolerance: 0.02,
          solution: '$2 \\times 10^{-7} \\times 10 \\times 10/0.1 = 200$ μN/m。',
          pitfalls: [{ value: (K * 100) / 0.05, feedback: '距離を5 cmとしている。導線の間隔は10 cmである。' }],
          field: { scene: parallel, measure: 'F:I1' },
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
      body: '「働く力」の矢印を見ると、2本の導線は引き合っている。I2の電流を-10 Aに変えると、力の向きはどうなるだろうか。',
      predictStep: 's2',
      commentary:
        '同じ向きの電流は引き合い、逆向きの電流は退け合う。電荷どうしの力とは、符号の関係が逆である。電流I2を逆向きにすると、測定点の磁場は26.7 μTに減る。2つの磁場が逆向きになるためである。',
    },
    {
      type: 'choice',
      id: 's4',
      title: '電源コードの2本の線',
      lessonStep: 12,
      required: true,
      skills: ['em'],
      body: '',
      question: {
        prompt: '電源コードの2本の線には、同じ大きさで逆向きの電流が流れる。コードから十分に離れた場所の磁場はどうなるか。',
        options: [
          { text: '2本分が足されて、1本の場合の2倍になる', correct: false, feedback: '電流が逆向きなので、磁場の向きも逆になる。' },
          { text: 'ほとんど打ち消し合い、1本の場合よりはるかに弱くなる', correct: true, feedback: '正しい。2本が近いほど、よく打ち消し合う。' },
          { text: '電流の合計が0なので、場所によらず完全に0になる', correct: false, feedback: '2本の位置が少し違うため、磁場は完全には0にならない。線の近くでは特に差が残る。' },
        ],
      },
      explanation: '間隔 $d$ の往復電流の磁場は、距離 $r$ が十分に大きいとき、およそ $\\mu_0 I d/(2\\pi r^2)$ になる。距離の2乗に反比例するため、1本の場合より速く弱まる。',
    },
    {
      type: 'numeric',
      id: 's5',
      title: '円周に沿って磁場を足し合わせる',
      lessonStep: 10,
      required: true,
      skills: ['em'],
      scene: loop,
      body: '図の「円周」を表示しよう。半径10 cmの円の内側に10 Aと-4 A、外側に20 Aの導線がある。円周を反時計回りに1周しながら、磁場の進む向きの成分と長さの積を足し合わせる。',
      questions: [
        {
          id: 'q1', prompt: '円周に沿った磁場の合計', unit: 'T·m', expected: MU_0 * 6, tolerance: 0.02,
          solution: '内側の電流は $10 - 4 = 6$ A。$4\\pi \\times 10^{-7} \\times 6 = 7.54$ μT·m。',
          pitfalls: [
            { value: MU_0 * 26, feedback: '外側の20 Aも足している。外側の電流の寄与は、1周すると打ち消し合う。' },
            { value: MU_0 * 14, feedback: '電流の向きを無視している。奥向きの4 Aは負として数える。' },
          ],
          field: { scene: loop, measure: 'circulation' },
        },
      ],
      hints: [
        '測定点を動かすと円も動く。I3を円の中に入れると、合計がどう変わるかを見る。',
        '円の内側にある電流だけを、向きを付けて数える。',
        'アンペールの法則: $\\oint \\vec B \\cdot d\\vec l = \\mu_0 I$。',
        '内側の電流は $10 + (-4) = 6$ A。',
        '7.54 μT·m。',
      ],
    },
    {
      type: 'fieldDesign',
      id: 's6',
      title: '測定器の位置の磁場を打ち消す',
      lessonStep: 11,
      required: true,
      skills: ['em', 'design'],
      scene: cancel(0.2, 0.1, 5),
      body: '20 Aの導線I1から20 cm右に、磁場に弱い測定器がある。I2の位置と電流を決めて、磁場を打ち消そう。',
      requirements: ['測定点の磁場の大きさを0.5 μT以下にする。', 'I1が1 mあたりに受ける力を200 μN/m以下にする。', 'I1と測定点は動かせない。'],
      conditions: [{
        label: '測定点 (10 cm, 0 cm)',
        checks: [
          { label: '磁場の大きさ', measure: 'B', unit: 'T', max: 5e-7 },
          { label: 'I1が受ける力', measure: 'F:I1', unit: 'N/m', max: 2e-4 },
        ],
      }],
      modelDesign: 'I2 = 10 Aを、測定点から10 cm右の (20 cm, 0 cm) に置く。I1の磁場は上向きに20 μT、I2の磁場は下向きに20 μTで打ち消し合う。導線の間隔は30 cmなので、力は133 μN/m。',
      alternatives: 'I2 = 5 Aを5 cm右に置いても打ち消せる。$I_2/r_2 = 100$ A/mであればよい。逆向きの10 Aを原点に置いても磁場は0になるが、I1に近いため力が400 μN/mになり、条件を満たせない。',
      solutions: [cancel(0.2, 0, 10), cancel(0.15, 0, 5)],
      hints: [
        '「向きの矢印」で、導線の左側と右側の磁場の向きを比べる。',
        '同じ向きの電流にはさまれた点では、磁場が逆向きになる。',
        '$I_1/r_1 = I_2/r_2$。',
        'I1は $20/0.2 = 100$ A/m。$r_2 = 10$ cmなら $I_2 = 10$ A。',
        'I2 = 10 Aを (20 cm, 0 cm) に置く。',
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
      prompts: ['同じ向きの平行な電流が引き合う理由を、一方が作る磁場と、もう一方が受ける力に分けて説明せよ。'],
      keywords: ['右ねじ', '磁場の向き', '力の向き', '作用と反作用'],
      rubric: [
        '一方の電流が作る磁場の向きを、右ねじの規則で決めた。',
        'もう一方の電流が受ける力の向きを、電流と磁場の向きから決めた。',
        '2本の力が、逆向きで同じ大きさであることに触れた。',
      ],
      modelAnswer:
        '手前向きの電流I1の右側には、上向きの磁場ができる。そこに手前向きの電流I2があると、電流と磁場の両方に垂直な、左向きの力を受ける。つまりI1へ引かれる。役割を入れ替えるとI1は右向きの力を受け、2つの力は作用と反作用の関係になる。',
    },
  ],
  explanation: {
    summary: '電流は周りに、電流を囲む向きの磁場を作る。別の電流がその磁場の中にあると、電流と磁場の両方に垂直な力を受ける。',
    levels: {
      intuitive: '右手の親指を電流の向きに立てると、残りの指が磁場の回る向きを示す。磁力線には始まりも終わりもなく、必ず輪になる。',
      highSchool: '直線電流の磁場は $B = \\frac{\\mu_0 I}{2\\pi r}$。長さ $\\ell$ の導線が受ける力は $F = BI\\ell$(電流と磁場が垂直な場合)。',
      undergraduate: 'アンペールの法則 $\\oint \\vec B \\cdot d\\vec l = \\mu_0 I$ に軸対称性を組み合わせると、直線電流の磁場がすぐに求まる。ビオ・サバールの法則を無限に長い導線で積分しても、同じ結果になる。',
      advanced: '電流が時間変化する場合、アンペールの法則には変位電流 $\\varepsilon_0 \\partial \\vec E/\\partial t$ を加える必要がある。$\\nabla \\cdot \\vec B = 0$ は、磁力線に始点も終点もないことを表す。',
      practice: '大電流の配線では、往復の線を近づけるか、より合わせて磁場を減らす。短絡時には電流が大きくなり、母線どうしに大きな力が働くため、支持する金具の強度を計算する。',
    },
    example: [
      '問い: 30 Aの電流から15 cm離れた点の磁場と、そこに平行に置いた20 Aの導線が1 mあたりに受ける力を求める。',
      '1. 磁場は $2 \\times 10^{-7} \\times 30/0.15 = 40$ μT。',
      '2. 力は $BI = 40 \\times 10^{-6} \\times 20 = 800$ μN/m。',
      '3. 電流が同じ向きなら引き合い、逆向きなら退け合う。',
    ],
    formulas: ['wire-field'],
  },
  commonMistakes: [
    '直線電流の磁場を、距離の2乗に反比例すると考える。',
    '磁場の向きを、導線から離れる向きだと考える。',
    '同じ向きの電流は、同じ符号の電荷のように退け合うと考える。',
  ],
  advanced: '「平行な2本の電流」で、I2を-10 Aにして、測定点を遠くへ動かしながら記録しよう。距離を2倍にしたとき、磁場は何分の1になるだろうか。1本の場合と比べよう。',
  relatedUnits: ['W05', 'W11', 'W16'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '直線電流から4 cmの位置の磁場が30 μTだった。12 cmの位置では何Tか。', unit: 'T', expected: 1e-5, tolerance: 0.01,
      solution: '距離が3倍なので、$30/3 = 10$ μT。',
      pitfalls: [{ value: 30e-6 / 9, feedback: '距離の2乗で割っている。直線電流の磁場は、距離に反比例する。' }],
    },
    {
      id: 'r2', prompt: '間隔5 cmの平行な導線に、どちらも50 Aが流れている。1 mあたりの力は何N/mか。($\\mu_0/2\\pi = 2 \\times 10^{-7}$)', unit: 'N/m', expected: 0.01, tolerance: 0.01,
      solution: '$2 \\times 10^{-7} \\times 50 \\times 50/0.05 = 0.01$ N/m。',
      pitfalls: [{ value: 2e-4, feedback: '電流を1回だけ掛けている。力は2つの電流の積に比例する。' }],
    },
  ],
};
