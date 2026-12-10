# 基本設計: ウィザード入力(wizard)

Issue #7 (T-0007) / 親の要件: #3 `docs/requirements/match-memo-plugin.md` / 依存: データ基盤 #4(`docs/design/basic/data-core.md`)
対象の要件: REQ-010〜014、020〜022、030〜032、034〜038

## 1. 責務
「試合を記録」のウィザードの**状態と規則**。画面(Obsidian の `Modal` と `Setting`)は薄い殻とし、状態遷移・入力チェック・貼り付けの解析・下書きは、Obsidian に依存しない純粋な TypeScript(`src/wizard/`)に置く。
- 6画面の遷移と初期値(REQ-010、012、014)
- 対戦結果の入力チェックと警告(REQ-030、034、035、036)
- 貼り付けによる自動入力(REQ-037、038)
- 下書きの保持と再開(REQ-011)
- 確認画面のプレビューと、保存する Markdown の組み立て(REQ-020〜022、データ基盤の `renderMatchSection` を使う)

ウィザードの `Modal` 本体(手入力の特徴量 `custom.<名前>` の行、欄の描画(複数行のテキスト欄、エージェント・マップの選択式)、数値欄の「項目名｜入力欄」のテーブル、赤枠、ハイライト)は、この基盤の上に作る別の実装で、詳細設計で扱う。

## 2. 構成
| ファイル | 内容 |
|---|---|
| `src/wizard/types.ts` | `StepId`、`StepTemplate`、`FieldDef`、`WizardState`、`ScoreboardInput`、`FieldError`、`Warning`、`Draft`、`KeyValueStore` |
| `src/wizard/flow.ts` | テンプレート、初期状態、前へ・次へ、前回の「次に試すこと」、Markdown の組み立て |
| `src/wizard/validation.ts` | 入力チェック、数値への変換、勝敗の矛盾の警告 |
| `src/wizard/paste.ts` | 貼り付けの解析と適用 |
| `src/wizard/draft.ts` | 下書きの保存・読み込み・削除 |

## 3. 公開インターフェース
シグネチャはスタブ(`src/wizard/*.ts`)が正。

| 関数 | 責務 | 要件 |
|---|---|---|
| `defaultTemplates()` | 各ステップの仮のテンプレート(info、briefing(Day)、reflection(試合)、analysis(Day)。設定で編集できる元の値) | REQ-014 |
| `createInitialState(previous, n)` | 前回のエージェント・マップを初期値に、何戦目かを入れる | REQ-010, 030 |
| `goNext(state)` | 次の画面へ。対戦結果では検査を通らなければ進まずエラーを返す | REQ-010, 034 |
| `goBack(state)` | 前の画面へ。入力は保つ | REQ-010 |
| `buildDayReferences(kind, prevDayText, thisDayText)` | Day の画面の隣に出す参考の欄(briefing: 前の Day の分析と各試合の振り返り、analysis: この Day の各試合の振り返り。空は含めない) | REQ-012, 015, 016 |
| `buildDayMarkdown(step, fields, templates)` | Day のブリーフィング・分析の節の本文(`#### 見出し` と箇条書き) | REQ-015, 016 |
| `buildMatchMarkdown(state, templates)` | 保存する試合の Markdown(`## N戦目` / `### 試合結果` / `### 振り返り`。`renderMatchBlock` を使う)。試合ごとの画面は 情報 → 結果 → 振り返り → 確認 | REQ-010, 020〜022 |
| `validateScoreboardInput(input)` | 値が `"?"`(`UNKNOWN_MARK`、不明)の欄は必須でも範囲でも検査しない。必須欠け・範囲外・数字でない値を欄ごとのエラーに。必須は result・score・agent・**ps**・k/d/a、**acs は任意**(0〜999)、**trade は任意**(0〜99) | REQ-030, 034 |
| `toScoreboardValues(input)` | 文字列を数値にする(全角・「,」区切りを正規化)。`"?"` の欄は値にせず `unknown` に入れる(`score_ally`・`score_enemy`・`k`・`d`・`a` も個別に) | REQ-036, 039 |
| `scoreboardToInput(values)` | 読み込んだ値を入力欄の文字列に直す(カードの「編集」で開くとき)。不明のキーは `"?"` | REQ-039, 046 |
| `checkConsistency(values)` | 勝敗とスコアの矛盾の警告(保存は可) | REQ-035 |
| `parsePaste(text)` | F4-4 のルールで値を拾い、拾えた欄のキーを返す。`PS｜K/D/A｜trade｜fb｜plants｜defuses` の1行は、1列目を **ps**、K/D/A の後ろを trade・fb・plants・defuses の順に**左詰め**で当てはめる(足りないのは末尾) | REQ-037, 038 |
| `applyPaste(current, result)` | 拾えた欄だけを上書きする | REQ-037 |
| `createDraftManager(store)` | 下書きの保存・読み込み・削除(`loadData`/`saveData` の抽象) | REQ-011 |

## 4. 依存関係
- 内部: `flow.ts` は `validation.ts` と、データ基盤の `note.ts`(`renderMatchSection`)・`scoreboard.ts`(`serializeScoreboard`、`normalizeDecimal`)に依存。`paste.ts`・`draft.ts` は独立。
- 外部: なし(Obsidian の API は殻の側)。
- 前提: データ基盤(#4)の関数。このモジュールのスタブは、データ基盤のスタブと同じく本体が未実装。

## 5. エラーの扱い
- 入力チェックは**例外を投げず**、`FieldError[]` を返す(欄を赤枠にして理由を欄の下に出す)。
- 警告(`Warning`)は保存を妨げない。
- 貼り付けは、拾えなかった欄を変更せず、例外も投げない。何も拾えなければ `filled` が空になる。
- 下書きの読み込みで壊れたデータを見つけたら `null` を返す(再開しない)。

## 6. テスト
- 結合テスト: `tests/integration/wizard.test.ts`(12 関数すべてに1つ以上。pending、理由は T-0007)。
- 型チェック: `npm run typecheck`。

## 7. 詳細設計への分け方
| 詳細設計 | 対象 |
|---|---|
| 画面遷移とテンプレート(#10) | `flow.ts` |
| 入力チェック | `validation.ts` |
| 貼り付け | `paste.ts` |
| 下書き | `draft.ts` |

## 8. v0.9.0 の追加(REQ-115。#269)
- `WizardState.team`(メンバーごとの文字列の入力)。`buildMatchMarkdown` が team ブロックを書き、`goNext` の入力チェックにメンバーの検査を含める。下書き(`draft.ts`)は team を保つ。
