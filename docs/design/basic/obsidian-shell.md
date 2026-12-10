# 基本設計: Obsidian の殻(obsidian-shell)

Issue #117 (T-0117、`change-request`) / 親の要件: #3 `docs/requirements/match-memo-plugin.md` / 依存: #4・#7・#8・#9 の純粋な層
対象の要件: REQ-010〜014、031、034、044〜046、053〜058、072、080、090、094、095(全体の接続)

## 1. 責務と変更の理由
基本設計 #4・#7・#8・#9 は、Obsidian に依存しない純粋な層(`src/core`・`src/wizard`・`src/graph`・`src/ai`・`src/settings`)までを扱い、Obsidian に接続する「殻」を「別の実装」として残した。その設計と実装が起票されておらず、完了条件(ウィザードで記録できる、カードとグラフが見える、AI コピーが1操作で動く)を満たせないため、この基本設計で補う。

殻の方針: **Obsidian の API を直接呼ぶ部分を `main.ts` の薄い接続に限り、それ以外はテストできる関数にする。**
- Vault は `VaultLike`(Obsidian の `Vault` のうち使う部分)に抽象化し、メモリ実装でテストする。
- DOM の描画は `HTMLElement` を受け取る関数(`renderCard` など)にし、happy-dom でテストする。
- コマンドの中身(Day の作成、保存)は `NoteStore` と設定を受け取る関数にし、`Plugin.addCommand` からは呼ぶだけにする。

## 2. 構成
| ファイル | 内容 | テスト |
|---|---|---|
| `src/shell/vault-store.ts` | `VaultLike`、`createVaultNoteStore` | 結合テスト(メモリ Vault) |
| `src/shell/commands.ts` | `commandDefinitions`、`startNewDay`、`currentDayPath`、`saveMatch` | 結合テスト |
| `src/shell/dom.ts` | `renderCard`、`renderWizardStep`、`renderGraphView`、`renderSettings` | 結合テスト(happy-dom) |
| `src/main.ts` | `Plugin` を継承。コマンド・リボン・設定タブ・`registerMarkdownCodeBlockProcessor`・`registerView` に上の関数をつなぐ(ロジックを持たない) | システムテスト(ST)で Obsidian 上の手動確認 |
| `styles.css` | `mm-*` クラス。色は Obsidian の CSS 変数 | ST |
| `manifest.json`・`README.md`・`LICENSE`・`esbuild.config.mjs`・`package.json` の `build` | 公開用(REQ-090、095) | `validateManifest`・`missingRootFiles`・`findForbiddenImports` を ST で実行 |

## 3. 公開インターフェース
シグネチャはスタブ(`src/shell/*.ts`)が正。

