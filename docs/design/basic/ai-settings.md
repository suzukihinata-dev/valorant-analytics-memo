# 基本設計: AI 用コピー・設定・公開要件(ai-settings)

Issue #9 (T-0009) / 親の要件: #3 `docs/requirements/match-memo-plugin.md` / 依存: データ基盤 #4(`docs/design/basic/data-core.md`)
対象の要件: REQ-070〜072、080、090、094、095(設定は REQ-002、055、071 の設定項目も含む)

## 1. 責務
Obsidian に依存しない純粋な TypeScript の層で、次を担う。
- AI 用コピーの文章の組み立てとコピー(REQ-070〜072)
- 設定の型・初期値・保存と復元・入力欄の編集(REQ-002、055、071、080、094)
- manifest と提出要件の検査(REQ-090、095)

設定画面(`PluginSettingTab`)、コマンド・リボンの登録、`navigator.clipboard` の呼び出し、試合の選択画面は薄い殻とし、この層を呼ぶだけにする。

## 2. 構成
| ファイル | 内容 |
|---|---|
| `src/ai/prompt.ts` | 依頼文、セクションからの取り出し、前の試合、文章の組み立て |
| `src/ai/copy.ts` | `Clipboard` の抽象、Day のコピー、現在の Day |
| `src/settings/settings.ts` | `PluginSettings`、初期値、保存と復元、入力欄の編集 |
| `src/publish/manifest.ts` | manifest・直下のファイル・禁止 import の検査 |

## 3. 公開インターフェース
シグネチャはスタブが正。

| 関数 | 責務 | 要件 |
|---|---|---|
| `defaultInstruction()` | 依頼文の初期値 | REQ-071 |
| `extractTexts(section)` | 分析・ブリーフィング・対戦結果の取り出し | REQ-070 |
| `previousMatch(points, target)` | 1つ前の試合(同じ Day、最初なら前の Day の最後、なければ null) | REQ-070 |
| `buildAiText(prev, cur, instruction)` | (旧)前の試合の分析 → ブリーフィング → 対戦結果の順に依頼文を付ける。旧形式の互換用に残す | REQ-070 |
| `collectDayAiInput(prevDayText, dayText)` | Day の AI 用コピーの材料(前の Day の分析、ブリーフィング、各試合の対戦結果と振り返り、この Day の分析)。旧形式は試合の中の `### ブリーフィング`・`### 分析` を拾う | REQ-070, 017 |
| `buildDayAiText(input, instruction)` | 前の Day の分析 → ブリーフィング → 各試合(対戦結果・振り返り)→ この Day の分析 → 依頼文 の順の文章 | REQ-070 |
| `currentDay(names)` | 現在の Day(最大の番号) | REQ-072 |
| `copyDayForAi(store, folder, day, instruction, clipboard)` | 1回の呼び出しで Day をコピー | REQ-072 |
| `defaultSettings()` | 初期値(保存先 `試合メモ/`、移動平均オフ、仮のテンプレート、依頼文) | REQ-002, 014, 055 |
| `loadSettings` / `saveSettings` | `loadData`/`saveData` の抽象で保存と復元。壊れた項目(`agents`・`maps` を含む)は初期値で補う。保存済みのテンプレートに `reflection` がなければ初期値を補い、廃止した `freeform` を取り除く | REQ-094, 080 |
| `addField` / `removeField` / `renameField` / `moveField` | 入力欄の編集(元を変えない) | REQ-080 |
| `addDerived(s, name, formula)` / `removeDerived(s, name)` | 計算で作る特徴量(`derivedMetrics`)の追加・削除(元を変えない)。式が読めない・未知の名前・名前の重複は `error` に理由を入れ、設定は変えない | REQ-105 |
| `resetTemplates(s)` | 入力欄を初期値に戻す | REQ-080 |
| `defaultAgents()` / `defaultMaps()` | エージェント・マップの標準の一覧(カタカナ)。`defaultSettings()` の `agents`・`maps` の初期値 | REQ-025 |
| `addOption` / `removeOption` / `moveOption` / `resetOptions` | 一覧の編集(元を変えない。空・重複は足さない) | REQ-025 |
| `optionsWithCurrent(options, current)` | 現在の値が一覧になければ末尾に足す(保存済みの値を消さない) | REQ-024 |
| `validateManifest(m)` | version、isDesktopOnly、id、説明の検査 | REQ-090, 095 |
| `missingRootFiles(names)` | README.md・LICENSE・manifest.json の不足 | REQ-095 |
| `findForbiddenImports(sources)` | Node.js・Electron の import の検出 | REQ-090 |

## 4. 依存関係
- 内部: `ai/*` はデータ基盤(`note.ts`、`day.ts`)と `graph/types.ts` の `MatchPoint`、ウィザードの `NoteStore`・`StepTemplate`・`KeyValueStore` 型に依存。`settings.ts` はウィザードの `defaultTemplates()` に依存。`publish/manifest.ts` は独立。
- 外部: なし。クリップボードは `Clipboard` の抽象で受ける。

## 5. エラーの扱い
- `copyDayForAi` は、Day のノートが見つからないときだけ `Error` を投げる(殻が通知する)。
- 設定の読み込みは例外を投げず、壊れた・足りない項目を初期値で補う。
- 検査(`validateManifest` など)は例外を投げず、誤りの一覧を返す。

## 6. テスト
- 結合テスト: `tests/integration/ai-settings.test.ts`(20 関数に1つ以上。pending、理由は T-0009)。
- 型チェック: `npm run typecheck`。
- スマホ対応(REQ-090)は、`findForbiddenImports` を `src/` 全体に適用するテストをシステムテスト(ST)で追加する。

## 7. 詳細設計への分け方
| 詳細設計 | 対象 |
|---|---|
| AI コピー(#12) | `prompt.ts`、`copy.ts` |
| 設定 | `settings.ts` |
| 公開要件 | `manifest.ts` |
