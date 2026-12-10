# 詳細設計: ノートの構成の変更 - データ基盤・新ウィザード・テンプレート・コマンド

Issue #226 (T-0226) / 親の基本設計: `docs/design/basic/data-core.md`、`wizard.md`、`ai-settings.md`、`obsidian-shell.md`
対象のモジュール: `src/core/note.ts`、`src/wizard/types.ts`・`flow.ts`・`draft.ts`、`src/settings/settings.ts`、`src/shell/commands.ts`
親の変更要求: #223(REQ-010, 012, 014, 015, 016, 017, 022, 080)。

## 変更の内容

### note.ts(Day の節と試合ブロック)
- 見出しの検出は既存の `level2Headings`(コードブロックの外だけ)を使う。節の見出しは `## <heading>`(末尾の空白は無視、完全一致。`## 分析時間` は `分析` ではない)。
- `getDaySection(text, heading)`: 見出しから次の `## ` 見出し(なければ末尾)までの行を、前後の空白を除いて返す。なければ `""`。
- `setDaySection(text, heading, markdown)`: 本文は `markdown` の前後の空白を除いたもの。節があれば、見出し行から次の見出しの手前までを `## <heading>`・本文・空行 に置き換える。なければ追加する。`ブリーフィング` は最初の `## ` 見出しの前(見出しが1つもなければ末尾)、それ以外は末尾。追加のときは前の内容との間に空行を1つ置く。置き換え・追加以外の部分は変えない(改行コードの CRLF も保つ)。
- `getMatchReflections(text)`: `splitMatches` の各試合から、`### 振り返り` の行の次から、次の `#`〜`###` の見出しかコードブロックの手前までを、前後の空白を除いて返す。本文が空・見出しがない試合は含めない。
- `renderMatchBlock(n, scoreboardBody, reflection)`: `## n戦目`、`### 試合結果`、scoreboard ブロック、空行、`### 振り返り`、本文。`reflection` が空(空白だけ)なら `### 振り返り` は出さない。末尾は改行1つ。

### types.ts・flow.ts(画面の順・テンプレート・Markdown)
- `StepId` は `info | briefing | result | reflection | analysis | confirm`(`freeform` を廃止)。`STEP_ORDER` は `info → result → reflection → confirm`(`briefing`・`analysis` は Day の画面のテンプレート用の ID)。
- `defaultTemplates()`: `info`(試合の情報、欄なし)、`briefing`(ブリーフィング: `reflection`「前回までの反省」list、`focus`「このDayで意識すること」list)、`reflection`(振り返り: `review`「振り返り」text)、`analysis`(分析: `good`「良かった点」、`issues`「課題」、`next`「次のDayで試すこと」、いずれも list)の順。
- `buildMatchMarkdown(state, templates)`: `reflection` のテンプレートの欄から振り返りの本文を作り(単独の欄は本文そのまま、それ以外は `#### 見出し` と中身。入力した文章は箇条書きに変えず、そのまま保つ。ただし貼った文章の `#` 見出しは、節(`### 振り返り`)の区切りと混ざらないよう、`nestHeadings` で `####`(欄の見出しの下は `#####`)以下に下げる。T-0389)、`renderMatchBlock` で出す。`suggestionsFromPrevious` は廃止する。
- `buildDayMarkdown(step, fields, templates)`: そのステップのテンプレートの欄を、`#### 見出し` と入力した文章(欄の種類 list・text によらず、箇条書きに変えずそのまま)にして空行でつなぐ(欄が1つなら見出しなし)。貼った文章の `#` 見出しは、`## 分析` などの節の区切りと混ざらないよう、`nestHeadings` で `###`(欄の見出し `####` の下は `#####`)以下に下げる。コードブロックの中は変えない。すべて空なら `""`。
- `buildDayReferences(kind, prevDayText, thisDayText)`: `briefing` は 前のDayの分析(`## 分析`。なければ旧形式の最後の試合の `### 分析`)と 前のDayの各試合の振り返り、`analysis` は このDayの各試合の振り返り。振り返りは `N戦目` の行と本文を空行でつなぐ。空のものは含めない。
- `draft.ts(load)`: 下書きの画面(`state.step`)が `STEP_ORDER` にない(旧版の `briefing`・`analysis`・`freeform`)ときは、読まなかったことにする(null)。

