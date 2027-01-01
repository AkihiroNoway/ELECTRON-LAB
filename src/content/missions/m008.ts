import { createDocument } from '../../engine/circuit/build';
import type { CircuitComponent, Fault } from '../../engine/circuit/types';
import { part } from '../presets';

/**
 * R1の先が、R2と(R3 + R4)に分かれる回路。正常なら合成抵抗2 kΩ、電源電流6 mA。
 * TP1とTP2は、測定の目印になる測定点である。
 */
const board = (
  faults: Record<string, Fault>,
  extra: CircuitComponent[] = [],
  supply: Array<[string, string]> = [['V1.p', 'A0.p']],
  wires: Array<[string, string]> = [],
) => {
  const resistor = (id: string, x: number, y: number, rotation: 0 | 90, resistance: number) =>
    part('resistor', id, x, y, rotation, {
      params: { resistance }, fixed: true, lockedParams: ['resistance'], ...(faults[id] ? { fault: faults[id] } : {}),
    });
  return createDocument(
    'board',
    '点検する回路',
    [
      part('vsource', 'V1', 120, 300, 90, { params: { voltage: 12 }, fixed: true, lockedParams: ['voltage', 'internalResistance'] }),
      part('ammeter', 'A0', 300, 120, 0, { fixed: true, lockedParams: ['ideal', 'internalResistance'] }),
      resistor('R1', 420, 120, 0, 1000),
      part('port', 'TP1', 520, 120, 0, { params: { name: 'TP1' }, fixed: true }),
      resistor('R2', 520, 300, 90, 2000),
      resistor('R3', 660, 220, 90, 1000),
      part('port', 'TP2', 660, 300, 0, { params: { name: 'TP2' }, fixed: true }),
      resistor('R4', 660, 380, 90, 1000),
      part('ground', 'GND1', 120, 480, 0, { fixed: true }),
      ...extra,
    ],
    [
      ...supply, ['A0.n', 'R1.a'], ['R1.b', 'TP1.t'], ['TP1.t', 'R2.a'], ['TP1.t', 'R3.a'],
      ['R3.b', 'TP2.t'], ['TP2.t', 'R4.a'], ['R2.b', 'R4.b'], ['V1.n', 'R2.b'], ['V1.n', 'GND1.g'], ...wires,
    ],
  );
};

const healthy = board(
  {},
  [
    part('switch', 'S1', 180, 120, 0, { params: { closed: false }, fixed: true }),
    part('voltmeter', 'VM1', 420, 220, 90, { fixed: true }),
    part('voltmeter', 'VM2', 780, 380, 90, { fixed: true }),
  ],
  [['V1.p', 'S1.a'], ['S1.b', 'A0.p']],
  [['VM1.p', 'TP1.t'], ['VM1.n', 'R2.b'], ['VM2.p', 'TP2.t'], ['VM2.n', 'R4.b']],
);
const closed = [{ component: 'S1', param: 'closed', value: true }];

const open = (component: string) => ({ id: `${component}-open`, label: `${component}の断線`, component, fault: { type: 'open' as const } });
const drift = (component: string, value: number, text: string) => ({
  id: `${component}-drift`, label: `${component}の抵抗値が${text}に増えている`, component,
  fault: { type: 'value' as const, param: 'resistance', value },
});
const NORMAL = { id: 'normal', label: '回路は正常', component: null, fault: null };