| 関数 | 責務 | 要件 |
|---|---|---|
| `createVaultNoteStore(vault)` | `listNotes`(保存先と配下の .md)、`read`、`create`(フォルダがなければ作る)、`process`(`Vault.process`) | REQ-050, 093 |
| `commandDefinitions()` | 7つのコマンド(ダッシュボードを開く(`open-dashboard`)を加えた。新しいDayを始める、今のDayに試合を足す、試合を記録、Dayの分析を書く(`write-day-analysis`)、スコアの推移を開く、現在のDayをAI用にコピー)の id と名前 | REQ-004, 010, 016, 072 |
| `startNewDay(store, settings, now)` | 最大番号 + 1 の Day ノートを作る。時間の経過では切り替えない | REQ-001〜004 |
| `currentDayPath(store, settings, now)` | 「今のDayに試合を足す」の対象。Day がなければ Day 1 を作る | REQ-004 |
| `saveMatch(store, path, state, settings, mode)` | append は末尾に追加、replace は N戦目だけ置換(`saveMatchSection`) | REQ-013, 022, 046 |
| `renderCard(el, card, onEdit, compare?)` | `compare`(`MatchCompare`)があれば、カードの下に `.mm-compare`(この試合と Day の平均の比較表と、重ねたレーダー)を出す。 | カード(3段、結果のクラス、読めない行の通知、「編集」ボタン)。`card.unknown` のキーは値の代わりに「不明」と表示する(結果が不明なら結果なしの色) | REQ-044〜047 |
| `renderWizardStep(el, state, templates, errors, handlers, options?)` | 現在の画面。箇条書き欄(list)もテキスト欄(text)と同じ複数行の `textarea`(初期 5 行、内容に合わせて伸びる、枠線なし)で、list は1行1項目(空行は捨て、行頭の「- 」は取る)。「＋項目を追加」ボタンはない。結果は4つ目のボタン「不明」(`data-value="?"`)、数値欄の行は「不明」のチェック(`input[type=checkbox][data-unknown=<キー>]`。チェック中は入力欄を無効にし、値を `"?"` にする)を持つ。エージェント・マップは `options`(`ChoiceOptions`)から `select`(先頭の空の選択肢の次に「不明」(`value="?"`)。マップは先頭に未選択の `""`。保存済みの値が一覧になければ末尾に足す)。数値欄は「項目名｜入力欄」の縦長テーブル(`table.mm-num-table`、1行1項目、必須の項目名に「*」。順は味方スコア、敵スコア、PS、キル、デス、アシスト、トレード、ファースト・キル、設置、解除、ACS、以降は /R の項目。econ は出さない)で、画面幅によらず同じ構成。エラー欄は入力欄を赤枠にし、理由を同じ行の中に出す | REQ-010, 021, 023, 024, 031, 034 |
| `renderDayForm(el, kind, templates, fields, references, handlers)` | Day のブリーフィング・分析の入力画面。参考の欄(`references`)を隣(スマホでは上)に、入力欄(テンプレートの欄)と「保存」を並べる。「新しいDayを始める」はノート作成のあとブリーフィングの画面を開き、「Dayの分析を書く」は分析の画面を開く | REQ-015, 016 |
| `renderDashboard(el, points, state, ctx, handlers)` | ダッシュボード(`.mm-dashboard`: `.mm-filter`(期間: すべて/直近N/Dayの範囲 `input.mm-days-from|to`、エージェント・マップ)・`.mm-dash-summary`・`.mm-dash-trend`(特徴量のチップ、並べる/重ね合わせ `button.mm-overlay-toggle`、`.mm-chart-card` の棒 または `.mm-overlay`)・`.mm-dash-heatmap`(`td[data-x][data-y][data-r]`、`mm-heat-pos|neg`)・`.mm-dash-table`(`td[data-metric]` の `mm-good|bad|strong`、`td.mm-score-diff` の `mm-diff-pos|neg`)。`ctx` の手入力・計算の特徴量を `applyDerived` で足す | REQ-100〜103, 106 |
| `renderGraphView(el, points, state, custom, handlers)` | 絞り込み、指標チップ、まとめ、グラフ(SVG。各グラフに `button.mm-kind[data-metric]` で折れ線⇄棒)、レーダー(`div.mm-radar`:SVG、凡例 `.mm-radar-legend`、`input.mm-radar-recent`、`select.mm-radar-match`、軸の `input.mm-radar-axis`)、一覧表、0件の案内。順は 絞り込み・指標・まとめ・グラフ・レーダー・一覧表。操作は `onState` に `chartKinds`・`radar` を入れた状態を渡す | REQ-053〜058, 060〜063 |
| `renderSettings(el, settings, onChange)` | 保存先、追加の指標(手入力の特徴量)、計算で作る特徴量(`[data-derived]`: `input.mm-derived-name`・`input.mm-derived-formula`・`button.mm-derived-add`・エラー `.mm-derived-error`・各行の削除)、入力欄の編集、エージェント・マップの一覧の編集(`[data-options="agents"|"maps"]`、`input.mm-option-new` と `button.mm-option-add`)、依頼文、移動平均 | REQ-025, 080 |

## 4. 依存関係
- `shell/*` は純粋な層(`core`・`wizard`・`graph`・`ai`・`settings`)に依存し、逆はない。
- `main.ts` だけが `obsidian` を import する。`shell/*` は `obsidian` を import しない(テストを Obsidian なしで動かすため)。

## 5. エラーの扱い
- 保存・コピーの失敗(`saveMatchSection` や `copyDayForAi` の Error)は `main.ts` が `Notice` で通知する。
- 入力チェックのエラーは `renderWizardStep` が欄ごとに表示し、先へ進ませない(警告は保存を妨げない)。
- 設定の読み込みに失敗したら初期値(`loadSettings` が補う)。

## 6. テスト
- 結合テスト: `tests/integration/obsidian-shell.test.ts`(10 件、pending、理由は T-0117)。happy-dom を使う。
- `main.ts` と `styles.css` は Obsidian 上でしか確認できないため、ST で手順書つきの手動確認とする。

## 7. 詳細設計への分け方
| 詳細設計 | 対象 |
|---|---|
| Vault とコマンド | `vault-store.ts`、`commands.ts` |
| カードとウィザードの描画 | `dom.ts`(`renderCard`、`renderWizardStep`) |
| グラフと設定の描画 | `dom.ts`(`renderGraphView`、`renderSettings`) |
| 接続とビルド | `main.ts`、`styles.css`、`manifest.json`、`esbuild.config.mjs`、`README.md`、`LICENSE` |
