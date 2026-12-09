# 詳細設計: ウィザード - 入力チェック

Issue #17 (T-0017) / 親の基本設計: `docs/design/basic/wizard.md`
対象のモジュール: `src/wizard/validation.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## validateScoreboardInput

- [ ] 必須(result・score_ally・score_enemy・agent・acs・k・d・a)が空ならエラー
- [ ] 範囲外(score 31、acs 1000、k 100)はエラー
- [ ] agent が 31 文字以上ならエラー
- [ ] 数字でない値はエラー
- [ ] 整数の欄に小数 `1.5` はエラー
- [ ] 任意項目は空欄でもエラーにしない
- [ ] 任意項目の範囲外(dmg_r 1000)はエラー
- [ ] 全角数字・「,」区切りの小数を受け付ける
- [ ] エラーは欄のキーと理由を持つ
- [ ] すべて正しければ空配列

## toScoreboardValues

- [ ] 数値の欄を number にする
- [ ] 空欄は undefined
- [ ] 全角・「,」区切りの小数を数値にする(normalizeDecimal を使う)
- [ ] custom の欄を custom に入れる
- [ ] result を列挙の値にする

## checkConsistency

- [ ] VICTORY で score_ally ≤ score_enemy なら警告
- [ ] DEFEAT で score_ally ≥ score_enemy なら警告
- [ ] DRAW で score が等しくなければ警告
- [ ] 矛盾がなければ空配列
- [ ] score が欠けていれば警告しない

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #43 | validateScoreboardInput | 10 |
| #44 | toScoreboardValues・checkConsistency | 10 |
