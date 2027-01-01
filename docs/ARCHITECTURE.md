# アーキテクチャ

## 技術選定

| 用途 | 採用 | 理由 |
|---|---|---|
| 画面 | React、TypeScript、Vite | 推奨構成。型で物理量や教材の誤りを減らす |
| 状態管理 | Zustand | 回路の編集と履歴を、画面から独立して扱える |
| 回路図とグラフ | 自作のSVG | 編集、選択、文字表示が容易。必要なグラフが折れ線だけなので、大きなグラフライブラリを導入しない |
| 数式 | KaTeX | 同期処理で速く、通信なしで使える |
| 検証 | Zod | 教材と読込みデータを実行時に検査する |
| 保存 | IndexedDB(Dexie) | 履歴と回路の量に対応する。表示設定だけlocalStorageに置く |
| 画面の切替え | 自作のハッシュ方式 | サーバー設定なしで動き、HTMLファイル単体でも開ける |
| テスト | Vitest、Testing Library、Playwright | 計算、画面部品、実操作を分けて検査する |

## 依存の向き

```text
features(画面) → assessment(判定) → engine(物理計算)
       ↓               ↓
    storage(保存)    content(教材)
```

`engine`は他のどの層にも依存しません。教材を追加するときは`content`だけを変更し、画面のコードには触れない構造です。

## 解析の流れ

1. `circuit/netlist.ts` 配線を素集合データ構造でまとめ、導線でつながった端子を1つの節点にする。
2. `dc/solveNetlist.ts` 回路を電流の通り道ごとに分け、解けない構造を調べてから、MNAの連立方程式を作って解く。
   LEDがある場合は、`dc/solveWithLeds.ts`が導通と非導通の組合せごとに解き、矛盾しない解が1つに決まるときだけ採用する。
   半導体とオペアンプがあるときは、`nonlinear/devices.ts`の特性式を使って反復する。`dc/operatingPoint.ts`は、求めた動作点の安定性を`nonlinear/stability.ts`で確かめる。
3. `solver/linear.ts` 行と列の大きさをそろえ、部分ピボット選択付きLU分解と1回の反復改良で解く。
4. 解とは別に、部品の電流からKCLと電力収支を計算し、合わなければ結果を拒否する。
5. `dc/simulate.ts` 測定器の読みと、学習者向けの診断を作る。

## 時間変化の計算

`transient/simulateTransient.ts`が、コンデンサとコイルを抵抗と電圧源の直列に置き換え、時刻ごとに直流と同じ方法で解きます。時間刻みは誤差から自動で決め、画面の描画間隔とは無関係です。スイッチの切替え時刻では計算を区切り、直前と直後の2つの値を持ちます。

画面は、計算済みの結果から時刻を選んで表示します。`sampleAt`と`snapshot`が、ある時刻の状態を直流解析と同じ形にするため、回路図、測定記録、判定の処理は直流と共通です。再生の時刻は`features/laboratory/timeStore.ts`が持ち、回路のデータには含めません。

## 交流の定常計算

`ac/simulateAc.ts`が、周波数ごとに複素数の節点方程式を解きます。結果の`AcResult`は、周波数ごとのフェーザ(振幅と偏角)と直流成分を持ちます。

- `effectiveState`は実効値を、直流解析と同じ形にします。回路図、測定記録、判定の処理はこの形で共通です。実効値は足し算できないため、電流の流れの表示には、フェーザから求めた瞬時値を使います。
- `simulateSteady`は、十分に時間がたった後の状態の入口です。交流電源があれば実効値、なければ直流の値を返します。決まった時刻に切り替わるスイッチは、切替え後の状態で計算します。
- 実効値で記録した行は`params['t.rms']`が真になり、表とグラフでは瞬時値と別の列になります。

## 特性曲線

`nonlinear/characteristic.ts`が、素子の特性曲線と直流の負荷線を求めます。負荷線は、素子を電流源に置き換え、電流を変えながら残りの回路を解いた結果です。回路の形を限定しません。

3端子の部品では、`ElementState`の`v`と`i`がコレクタ(ドレイン、オペアンプの出力)側、`control`がベース(ゲート、入力の差)側を表します。

## 電磁気学の計算

`engine/electromagnetism/`は回路の計算から独立しています。

