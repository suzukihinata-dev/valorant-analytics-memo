# 詳細設計: ノートの構成の変更 - 試合の比較モデルと Day の画面・カードの図示

Issue #228 (T-0228) / 親の基本設計: `docs/design/basic/view-graph.md`、`docs/design/basic/obsidian-shell.md`
対象のモジュール: `src/view/card.ts(buildMatchCompare)`、`src/shell/dom.ts(renderCard の比較、renderDayForm)`、`styles.css`、`src/main.ts`(Day の画面・コマンド・カードの比較の接続)
親の変更要求: #223(REQ-015, 016, 048)。

## buildMatchCompare(dayPoints, matchNumber, custom = [])

- 指標は `["ps", "kd", "dmg_r", "ability_r", "trade_r", "assist_r"]`(レーダーの初期の軸と同じ)。表示名は `allMetrics(custom)` から。
- `target` は `dayPoints` の `matchNumber` の試合。各指標の行 `{ id, label, value, dayAvg, diff, unknown }`:
  - `value` = `target` の `metricValue`(試合がなければ null)。
  - `dayAvg` = `dayPoints` の値のある試合の平均(1つもなければ null)。
  - `diff` = `value`・`dayAvg` がどちらもあれば `value − dayAvg`、なければ null。
  - `unknown` = `value` が null で、`target.values.unknown` にその指標のキー(`kd` は `k` か `d`)があるとき true。
- `radar` = `buildRadarModel(dayPoints, { metrics, recent: 1, match: "<target のパス>#<N>" })` から、系列を「Dayの平均」(`all`)と「この試合」(`match`、`target` があるときだけ)の2つにしたもの(ラベルは「Dayの平均」「この試合」)。

## renderCard の比較(第4引数 `compare`)

- `compare` があるとき、カード(`.mm-card`)の後ろに `div.mm-compare` を足す。`compare` がなければ今までどおり。
- `div.mm-compare` の中: 見出し「この試合と Day の平均」、`table.mm-compare-table`(列: 指標、この試合、Dayの平均、差。行は `compare.rows`)、`div.mm-compare-radar`(`renderRadarSvg(compare.radar)` と、系列ごとの `span.mm-radar-legend-item.mm-radar-<key>` の凡例)。
- セルの表示: 値は `formatTick`。値がなければ、不明(`unknown`)なら「不明」、そうでなければ「−」。差は `+`・`-` の符号つき(0 は `+0.0`)で、なければ「−」。

## renderDayForm(el, kind, templates, fields, references, handlers)

- `div.mm-day-form` の中に、参考の欄 `div.mm-day-reference` と、入力の欄 `div.mm-day-fields` を並べる(広い画面では左右、狭い画面では参考が上)。
- 参考の欄: `references` の1件ごとに `div.mm-day-ref-item`(見出し `div.mm-label` に `title`、本文 `div.mm-day-ref-text` に `text`。改行を保つ)。1件もなければ「参考にできる記録はまだありません」(`p.mm-day-ref-empty`)。
- 入力の欄: `templates` の `kind`(`briefing`/`analysis`)のステップの欄を、`renderWizardStep` と同じ複数行のテキスト欄(list は1行1項目で行頭の「- 」は取り除く)で出す。入力のたびに `handlers.onChange(新しい fields)`。見出しは、ステップの見出し(「ブリーフィング」「分析」)。最後に「保存」(`button.mm-save`)で `handlers.onSave()`。
- 欄の描画は `renderWizardStep` の欄の部分と共通の関数(`renderFieldBoxes`)にする。

## main.ts の接続(単体テストの対象外。手元で確認する)

- 「新しいDayを始める」: ノートを作ったあと、`renderDayForm`(briefing)の `Modal` を開く。参考は `buildDayReferences("briefing", 前のDayの本文, null)`、保存は `saveDaySection(…, "briefing", …)`。
- 「Dayの分析を書く」: 現在の Day のノートについて `renderDayForm`(analysis)の `Modal` を開く。参考は `buildDayReferences("analysis", null, この Day の本文)`、保存は `saveDaySection(…, "analysis", …)`。
- 欄の初期値は空(書き直すと同じ節を置き換える)。
- scoreboard ブロックのカード: そのノートの Day の試合(`collectPoints`、同じパス)が2試合以上あるとき、`buildMatchCompare` の結果を `renderCard` の第4引数に渡す。

## buildMatchCompare のテストリスト

- [ ] 指標の順が ps・kd・dmg_r・ability_r・trade_r・assist_r で、表示名がつく [T-0228]
- [ ] `value`・`dayAvg`・`diff` を計算し、`dayAvg` は値のある試合だけの平均 [T-0228]
- [ ] 値のない指標は `value`・`dayAvg`・`diff` が null で、`unknown` は不明のときだけ true(`kd` は k か d) [T-0228]
- [ ] `radar` に「Dayの平均」と「この試合」の2系列があり、各軸は Day の最大値が100% [T-0228]
- [ ] 該当する試合がなければ `value` はすべて null で、`radar` に「この試合」の系列がない [T-0228]

## renderCard(比較)のテストリスト

- [ ] `compare` があれば、カードの後ろに `.mm-compare`(見出し、比較表、レーダー、凡例)を出す [T-0228]
- [ ] 比較表の行と列(指標・この試合・Dayの平均・差)と、値・差の書式(符号つき、値なしは「−」、不明は「不明」) [T-0228]
- [ ] レーダーに「Dayの平均」と「この試合」の polygon が描かれ、凡例が出る [T-0228]
- [ ] `compare` がなければ `.mm-compare` を出さない(今の動作) [T-0228]

## renderDayForm のテストリスト

- [ ] 参考の欄に `references` の見出しと本文を出し、本文の改行を保つ [T-0228]
- [ ] 参考が1件もなければ「参考にできる記録はまだありません」を出す [T-0228]
- [ ] `kind` のステップの欄(briefing は前回までの反省・このDayで意識すること、analysis は良かった点・課題・次のDayで試すこと)を複数行のテキスト欄で出し、初期値を表示する [T-0228]
- [ ] 入力で `onChange` が新しい fields で呼ばれる(list は空行を捨て、行頭の「- 」を取る) [T-0228]
- [ ] 「保存」ボタンで `onSave` が呼ばれる [T-0228]
- [ ] テンプレートに欄を足す・減らすと、画面の欄もそれに従う [T-0228]

## styles.css のテストリスト

- [ ] `.mm-day-form`・`.mm-day-reference`・`.mm-compare` があり、狭い画面では1列になり、固定の色を書かない [T-0228]

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| (T-0228 の IMP) | card.ts(buildMatchCompare)、dom.ts(比較・renderDayForm)、styles.css、main.ts | 19 |
