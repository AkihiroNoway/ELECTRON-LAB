import { misconceptionSchema, type Misconception } from '../schema';

const opt = (text: string, correct: boolean, feedback: string) => ({ text, correct, feedback });

const seeds: Array<Parameters<typeof misconceptionSchema.parse>[0]> = [
  {
    id: 'current-consumed', title: '電流は抵抗を通過すると消費される', world: 'W02',
    why: '電池が減る、熱が出るという経験から、「流れているもの」自体が使われると考えやすい。',
    detect: {
      prompt: '電池、電球A、電球Bが直列につながっている。電流の大きさはどうなるか。',
      options: [
        opt('電池に近い電球Aの方が大きい。', false, 'Aで電流が使われると考えている。途中に分かれ道がないとき、余った電荷はどこへ行くかを考えよう。'),
        opt('AもBも同じ。', true, '正しい。分かれ道がないので、電荷保存則により電流はどこでも等しい。'),
      ],
    },
    experiment: { preset: 'series-meters', instruction: '電流計A1(抵抗の手前)とA2(抵抗の後)の値を比べる。R1の値を変えても、両者が等しいままであることを確かめる。' },
    principle: '電荷は保存する。抵抗で失われるのは電荷ではなく、電荷の持つエネルギー(電位)である。',
    conditions: '定常状態の1本道では、常に成り立つ。分岐がある場合は、電流則に従って分かれる。',
    recheck: {
      prompt: '抵抗の前後で小さくなるものはどれか。',
      options: [opt('電流', false, '前後の電流計の値を思い出そう。'), opt('電位', true, '正しい。電流の向きに進むと、抵抗で電位が下がる。')],
    },
  },
  {
    id: 'voltage-flows', title: '電圧は電流と同じように流れる', world: 'W02',
    why: '「電圧がかかる」「電圧を送る」といった表現が、流れる物質を連想させる。',
    detect: {
      prompt: '「R1に3 V流れている」という言い方について、正しい判断はどれか。',
      options: [
        opt('正しい。電圧は導線の中を流れる。', false, '電圧の測り方を思い出そう。電圧計は2点に当てる。'),
        opt('誤り。電圧は2点間の差であり、流れるのは電荷(電流)である。', true, '正しい。電圧は「どこを通る量か」ではなく、「どことどこの差か」で表す。'),
      ],
    },
    experiment: { preset: 'divider', instruction: 'R1の電圧とR2の電圧を読み、和が電源電圧に等しいことを確かめる。電流はどちらも同じである。' },
    principle: '電圧は2点間の電位差、電流は断面を通る電荷の流れである。測り方も、並列と直列で異なる。',
    conditions: '直流回路では、電位差は経路によらず2点だけで決まる。',
    recheck: {
      prompt: '抵抗の電圧を測るとき、電圧計はどうつなぐか。',
      options: [opt('抵抗と並列', true, '正しい。2点の差を測るため、両端に当てる。'), opt('抵抗と直列', false, '直列に入れるのは、流れを測る電流計である。')],
    },
  },
  {
    id: 'battery-constant-current', title: '電池は常に一定の電流を供給する', world: 'W02',
    why: '電池の表示が1つの値(1.5 Vなど)なので、出てくる電流も決まっていると考えやすい。',
    detect: {
      prompt: '5 Vの電圧源につなぐ抵抗を1 kΩから500 Ωに替えた。電源の電流はどうなるか。',
      options: [opt('変わらない。', false, '電圧源が一定に保つ量は何かを確認しよう。'), opt('2倍になる。', true, '正しい。電圧が一定なので $I = V/R$ により2倍になる。')],
    },
    experiment: { preset: 'ohm', instruction: 'R1を1 kΩ、500 Ω、2 kΩと変え、電圧計の値は変わらず、電流計の値だけが変わることを確かめる。' },
    principle: '電圧源は電圧を保ち、電流は負荷で決まる。',
    conditions: '現実の電池では、内部抵抗のために電流が増えると電圧も下がる。取り出せる電流には上限がある。',
    recheck: {
      prompt: '電源に何もつながないとき、理想電圧源の電流はいくらか。',
      options: [opt('0 A', true, '正しい。電圧はあるが、電流の経路がない。'), opt('電源の定格電流', false, '定格は流してよい上限であり、常に流れる値ではない。')],
    },
  },
  {
    id: 'voltage-implies-current', title: '電圧が存在すれば必ず電流が流れる', world: 'W02',
    why: 'オームの法則を、経路の有無を確かめずに使ってしまう。',
    detect: {
      prompt: '5 Vの電源、開いたスイッチ、抵抗が直列につながっている。スイッチの両端の電圧はいくらか。',
      options: [
        opt('0 V。電流が流れていないから。', false, '電流が0のとき、抵抗での電圧降下はいくらになるかを考えよう。残りの電圧はどこに現れるか。'),
        opt('5 V。', true, '正しい。抵抗の電圧降下は0なので、電源電圧がすべてスイッチの両端に現れる。'),
      ],
    },
    experiment: { preset: 'switch', instruction: 'スイッチが開いているとき、電圧計が5 V、電流計が0 Aを示すことを確かめる。次に閉じて、値がどう変わるかを見る。' },
    principle: '電流が流れるには、電位差と、閉じた経路の両方が必要である。',
    conditions: '直流の定常状態。切替の瞬間や高電圧による放電は、ここでは扱わない。',
    recheck: {
      prompt: '開いたスイッチは、電圧が0なので触れても安全である。',
      options: [opt('正しい', false, '開いたスイッチの両端には電圧が残る。'), opt('誤り', true, '正しい判断である。電流が0でも電圧は存在する。現実の機器では電源を切り離してから作業する。')],
    },
  },
  {
    id: 'ground-is-earth', title: '接地とは必ず地球に接続することである', world: 'W02',
    why: '「接地」「アース」という言葉が、大地そのものを連想させる。',
    detect: {
      prompt: '電池で動く携帯機器の回路図に接地記号がある。これは何を意味するか。',
      options: [
        opt('機器が大地に電線でつながっている。', false, '持ち歩く機器が大地につながっているかを考えよう。'),
        opt('電位を測る基準点(0 V)として選んだ点である。', true, '正しい。回路内の共通の基準を表す。'),
      ],
    },
    experiment: { preset: 'divider', instruction: '接地につながる配線を消し、接地をR1の上側につなぎ替える。各点の電位は変わるが、各抵抗の電圧と電流は変わらないことを確かめる。' },
    principle: '電位は基準に対する相対値である。基準を変えても、電位差と電流は変わらない。',
    conditions: '感電防止のための保護接地は、実際に大地へ接続する。回路の基準電位とは目的が異なる。',
    recheck: {
      prompt: '基準点を電源の正極に変えると、抵抗を流れる電流はどうなるか。',
      options: [opt('変わらない', true, '正しい。電位差が変わらないからである。'), opt('逆向きになる', false, '電位の数値は変わるが、2点間の差は変わらない。')],
    },
  },
  {
    id: 'bigger-r-more-heat', title: '抵抗値が大きいほど常に発熱が大きい', world: 'W02',
    why: '$P = RI^2$ だけを見て、電流も変わることを忘れる。',
    detect: {
      prompt: '同じ5 Vの電源に、100 Ωと1000 Ωを別々につなぐ。発熱が大きいのはどちらか。',
      options: [opt('1000 Ω', false, '電流は同じだろうか。一定なのは電圧である。'), opt('100 Ω', true, '正しい。$V^2/R$ より、250 mWと25 mWになる。')],
    },
    experiment: { preset: 'ohm', instruction: '電源を5 Vのままにして、R1を100 Ω、1000 Ω、10 kΩと変え、消費電力を記録する。' },
    principle: '電圧一定なら抵抗が小さいほど、電流一定なら抵抗が大きいほど、発熱が大きい。',
    conditions: '直列の2本を比べる場合は電流が共通なので、大きい抵抗の方が発熱する。並列なら逆になる。',
    recheck: {
      prompt: '100 Ωと1000 Ωを直列につないで電流を流す。発熱が大きいのはどちらか。',
      options: [opt('1000 Ω', true, '正しい。電流が共通なので $RI^2$ で比べる。'), opt('100 Ω', false, '直列で共通なのは電圧ではなく電流である。')],
    },
  },
  {
    id: 'parallel-increases', title: '並列接続すると合成抵抗が増加する', world: 'W02',
    why: '「部品を増やすと抵抗も増える」という足し算の感覚を、並列にも当てはめてしまう。',
    detect: {
      prompt: '100 Ωの抵抗に、別の100 Ωを並列に追加した。合成抵抗はどうなるか。',
      options: [opt('200 Ω', false, 'それは直列の場合である。電流の通り道の数に注目しよう。'), opt('50 Ω', true, '正しい。通り道が2本になり、流れやすさが2倍になる。')],
    },
    experiment: { preset: 'bench', instruction: '抵抗を1本ずつ並列に増やし、抵抗計の値が毎回小さくなることを確かめる。' },
    principle: '並列では電圧が共通で電流が足されるため、コンダクタンスが加算される。',
    conditions: '正の抵抗を並列に追加する限り、値によらず成り立つ。',
    recheck: {
      prompt: '1 kΩと1 MΩの並列の合成抵抗は、どの範囲にあるか。',
      options: [opt('1 kΩよりわずかに小さい', true, '正しい。合成抵抗は最も小さい抵抗より小さくなる。'), opt('1 kΩと1 MΩの間', false, '平均ではない。どの抵抗よりも小さくなる。')],
    },
  },
];