- `static.ts` 点電荷と直線電流の場、力、電束。`motion.ts` 荷電粒子、磁石とコイル、発電機、電磁波。`contours.ts` 等高線と力線。
- `scene.ts` 実験1つを`FieldScene`(種類、条件、物体の配列)で表し、`measureScene`が測定値を返します。条件の範囲、使った式、無視した現象も、種類ごとにここで定義します。値を決められないときは`null`と理由を返します。

PN接合は`engine/semiconductor/junction.ts`で計算し、同じ`FieldScene`の1種類として扱います。

画面は`features/fields/`です。測定記録、グラフ、比較、再生の操作は、回路の実験室と同じ部品を使います。ミッションの手順は、回路(`circuit`)と場の実験(`scene`)のどちらかを持ち、1つのミッションに両方の手順を含められます。

## 配線の描画

`features/laboratory/geometry.ts`が、部品を避ける直角の経路を探します。描画だけの処理で、電気的な接続に影響しません。配線が80本を超えると、応答を優先して単純なL字にします。導線ごとの電流は`circuit/wireCurrents.ts`が求めます。導線だけの閉路では配分が決まらないため、全導線の抵抗が等しいと仮定した表示専用の値です。

## データモデル

| 概念 | 実装 |
|---|---|
| Component、Terminal、Wire、Circuit | `engine/circuit/types.ts`、`library.ts` |
| ElectricField、MagneticFieldなどの実験 | `engine/electromagnetism/scene.ts`の`FieldScene` |
| Node | 保存しない。配線から毎回求める |
| SimulationResult | `engine/circuit/types.ts` |
| World、LearningObjective、Prerequisite、Mission、Hint、Assessment | `content/schema.ts` |
| Formula、Concept(用語、誤概念) | `content/schema.ts` |
| Measurement、Attempt、LearningRecord、ReviewSchedule | `storage/types.ts` |
| MasteryEvidence | 保存しない。解答履歴から毎回求める |
| Lesson | ミッションの手順に統合 |
| Fault | `engine/circuit/types.ts`。部品の`fault`に断線または値のずれを持たせ、同じエンジンで解く |
| Waveform | 保存しない。`TransientResult`として毎回求める |
| SimulationConfig | 回路の`transient.duration`(計算する時間) |
| ExperimentReport | 未実装。使う段階で定義する |

## 値を伏せた部品と故障

部品の`hidden`は値を伏せること、`fault`は故障を表します。どちらかを含む回路では`isBlind`が真になり、画面は電位、部品の電圧・電流・電力、流れの点を表示せず、記録とCSVにも測定器の指示だけを残します。掃引も使えません。

故障診断の判定(`assessment/diagnosis.ts`)は、正解の一覧と比べません。候補の故障を1つずつ仮定して現在の回路を解き、測定器の指示が1 %を超えて異なる仮説を除きます。残りが1つになった時点で、特定できたとみなします。

## 掃引

`assessment/sweep.ts`が`applyOverrides`で部品定数を置き換え、61点の定常状態を解きます。編集中の回路は変更しません。解けない点は除き、その数を表示します。

## 保存データの互換性

現在の書き出し形式は版6です。版2ではLED、`hidden`、`fault`、故障診断の解答を追加しました。版3ではコンデンサ、コイル、計算する時間、スイッチの切替え時刻を追加しました。版4では交流電源と、測定記録の位相を追加しました。版5では場の実験と、その測定値を追加しました。版6では半導体とオペアンプ、LEDのモデルの選択を追加し、古いLEDには定電圧降下モデルを補います。古い版のスイッチには「切り替えない」を補い(`storage/migrate.ts`)、ほかの値は変えません。端末内のデータベースも同じ関数で移行します。

回路は`schemaVersion`、書き出したJSONは`version`を持ちます。新しい版のデータは読み込まずに理由を示します。形式を変えるときは`storage/backup.ts`の`MIGRATIONS`に変換関数を加えます。読込みは追加と上書きだけで、既存のデータを削除しません。

## テスト方針

| 層 | 場所 | 確かめること |
|---|---|---|
| 物理 | `tests/physics` | 手計算の値、保存則、不変性、異常回路 |
| 教材 | `tests/content` | 参照の整合、正解値とシミュレーションの一致、模範設計の合格 |
| 結合 | `tests/integration` | 編集操作、保存と復元、進捗、習熟度、配線の描画 |
| 実操作 | `e2e` | ビルドしたアプリでの配置、配線、測定、ミッション完了、画面のはみ出し |
