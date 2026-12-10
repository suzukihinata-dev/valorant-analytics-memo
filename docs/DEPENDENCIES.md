<!-- このファイルは .github/workflows/sync-tasks.yml が自動生成します。手で編集せず、GitHub Issue を操作してください。 -->

# 依存関係

Open な Milestone（目標）ごとの依存関係です。閉じた Milestone は描きません。

- 実線 `A --> B`：B は A の Sub-Issue（REQ → BD → DD → IMP の親子）
- 点線 `A -.-> B`：B は A の完了待ち（GitHub の「blocked by」、または本文の `依存: #A`）
- 色：緑＝完了（✓）／黄＝作業中（担当者あり）／灰の破線＝待ち（上流待ち、または親か依存先が未完了）／青＝着手できる／白の点線＝別の Milestone の Issue／橙の破線＝分け直し待ち（親は完了したが中身が仮のまま。start で確定して分け直す）、または規則に反する実装の仮 Issue
- Sub-Issue と「blocked by」の付け外しだけでは再生成されません。次に Issue が変わったとき（ラベル・担当・本文など）か、毎日の定期実行で反映されます。

## v0.2.0 入力画面の改善

Issue がありません。`/testfirst-waterfall:plan`（Codex は `$testfirst-plan`）で分解してください。

## 要件を確定させる

Issue がありません。`/testfirst-waterfall:plan`（Codex は `$testfirst-plan`）で分解してください。
