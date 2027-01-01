# ELECTRON LAB

電気・電子工学を実験と設計から学ぶ仮想研究所。ブラウザで動く学習アプリです。

現在はv0.6.0で、直流回路、コンデンサ・コイルを含む回路の時間変化、交流回路、電磁気学、半導体とオペアンプの回路を実験できます。学習できるミッションは001～026の26件です(LED、故障診断、等価回路、充電時間の設計、RLC回路の振動、共振、力率の改善、電場と磁場、電磁誘導、電磁波、整流、増幅、発振を含む)。
全20ワールドの構成は画面で確認できますが、大部分は未実装です。正確な実装状況は [docs/PROGRESS.md](docs/PROGRESS.md) にあります。

## 起動方法

Node.js 22.12以上が必要です。

```bash
npm install
npm run dev
```

表示されたURL(通常は http://localhost:5173/ )をブラウザで開きます。

サーバーを使わずに1つのHTMLファイルとして開くこともできます。

```bash
npm run build:single
```

作成された `dist-single/electron-lab.html` をブラウザで直接開きます。インターネット接続は不要です。

## 最初に試すこと

1. ダッシュボードの「始める」を押し、Mission 001を開きます。
2. 電源V1をクリックし、右の欄で電圧を2 V、4 V、8 Vに変えます。
3. 変えるたびに「現在の値を記録」を押し、「グラフ」を開きます。電流が電圧に比例することを確認できます。

時間変化を見る場合は、「実験室」で「コンデンサの充電」を開き、「再生」を押します。交流を見る場合は「RC回路と周波数」を開き、「フェーザと電力」と「掃引」を切り替えます。電場や磁場を見る場合は「物理実験」を開き、図の電荷や測定点をドラッグします。トランジスタやダイオードの動作点を見る場合は「エミッタ接地増幅回路」を開き、「特性曲線」を選びます。

自由に回路を作る場合は「実験室」を開きます。部品はライブラリからドラッグするか、クリックしてから置く場所をクリックします。配線は端子から端子へドラッグします。

| 操作 | キー |
|---|---|
| 元に戻す / やり直す | Ctrl+Z / Ctrl+Y |
| コピー / 貼り付け | Ctrl+C / Ctrl+V |
| 回転 | R |
| 削除 | Delete |
| 操作の中止 | Esc |

## 学習データ

学習履歴と回路は、ブラウザ内のIndexedDBだけに保存します。外部へは送信しません。
ブラウザのデータを消去すると失われるため、「学習記録」画面からJSONに書き出してください。
開くURL(開発サーバー、HTMLファイルなど)が変わると、保存場所も別になります。移行にはJSONの書き出しと読込みを使います。

## 検査

```bash
npm run typecheck    # 型検査
npm run lint         # 静的検査
npm test             # 物理計算、教材、結合テスト
npm run test:e2e     # ブラウザ操作テスト(ビルドとサーバー起動を含む)
```

ブラウザ操作テストにはChromiumが必要です。未導入なら `npx playwright install chromium` を実行するか、環境変数 `PW_CHROMIUM_PATH` に既存のChromiumの場所を指定します。別の `vite preview` が動いていると起動できないため、先に止めてください。

## 安全上の注意

仮想実験の結果は、現実の回路の安全性を保証しません。商用電源、高電圧、大電流の実験を実物で行わないでください。

## 文書

| 文書 | 内容 |
|---|---|
| [CLAUDE.md](CLAUDE.md) | 開発を引き継ぐための規約と設計判断 |
| [docs/PRODUCT_REQUIREMENTS.md](docs/PRODUCT_REQUIREMENTS.md) | 要件と初回リリースの完了条件 |
| [docs/CURRICULUM.md](docs/CURRICULUM.md) | 全20ワールドと依存関係 |
| [docs/LEARNING_DESIGN.md](docs/LEARNING_DESIGN.md) | 学習設計と評価方法 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 技術選定、構成、データ形式、テスト方針 |
| [docs/PHYSICS_MODELS.md](docs/PHYSICS_MODELS.md) | 物理モデルと仮定 |
| [docs/VALIDATION.md](docs/VALIDATION.md) | 検証内容と結果 |
| [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) | 既知の制限 |
| [docs/ROADMAP.md](docs/ROADMAP.md) | 開発計画 |
| [docs/PROGRESS.md](docs/PROGRESS.md) | 進捗 |
| [docs/NEXT_TASK.md](docs/NEXT_TASK.md) | 次の作業 |

## 使用ライブラリ

実行時に使うライブラリと、各パッケージが宣言しているライセンスです。

| ライブラリ | ライセンス |
|---|---|
| React、React DOM | MIT |
| Zustand | MIT |
| Zod | MIT |
| KaTeX | MIT |
| Dexie、dexie-react-hooks | Apache-2.0 |

ビルド結果を第三者へ配布する場合は、各ライブラリのライセンス表示を添付してください。本アプリ自体のライセンスは未定です。
