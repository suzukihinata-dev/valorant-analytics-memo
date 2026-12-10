# 詳細設計: ノートの構成の変更 - Day の AI 用コピー

Issue #227 (T-0227) / 親の基本設計: `docs/design/basic/ai-settings.md`
対象のモジュール: `src/ai/prompt.ts`、`src/ai/copy.ts`
親の変更要求: #223(REQ-070, 071, 072, 017)。前の Day の分析 → この Day のブリーフィング → 各試合の対戦結果と振り返り → この Day の分析 の順にまとめる。旧形式の Day も扱う。

## collectDayAiInput(prevDayText, dayText)

`DayAiInput = { prevAnalysis, briefing, matches: { matchNumber, scoreboard, reflection }[], analysis }`。

- `briefing`: `dayText` の `## ブリーフィング`(`getDaySection`)。なければ、旧形式として、最初の試合の `### ブリーフィング`(`extractTexts` の `briefing`)。それもなければ `""`。
- `analysis`: `dayText` の `## 分析`。なければ `""`(旧形式の `### 分析` は、`analysis` ではなく各試合の `reflection` として扱う)。
- `prevAnalysis`: `prevDayText` が null なら `""`。あれば `prevDayText` の `## 分析`、なければ旧形式として最後の試合の `### 分析`、それもなければ `""`。
- `matches`: `dayText` の試合(`splitMatches`)ごとに、`scoreboard` は scoreboard ブロックの本文(前後の空白を除く)、`reflection` は新形式の `### 振り返り`(`getMatchReflections`)、なければ旧形式の `### 分析`。どちらもなければ `""`。scoreboard ブロックのない試合も含める。

## buildDayAiText(input, instruction)

- 次の順に、中身のあるものだけを `\n\n` でつなぎ、末尾に改行1つ: 依頼文(空でなければ)、`## 前のDayの分析` と本文、`## このDayのブリーフィング` と本文、各試合(`## N戦目`、`### 対戦結果` と scoreboard、`### 振り返り` と本文。中身のないものは出さない)、`## このDayの分析` と本文。
- 前の Day のブリーフィングと振り返りは入れない。
- `defaultInstruction()` は、新しい構成に合わせた依頼文にする(前のDayの分析、このDayのブリーフィング、各試合の結果と振り返り、このDayの分析を踏まえて、良かった点・課題・次のDayで試すことを提案してほしい、という内容。「分析」「ブリーフィング」「対戦結果」「振り返り」を含む)。

## copyDayForAi(store, folder, day, instruction, clipboard)

- `loadMatches` ではなく、保存先の Day のノート(`parseDayNumber` でサブフォルダ込み)を読み、`day` と、その1つ前の Day(番号が `day` より小さい最大の Day)の本文を使う。`day` のノートがなければ Error(「Day N が見つかりません」)。
- `collectDayAiInput` → `buildDayAiText` でまとめて、クリップボードに1回書き、まとめた文章を返す。

## collectDayAiInput のテストリスト

- [x] 新形式: 前の Day の分析、ブリーフィング、各試合の対戦結果と振り返り、この Day の分析を取り出す [T-0227]
- [x] `prevDayText` が null なら `prevAnalysis` は `""` [T-0227]
- [x] 旧形式: ブリーフィングは最初の試合の `### ブリーフィング`、前の Day の分析は最後の試合の `### 分析`、各試合の振り返りは `### 分析` [T-0227]
- [x] 新形式と旧形式が混ざった前の Day・この Day でも取り出せる [T-0227]
- [x] scoreboard ブロックのない試合や、振り返りのない試合も含め、足りない項目は `""` [T-0227]

## buildDayAiText のテストリスト

- [x] 依頼文 → 前の Day の分析 → ブリーフィング → 各試合 → この Day の分析 の順に並べる [T-0227]
- [x] 中身のない節(分析なし・ブリーフィングなしなど)は出さず、依頼文が空なら先頭に空行を作らない [T-0227]
- [x] 前の Day のブリーフィングと振り返りは入れない [T-0227]
- [x] 各試合は `## N戦目` の下に 対戦結果・振り返り の順で、末尾は改行1つ [T-0227]
- [x] `defaultInstruction()` が新しい構成の言葉(分析・ブリーフィング・対戦結果・振り返り)を含む [T-0227]

## copyDayForAi のテストリスト

- [x] 新形式の Day を、前の Day の分析つきで1回でコピーし、まとめた文章を返す [T-0227]
- [x] 1つ前の Day は番号が小さい最大の Day(欠番があってもよい)で、最初の Day は前の分析なし [T-0227]
- [x] 旧形式の Day も、ブリーフィング・分析・対戦結果を含めてコピーする(今の動作を保つ回帰テスト)
- [x] Day が見つからなければ Error でコピーしない(今の動作を保つ回帰テスト)
- [x] サブフォルダの Day も対象になる [T-0227]

IMP では、意味が変わる既存の単体テスト(`copyDayForAi` の期待値、依頼文の初期値)を新しい項目に置き換える。旧形式の互換用の `extractTexts`・`buildAiText`・`previousMatch` は残す。

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0227 の IMP) | prompt.ts・copy.ts | 13 |
