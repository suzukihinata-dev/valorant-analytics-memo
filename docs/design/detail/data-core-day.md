# 詳細設計: データ基盤 - Day の採番とノート名

Issue #5 (T-0005) / 親の基本設計: `docs/design/basic/data-core.md`
対象のモジュール: `src/core/day.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## parseDayNumber

- [ ] `Day 12.md` から 12 を返す
- [ ] `Day 1.md` から 1 を返す
- [ ] フォルダつきのパス `試合メモ/Day 5.md` は最後の要素で判定して 5
- [ ] `Day 0.md` は null(1 以上のみ)
- [ ] 小文字 `day 1.md` は null
- [ ] 拡張子が違う `Day 1.txt` と `Day 1.md.bak` は null
- [ ] 数字以外 `Day x.md` と `Day.md` は null

## nextDayNumber

- [ ] 空の一覧は 1
- [ ] `Day 1.md`・`Day 2.md` なら 3
- [ ] 欠番があっても最大番号 + 1(`Day 1.md`・`Day 3.md` は 4)
- [ ] Day と関係のない名前は無視する
- [ ] 順不同でも最大番号で決める

## dayNoteName

- [ ] 1 は `Day 1.md`
- [ ] 12 は `Day 12.md`
- [ ] 0・負の数・小数は RangeError

## newDayNoteContent

- [ ] 先頭行は `記入日時: YYYY-MM-DD HH:mm`(ローカル時刻)
- [ ] 月・日・時・分は 0 埋めの2桁
- [ ] 先頭行以外に Day 番号を含めない
- [ ] 末尾は改行で終わる

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #28 | parseDayNumber・dayNoteName | 10 |
| #29 | nextDayNumber・newDayNoteContent | 9 |
