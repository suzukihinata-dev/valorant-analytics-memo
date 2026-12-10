# 詳細設計: ダッシュボードの改善とメンバーのスコアボード(v0.9.0)

要件: REQ-110〜115(親: #261 → #269 → #270)。実装タスク: T-0262(110)、T-0263(111)、T-0264(114)、T-0265(113)、T-0266(112)、T-0267(115)。

## REQ-110 スクロール位置の保持(`src/shell/dom.ts`)
- `keepScroll(el, draw)`: `el.scrollTop` を控え、`draw()` で描き直したあとに戻す。`renderDashboard` と `renderGraphView` の本体を包む。
- テストリスト: 描き直しでスクロールが戻らない(`replaceChildren` が scrollTop を 0 に戻すモックで確かめる)/ グラフ画面でも同じ。

## REQ-111 ヒートマップの勝利・ピック・ステージ(`src/graph/aggregate.ts`、`stats.ts`)
- 特徴量 ID: `win`、`agent:<エージェント名>`、`map:<マップ名>`。`metricValue` が扱う(win: VICTORY=1、DEFEAT=0、ほか null。agent/map: 一致=1、不一致=0、値なし=null)。
- `categoryMetrics(points)`: 試合にあるエージェント・マップから `{id,label}`(「ピック: 名前」「ステージ: 名前」)を並べる。`metricLabel(id, custom, points?)` で相関行列のラベルにも使う。
- ヒートマップの選択肢は、数値の特徴量 + 勝利 + ピック + ステージ(グループに分けて表示)。
- テストリスト: win の値/ピック・ステージの 0/1/ 候補の自動列挙 / 相関 1.00・-1.00 / ラベル。

## REQ-114 まとめのタイル(`dom.ts`)
- `summaryBox` を、`.mm-stat-tile`(`.mm-stat-value` 約2em、`.mm-stat-label`、差は `.mm-stat-diff` に緑/赤の矢印)に変える。ダッシュボードと「スコアの推移」で共通。

## REQ-113 絞り込み(`types.ts`、`aggregate.ts`、`stats.ts`、`refresh.ts`、`dom.ts`)
- `Filter.performance?: "all" | "out" | "under"`(なければ all)。保存・読み込みで検査する。
- `performanceOf(points, metrics): Map<MatchPoint, "out"|"under"|"even">`: `classifyCell` の strong 判定を使う(out: strong good が1つ以上かつ strong bad なし。under: 逆)。
- `applyDashboardFilter(points, filter, metrics)`(`stats.ts`): 期間 → ピック・ステージで絞った試合で平均・標準偏差を出し、そのうえで成績で絞る。
- UI: `.mm-filter` の中に `.mm-filter-row[data-row=period|pick|stage|perf]`(ラベル + `button.mm-chip`)、`button.mm-filter-reset`、`.mm-filter-count`(「N / 全M試合」)。期間の数値入力は `.mm-range-value`・`.mm-days-from`・`.mm-days-to` のまま。

## REQ-112 折れ線と棒・強調(`chart.ts`、`dom.ts`、`refresh.ts`)
- `DashboardState.trend.kind: "bar" | "line"`(初期 bar。保存・読み込みで検査)。切り替えは `button.mm-kind-toggle[data-kind]`。
- `buildChartModel` に `highlight?: boolean`。真のとき、`classifyCell` で strong good の点・棒に `outperform: true`。SVG: 点は半径 8(ふだん 5)で `mm-dot-out`、棒は `mm-bar-out`(枠線)。
- 重ね合わせは `buildOverlayModel(..., { kind })`。折れ線では特徴量ごとの線と点(アウトパフォームは大きい点)で描く。

## REQ-115 他のメンバーのスコアボード
- `src/core/team.ts`: `TeamMember`(name, agent, ps, k, d, a, trade, fb, plants, defuses, unknown[])、`parseTeam(body)`、`serializeTeam(members)`、`findTeamBlock(lines)`。1行 = `- key: 値 | key: 値`、`kda: k/d/a`、`?` は不明、知らないキー・読めない行は `unreadable` に分けて壊さない。
- `note.ts`: `MatchSection.teamBody?`、`renderMatchBlock(..., teamBody?)`、`replaceTeamBlock(noteText, n, body|null)`(scoreboard の次に書く。null で削除)。
- ウィザード: `WizardState.team?: TeamMemberInput[]`(各項目は文字列)、`validateTeamInput`(`team.<行>.<キー>` のエラー)、`toTeamMembers`、`teamToInput`。下書きは team があれば保持。
- 画面: 対戦結果の下に「他のメンバー」の表(行の追加・削除、`?` の不明)。閲覧モードは ` ```team ` のコードブロック処理で `table.mm-team` を描く。カードの「編集」で開くと team も入る(`kind: "block"`)。
- AI: `DayAiInput.matches[].team`(メンバー行の文章)を、各試合の対戦結果の下に「他のメンバー」として含める。
