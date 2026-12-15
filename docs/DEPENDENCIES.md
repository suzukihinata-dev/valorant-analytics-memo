<!-- このファイルは .github/workflows/sync-tasks.yml が自動生成します。手で編集せず、GitHub Issue を操作してください。 -->

# 依存関係

Open な Milestone（目標）ごとの依存関係です。閉じた Milestone は描きません。

- 実線 `A --> B`：B は A の Sub-Issue（REQ → BD → DD → IMP の親子）
- 点線 `A -.-> B`：B は A の完了待ち（GitHub の「blocked by」、または本文の `依存: #A`）
- 色：緑＝完了（✓）／黄＝作業中（担当者あり）／灰の破線＝待ち（上流待ち、または親か依存先が未完了）／青＝着手できる／白の点線＝別の Milestone の Issue／橙の破線＝分け直し待ち（親は完了したが中身が仮のまま。start で確定して分け直す）、または規則に反する実装の仮 Issue
- Sub-Issue と「blocked by」の付け外しだけでは再生成されません。次に Issue が変わったとき（ラベル・担当・本文など）か、毎日の定期実行で反映されます。

## v0.2.0 入力画面の改善

進捗：4 / 4 件完了

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i151["✓ T-0151 · REQ<br/>数値入力をテーブル形式にする(REQ-031 変更)"]:::done
  i152["✓ T-0152 · BD<br/>数値入力のテーブル形式(REQ-031 変更)"]:::done
  i154["✓ T-0154 · DD<br/>数値欄のテーブル描画(renderWizardStep)"]:::done
  i156["✓ T-0156 · IMP<br/>数値欄のテーブル描画の実装"]:::done
  i151 --> i152
  i152 --> i154
  i154 --> i156
```

## v0.3.0 入力画面のエディター化

進捗：6 / 6 件完了

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i164["✓ T-0164 · REQ<br/>入力欄のエディター化とエージェント・マップの選択式"]:::done
  i165["✓ T-0165 · BD<br/>エディター風の入力欄とエージェント・マップの選択式"]:::done
  i167["✓ T-0167 · DD<br/>エディター風の入力欄とエージェント・マップの sele…"]:::done
  i168["✓ T-0168 · DD<br/>エージェント・マップの一覧の設定と編集 UI"]:::done
  i170["✓ T-0170 · IMP<br/>複数行のテキスト欄とエージェント・マップの selec…"]:::done
  i171["✓ T-0171 · IMP<br/>エージェント・マップの一覧の設定と編集 UI の実装"]:::done
  i164 --> i165
  i165 --> i167
  i165 --> i168
  i167 --> i170
  i168 --> i171
```

## v0.4.0 スコアボード項目の訂正(PS・トレード)

進捗：6 / 6 件完了

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i184["✓ T-0184 · REQ<br/>スコアボードの列の訂正(PS・トレード)"]:::done
  i185["✓ T-0185 · BD<br/>スコアボードの列の訂正(PS・トレード)"]:::done
  i187["✓ T-0187 · DD<br/>PS・trade のデータ基盤と入力(scoreboa…"]:::done
  i188["✓ T-0188 · DD<br/>PS の表示と集計(カード・指標・まとめ・一覧表・吹き…"]:::done
  i190["✓ T-0190 · IMP<br/>PS・trade のデータ基盤と入力の実装"]:::done
  i192["✓ T-0192 · IMP<br/>PS の表示と集計の実装"]:::done
  i184 --> i185
  i185 --> i187
  i185 --> i188
  i187 --> i190
  i188 --> i192
```

## v0.5.0 欠損値の明示

進捗：4 / 4 件完了

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i199["✓ T-0199 · REQ<br/>欠損値(不明)の明示"]:::done
  i200["✓ T-0200 · BD<br/>欠損値(不明)の明示"]:::done
  i202["✓ T-0202 · DD<br/>欠損値(不明)の読み書き・検査・UI・表示"]:::done
  i204["✓ T-0204 · IMP<br/>欠損値(不明)の読み書き・検査・UI・表示の実装"]:::done
  i199 --> i200
  i200 --> i202
  i202 --> i204
```

## v0.6.0 棒グラフとレーダーチャート

進捗：4 / 4 件完了

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i212["✓ T-0212 · REQ<br/>棒グラフとレーダーチャート"]:::done
  i213["✓ T-0213 · BD<br/>棒グラフとレーダーチャート"]:::done
  i215["✓ T-0215 · DD<br/>棒グラフとレーダーチャートのモデル・描画・状態・UI"]:::done
  i217["✓ T-0217 · IMP<br/>棒グラフとレーダーチャートの実装"]:::done
  i212 --> i213
  i213 --> i215
  i215 --> i217
```

## v0.7.0 ノートの構成の変更

進捗：8 / 8 件完了

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i223["✓ T-0223 · REQ<br/>ノートの構成の変更(Day のブリーフィング・試合ごと…"]:::done
  i224["✓ T-0224 · BD<br/>ノートの構成の変更(Day の節・新ウィザード・AI …"]:::done
  i226["✓ T-0226 · DD<br/>Day の節・試合ブロック・新ウィザード・テンプレート…"]:::done
  i227["✓ T-0227 · DD<br/>Day の AI 用コピー(新構成と旧形式)"]:::done
  i228["✓ T-0228 · DD<br/>試合の比較モデルと Day の画面・カードの図示"]:::done
  i230["✓ T-0230 · IMP<br/>Day の節・新ウィザード・テンプレート・コマンドの実装"]:::done
  i232["✓ T-0232 · IMP<br/>Day の AI 用コピーの実装"]:::done
  i234["✓ T-0234 · IMP<br/>試合の比較モデルと Day の画面・カードの図示の実装"]:::done
  i223 --> i224
  i224 --> i226
  i224 --> i227
  i224 --> i228
  i226 --> i230
  i227 --> i232
  i228 --> i234
```

