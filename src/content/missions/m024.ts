import { commonEmitter } from '../presets';

const VT = 0.0258649;
/** R1とR2を、1つの電源と抵抗にまとめた値。 */
const BASE = { voltage: (12 * 10) / 57, resistance: (47000 * 10000) / 57000 };
const IE = (BASE.voltage - 0.657) / (1000 + BASE.resistance / 101);
const IC = (IE * 100) / 101;
const db = (gain: number) => 20 * Math.log10(gain);

export const m024 = {
  id: 'M024',
  version: 1,
  title: '動作点を決め、指定された増幅率の回路を作れ',
  world: 'W07',
  difficulty: 4,
  prerequisites: ['M014', 'M023'],
  objectives: [
    'エミッタ接地増幅回路の直流の動作点を計算できる。',
    '小さな信号に対する増幅率を、動作点の電流から求められる。',
    'エミッタ抵抗で、増幅率とばらつきを調整できる。',
  ],
  background:
    'マイクやセンサーの信号は数mVしかないことが多い。トランジスタの電流は電圧の指数関数で変わるので、そのままでは波形がゆがむ。なぜ、ゆがみの少ない増幅ができるのだろうか。',
  fixedConditions: ['電源は12 V。', '信号は1 kHz。', 'コンデンサは、信号に対してほぼ短絡とみなせる大きさにする。', '負荷はつながない。'],
  variables: ['信号の振幅', 'エミッタ抵抗', '電流増幅率'],
  estimatedMinutes: 45,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '信号を大きくして、波形のひずみを見る',
      lessonStep: 4,
      required: true,
      skills: ['analog', 'measurement'],
      circuit: commonEmitter(0.002),
      body: '「波形」でOUTの電位を表示しよう。VSの振幅を2 mV、10 mV、30 mVのように3種類以上変えて記録する。山と谷の形は、いつまで同じだろうか。\n「動作点から始める」を選んでいるので、信号を加える前の直流の状態から計算が始まる。',
      records: [{ label: 'VSの振幅を3種類以上記録', component: 'VS', param: 'amplitude', distinct: 3 }],
      hints: [
        '山の高さと谷の深さを、平均の電位からの差で比べる。',
        'トランジスタの電流は、ベース・エミッタ間の電圧の指数関数で変わる。',
        '熱電圧の25.9 mVより十分に小さい信号なら、特性は直線とみなせる。',
        '10 mVでは、下側への振れが上側より明らかに大きい。',
        '30 mVでは、上側が電源の12 Vに近づいて平らになり、下側は飽和に達する。',
      ],
    },
    {
      type: 'predict',
      id: 's2',
      title: '動作点と増幅率を予測する',
      lessonStep: 6,
      required: true,
      skills: ['analog', 'semiconductor'],
      circuit: commonEmitter(0.002),
      body: 'R1とR2は、ベースから見ると $12 \\times 10/57 = 2.11$ Vの電源と8.25 kΩの抵抗にまとめられる。VBEを0.66 V、βを100とする。CEは、信号に対してREを短絡する。',
      questions: [
        {
          id: 'q1', prompt: '直流のコレクタ電流', unit: 'A', expected: IC, tolerance: 0.05, estimate: 0.002,
          solution: '$I_E = \\frac{2.11 - 0.66}{1000 + 8250/101} = 1.34$ mA。$I_C = I_E \\times 100/101 = 1.33$ mA。',
          pitfalls: [
            { value: 2.105e-3, feedback: 'VBEを引いていない。' },
          ],
          simulate: { circuit: { ...commonEmitter(0), transient: undefined }, quantity: { kind: 'elementCurrent', component: 'Q1' } },
        },
        {
          id: 'q2', prompt: '信号の増幅率の大きさ(dB)', unit: 'dB', expected: db((IC / VT) * 4700), tolerance: 0.02, estimate: 0.002,
          solution: '相互コンダクタンスは $g_m = I_C/V_T = 1.33/25.9 = 51$ mS。$g_mR_C = 0.051 \\times 4700 = 240$ 倍。$20\\log_{10}240 = 47.6$ dB。',
          pitfalls: [{ value: db(4.7), feedback: 'RC/REで計算している。CEがあると、REは信号に対して働かない。' }, { value: 240, feedback: '倍率のままである。20log₁₀でdBに直そう。' }],
          simulate: { circuit: commonEmitter(0.002), quantity: { kind: 'portGain', port: 'OUT' } },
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
      body: '「定常状態」を選ぶと、小信号の計算結果を見られる。「特性曲線」では、直流の動作点と負荷線を確かめよう。',
      predictStep: 's2',
      commentary:
        '出力は入力と逆の向きに動く。ベースの電圧が上がると電流が増え、RCの電圧降下が大きくなるためである。電流は指数関数で変わるが、動作点のごく近くでは直線とみなせる。その傾きが $g_m$ で、動作点の電流だけで決まる。',
    },
    {
      type: 'numeric',
      id: 's4',
      title: 'CEを外したときの増幅率',
      lessonStep: 10,
      required: true,
      skills: ['analog'],
      circuit: commonEmitter(0.02, { bypass: false }),
      body: 'CEを外すと、REが信号に対しても働く。エミッタの電位がベースに追従するため、信号の電流はほぼ $v_{in}/(R_E + 1/g_m)$ になる。',
      questions: [
        {
          id: 'q1', prompt: '増幅率の大きさ(dB)', unit: 'dB', expected: db(4700 / (1000 + VT / IC) / (1 + 1 / 100)), tolerance: 0.02, estimate: 0.002,
          solution: '$1/g_m = 19.5$ Ω。$4700/1019.5 = 4.61$。コレクタ電流はエミッタ電流の100/101倍なので4.56倍、13.2 dB。',
          pitfalls: [{ value: db((IC / VT) * 4700), feedback: 'CEがあるときの値である。REによって、増幅率は大きく下がる。' }],
          simulate: { circuit: commonEmitter(0.02, { bypass: false }), quantity: { kind: 'portGain', port: 'OUT' } },
        },
      ],
      hints: [
        'エミッタの電位は、ベースの電位とほぼ同じだけ動く。',
        '信号の電流は、入力の電圧とエミッタ側の抵抗で決まる。',
        '増幅率の大きさは、およそ $R_C/(R_E + 1/g_m)$。',
        '$1/g_m = V_T/I_C = 19.5$ Ω。',
        '約4.56倍で、13.2 dB。',
      ],
    },
    {
      type: 'design',
      id: 's5',
      title: '増幅率を20倍に合わせる',
      lessonStep: 11,
      required: true,
      skills: ['design', 'analog'],
      circuit: commonEmitter(0.005, { degeneration: 100 }),
      body: 'エミッタ抵抗をRE1とREに分け、REだけをCEで短絡した。直流の動作点を保ったまま、増幅率を20倍(26 dB)±10 %にしよう。βが50でも300でも満たすこと。',
      requirements: ['β = 50と300の両方で、増幅率が25.1～26.8 dB', 'コレクタ電流が1.1～1.5 mA', '信号は1 kHz、振幅5 mV'],
      allowedKinds: ['resistor', 'capacitor', 'junction'],
      partDefaults: [{ kind: 'resistor', params: { resistance: 1000 }, locked: false }, { kind: 'capacitor', params: { capacitance: 1e-3 }, locked: false }],
      conditions: [50, 300].map((beta) => ({
        label: `β = ${beta}`, overrides: [{ component: 'Q1', param: 'beta', value: beta }, { component: 'VS', param: 'amplitude', value: 0.005 }, { component: 'VS', param: 'frequency', value: 1000 }],
        checks: [
          { type: 'quantity', label: '増幅率', quantity: { kind: 'portGain', port: 'OUT' }, unit: 'dB', min: 25.1, max: 26.8 },
          // 信号が小さいので、RCの電圧の実効値は直流の電圧とほぼ等しい。
          { type: 'quantity', label: 'コレクタ電流', quantity: { kind: 'elementCurrent', component: 'RC' }, unit: 'A', min: 1.1e-3, max: 1.5e-3 },
        ],
      })),
      metrics: [{ label: '現在の増幅率', quantity: { kind: 'portGain', port: 'OUT' }, unit: 'dB' }],
      modelDesign: 'RE1 = 220 Ω、RE = 780 Ω。増幅率は、β = 50で約25.6 dB、300で約25.9 dB。コレクタ電流は1.22～1.40 mA。',
      alternatives: 'RE1 = 200 Ωでも合格する。増幅率は、βではなくRC、RE1、動作点の電流で決まるため、品物によるばらつきが小さい。その代わり、最大の増幅率(約240倍)は得られない。',
      solutions: [commonEmitter(0.005, { degeneration: 220 }), commonEmitter(0.005, { degeneration: 200 })],
      hints: [
        '増幅率は、CEで短絡されない抵抗だけで決まる。',
        'およそ $R_C/(R_{E1} + 1/g_m)$。',
        '20倍にするには、分母を $4700/20 = 235$ Ωにする。',
        '$1/g_m$ の約20 Ωを引くと、RE1は約215 Ω。直流の条件のため、合計を1 kΩに保つ。',
        'RE1 = 220 Ω、RE = 780 Ω。',
      ],
    },
    {
      type: 'choice',
      id: 's6',
      title: '増幅のエネルギーはどこから来るか',
      lessonStep: 12,
      required: true,
      skills: ['analog'],
      body: '',
      question: {
        prompt: '出力の信号の電力は、入力の信号の電力より大きい。増えた分はどこから来たか。',
        options: [
          { text: 'トランジスタがエネルギーを作り出した', correct: false, feedback: 'エネルギー保存則に反する。トランジスタは平均すると電力を消費している。', misconception: 'amplifier-creates-energy' },
          { text: '12 Vの直流電源から供給された', correct: true, feedback: '正しい。トランジスタは、電源から負荷への流れを、小さな信号で調節している。' },
          { text: 'コンデンサに蓄えられていた', correct: false, feedback: 'コンデンサは1周期で平均するとエネルギーを供給しない。' },
        ],
      },
      explanation: '電源を切れば、どんな入力を加えても出力は増幅されない。増幅率は、エネルギーの増加ではなく、信号の大きさの比である。',
    },
    {
      type: 'explain',
      id: 's7',
      title: '自分の言葉で説明する',
      lessonStep: 14,
      required: false,
      skills: ['analog'],
      body: '',
      prompts: ['信号を加える前に、直流の電流を流しておくのはなぜか。', 'エミッタ抵抗を入れると、増幅率のばらつきとひずみが小さくなるのはなぜか。'],
      keywords: ['動作点', '直線', '傾き', 'ひずみ', 'エミッタ抵抗', '負帰還'],
      rubric: [
        '直流の電流がないと、信号の半分でトランジスタが遮断することを述べた。',
        '動作点の近くの小さな変化なら、直線とみなせることを述べた。',
        'エミッタ抵抗が、電流の変化を打ち消す向きに働くことを述べた。',
      ],
      modelAnswer:
        'トランジスタは、ベース・エミッタ間に約0.6 Vがかからないと電流を流さない。直流で動作点を決めておくと、信号はその周りの小さな変化になり、指数関数の特性を直線とみなせる。エミッタ抵抗があると、電流が増えたときにエミッタの電位が上がり、ベース・エミッタ間の電圧の増加を抑える。この負帰還により、増幅率は主に抵抗の比で決まり、βや動作点の変化の影響が小さくなる。',
    },
  ],
  explanation: {
    summary: '直流で動作点を決め、その近くの小さな変化を増幅する。増幅率は動作点での特性の傾きで決まり、エミッタ抵抗による負帰還で安定させられる。',
    levels: {
      intuitive: '曲がった道も、足元のごく狭い範囲ではまっすぐに見える。動作点はどこに立つか、傾きはその場所の坂の急さに当たる。\n信号が大きくなると、道の曲がりが無視できなくなり、波形がゆがむ。',
      highSchool: 'ベースの電圧が少し上がると、コレクタ電流が増え、RCの電圧降下が増えて、出力の電位が下がる。このため、出力は入力と逆の向きに動く。',
      undergraduate: '小信号等価回路では、$g_m = I_C/V_T$、$r_\\pi = \\beta/g_m$。増幅率は $-g_mR_C$、エミッタ抵抗があると $-\\frac{g_mR_C}{1 + g_mR_E(1+1/\\beta)}$ になる。$g_mR_C = V_{RC}/V_T$ なので、最大の増幅率はRCの直流電圧で決まる。',
      advanced: '指数関数を展開すると、2次のひずみの割合は $\\hat v_{be}/(4V_T)$ になる。10 mVで約10 %である。アーリー効果の出力抵抗、接合容量とミラー効果は、増幅率と帯域を制限するが、接合容量はこの教材のモデルに含まれない。',
      practice: '動作点は、温度、β、抵抗の公差のすべてが悪い方向に重なっても、遮断や飽和に近づかないように決める。実際の出力には負荷がつながり、増幅率はRCと負荷の並列で決まる。',
    },
    example: [
      '問い: IC = 2 mA、RC = 3 kΩ、エミッタ抵抗は完全に短絡されている。増幅率を求める。',
      '1. $g_m = 2/25.9 = 77.3$ mS。',
      '2. 増幅率は $-0.0773 \\times 3000 = -232$ 倍。',
      '3. 短絡しないエミッタ抵抗100 Ωを入れると、$-3000/(100 + 12.9) \\approx -27$ 倍になる。',
    ],
    formulas: ['bjt-gain', 'diode-law', 'impedance'],
  },
  commonMistakes: [
    '信号の増幅率と、直流の電圧の比を混同する。',
    'CEがあるのに、RC/REで増幅率を計算する。',
    '小信号の計算結果を、大きな振幅にもそのまま当てはめる。',
  ],
  advanced: '自由実験室の「エミッタ接地増幅回路」でVSの周波数を掃引し、低い周波数で増幅率が下がることを確かめよう。CEを100 μFにすると、下がり始める周波数はどう変わるだろうか。',
  relatedUnits: ['W04', 'W06', 'W07', 'W10'],
  reviewQuestions: [
    {
      id: 'r1', prompt: 'コレクタ電流1 mAのときの相互コンダクタンスはいくらか(27 ℃)。', unit: 'S', expected: 1e-3 / VT, tolerance: 0.03,
      solution: '$1\\,\\mathrm{mA}/25.9\\,\\mathrm{mV} = 38.7$ mS。',
      pitfalls: [{ value: 25.9, feedback: '割り算が逆で、単位はΩになる。' }],
    },
    {
      id: 'r2', prompt: 'RC = 2 kΩ、短絡されないエミッタ抵抗が200 Ω、$1/g_m$ は無視できるとする。増幅率の大きさは約何倍か。', unit: '', expected: 10, tolerance: 0.03,
      solution: '$2000/200 = 10$ 倍。',
      pitfalls: [{ value: 0.1, feedback: '割り算が逆である。' }],
    },
  ],
};