export const MISCONCEPTIONS: Misconception[] = seeds.map((s) => misconceptionSchema.parse(s));
export const misconceptionById = (id: string): Misconception | undefined => MISCONCEPTIONS.find((m) => m.id === id);

/** 仕様にあるが、関連する回路が未実装のため、まだ学習できない誤概念。 */
export const PLANNED_MISCONCEPTIONS: ReadonlyArray<{ title: string; phase: number }> = [
  { title: '最大電力伝送条件は最大効率条件と同じである', phase: 2 },
  { title: 'コンデンサには常に電流が流れない', phase: 3 },
  { title: 'コンデンサ電圧は瞬時に自由に変えられる', phase: 3 },
  { title: 'コイルは電流そのものを妨げる', phase: 3 },
  { title: 'コイル電流は瞬時に自由に変えられる', phase: 3 },
  { title: '交流電流の平均値が0なら消費電力も0である', phase: 4 },
  { title: '電子の速度と電気信号の伝搬速度は同じである', phase: 5 },
  { title: 'LEDの順方向電圧は常に一定である', phase: 6 },
  { title: 'オペアンプの入力端子間電圧は常に0である', phase: 6 },
  { title: '増幅回路はエネルギーを生み出す', phase: 6 },
  { title: 'PWMのデューティ比と回転数は常に比例する', phase: 9 },
  { title: 'PIDゲインは大きいほど性能が向上する', phase: 10 },
];