export const m008 = {
  id: 'M008',
  version: 1,
  title: '故障した回路を診断せよ',
  world: 'W02',
  difficulty: 4,
  prerequisites: ['M004', 'M006'],
  objectives: [
    '正常時の電位と電流を計算し、測定値と比べて異常を見つけられる。',
    '各測定の結果から故障の仮説を絞り込み、根拠を示して原因を特定できる。',
    '断線した部品の両端に現れる電圧を説明できる。',
  ],
  background:
    '装置の電流が、設計値より少ないという報告があった。回路は動いているように見えるが、どこかの部品が故障している。やみくもに部品を交換せず、測定値を根拠に、原因を1つに絞り込もう。',
  fixedConditions: ['電源は12 V(理想電圧源)で、正常である。', '故障は1か所だけとする。', '配線と測定器は正常とする。'],
  variables: ['電圧計と電流計をつなぐ場所'],
  estimatedMinutes: 35,
  steps: [
    {
      type: 'predict',
      id: 's1',
      title: '正常時の値を計算する',
      lessonStep: 5,
      required: false,
      skills: ['dc', 'diagnosis'],
      circuit: healthy,
      body: '診断の基準は、正常時の値である。R1 = 1 kΩの先が、R2 = 2 kΩと、R3 + R4 = 1 kΩ + 1 kΩに分かれている。スイッチを閉じる前に予測しよう。',
      questions: [
        {
          id: 'q1', prompt: '電源の電流(A0)', unit: 'A', expected: 0.006, tolerance: 0.02,
          solution: 'R2と(R3 + R4)の並列は $2 \\parallel 2 = 1$ kΩ。全体は2 kΩなので $12/2000 = 6$ mA。',
          pitfalls: [{ value: 0.0024, feedback: '4本すべてを直列とみなした値である。TP1で枝分かれすることに注意しよう。' }],
          simulate: { circuit: healthy, overrides: closed, quantity: { kind: 'sourceCurrent', component: 'V1' } },
        },
        {
          id: 'q2', prompt: '測定点TP1の電位', unit: 'V', expected: 6, tolerance: 0.02,
          solution: '$12 - 1000 \\times 0.006 = 6$ V。',
          pitfalls: [{ value: 8, feedback: 'R3とR4の枝を考えない場合の値である。並列の枝を合成しよう。' }],
          simulate: { circuit: healthy, overrides: closed, quantity: { kind: 'portVoltage', port: 'TP1' } },
        },
        {
          id: 'q3', prompt: '測定点TP2の電位', unit: 'V', expected: 3, tolerance: 0.02,
          solution: 'R3とR4は等しいので、TP1の6 Vを半分に分ける。$6/2 = 3$ V。',
          pitfalls: [{ value: 6, feedback: 'TP1の電位である。R3での電圧降下を引こう。' }],
          simulate: { circuit: healthy, overrides: closed, quantity: { kind: 'portVoltage', port: 'TP2' } },
        },
      ],
    },
    {
      type: 'observe',
      id: 's2',
      title: '正常な回路を測っておく',
      lessonStep: 6,
      required: true,
      skills: ['measurement'],
      body: 'S1を「閉」にして、A0、VM1(TP1)、VM2(TP2)の値を記録する。この値が、後の診断で比べる基準になる。',
      records: [{ label: 'S1を閉じた状態で記録', component: 'V1', param: 'voltage', distinct: 1, minMeters: 3 }],
    },
    {
      type: 'diagnose',
      id: 's3',
      title: '故障その1を診断する',
      lessonStep: 11,
      required: true,
      skills: ['diagnosis', 'dc'],
      tools: ['voltmeter', 'ammeter', 'junction'],
      circuit: board({ R3: { type: 'open' } }),
      symptom: '電源の電流が、設計値の6 mAより少ない。',
      body: '電圧計や電流計を追加し、測りながら原因を絞り込もう。1回の測定ごとに「この測定で仮説を絞る」を押すと、矛盾しない仮説の数が分かる。',
      candidates: [NORMAL, open('R1'), open('R2'), open('R3'), open('R4')],
      explanation:
        'A0は4 mAで、合成抵抗は3 kΩである。R2、R3、R4のどれが断線しても電流は4 mA、TP1は8 Vになるので、この2つの測定では区別できない。区別できるのはTP2である。R3の断線なら0 V、R4の断線なら8 V、R2の断線なら4 Vになる。\n断線したR3の両端には、TP1の8 Vがそのまま現れる。電流が0でも、電圧は0とは限らない。',
      hints: [
        'A0の値から、どこまで絞れるかを考える。電流は0になっているだろうか。',
        '仮説ごとに、測定点TP1とTP2の電位がどう違うかを比べる。',
        '電流が流れない抵抗では、電圧降下が0になる。断線した部分には、残りの電圧がすべて現れる。',
        'TP2と接地の間に、電圧計をつなぐ。R2の断線なら4 V、R3の断線なら0 V、R4の断線なら8 Vになるはずである。',
        'TP2は0 Vを示す。TP1の8 VがR3の先に伝わっていないので、R3の断線である。',
      ],
    },
    {
      type: 'diagnose',
      id: 's4',
      title: '故障その2を診断する',
      lessonStep: 11,
      required: true,
      skills: ['diagnosis', 'measurement'],
      tools: ['voltmeter', 'ammeter', 'junction'],
      circuit: board({ R4: { type: 'value', param: 'resistance', value: 3000 } }),
      symptom: '電源の電流が、設計値より少し少ない。断線のような大きな変化ではない。',
      body: '別の基板で、電流がわずかに少ない。断線ではなく、部品の値が表示値からずれている可能性もある。',
      candidates: [
        drift('R1', 2000, '2 kΩ'), drift('R2', 4000, '4 kΩ'), drift('R3', 3000, '3 kΩ'), drift('R4', 3000, '3 kΩ'), open('R3'), open('R4'),
      ],
      explanation:
        'A0は約5.14 mAで、合成抵抗は約2.33 kΩである。R2が4 kΩ、R3が3 kΩ、R4が3 kΩのどの場合も、A0とTP1の値は同じになる。TP2の電位は、順に約3.43 V、約1.71 V、約5.14 Vと異なる。測定値は約5.14 Vなので、R4の値が増えている。\n合計だけを見る測定では、原因の場所は分からない。仮説によって値が変わる点を選んで測ることが重要である。',
      hints: [
        'A0の値から、断線の仮説が残るかを確かめる。',
        '残った仮説の間で、値が異なる測定点を探す。',
        '直列の2本では、抵抗の大きい方に大きな電圧がかかる。',
        'TP2と接地の間の電圧を測る。R3が大きければTP2は下がり、R4が大きければ上がる。',
        'TP2は約5.14 Vで、正常時の3 Vより高い。R4の抵抗値が増えている。',
      ],
    },
    {
      type: 'numeric',
      id: 's5',
      title: '故障した部品の実際の値を求める',
      lessonStep: 13,
      required: true,
      skills: ['diagnosis', 'measurement'],
      tools: ['voltmeter', 'ammeter', 'junction'],
      body: '故障その2の回路で、R4の実際の抵抗値を測定値から求めよう。R3は正常(1 kΩ)である。',
      questions: [
        {
          id: 'q1', prompt: 'R4の実際の抵抗値', unit: 'Ω', expected: 3000, tolerance: 0.02,
          solution: 'R3の電圧は $6.857 - 5.143 = 1.714$ V。R3とR4は直列なので、電流は $1.714/1000 = 1.714$ mA。$R_4 = 5.143/0.001714 = 3$ kΩ。',
          pitfalls: [
            { value: 1000, feedback: '表示値と同じだが、故障後の値ではない。A0の電流で割ってもこの値になるが、R4に流れるのは、R2の枝と分かれた後の電流である。' },
          ],
        },
      ],
      hints: [
        'R4の電圧はTP2の電位である。R4に流れる電流を、どこから求められるかを考える。',
        'R4の電圧と電流が必要である。',
        'R3とR4は直列なので、電流は等しい。R3は1 kΩと分かっている。',
        'TP1は約6.857 V、TP2は約5.143 V。R3の電圧は約1.714 V。',
        '電流は約1.714 mA。$5.143/0.001714 \\approx 3$ kΩ。',
      ],
    },
    {
      type: 'choice',
      id: 's6',
      title: '断線と電圧',
      lessonStep: 12,
      required: true,
      skills: ['diagnosis', 'basics'],
      body: '',
      question: {
        prompt: '直列回路の途中で、抵抗が1本断線した。断線した抵抗の両端に電圧計をつなぐと、どうなるか。',
        options: [
          { text: '電流が流れないので0 Vになる。', correct: false, misconception: 'voltage-implies-current', feedback: '電圧と電流を区別しよう。電流が0なので、断線していない抵抗の電圧降下が0になる。' },
          { text: '電源電圧がほぼそのまま現れる。', correct: true, feedback: '正しい。他の抵抗では電圧降下が0になり、断線部の両側に電源の両極の電位が現れる。' },
          { text: '正常なときと同じ電圧になる。', correct: false, feedback: '正常なときの電圧は $RI$ で決まる。電流が変われば、配分も変わる。' },
        ],
      },
      explanation: '「部品の両端に電源電圧が出ているのに、電流が流れない」という測定結果は、その部品の断線を強く示す。現実の点検では、断線部に電圧が残っているため、感電や短絡に注意が必要である。',
    },
    {
      type: 'explain',
      id: 's7',
      title: '診断の報告書を書く',
      lessonStep: 14,
      required: false,
      skills: ['diagnosis'],
      body: '故障その1またはその2について、他の人が検証できる報告を書こう。',
      prompts: ['症状と、正常時との違い。', 'どの仮説を、どの測定値で除いたか。', '結論と、修理した後に確かめる項目。'],
      keywords: ['正常', '測定', '仮説', '矛盾', 'TP2', '断線'],
      rubric: [
        '正常時の値と測定値を、単位を付けて並べた。',
        '除いた仮説ごとに、根拠となる測定値を示した。',
        '修理後に、電流と電位を再び測ることを述べた。',
      ],
      modelAnswer:
        '症状: 電源の電流が4 mAで、正常時の6 mAより少ない。仮説: 電流が0ではないので、R1の断線は除ける。4 mAは正常時とも異なる。R2、R3、R4の断線では、いずれも電流が4 mA、TP1が8 Vになり区別できないため、TP2を測った。TP2は0 Vだった。R2の断線なら4 V、R4の断線なら8 Vになるはずなので、どちらも矛盾する。結論: R3の断線である。R3を交換した後、電流6 mA、TP1が6 V、TP2が3 Vに戻ることを確かめる。',
    },
  ],
  explanation: {
    summary: '診断は、正常時の値を基準に、仮説ごとの予測と測定値を比べて矛盾する仮説を除く作業である。仮説によって値が変わる点を測るほど、少ない回数で絞り込める。',
    levels: {
      intuitive: '「容疑者」ごとに、その場合に残るはずの証拠を考え、実際の証拠と合わない容疑者を除いていく。全員に共通する証拠を調べても、絞り込みは進まない。',
      highSchool: '断線した抵抗には電流が流れない。直列の相手も電流が0になり、電圧降下も0になる。並列の枝は、残った枝だけで合成抵抗を計算し直す。',
      undergraduate:
        '仮説 $H_k$ ごとに回路を解き、測定点 $j$ の予測値 $x_j(H_k)$ を求める。測定値 $m_j$ と比べて $|x_j(H_k) - m_j|$ が許容差を超えたら、その仮説を棄却する。残った仮説の間で $x_j(H_k)$ の差が最も大きい測定点を、次に測る。このアプリの判定も、同じ方法で行う。',
      advanced:
        '各仮説の確からしさが等しいとき、測定で得られる情報量は、結果によって仮説がいくつの組に分かれるかで決まる。結果が $n$ 通りに等分される測定の情報量は $\\log_2 n$ ビットである。長い直列の経路では、中央を測って半分ずつ除く方法が効率的である。部品の故障率が異なる場合は、確からしさの重みも考える。',
      practice:
        '点検は、電源と接地の確認から始める。測定点を設計の段階で用意しておくと、故障診断の時間を大きく減らせる。測定器をつなぐこと自体が回路に影響するため、高抵抗の部分では内部抵抗を考える。通電したままの抵抗測定はできない。原因を特定しても、なぜ壊れたか(過電力、振動、設計余裕の不足)を調べないと再発する。',
    },
    example: [
      '問い: 12 V、R1 = 1 kΩ、R2 = 2 kΩ、R3 = R4 = 1 kΩの回路で、電源の電流が4 mA、TP2が0 Vだった。原因を求める。',
      '1. 正常時は、電流6 mA、TP1が6 V、TP2が3 V。',
      '2. 電流が4 mAなので、合成抵抗は $12/0.004 = 3$ kΩ。R1と2 kΩだけが残った状態に当たる。',
      '3. 2 kΩが残るのは、R2だけが残る場合(R3またはR4の断線)と、R3 + R4だけが残る場合(R2の断線)である。',
      '4. TP2の予測は、R2の断線なら4 V、R3の断線なら0 V、R4の断線なら8 V。',
      '5. 測定値は0 Vなので、R3の断線と分かる。',
    ],
    formulas: ['kcl', 'kvl', 'divider'],
  },
  commonMistakes: [
    '正常時の値を求めずに測り始め、異常かどうかを判断できない。',
    'どの仮説でも同じ値になる点を、繰り返し測る。',
    '断線した部品の両端は0 Vだと考える。',
  ],
  advanced: '故障その1の回路で、R2とR3の枝にそれぞれ電流計を入れる方法でも診断してみよう。電圧計を使う方法と比べて、必要な配線の変更はどう違うだろうか。',
  relatedUnits: ['W02', 'W14', 'W18'],
  reviewQuestions: [
    {
      id: 'r1', prompt: '10 Vの電源に、1 kΩ、2 kΩ、2 kΩを直列につないだ回路で、電流が0 mAになった。1 kΩの抵抗が断線しているとき、その両端の電圧はいくらか。', unit: 'V', expected: 10, tolerance: 0.01,
      solution: '電流が0なので、他の2本の電圧降下は0 V。電源電圧10 Vが、すべて断線部に現れる。',
      pitfalls: [{ value: 2, feedback: '正常なときの電圧である。断線すると電流が0になり、配分が変わる。' }],
    },
    {
      id: 'r2', prompt: '12 Vの電源に、2 kΩの抵抗2本を並列につなぐ。1本が断線したとき、電源の電流はいくらか。', unit: 'A', expected: 0.006, tolerance: 0.01,
      solution: '残った1本だけに流れる。$12/2000 = 6$ mA。正常時の12 mAの半分になる。',
      pitfalls: [
        { value: 0.012, feedback: '正常時の値である。断線した枝には電流が流れない。' },
      ],
    },
  ],
};
