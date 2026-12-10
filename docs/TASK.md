<!-- このファイルは .github/workflows/sync-tasks.yml が自動生成します。手で編集せず、GitHub Issue を操作してください。 -->

# TASK

依存関係の図: [DEPENDENCIES.md](DEPENDENCIES.md)

未リリース：develop は v0.5.0 より 30 コミット先行（マージした PR 5 件。前回のリリース v0.5.0 以降）。目標のまとめレビューが閉じたら `/testfirst-waterfall:release` でリリースする。

## v0.2.0 入力画面の改善

進捗：4 / 4 件完了

- [x] T-0151 [REQ] 数値入力をテーブル形式にする(REQ-031 変更) (#151) @suzukihinata-dev
- [x] T-0152 [BD] 数値入力のテーブル形式(REQ-031 変更) (#152)
- [x] T-0154 [DD] 数値欄のテーブル描画(renderWizardStep) (#154)
- [x] T-0156 [IMP] 数値欄のテーブル描画の実装 (#156)

## v0.3.0 入力画面のエディター化

進捗：6 / 6 件完了

- [x] T-0164 [REQ] 入力欄のエディター化とエージェント・マップの選択式 (#164) @suzukihinata-dev
- [x] T-0165 [BD] エディター風の入力欄とエージェント・マップの選択式 (#165)
- [x] T-0167 [DD] エディター風の入力欄とエージェント・マップの select(renderWizardStep) (#167)
- [x] T-0168 [DD] エージェント・マップの一覧の設定と編集 UI (#168)
- [x] T-0170 [IMP] 複数行のテキスト欄とエージェント・マップの select の実装 (#170)
- [x] T-0171 [IMP] エージェント・マップの一覧の設定と編集 UI の実装 (#171)

## v0.4.0 スコアボード項目の訂正(PS・トレード)

進捗：6 / 6 件完了

- [x] T-0184 [REQ] スコアボードの列の訂正(PS・トレード) (#184) @suzukihinata-dev
- [x] T-0185 [BD] スコアボードの列の訂正(PS・トレード) (#185)
- [x] T-0187 [DD] PS・trade のデータ基盤と入力(scoreboard・validation・paste) (#187)
- [x] T-0188 [DD] PS の表示と集計(カード・指標・まとめ・一覧表・吹き出し) (#188)
- [x] T-0190 [IMP] PS・trade のデータ基盤と入力の実装 (#190)
- [x] T-0192 [IMP] PS の表示と集計の実装 (#192)

## v0.5.0 欠損値の明示

進捗：4 / 4 件完了

- [x] T-0199 [REQ] 欠損値(不明)の明示 (#199) @suzukihinata-dev
- [x] T-0200 [BD] 欠損値(不明)の明示 (#200)
- [x] T-0202 [DD] 欠損値(不明)の読み書き・検査・UI・表示 (#202)
- [x] T-0204 [IMP] 欠損値(不明)の読み書き・検査・UI・表示の実装 (#204)

## v0.6.0 棒グラフとレーダーチャート

進捗：4 / 4 件完了

- [x] T-0212 [REQ] 棒グラフとレーダーチャート (#212) @suzukihinata-dev
- [x] T-0213 [BD] 棒グラフとレーダーチャート (#213)
- [x] T-0215 [DD] 棒グラフとレーダーチャートのモデル・描画・状態・UI (#215)
- [x] T-0217 [IMP] 棒グラフとレーダーチャートの実装 (#217)

## 要件を確定させる

Issue がありません。`/testfirst-waterfall:plan`（Codex は `$testfirst-plan`）で分解してください。

## Backlog（Milestone 未設定）

どの目標（Milestone）にも紐付いていない Issue です。`/testfirst-waterfall:triage`（Codex は `$testfirst-triage`）で付け先を決めてください。

- [ ] T-0220 [IMP] バージョンを 0.6.0 に上げる (#220)
