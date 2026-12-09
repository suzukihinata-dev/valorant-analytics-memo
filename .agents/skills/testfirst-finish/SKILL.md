---
name: testfirst-finish
description: >
  This skill should be used when the user runs $testfirst-finish or asks to
  "PR を出して", "このタスクを完了して", "ゲートを確認して", or "wrap up this Issue" in a
  repository using the test-first waterfall method. It checks the phase gate, pushes the
  feature branch, and opens a pull request that closes the Issue.
---

<!-- testfirst-waterfall プラグインから自動生成（tools/build_codex_assets.py）。直接編集しない。 -->

# 完了（ゲートの確認と PR 作成）

引数: ユーザーの依頼文から読み取る。

## 手順

1. 対象の Issue を決める。引数がなければ、現在のブランチ名 `feature/<タスクID>-...` の Issue 番号を使う。
2. フェーズのゲートを確認する（`testfirst-workflow` スキルの `references/phases.md`）。各項目を実際に実行して確かめ、結果を記録する。
   - 共通：`.testfirst-waterfall.json` の `test_command` で全テストを実行して Green。
   - IMP：`grep -rn "<タスクID>" tests/` で pending の印が残っていない。Issue 本文の「外側のテスト」欄に挙がったテストにも、pending の印（理由が他のタスクIDのままのものを含む）が残っていない。Issue 本文のテストリストがすべてチェック済み。
   - REQ / BD：先に書いたテストが pending として扱われ、失敗にならない。対応表の確認（REQ ↔ 受入テスト、IF ↔ 結合テスト）。
   - REQ / BD / DD：**分け直しの検査** `python3 "$(git rev-parse --show-toplevel)/.agents/skills/testfirst-workflow/scripts/milestone_scan.py" split-check <番号>` が exit 0 で通る。子の Issue が仮のまま（本文に「上流完了後に確定」）なら、この Issue の成果物（要件定義書・基本設計書・詳細設計書）の単位に合わせて、1つ目の単位に書き直し、残りを `$testfirst-new-task` で起票する。仮の Issue があるだけでは、子を起票したことにならない。
   - DD：IMP の Sub-Issue を、テストリスト10項目以内ごとに起票済み（順序があれば依存も登録）。レビューのゲートは PR を作ったあとに扱う（手順5）。
3. 満たしていない項目があれば、PR を作らずに一覧で報告し、続けて直すかユーザーに聞く。
4. すべて満たしていれば、push して PR を作る（`references/github-ops.md` の「Pull Request」）。
   - base：通常は `develop`。ST の修正は `release/<バージョン>`。
   - タイトル：`<type>(<タスクID>): <内容>`
   - 本文：`Closes #<番号>`、変更内容、ゲートの確認結果
5. `achieve` の自律実行の中で呼ばれた場合は、このステップを行わない（レビューはまとめレビューに記録する。`references/review.md` の「まとめレビュー」）。それ以外で、DD の PR で `review` が `self` の場合は、`testfirst-workflow` スキルの `references/review.md` のセルフレビューのコメントを PR に投稿する。チェックは付けず、ユーザーに確認とチェックを頼む。`approve` の場合は、他のメンバーにレビューを依頼するよう伝える。
6. CI の結果を待つ：`gh pr checks <PR番号> --watch`
   - 手元のゲートでは通ったのに CI で落ちた場合は、まず実行環境の違い（言語の版、OS、環境変数、DB の有無）を疑う。CI のログで原因を確かめ、コードを直すか、版の違いなら `setup` の更新モード（§2 の4）を提案する。
   - チェックが1つもない場合は「CI Green」を満たしたと書かず、Test ワークフローがないことを報告し、Claude Code の `/testfirst-waterfall:setup` の更新モードを提案する。
   - 失敗した場合は、ログ（`gh run view <run-id> --log-failed`）を読んで原因を報告し、直すかユーザーに聞く。
7. PR の URL と CI の結果を報告する。マージは人のレビュー後に行う。自分ではマージしない。例外は、ユーザーに明示的に頼まれた場合と、`$testfirst-achieve` の自律実行（Milestone の指定がその範囲のマージの許可。CI が Green のときだけ、ラベル `review-deferred` を付けて merge commit でマージする）。
