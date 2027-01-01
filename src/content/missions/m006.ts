import { createDocument } from '../../engine/circuit/build';
import { part, twoSourceCircuit } from '../presets';

const params = (resistance: number) => ({ params: { resistance }, fixed: true });

/** 12 Vに3本の抵抗を並列につなぐ。最初はS1が開いており、電流は流れない。 */
const branches = createDocument(
  'kcl',
  '3本の枝に分かれる電流',
  [
    part('vsource', 'V1', 120, 280, 90, { params: { voltage: 12 }, fixed: true, lockedParams: ['voltage', 'internalResistance'] }),
    part('switch', 'S1', 180, 140, 0, { params: { closed: false }, fixed: true }),
    part('ammeter', 'A0', 280, 140, 0, { fixed: true }),
    part('ammeter', 'A1', 400, 220, 90, { fixed: true }),
    part('ammeter', 'A2', 540, 220, 90, { fixed: true }),
    part('ammeter', 'A3', 680, 220, 90, { fixed: true }),
    part('resistor', 'R1', 400, 340, 90, params(1000)),
    part('resistor', 'R2', 540, 340, 90, params(2000)),
    part('resistor', 'R3', 680, 340, 90, params(3000)),
    part('ground', 'GND1', 120, 480, 0, { fixed: true }),
  ],
  [
    ['V1.p', 'S1.a'], ['S1.b', 'A0.p'], ['A0.n', 'A1.p'], ['A1.p', 'A2.p'], ['A2.p', 'A3.p'],
    ['A1.n', 'R1.a'], ['A2.n', 'R2.a'], ['A3.n', 'R3.a'],
    ['R1.b', 'R2.b'], ['R2.b', 'R3.b'], ['V1.n', 'R1.b'], ['V1.n', 'GND1.g'],
  ],
);
const closed = [{ component: 'S1', param: 'closed', value: true }];

const twoSources = twoSourceCircuit(12, 9, false);
const bothClosed = [...closed, { component: 'S2', param: 'closed', value: true }];

