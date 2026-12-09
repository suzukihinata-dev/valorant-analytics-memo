# 詳細設計: AI コピー・設定・公開 - 公開要件

Issue #26 (T-0026) / 親の基本設計: `docs/design/basic/ai-settings.md`
対象のモジュール: `src/publish/manifest.ts`

関数ごとのテストリスト(正常系 → 境界値 → 異常系の順)。1項目 = 1つの単体テスト。実装の Issue(下の表)でチェックを付ける。

## validateManifest

- [ ] 正しい manifest は空配列
- [ ] version が x.y.z でなければ誤り
- [ ] isDesktopOnly が true なら誤り
- [ ] id に「obsidian」を含めば誤り
- [ ] description が 250 字以上なら誤り
- [ ] description が動詞(英語の命令形)で始まらなければ誤り
- [ ] id が空なら誤り
- [ ] name が空なら誤り
- [ ] 複数の違反はすべて一覧にする

## missingRootFiles

- [ ] README.md・LICENSE・manifest.json が揃えば空配列
- [ ] 足りないものを返す
- [ ] サブフォルダのファイルはルートとみなさない

## findForbiddenImports

- [ ] `fs`・`path`・`os` などの Node.js の import を検出
- [ ] `electron` の import を検出
- [ ] `node:` プレフィックスの import を検出
- [ ] `require('fs')` も検出
- [ ] `obsidian` の import は許す
- [ ] 違反したファイル名と理由を返す

## 実装の Issue への分け方

| 実装 | 対象 | 項目数 |
|---|---|---|
| #71 | validateManifest | 9 |
| #72 | missingRootFiles・findForbiddenImports | 9 |
