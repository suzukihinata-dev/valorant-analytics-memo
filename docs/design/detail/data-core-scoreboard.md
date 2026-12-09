# 詳細設計: データ基盤 - scoreboard

Issue #14 (T-0014) / 親の基本設計: `docs/design/basic/data-core.md`
対象のモジュール: `src/core/scoreboard.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## parseScoreboard

- [ ] 1行1項目の `キー: 値` を読む
- [ ] `score: 13-2` を score_ally=13、score_enemy=2 にする
- [ ] `kda: 1/8/7` を k=1、d=8、a=7 にする
- [ ] 数値の項目を number、agent・map を文字列にする
- [ ] result が VICTORY/DEFEAT/DRAW 以外なら読めない行にする
- [ ] 空行は無視する
- [ ] 知らないキーの行を unknownLines に元の順で残す
- [ ] `キー: 値` の形でない行を unreadable に行番号(1 始まり)つきで返す
- [ ] `custom.<名前>: 数値` を custom に入れる
- [ ] Artifact 版の日本語キー(結果・スコア・K・D・A・ダメージ/R など)を読み、legacy を true にする

## serializeScoreboard

- [ ] F4-1 の順(result, score, agent, map, acs, kda, ...)で `キー: 値` を書く
- [ ] 空欄(undefined)の項目は書かない
- [ ] score_ally と score_enemy が揃えば `score: 13-2`
- [ ] k・d・a が3つ揃えば `kda: 1/8/7`(欠けていれば書かない)
- [ ] custom は `custom.<名前>: 値` で最後の標準項目の後に書く
- [ ] unknownLines は末尾にそのまま残す
- [ ] parseScoreboard の結果を戻すと元の本文と同じになる(往復)
- [ ] legacy で読んだ値も新形式のキーで書く

## normalizeDecimal

- [ ] `38.9` は 38.9
- [ ] 全角 `３８．９` は 38.9
- [ ] 「,」区切り `38,9` と全角 `３８，９` は 38.9
- [ ] 空文字と空白だけは null
- [ ] `abc` や `1.2.3` は null

## computeDerived

- [ ] rounds は score_ally + score_enemy
- [ ] rounds は合計 0 または score が欠けていれば null
- [ ] kd は k ÷ d を小数2桁に四捨五入
- [ ] d = 0 のとき kd は k
- [ ] k が欠けていれば kd は null

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #31 | parseScoreboard | 10 |
| #32 | serializeScoreboard | 8 |
| #33 | normalizeDecimal・computeDerived | 10 |
