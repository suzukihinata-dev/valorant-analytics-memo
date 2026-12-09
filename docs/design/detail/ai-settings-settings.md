# 詳細設計: AI コピー・設定・公開 - 設定

Issue #25 (T-0025) / 親の基本設計: `docs/design/basic/ai-settings.md`
対象のモジュール: `src/settings/settings.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## defaultSettings

- [ ] 保存先は `試合メモ/`
- [ ] 移動平均はオフ
- [ ] templates は defaultTemplates()
- [ ] 依頼文は defaultInstruction()

## loadSettings / saveSettings

- [ ] 保存した設定を復元する
- [ ] 保存がなければ初期値
- [ ] 壊れた項目(型が違う)は初期値で補う
- [ ] 足りない項目は初期値で補う
- [ ] ほかのキー(下書き・グラフの状態)を壊さない
- [ ] save は元の設定を変更しない

## addField

- [ ] 指定したステップの末尾に欄を足す
- [ ] 元の設定を変更しない
- [ ] 新しい欄の id は重複しない

## removeField

- [ ] 指定した欄を消す
- [ ] 元の設定を変更しない
- [ ] 存在しない id なら何も変えない

## renameField

- [ ] 欄の表示名を変える
- [ ] 元の設定を変更しない

## moveField

- [ ] 欄を指定した位置に移す
- [ ] 範囲外の位置は端に丸める
- [ ] 元の設定を変更しない
- [ ] 存在しない id なら何も変えない

## resetTemplates

- [ ] 各ステップの欄を初期値に戻す
- [ ] templates 以外(保存先・依頼文)は変えない

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #67 | defaultSettings・loadSettings / saveSettings | 10 |
| #68 | addField・removeField・renameField | 8 |
| #69 | moveField・resetTemplates | 6 |
