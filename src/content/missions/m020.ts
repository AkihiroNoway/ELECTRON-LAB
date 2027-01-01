import { EPSILON_0, LIGHT_SPEED } from '../../engine/electromagnetism/constants';
import { fieldScene } from '../fieldPresets';

const air = fieldScene('wave', '真空中の電磁波');
const plastic = fieldScene('wave', '樹脂の中の電磁波', { frequency: 2.4e9, permittivity: 2.25 });
const strong = fieldScene('wave', '電磁波が運ぶエネルギー', { frequency: 1e9, amplitude: 60 });
const board = (frequency: number, permittivity: number, amplitude = 1) => fieldScene('wave', 'アンテナの基板', { frequency, permittivity, amplitude });

export const m020 = {
  id: 'M020',
  version: 1,
  title: '電磁波の波長を読み、小さなアンテナの条件を決めよ',
  world: 'W05',
  difficulty: 3,
  prerequisites: ['M016', 'M017'],
  objectives: [
    '電磁波の周波数、波長、速さの関係を使って計算できる。',
    '媒質の中では、周波数を保ったまま速さと波長が小さくなることを説明できる。',
    '信号が伝わる速さと、電子が動く速さを区別できる。',
  ],
  background:
    'スマートフォンのアンテナは、昔の携帯電話のように外へ伸びていない。アンテナの大きさは電波の波長で決まるが、同じ周波数の電波でも、材料によって波長は変わる。',
  fixedConditions: ['一様で損失のない媒質を進む平面波とする。', '比透磁率は1とする。'],
  variables: ['周波数', '電場の振幅', '媒質の比誘電率'],
  estimatedMinutes: 30,
  steps: [
    {
      type: 'observe',
      id: 's1',
      title: '周波数と波長の関係を調べる',
      lessonStep: 4,
      required: true,
      skills: ['em', 'measurement'],
      scene: air,
      body: '実線は電場、破線は磁場である。2つは同じ場所で同時に最大になる。実際の波は目で追えない速さで進むため、「再生」ではゆっくり動かして見せている。\n周波数を3種類以上に変えて記録し、波長と速さがどう変わるかを調べよう。',
      records: [{ label: '周波数を3種類以上記録', component: 'scene', param: 'frequency', distinct: 3 }],
      hints: [
        '500 MHz、1 GHz、2 GHzのように、2倍ずつ変える。',
        '速さは周波数によって変わるだろうか。',
        '$v = f\\lambda$。',
        '真空中の速さは $3.00 \\times 10^8$ m/sで一定なので、波長は周波数に反比例する。',
        '500 MHzで59.96 cm、1 GHzで29.98 cm、2 GHzで14.99 cm。',
      ],
    },
    {
      type: 'predict',
      id: 's2',
      title: '樹脂の中の速さと波長を予測する',
      lessonStep: 6,
      required: true,
      skills: ['em'],
      scene: plastic,
      body: '無線LANなどに使われる2.4 GHzの電波が、比誘電率2.25の樹脂の中を進む。真空中の速さは $3.00 \\times 10^8$ m/sとして計算しよう。',
      questions: [
        {
          id: 'q1', prompt: '樹脂の中での速さ', unit: 'm/s', expected: LIGHT_SPEED / 1.5, tolerance: 0.02,
          solution: '$3.00 \\times 10^8/\\sqrt{2.25} = 2.00 \\times 10^8$ m/s。',
          pitfalls: [{ value: LIGHT_SPEED / 2.25, feedback: '比誘電率でそのまま割っている。平方根で割る。' }],
          field: { scene: plastic, measure: 'speed' },
        },
        {
          id: 'q2', prompt: '樹脂の中での波長', unit: 'm', expected: LIGHT_SPEED / 1.5 / 2.4e9, tolerance: 0.02,
          solution: '$2.00 \\times 10^8/(2.4 \\times 10^9) = 8.33$ cm。',
          pitfalls: [{ value: LIGHT_SPEED / 2.4e9, feedback: '真空中の波長である。樹脂の中では、速さに比例して波長も短くなる。' }],
          field: { scene: plastic, measure: 'wavelength' },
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
      body: '比誘電率を1に戻したり、大きくしたりして、図の波長の変化を見よう。',
      predictStep: 's2',
      commentary: '媒質に入っても、1秒間に振動する回数は変わらない。速さが下がった分だけ、波長が短くなる。光が水やガラスで曲がるのも、同じ理由による。ただし、比誘電率は周波数によって変わるため、電波の値を光に使うことはできない。',
    },
    {
      type: 'choice',
      id: 's4',
      title: '信号の速さと電子の速さ',
      lessonStep: 12,
      required: true,
      skills: ['em'],
      body: '断面積1 mm²の銅線に1 Aを流すと、電子が平均して進む速さは約0.07 mm/sになる。',
      question: {
        prompt: '長さ10 mのケーブルの先にある電球は、スイッチを入れるとほぼすぐに光る。理由はどれか。',
        options: [
          { text: '電子が光に近い速さで、スイッチから電球まで移動するから', correct: false, feedback: '電子が10 m進むには、0.07 mm/sなら1日以上かかる。', misconception: 'signal-speed' },
          { text: '導線に沿って電磁場の変化が伝わり、各場所の電子がほぼ同時に動き始めるから', correct: true, feedback: '正しい。ケーブルでは、電磁場の変化は光速の半分から9割ほどの速さで伝わる。' },
          { text: '電球の中に、あらかじめ電気がたまっているから', correct: false, feedback: '電球には電気をためる働きがない。スイッチを切ればすぐに消える。' },
        ],
      },
      explanation: '導線の中は、もともと電子で満ちている。動き始める合図が電磁場として伝わるため、電子そのものが端から端まで移動する必要はない。',
    },
    {
      type: 'numeric',
      id: 's5',
      title: '電磁波が運ぶエネルギー',
      lessonStep: 10,
      required: true,
      skills: ['em'],
      scene: strong,
      body: '真空中を進む電磁波の、電場の振幅が60 V/mだった。',
      questions: [
        {
          id: 'q1', prompt: '磁場の振幅', unit: 'T', expected: 60 / LIGHT_SPEED, tolerance: 0.02,
          solution: '$B_0 = E_0/c = 60/3.00 \\times 10^8 = 0.2$ μT。',
          pitfalls: [{ value: 60 * LIGHT_SPEED, feedback: '掛けている。$E = cB$ なので、磁場は電場を光速で割った値になる。' }],
          field: { scene: strong, measure: 'magnetic' },
        },
        {
          id: 'q2', prompt: '1 m²を通る平均の電力', unit: 'W/m²', expected: (EPSILON_0 * LIGHT_SPEED * 3600) / 2, tolerance: 0.02,
          solution: '$\\frac{1}{2} \\times 8.85 \\times 10^{-12} \\times 3.00 \\times 10^8 \\times 60^2 = 4.78$ W/m²。',
          pitfalls: [{ value: EPSILON_0 * LIGHT_SPEED * 3600, feedback: '瞬間の最大値である。正弦波の2乗の平均は1/2になる。' }],
          field: { scene: strong, measure: 'intensity' },
        },
      ],
      hints: [
        '「測定値」の「磁場の振幅」は、電場の振幅に比例する。',
        'エネルギーの流れは、電場と磁場の積で決まる。',
        '$B_0 = E_0/c$、$S = \\frac{1}{2}\\varepsilon_0 c E_0^2$。',
        '$\\varepsilon_0 c = 2.65 \\times 10^{-3}$。',
        '0.2 μTと4.78 W/m²。',
      ],
    },
    {
      type: 'fieldDesign',
      id: 's6',
      title: '小さなアンテナの基板を選ぶ',
      lessonStep: 11,
      required: true,
      skills: ['em', 'design'],
      scene: board(1e9, 2),
      body: 'アンテナの長さを波長の1/4にする。基板に使える長さは2.5 cmなので、基板の中での波長を10 cmにしたい。周波数と、基板の比誘電率を決めよう。',
      requirements: ['基板の中での波長を10 cm(許容誤差1 %)にする。', '速さを $1.5 \\times 10^8$ m/s以下にして、低い周波数で使えるようにする。', '1 m²を通る平均の電力を10 mW/m²以下にする。'],
      conditions: [{
        label: '基板の中を進む平面波',
        checks: [
          { label: '波長', measure: 'wavelength', unit: 'm', target: 0.1, tolerance: 0.01 },
          { label: '進む速さ', measure: 'speed', unit: 'm/s', max: 1.5e8 },
          { label: '平均の電力', measure: 'intensity', unit: 'W/m²', max: 0.01 },
        ],
      }],
      modelDesign: '比誘電率4、周波数1.5 GHz。速さは $3.00 \\times 10^8/2 = 1.50 \\times 10^8$ m/s、波長は10.0 cm。振幅1 V/mのままなら、電力は2.65 mW/m²。',
      alternatives: '比誘電率9なら、1 GHzで同じ波長になる。比誘電率を上げるほど小さくできるが、実際の小型アンテナは使える周波数の幅が狭くなり、効率も下がる。また、実際の基板では電場の一部が空気中に出るため、実効的な比誘電率は材料の値より小さい。',
      solutions: [board(1.5e9, 4), board(1e9, 9)],
      hints: [
        '初期条件の波長は約21 cmで、長すぎる。',
        '速さの条件から比誘電率を決め、次に周波数を決める。',
        '$v = c/\\sqrt{\\varepsilon_r}$、$\\lambda = v/f$。',
        '$\\sqrt{\\varepsilon_r} \\ge 2$ なので、比誘電率は4以上。$f = v/0.1$。',
        '比誘電率4、周波数1.5 GHz。',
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
      prompts: ['電磁波が、物質のない真空中でも伝わるのはなぜか。電場と磁場の関係を使って説明せよ。'],
      keywords: ['変化する電場', '変化する磁場', '電磁誘導', '変位電流'],
      rubric: [
        '磁場の変化が、電場を生むことを述べた。',
        '電場の変化が、磁場を生むことを述べた。',
        '2つが互いを生み出しながら伝わるため、媒質が要らないことを説明した。',
      ],
      modelAnswer:
        '磁場が変化すると、電磁誘導により周りに電場が生じる。電場が変化すると、電流がなくても周りに磁場が生じる。この2つの働きが互いを生み出しながら隣の空間へ移っていくため、物質がなくてもエネルギーを運んで進む。',
    },
  ],
  explanation: {
    summary: '電場と磁場の変化は、互いを生み出しながら波として伝わる。真空中の速さは光速で、媒質の中では遅くなり、その分だけ波長が短くなる。',
    levels: {
      intuitive: '電場の変化が磁場を作り、磁場の変化が電場を作る。この受け渡しが、空間を次々と進んでいく。水面の波と違い、揺れる物質は必要ない。',
      highSchool: '$v = f\\lambda$。真空中では $c = 3.00 \\times 10^8$ m/s。電波、赤外線、可視光、X線は、どれも周波数の異なる電磁波である。',
      undergraduate: 'マクスウェル方程式から波動方程式 $\\nabla^2 \\vec E = \\varepsilon\\mu\\,\\partial^2 \\vec E/\\partial t^2$ が得られ、速さは $1/\\sqrt{\\varepsilon\\mu}$ になる。エネルギーの流れはポインティングベクトル $\\vec S = \\vec E \\times \\vec B/\\mu$ で表す。',
      advanced: '比誘電率は一般に周波数によって変わり、損失があると複素数になる。導体の中では、電磁波は表面から急速に弱まる(表皮効果)。平面波は、波源から波長に比べて十分離れた場所での近似である。',
      practice: '高速な信号を扱う基板では、配線が波長の1/10程度を超えると、回路図どおりの「同じ節点なら同じ電圧」という考え方が使えなくなり、伝送線路として設計する。',
    },
    example: [
      '問い: 周波数80 MHzのFM放送の電波の、空気中の波長と、1/4波長アンテナの長さを求める。',
      '1. 空気の比誘電率はほぼ1なので、速さは $3.00 \\times 10^8$ m/s。',
      '2. 波長は $3.00 \\times 10^8/(80 \\times 10^6) = 3.75$ m。',
      '3. 1/4波長は約94 cm。',
    ],
    formulas: ['em-wave'],
  },
  commonMistakes: [
    '媒質に入ると、周波数が下がると考える。',
    '速さを、比誘電率の平方根ではなく比誘電率そのもので割る。',
    '信号の伝わる速さを、電子が移動する速さだと考える。',
  ],
  advanced: '同軸ケーブルの絶縁体に使われるポリエチレンの比誘電率は約2.3である。「平面電磁波」で比誘電率を2.3にして、信号が100 m進むのにかかる時間を求めよう。真空中と比べて何 ns遅れるだろうか。',
  relatedUnits: ['W04', 'W05', 'W10', 'W16'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '真空中で周波数600 MHzの電波の波長は何mか。($c = 3.00 \\times 10^8$ m/s)', unit: 'm', expected: 0.5, tolerance: 0.01,
      solution: '$3.00 \\times 10^8/(600 \\times 10^6) = 0.5$ m。',
      pitfalls: [{ value: 2, feedback: '周波数を速さで割っている。$\\lambda = c/f$ である。' }],
    },
    {
      id: 'r2', prompt: '真空中で波長が30 cmの電波が、比誘電率9の媒質に入った。波長は何mになるか。', unit: 'm', expected: 0.1, tolerance: 0.01,
      solution: '速さが $1/\\sqrt{9} = 1/3$ になるので、波長も1/3の10 cm。',
      pitfalls: [{ value: 0.3 / 9, feedback: '比誘電率でそのまま割っている。平方根を使おう。' }, { value: 0.3, feedback: '周波数は変わらないが、速さが下がるため波長は短くなる。' }],
    },
  ],
};
