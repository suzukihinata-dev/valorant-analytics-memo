---
name: "[BD] 基本設計"
about: モジュールのIFと結合テストを先に書く
labels: ["phase:bd"]
---

## 対象
- 親 Issue（要件）: #
- 基本設計書: docs/design/basic/<モジュール>.md

## 結合・システムテスト（先に書いて pending にする）
- [ ] tests/integration/...

## 完了条件（ゲート）
- [ ] インターフェースごとに結合テストがある
- [ ] インターフェースのスタブがビルドできる
- [ ] 詳細設計の Sub-Issue を起票した
