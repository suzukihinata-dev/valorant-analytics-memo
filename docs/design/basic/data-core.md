# 基本設計: データ基盤(data-core)

Issue #4 (T-0004) / 親の要件: #3 `docs/requirements/match-memo-plugin.md`
対象の要件: REQ-001〜004、033、040〜043、091〜093

## 1. 責務
プラグインのほかのモジュール(ウィザード #7、表示とグラフ #8、AI コピー・設定 #9)が共通で使う、**Obsidian に依存しない純粋な TypeScript の層**。
- Day の採番とノート名(F1)
- scoreboard ブロックの解析・保存・自動計算(F4-1、F4-2、F4-5)
- ノート本文からの試合の切り出しと、1試合・1ブロックだけの書き換え(F3、F5-1)
- Vault への入出力の抽象(`NoteStore`)

Obsidian の `Vault`・`TFile` は `NoteStore` の実装(別モジュール)に閉じ込める。core は Node.js・Electron・Obsidian のどれも import しない(REQ-090)。テストは `NoteStore` をメモリ上の実装に差し替えて行う。

## 2. 構成
| ファイル | 内容 |
|---|---|
| `src/core/types.ts` | 型(`ScoreboardValues`、`ParsedScoreboard`、`DerivedValues`、`MatchSection`、`NoteStore`) |
| `src/core/day.ts` | Day の採番、ノート名、新しい Day の初期本文 |
| `src/core/scoreboard.ts` | scoreboard の解析・保存・小数の正規化・自動計算 |
| `src/core/note.ts` | 試合の切り出し、Markdown の出力、ブロックの置換、`NoteStore` を使った読み書き |

## 3. 公開インターフェース
シグネチャはスタブ(`src/core/*.ts`)が正。本体は未実装で、呼ぶと `未実装` の例外を投げる。

| 関数 | 責務 | 要件 |
|---|---|---|
| `parseDayNumber(fileName)` | `Day N.md` から N。それ以外は `null` | REQ-001 |
| `nextDayNumber(names)` | 最大番号 + 1(なければ 1)。欠番は埋めない。日付は使わない | REQ-001, 004 |
| `dayNoteName(n)` | `Day N.md` | REQ-002 |
| `newDayNoteContent(date)` | 先頭に記入日時を置く初期本文 | REQ-003 |
| `parseScoreboard(body)` | ブロック本文を読む。`キー: ?` は不明として `values.unknown` に入れ(`score: ?` は score_ally・score_enemy、`kda: ?` は k・d・a)、`unreadable` にしない。知らないキーは `unknownLines` に保持、読めない行は `unreadable`(行番号つき)、日本語キーなら `legacy` | REQ-040〜043 |
| `serializeScoreboard(values, unknown?)` | 値がなく `values.unknown` に入っているキーは `キー: ?` で書く(値があれば値が優先。`score`・`kda` は構成する値のどれかが不明のとき `score: ?`・`kda: ?`)。F4-1 の順(`result`、`score`、`agent`、`map`、`ps`、`acs`、`kda`、`trade`、`econ`、`fb`、`plants`、`defuses`、`dmg_r` 以降)で `キー: 値`。`trade`(トレード数)を新しく扱う。空欄は書かない。`score` は `味方-敵`、`kda` は `K/D/A`。unknown は末尾に残す | REQ-040, 041 |
| `normalizeDecimal(input)` | 全角数字・「,」区切りを半角の小数にする。数値でなければ `null` | REQ-036(表示側 #7 が使う) |
| `computeDerived(values)` | ラウンド数(0 や未入力は `null`)、K/D(d=0 は k、小数2桁)。保存しない | REQ-033 |
| `splitMatches(text)` | `## N戦目` から次の `##` 見出しまでに分け、最初の scoreboard ブロックだけを取る | REQ-050 |
| `renderMatchSection(n, sections, body)` | 旧形式(Artifact 版と同じ見出し構成)の Markdown。旧形式の読み込み用に残す | REQ-022 |
| `renderMatchBlock(n, body, reflection)` | 新しい構成の試合: `## N戦目` / `### 試合結果`(scoreboard ブロック)/ `### 振り返り` | REQ-022 |
| `getDaySection(text, heading)` | `## <heading>` の節の本文(コードブロック内の `## ` は見出しとみなさない)。なければ空文字 | REQ-015, 016, 017 |
| `setDaySection(text, heading, md)` | Day の節を置き換える(なければ追加。`ブリーフィング` は最初の `## ` 見出しの前、ほかは末尾。ほかの部分は変えない) | REQ-015, 016 |
| `getMatchReflections(text)` | 各 `## N戦目` の `### 振り返り` の本文 | REQ-012, 016 |
| `replaceScoreboardBlock(text, n, body)` | N戦目のブロックだけを置換。ほかは 1 文字も変えない | REQ-046, 091 |
| `loadMatches(store, folder)` | サブフォルダを含めて読み、Day 番号順・ノート内の上からの順に返す | REQ-050, 051 |
| `saveMatchSection(store, path, n, text)` | `store.process` で N戦目だけを書き換える | REQ-093 |

## 4. 依存関係
- 内部: `scoreboard.ts` と `note.ts` は `types.ts` に依存。`note.ts` は `scoreboard.ts` を使わない(ブロックの中身は解釈せず、文字列として扱う)。
- 外部: なし。`NoteStore` の実装(Obsidian の `Vault`)は別モジュール。
- 利用側: #7 ウィザード、#8 表示とグラフ、#9 AI コピー・設定は、この層だけを通じてノートを読み書きする。

## 5. エラーの扱い
- 解析は**例外を投げず**、読めなかった行を `unreadable` に返す(カードに「読めない行があります(N行目)」を出す。REQ-042)。
- 範囲外・必須欠けは解析では検査しない(検査は入力側 #7 の責務)。欠けた値は `undefined` のまま保つ(REQ-052)。
- `saveMatchSection` で対象の試合が見つからないときは `Error` を投げる(呼び出し側が通知する)。
- `store.process` の中の更新関数は純粋関数にする(再実行されても結果が同じ)。

## 6. テスト
- 結合テスト: `tests/integration/data-core.test.ts`(13 関数すべてに1つ以上。pending、理由は T-0004。実装の Issue で印を外す)。
- 型チェック: `npm run typecheck`(スタブを含めて通る)。

## 7. 詳細設計への分け方
| 詳細設計 | 対象 |
|---|---|
| Day(#5) | `day.ts` |
| scoreboard | `scoreboard.ts` |
| ノート | `note.ts`、`NoteStore` の使い方 |

## 9. v0.9.0 の追加(REQ-115。#269)
- `team.ts`(新規): 他のメンバーのスコアボード `TeamMember`、`parseTeam`・`serializeTeam`・`findTeamBlock`・`validateTeamInput`・`toTeamMembers`・`teamToInput`。ブロックは `### 試合結果` の中、scoreboard ブロックの次の ` ```team `(1人1行、`- name: … | agent: … | ps: … | kda: k/d/a | …`、`?` は不明)。
- `note.ts`: `MatchSection.teamBody`、`renderMatchBlock` の team 引数、`replaceTeamBlock`。