## v0.8.0 ダッシュボードと特徴量

進捗：19 / 19 件完了

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i242["✓ T-0242 · REQ<br/>ダッシュボードと特徴量(棒グラフ・相関ヒートマップ・特…"]:::done
  i243["✓ T-0243 · BD<br/>ダッシュボードと特徴量(統計・相関・式・重ね合わせ・画…"]:::done
  i459["✓ T-0459 · BD<br/>グラフの試合数ごとの集計と指標選択 UI の設計変更"]:::done
  i464["✓ T-0464 · BD<br/>過去の試合に基づく成績判定と除外フィルターの設計変更"]:::done
  i476["✓ T-0476 · BD<br/>折れ線グラフの均し（直近 n 試合の平均）の設計変更"]:::done
  i245["✓ T-0245 · DD<br/>統計・相関・色分け・式・期間・ダッシュボードの状態"]:::done
  i246["✓ T-0246 · DD<br/>重ね合わせの棒グラフ"]:::done
  i247["✓ T-0247 · DD<br/>ダッシュボード画面・特徴量の UI・表の色分け"]:::done
  i460["✓ T-0460 · DD<br/>推移グラフの直近 n 試合集計と指標選択の詳細設計"]:::done
  i465["✓ T-0465 · DD<br/>過去の試合による成績判定と除外フィルターの詳細設計"]:::done
  i477["✓ T-0477 · DD<br/>折れ線グラフの均しの詳細設計"]:::done
  i249["✓ T-0249 · IMP<br/>統計・相関・色分け・式・期間・ダッシュボードの状態の実装"]:::done
  i251["✓ T-0251 · IMP<br/>重ね合わせの棒グラフの実装"]:::done
  i253["✓ T-0253 · IMP<br/>ダッシュボード画面・特徴量の UI・表の色分けの実装"]:::done
  i462["✓ T-0462 · IMP<br/>表示速度テストの一時スキップ"]:::done
  i467["✓ T-0467 · IMP<br/>推移グラフの移動集計・表示方向・指標選択を実装"]:::done
  i469["✓ T-0469 · IMP<br/>過去の全試合を基準にした成績判定と除外フィルターを実装"]:::done
  i480["✓ T-0480 · IMP<br/>折れ線グラフの均しを実装"]:::done
  i479["✓ T-0479 · REVIEW<br/>まとめレビュー: v0.8.0 ダッシュボードと特徴量"]:::done
  i242 --> i243
  i242 --> i459
  i242 --> i464
  i242 --> i476
  i243 --> i245
  i243 --> i246
  i243 --> i247
  i245 --> i249
  i246 --> i251
  i247 --> i253
  i459 --> i460
  i460 --> i467
  i464 --> i465
  i465 --> i469
  i467 -.-> i469
  i476 --> i477
  i477 --> i480
```

## v0.9.0 ダッシュボードの改善とメンバーのスコアボード

進捗：9 / 9 件完了

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i261["✓ T-0261 · REQ<br/>ダッシュボードの改善とメンバーのスコアボード(REQ-…"]:::done
  i269["✓ T-0269 · BD<br/>ダッシュボードの改善とメンバーのスコアボード"]:::done
  i270["✓ T-0270 · DD<br/>ダッシュボードの改善とメンバーのスコアボード"]:::done
  i262["✓ T-0262 · IMP<br/>スクロール位置の保持(REQ-110)"]:::done
  i263["✓ T-0263 · IMP<br/>ヒートマップに勝利・ピック・ステージ(REQ-111)"]:::done
  i264["✓ T-0264 · IMP<br/>まとめボードの拡大(REQ-114)"]:::done
  i265["✓ T-0265 · IMP<br/>絞り込みUIの改善(REQ-113)"]:::done
  i266["✓ T-0266 · IMP<br/>棒/折れ線の切り替えとアウトパフォームの拡大(REQ-…"]:::done
  i267["✓ T-0267 · IMP<br/>他のメンバーのスコアボード(REQ-115)"]:::done
  i261 --> i269
  i269 --> i270
  i270 --> i262
  i270 --> i263
  i270 --> i264
  i270 --> i265
  i270 --> i266
  i270 --> i267
```

## 要件を確定させる

Issue がありません。`/testfirst-waterfall:plan`（Codex は `$testfirst-plan`）で分解してください。

## Backlog（Milestone 未設定）

どの目標（Milestone）にも紐付いていない Issue です。`/testfirst-waterfall:triage`（Codex は `$testfirst-triage`）で付け先を決めてください。

```mermaid
flowchart LR
  classDef done fill:#dafbe1,stroke:#1a7f37,color:#0f3d1c
  classDef doing fill:#fff8c5,stroke:#9a6700,color:#3d2e00
  classDef wait fill:#f6f8fa,stroke:#8c959f,stroke-dasharray:4 3,color:#57606a
  classDef ready fill:#ddf4ff,stroke:#0969da,color:#0a3069
  classDef ext fill:#ffffff,stroke:#8c959f,stroke-dasharray:2 2,color:#57606a
  classDef split fill:#fff1e5,stroke:#bc4c00,stroke-dasharray:4 3,color:#762c00
  i483["T-0483 · IMP<br/>バージョンを 2.10.0 に上げる<br/>@suzukihinata-dev"]:::doing
```
