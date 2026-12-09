---
name: "[REQ] 要件定義"
about: 要件と受入テストを先に書く
labels: ["phase:req"]
---

## 要件
- 要件定義書: docs/requirements/<要件名>.md

## 受入テスト（先に書いて pending にする）
- [ ] tests/acceptance/...

## 完了条件（ゲート）
- [ ] すべての要件に受入テストが1つ以上ある
- [ ] 受入テストはタスクIDつきの pending になっている
- [ ] 基本設計の Sub-Issue を起票した
