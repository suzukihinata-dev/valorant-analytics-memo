---
name: testfirst-start
description: >
  This skill should be used when the user runs $testfirst-start or asks to
  "#18 に着手して", "このタスクを始めて", "次のタスクをやって", or "work on Issue N" in a
  repository using the test-first waterfall method. It assigns the Issue, creates the
  feature branch from develop, and starts the procedure for the Issue's phase.
---

<!-- testfirst-waterfall プラグインから自動生成（tools/build_codex_assets.py）。直接編集しない。 -->

# タスクへの着手

引数: ユーザーの依頼文から読み取る。

## 手順

1. 対象の Issue を決める。
   - 番号の指定がなければ、`gh issue list --assignee @me --state open` と、担当者なしの Open な Issue を示し、ユーザーに選んでもらう。
2. Issue を読む（`gh issue view <番号> --json number,title,body,labels,milestone,assignees,state`）。
   - ラベル `ops`（人の作業）・`decision`（人の判断）の Issue には着手しない。人が行うものであることを伝え、`decision` なら問いと選択肢を示して判断を求める。
   - 他の人が担当している場合は、着手せずにユーザーに確認する。
   - ラベル `phase:*` がなければ、ユーザーに確認して付ける。
3. 依存を確認する。親 Issue（`gh api repos/{owner}/{repo}/issues/<番号>/parent`）の成果物（設計書、先に書いたテスト）が develop にあるか確かめる。なければ止めて報告する。
   - 「blocked by」（`gh api repos/{owner}/{repo}/issues/<番号>/dependencies/blocked_by`）と本文の `依存: #N` に、未完了の Issue があれば着手せず、何を待っているかを報告する。
   - IMP に着手する場合は、親の DD の PR がレビューのゲートを満たしているかも確かめる（`testfirst-workflow` スキルの `references/review.md`）。満たしていなければ止めて報告する。PR にラベル `review-deferred` があれば、レビューはまとめレビューに保留されているので、満たしたものとして扱う。
   - ラベル `blocked-by-upstream`（上流待ち）が付いている場合は、親 Issue が完了し、そのゲートを満たしているかを確かめる。満たしていなければ着手せず、何を待っているかを報告する。満たしていれば、親の成果物（要件定義書・設計書）を読み、この Issue が受け持つ単位を決める（**分け直し**）。親の成果物の単位（機能のまとまり・モジュール・公開インターフェース）が複数あるなら、この Issue を1つ目の単位に書き直し、残りの単位を `$testfirst-new-task` で兄弟の Issue として起票する（同じ親、同じ Milestone、順序があれば依存も）。本文の空欄（設計書のパス、テストリストなど）を埋め、「上流完了後に確定」の文言を消し、ラベルを外す（`gh issue edit <番号> --remove-label blocked-by-upstream`）。親の finish で分け直し済みなら、空欄を埋めるだけでよい。
   - 実装（phase:imp）の Issue が上流待ちの仮 Issue だった場合（v0.6 以前の `plan` が作ったもの）は、着手しない。`gh issue close <番号> --reason "not planned"` で閉じる案を示し、親の詳細設計の finish で起票し直す。
4. Milestone を確認する。未設定、または目標の「対象の工程」に Issue の工程が含まれない場合は、`$testfirst-triage` の規則で付け先の候補を出し、ユーザーの確認を得て付ける。タスクIDの方式が `milestone`（旧方式）の場合は、着手後に Milestone を変えない。
5. `.testfirst-waterfall.json` の `test_command` を develop の状態で一度実行し、コマンドが動き、既存のテストが Green であることを確かめる。
   - コマンドが実行できない場合は、着手せずにユーザーに報告する（未設定なら Claude Code の `/testfirst-waterfall:setup` の更新モードを提案する）。
   - 既存のテストが Red の場合は、その状態をユーザーに報告し、続けるか確認する。
6. 担当になる：`gh issue edit <番号> --add-assignee @me`
7. ブランチを切る。
   ```bash
   git fetch origin
   git switch -c feature/<タスクID>-<短い英語名> origin/develop
   ```
   ST の修正なら base は `origin/release/<バージョン>`。
8. `testfirst-workflow` スキルを読み、`references/phases.md` のこのフェーズの節に従って作業を始める。
   - IMP の場合は `references/tdd-loop.md` の二重ループで進める。最初の一手は「テストリストから1項目選び、失敗するテストを1つ書く」。
9. 作業が終わったら `$testfirst-finish` を実行する。