export const m006 = {
  id: 'M006',
  version: 1,
  title: 'キルヒホッフの法則を検証せよ',
  world: 'W02',
  difficulty: 3,
  prerequisites: ['M002'],
  objectives: [
    '並列回路の各枝の電流を予測し、測定値で電流則(KCL)を確かめられる。',
    '閉路を一周した電位差の和が0になること(KVL)を、測定値で確かめられる。',
    '直列と並列の合成だけでは解けない回路を、KCLとKVLの連立で解ける。',
  ],
  background:
    '家庭の分電盤では、1本の幹線から何本もの回路に電流が分かれる。幹線に必要な電流は、どう見積もればよいだろうか。電流の分かれ方と電圧の配分には、部品の種類によらない2つの法則がある。測定値で確かめ、電源が2つある回路まで解けるようにする。',
  fixedConditions: ['電源は理想電圧源とする。', '電流計は理想測定器とする。', '抵抗値は温度によらず一定とする。'],
  variables: ['抵抗R1～R3', '電源V1とV2', 'スイッチの開閉'],
  estimatedMinutes: 35,
  steps: [
    {
      type: 'predict',
      id: 's1',
      title: '3本の枝の電流を予測する',
      lessonStep: 5,
      required: false,
      skills: ['dc'],
      circuit: branches,
      body: '12 Vの電源に、R1 = 1 kΩ、R2 = 2 kΩ、R3 = 3 kΩを並列につなぐ。スイッチS1を閉じる前に、各部の電流を予測しよう。',
      questions: [
        {
          id: 'q1', prompt: 'R1の枝の電流', unit: 'A', expected: 0.012, tolerance: 0.02,
          solution: '並列なので、どの抵抗にも12 Vがかかる。$12/1000 = 12$ mA。',
          pitfalls: [{ value: 0.004, feedback: '12 Vを3本で分けた値である。並列では、電圧は分かれずにすべての枝に同じだけかかる。' }],
          simulate: { circuit: branches, overrides: closed, quantity: { kind: 'elementCurrent', component: 'R1' } },
        },
        {
          id: 'q2', prompt: 'R3の枝の電流', unit: 'A', expected: 0.004, tolerance: 0.02,
          solution: '$12/3000 = 4$ mA。',
          pitfalls: [{ value: 0.012, feedback: '同じなのは電圧である。電流は抵抗値に反比例して分かれる。' }],
          simulate: { circuit: branches, overrides: closed, quantity: { kind: 'elementCurrent', component: 'R3' } },
        },
        {
          id: 'q3', prompt: '電源から流れ出る電流', unit: 'A', expected: 0.022, tolerance: 0.02,
          solution: '$12 + 6 + 4 = 22$ mA。',
          pitfalls: [{ value: 0.002, feedback: '3本を直列につないだときの値である。並列では、枝の電流を足し合わせる。' }],
          simulate: { circuit: branches, overrides: closed, quantity: { kind: 'sourceCurrent', component: 'V1' } },
        },
      ],
    },
    {
      type: 'observe',
      id: 's2',
      title: 'スイッチを閉じて測る',
      lessonStep: 6,
      required: true,
      skills: ['measurement'],
      body: 'S1をクリックし、右の設定欄で「閉」にする。4つの電流計の値を見てから、記録しよう。A0は合計、A1～A3は各枝の電流を示す。',
      records: [
        { label: 'S1を閉じた状態で記録', component: 'V1', param: 'voltage', distinct: 1, where: [
          { component: 'R1', param: 'resistance', value: 1000 }, { component: 'R2', param: 'resistance', value: 2000 }, { component: 'R3', param: 'resistance', value: 3000 },
        ], minMeters: 4 },
      ],
    },
    {
      type: 'compare',
      id: 's3',
      title: '予測と結果を比べる',
      lessonStep: 7,
      required: false,
      skills: [],
      body: '',
      predictStep: 's1',
      commentary:
        '枝の電流は12 mA、6 mA、4 mAで、合計は電源の22 mAと一致する。節点に電荷はたまらないので、流れ込む電流と流れ出る電流は等しい。これが電流則である。',
    },
    {
      type: 'numeric',
      id: 's4',
      title: '節点の収支を計算する',
      lessonStep: 10,
      required: true,
      skills: ['dc', 'math'],
      body: '電流は、上側の配線をA1、A2、A3の順に枝分かれしながら進む。測定値を使って答えよう。',
      questions: [
        {
          id: 'q1', prompt: 'R1の枝へ分かれた後、A2とA3へ向かう配線を流れる電流', unit: 'A', expected: 0.01, tolerance: 0.01,
          solution: '分岐点に流れ込む22 mAのうち、12 mAがR1へ分かれる。残りは $22 - 12 = 10$ mA。R2とR3の合計 $6 + 4 = 10$ mAとも一致する。',
          pitfalls: [{ value: 0.022, feedback: '分岐点の手前の電流である。R1へ分かれた分を引こう。' }],
        },
        {
          id: 'q2', prompt: '3本の合成抵抗', unit: 'Ω', expected: 6000 / 11, tolerance: 0.01,
          solution: '$12/0.022 = 545.5$ Ω。$\\frac{1}{1000}+\\frac{1}{2000}+\\frac{1}{3000} = \\frac{11}{6000}$ の逆数とも一致する。',
          pitfalls: [
            { value: 6000, feedback: '直列の合成抵抗である。', misconception: 'parallel-increases' },
            { value: 2000, feedback: '3本の平均値である。並列の合成抵抗は、最も小さい抵抗よりも小さくなる。' },
          ],
        },
        {
          id: 'q3', prompt: '3本の抵抗の消費電力の合計', unit: 'W', expected: 0.264, tolerance: 0.01,
          solution: '$12 \\times 0.022 = 0.264$ W = 264 mW。各抵抗の144 mW、72 mW、48 mWの合計とも一致する。',
          pitfalls: [{ value: 0.144, feedback: 'R1だけの消費電力である。3本分を合計しよう。' }],
          simulate: { circuit: branches, overrides: closed, quantity: { kind: 'sourcePower', component: 'V1' } },
        },
      ],
      hints: [
        'A0～A3の表示と、分岐点の位置を見比べる。',
        '使うのは電流(流れ込む量と流れ出る量)、電圧12 V、合計の電流である。',
        '節点では $\\sum I_{\\text{流入}} = \\sum I_{\\text{流出}}$。合成抵抗は $V/I$、電力は $VI$。',
        '1問目は $22 - 12$。2問目は $12/0.022$。3問目は $12 \\times 0.022$。',
        '順に10 mA、約545.5 Ω、264 mW。',
      ],
    },
    {
      type: 'observe',
      id: 's5',
      title: '1本だけ変えて、もう一度確かめる',
      lessonStep: 10,
      required: true,
      skills: ['measurement', 'dc'],
      body: 'R2だけを変えて、3種類以上の値で記録しよう。どの電流が変わり、どの電流が変わらないかに注目する。',
      records: [
        { label: 'R2を変えて、3種類以上を記録', component: 'R2', param: 'resistance', distinct: 3, where: [
          { component: 'R1', param: 'resistance', value: 1000 }, { component: 'R3', param: 'resistance', value: 3000 },
        ], minMeters: 4 },
      ],
      hints: [
        'A1とA3の値が変わるかを見る。',
        '各枝にかかる電圧は何Vかを考える。',
        '理想電圧源は、電流によらず電圧を12 Vに保つ。',
        '例えばR2を1 kΩ、4 kΩ、6 kΩにする。',
        'R2が1 kΩなら12 mA、4 kΩなら3 mA、6 kΩなら2 mAになる。A1とA3は変わらず、A0は常に3本の合計になる。',
      ],
    },
    {
      type: 'choice',
      id: 's6',
      title: '他の枝への影響',
      lessonStep: 12,
      required: true,
      skills: ['dc', 'basics'],
      body: '',
      question: {
        prompt: 'R2を2 kΩから1 kΩに減らした。R1の枝の電流はどうなるか。',
        options: [
          { text: '減る。R2に多く流れる分、R1の分が奪われる。', correct: false, misconception: 'battery-constant-current', feedback: '電源の電流が一定なら正しいが、電圧源が一定に保つのは電圧である。' },
          { text: '変わらない。R1にかかる電圧が12 Vのままだからである。', correct: true, feedback: '正しい。増えた分は電源が追加で供給する。' },
          { text: '増える。全体の電流が増えるからである。', correct: false, feedback: '全体の電流は増えるが、増えた分はすべてR2に流れる。' },
        ],
      },
      explanation:
        '並列の枝は、電圧源の下では互いに独立である。ただし、電源に内部抵抗があると、電流が増えて端子電圧が下がるため、R1の電流も少し減る。',
    },
    {
      type: 'predict',
      id: 's7',
      title: '電源が2つある回路を予測する',
      lessonStep: 11,
      required: false,
      skills: ['dc', 'math'],
      circuit: twoSources,
      body: 'V1 = 12 VとV2 = 9 Vが、それぞれ1 kΩを通してR3 = 1 kΩに電流を送る。直列や並列に分解できないため、KCLとKVLを組み合わせて解く。\n上側中央の節点の電位を $v$ とおくと、R1の電流は $(12 - v)/1000$、R2の電流は $(9 - v)/1000$、R3の電流は $v/1000$ となる。',
      questions: [
        {
          id: 'q1', prompt: '中央の節点の電位', unit: 'V', expected: 7, tolerance: 0.02,
          solution: '$(12 - v) + (9 - v) = v$ より $3v = 21$、$v = 7$ V。',
          pitfalls: [{ value: 10.5, feedback: '2つの電源の平均である。R3へ流れ出る電流も式に入れよう。' }],
          simulate: { circuit: twoSources, overrides: bothClosed, quantity: { kind: 'elementVoltage', component: 'R3' } },
        },
        {
          id: 'q2', prompt: 'R1の電流(A1)', unit: 'A', expected: 0.005, tolerance: 0.02,
          solution: '$(12 - 7)/1000 = 5$ mA。',
          pitfalls: [{ value: 0.012, feedback: 'R1にかかるのは12 V全部ではなく、12 Vと節点の電位の差である。' }],
          simulate: { circuit: twoSources, overrides: bothClosed, quantity: { kind: 'elementCurrent', component: 'R1' } },
        },
        {
          id: 'q3', prompt: 'R2の電流(A2)', unit: 'A', expected: 0.002, tolerance: 0.02,
          solution: '$(9 - 7)/1000 = 2$ mA。R3には合計の7 mAが流れる。',
          pitfalls: [{ value: 0.009, feedback: 'R2にかかるのは9 V全部ではなく、9 Vと節点の電位の差である。' }],
          simulate: { circuit: twoSources, overrides: bothClosed, quantity: { kind: 'elementCurrent', component: 'R2' } },
        },
      ],
    },
    {
      type: 'observe',
      id: 's8',
      title: '2つの電源をつないで測る',
      lessonStep: 6,
      required: true,
      skills: ['measurement'],
      body: 'S1とS2の両方を閉じて記録する。続けて、V2を3 Vに下げた場合も記録しよう。A2の符号に注目する。',
      records: [
        { label: 'S1とS2を閉じ、V2 = 9 Vで記録', component: 'V2', param: 'voltage', distinct: 1, where: [{ component: 'V1', param: 'voltage', value: 12 }, { component: 'V2', param: 'voltage', value: 9 }], minMeters: 3 },
        { label: 'S1とS2を閉じ、V2 = 3 Vで記録', component: 'V2', param: 'voltage', distinct: 1, where: [{ component: 'V1', param: 'voltage', value: 12 }, { component: 'V2', param: 'voltage', value: 3 }], minMeters: 3 },
      ],
      hints: [
        'A1、A2、A3の符号と大きさを見る。電流計は、+側から入る向きを正とする。',
        '中央の節点に流れ込む電流と、流れ出る電流を分けて考える。',
        'KCLより、A1 + A2 = A3。',
        'S1とS2の両方を「閉」にし、V2の起電力を9 Vと3 Vにして、それぞれ記録する。',
        'V2 = 9 Vでは5 mA、2 mA、7 mA。V2 = 3 Vでは7 mA、-2 mA、5 mAになる。',
      ],
    },
    {
      type: 'compare',
      id: 's9',
      title: '予測と結果を比べる',
      lessonStep: 7,
      required: false,
      skills: [],
      body: '',
      predictStep: 's7',
      commentary:
        'KCL: $5 + 2 = 7$ mA。KVL: 左の閉路を一周すると $12 - 5 - 7 = 0$ V、右の閉路は $9 - 2 - 7 = 0$ V、外側の閉路は $12 - 5 + 2 - 9 = 0$ Vとなる。どの閉路を選んでも、電位差の和は0になる。',
    },
    {
      type: 'numeric',
      id: 's10',
      title: '電流が逆向きになる場合',
      lessonStep: 13,
      required: true,
      skills: ['dc', 'math'],
      body: 'V2を3 Vに下げた場合を、計算で説明しよう。V1 = 12 V、抵抗はすべて1 kΩとする。',
      questions: [
        {
          id: 'q1', prompt: '中央の節点の電位', unit: 'V', expected: 5, tolerance: 0.01,
          solution: '$(12 - v) + (3 - v) = v$ より $v = 5$ V。',
          pitfalls: [{ value: 7.5, feedback: '2つの電源の平均である。R3へ流れ出る電流も式に入れよう。' }],
          simulate: { circuit: twoSourceCircuit(12, 3, true), quantity: { kind: 'elementVoltage', component: 'R3' } },
        },
        {
          id: 'q2', prompt: 'R2の電流(V2から節点へ向かう向きを正とする)', unit: 'A', expected: -0.002, tolerance: 0.01,
          solution: '$(3 - 5)/1000 = -2$ mA。負の値は、実際には節点からV2へ向かって流れることを表す。V2は6 mWのエネルギーを受け取っている。',
          pitfalls: [{ value: 0.008, feedback: '電位は足すのではなく、差をとる。$(V_2 - v)/R_2$ に代入しよう。' }],
          simulate: { circuit: twoSourceCircuit(12, 3, true), quantity: { kind: 'elementCurrent', component: 'R2' } },
        },
      ],
      hints: [
        '中央の節点の電位と、V2の起電力の大小を比べる。',
        '求めるのは、節点の電位と、向きを決めた電流である。',
        '節点でのKCL: $\\frac{V_1 - v}{R_1} + \\frac{V_2 - v}{R_2} = \\frac{v}{R_3}$。',
        '抵抗がすべて等しいので $(12 - v) + (3 - v) = v$。',
        '$v = 5$ V、R2の電流は $(3-5)/1000 = -2$ mA。',
      ],
    },
    {
      type: 'explain',
      id: 's11',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['math'],
      body: '',
      prompts: ['節点で電流の和が等しくなるのは、何が保存するからか。', '閉路を一周した電位差の和が0になるのはなぜか。', '計算した電流が負になったとき、それは何を意味するか。'],
      keywords: ['電荷', '保存', '電位', '一周', '節点', '向き'],
      rubric: [
        '電荷が保存し、節点にたまらないことを述べた。',
        '電位は場所だけで決まるので、元の場所に戻れば差が0になることを述べた。',
        '負の電流は、最初に決めた向きと逆に流れることだと述べた。',
      ],
      modelAnswer:
        '電流は電荷の流れであり、電荷は保存する。定常状態では節点に電荷がたまらないので、流れ込む電流と流れ出る電流は等しい。電位は場所ごとに1つの値を持つので、どの経路を通っても、元の点に戻れば電位差の和は0になる。計算で電流が負になるのは誤りではなく、最初に仮定した向きと逆に流れることを表す。',
    },
  ],
  explanation: {
    summary: 'KCLは電荷の保存、KVLは電位が場所だけで決まることを表す。部品の種類によらず成り立ち、オームの法則と組み合わせると回路全体の方程式が立つ。',
    levels: {
      intuitive:
        '電流は、分岐点で分かれても合計は変わらない。電位は土地の標高に当たり、どの道を通っても、出発点に戻れば標高差の合計は0になる。\n水の流れの比喩は、量が保存することの対応に限って使う。導線の中の電荷は、管の中の水と違って常に満ちている。',
      highSchool: '節点では「入る電流の和 = 出る電流の和」、閉路では「起電力の和 = 電圧降下の和」とする。未知の電流の向きは仮に決めてよく、答えが負なら逆向きである。',
      undergraduate:
        '節点の数を $n$、枝の数を $b$ とすると、独立なKCLの式は $n-1$ 本、独立なKVLの式は $b-n+1$ 本で、合計 $b$ 本になる。節点の電位を未知数にすると、KVLは自動的に満たされ、KCLの $n-1$ 本だけを解けばよい(節点電位法)。',
      advanced:
        'KCLは、電荷保存の式 $\\nabla\\cdot\\boldsymbol{J} + \\partial\\rho/\\partial t = 0$ で電荷の蓄積を無視したもの、KVLは $\\oint \\boldsymbol{E}\\cdot d\\boldsymbol{l} = -d\\Phi/dt$ で閉路を貫く磁束の変化を無視したものである。どちらも、回路の寸法が信号の波長より十分に小さい場合の近似である。このアプリの解析も、節点のKCLを行列にした修正節点解析を使う。',
      practice:
        '幹線やヒューズの電流容量は、KCLによる合計電流から決める。基板の動作確認では、電源端子の電流と各ブロックの電流の合計を比べ、異常な分岐を見つける。電流が大きい配線では導線の抵抗も無視できず、接地側の電位が場所によって変わる。',
    },
    example: [
      '問い: 12 Vの電源に1 kΩ、2 kΩ、3 kΩを並列につなぐ。各枝の電流、合計の電流、合成抵抗、合計の消費電力を求める。',
      '1. 並列なので、すべての枝に12 Vがかかる。',
      '2. 枝の電流は $12/1000 = 12$ mA、$12/2000 = 6$ mA、$12/3000 = 4$ mA。',
      '3. KCLより、電源の電流は $12 + 6 + 4 = 22$ mA。',
      '4. 合成抵抗は $12/0.022 \\approx 545.455$ Ω。最も小さい1 kΩより小さい。',
      '5. 消費電力は $144 + 72 + 48 = 264$ mW。電源の供給 $12 \\times 22 = 264$ mWと一致する。',
    ],
    formulas: ['kcl', 'kvl', 'current-divider', 'parallel'],
  },
  commonMistakes: [
    '並列の枝で、電圧が分かれると考える。',
    '電位差の向き(どちらからどちらを引くか)を、枝ごとに変えてしまう。',
    '答えが負になったとき、計算の誤りと考えて符号を消してしまう。',
  ],
  advanced: 'S1だけを閉じた場合とS2だけを閉じた場合を測っても、足し合わせた値は両方を閉じた場合と一致しない。開いたスイッチは、電源の電圧を0にすることと同じではないからである。V1またはV2の起電力を0 Vにして測り、重ね合わせの原理を確かめよう。',
  relatedUnits: ['W01', 'W02', 'W05'],
  reviewQuestions: [
    {
      id: 'r1', prompt: 'ある節点に3 mAと5 mAが流れ込み、1本の枝から6 mAが流れ出ている。残る1本の枝から流れ出る電流はいくらか。', unit: 'A', expected: 0.002, tolerance: 0.01,
      solution: '$3 + 5 = 6 + I$ より $I = 2$ mA。',
      pitfalls: [{ value: 0.014, feedback: '流れ込む向きと流れ出る向きを区別しよう。' }],
    },
    {
      id: 'r2', prompt: '9 Vの電源に抵抗3本を直列につないだ。2本の電圧降下が2 Vと4 Vのとき、残る1本の電圧降下はいくらか。', unit: 'V', expected: 3, tolerance: 0.01,
      solution: 'KVLより $9 - 2 - 4 = 3$ V。',
      pitfalls: [{ value: 6, feedback: '2本分の電圧降下の合計である。電源電圧から引こう。' }],
    },
  ],
};