### settings.ts(loadSettings)
- 保存済みのテンプレートを、`info`・`briefing`・`reflection`・`analysis` の順に整える。保存済みにあるステップはその内容を保ち、ないステップは初期値で補い、そのほかのステップ(`freeform` など)は取り除く。
- 保存済みの欄の表示名が旧版の初期値と完全に同じものは、新しい名前にする(「この試合で意識すること」→「このDayで意識すること」、「次の試合で試すこと」→「次のDayで試すこと」)。ユーザーが変えた名前は保つ。

### commands.ts
- `commandDefinitions()` は 新しいDayを始める(`start-new-day`)、今のDayに試合を足す(`add-match-today`)、試合を記録(`record-match`)、Dayの分析を書く(`write-day-analysis`)、スコアの推移を開く(`open-score-graph`)、現在のDayをAI用にコピー(`copy-day-for-ai`)の順。
- `saveDaySection(store, path, kind, fields, settings)`: `buildDayMarkdown` が空なら何もしない。空でなければ `store.process` で `setDaySection(text, "ブリーフィング"|"分析", markdown)` を適用する。
- `saveMatch(append)` は新しい構成の試合を末尾に追加する(`buildMatchMarkdown` の結果。`replace` は今までどおり)。

## note.ts のテストリスト

- [x] `getDaySection` が節の本文を返し、なければ `""`。完全一致で `## 分析時間` は `分析` ではない [T-0226]
- [x] `getDaySection` はコードブロック内の `## ` を見出しとみなさない [T-0226]
- [x] `setDaySection` はブリーフィングを最初の `## ` 見出しの前に、見出しがなければ末尾に入れる [T-0226]
- [x] `setDaySection` は分析などを末尾に追加し、前との間に空行を1つ置く [T-0226]
- [x] `setDaySection` は節があれば置き換え、重複させない。ほかの節と試合は変えない [T-0226]
- [x] `setDaySection` は複数行の本文と、前後の空白を除いた本文を扱う [T-0226]
- [x] `setDaySection` は CRLF のノートの改行を保つ [T-0226]
- [x] `getMatchReflections` が試合ごとの振り返りを返し、空の試合・旧形式の試合は含めない [T-0226]
- [x] `getMatchReflections` は振り返りの中の `#### ` 見出しを本文に含める [T-0226]
- [x] `renderMatchBlock` が 試合結果・振り返り の順に出し、振り返りが空なら `### 振り返り` を出さない [T-0226]
- [x] `renderMatchBlock` の出力を `splitMatches` が読み、scoreboard の本文を取り出せる [T-0226]

## wizard のテストリスト

- [x] `STEP_ORDER` が `info → result → reflection → confirm` で、`goNext`・`goBack` がそれに従う [T-0226]
- [x] `defaultTemplates()` が info・briefing・reflection・analysis の順で、欄の id・表示名・kind が設計どおり [T-0226]
- [x] `buildMatchMarkdown` が `## N戦目` / `### 試合結果` / `### 振り返り` の順で出力し、振り返りが空なら振り返りの見出しを出さない [T-0226]
- [x] `buildDayMarkdown` が `#### 見出し` と箇条書きを作り、空の欄を出さず、すべて空なら `""` [T-0226]
- [x] `buildDayReferences` が briefing・analysis それぞれの参考の欄を作り、空は含めず、旧形式の前の Day は最後の試合の `### 分析` を使う [T-0226]
- [x] `createDraftManager.load` は旧版の画面(`freeform` など)の下書きを null にする [T-0226]

## settings・commands のテストリスト

- [x] `loadSettings` が保存済みのテンプレートを4ステップの順に整え、足りないステップを補い、`freeform` を取り除き、保存済みの内容を保つ [T-0226]
- [x] `loadSettings` が旧版の初期の表示名を新しい名前にし、ユーザーが変えた名前は保つ [T-0226]
- [x] `commandDefinitions()` が6つのコマンドを順に返し、id は重複しない [T-0226]
- [x] `saveDaySection` がノートの節を置き換え(なければ追加し)、空のときは何もしない [T-0226]
- [x] `saveMatch(append)` が新しい構成の試合を末尾に追加する [T-0226]

IMP では、意味が変わる既存の単体テスト(旧 `STEP_ORDER`・旧テンプレート・旧 Markdown・`suggestionsFromPrevious`・5つのコマンド)を新しい項目に置き換える。

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0226 の IMP) | note.ts・types.ts・flow.ts・draft.ts・settings.ts・commands.ts | 31 |
