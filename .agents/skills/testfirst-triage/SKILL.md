---
name: testfirst-triage
description: >
  This skill should be used when the user runs $testfirst-triage or asks
  "Issue と Milestone を紐付けて", "紐付いていない Issue を探して", "Milestone の割り当てを点検して",
  "Backlog を整理して", or "link issues to milestones" in a repository using the test-first
  waterfall method. It scans open Issues and Milestones, finds Issues without a goal, Issues left
  in closed Milestones and Issues outside their Milestone's phase scope, proposes where each belongs,
  and moves them after approval.
---

<!-- testfirst-waterfall プラグインから自動生成（tools/build_codex_assets.py）。直接編集しない。 -->

# Issue と Milestone の紐付けの点検

引数: ユーザーの依頼文から読み取る。

## 考え方

- **Milestone は「目標」で、「対象の工程」を持つ**（説明の `## 対象の工程`。例：「設計を完了させる」なら 要件定義・基本設計・詳細設計）。Issue はその工程（ラベル `phase:*`）を対象にする目標に入れる。
- 付け先は次の順で決める。判定はスクリプトが行い、AI は結果を示して承認を得る。
  1. 親の Issue の目標が、この Issue の工程を対象にしているなら、それ。
  2. 同じ要件の木（根の REQ が同じ）の Issue が入っている目標のうち、工程が合うものが1つなら、それ。
  3. 工程が合う Open な目標が1つだけなら、それ。
  4. 複数あれば期限の近いものを仮に選び、「要確認」としてほかの候補も示す。
  5. 1つもなければ付けない。目標を作るか、既存の目標の「対象の工程」に追記するよう提案する。
- **完了した Issue は動かさない**（ARCHIVE.md の履歴を変えないため）。
- タスクIDが `T-` 方式なら、付け替えてもタスクIDは変わらない。旧方式（`R1-0012`）では着手済みの Issue の付け替えで ID が変わるので、`setup` の更新モードで `T-` 方式への切り替えを先に勧める。

## 手順

1. リポジトリ直下に `.testfirst-waterfall.json` があることを確かめる。
2. 点検する（読み取りだけ）。
   ```bash
   python3 "$(git rev-parse --show-toplevel)/.agents/skills/testfirst-workflow/scripts/milestone_scan.py" scan
   ```
   出力は「付け替えの候補」と「Milestone（目標）ごとの所見」の2つの表。機械で扱うときは `--json`。
3. 結果をユーザーに示す。
   - 付け替えの候補：Issue、今の Milestone、問題、付け先、理由。「要確認」と「（なし）」は、どうするかを質問する。
   - 規則に反する実装の仮 Issue（出力の同名の表）：`gh issue close <番号> --reason "not planned"` で閉じる案を出す。実装の Issue は、親の詳細設計の finish で、テストリスト10項目以内ごとに起票し直す。
   - 所見：
     - 「対象の工程が未記入」：`plan` の手順1と同じく、`plan` スキルの `assets/milestone-template.md` に沿って説明を書くことを提案する。
     - 「タイトルからの推定」：推定した工程で合っているかを確かめ、説明に書いて確定させる。
     - 「Issue がない」：`$testfirst-plan <Milestone>` で分解することを提案する。
     - 「すべて完了」：完了条件を確かめ、クローズとリリース（`$testfirst-release <Milestone> <版>`）を提案する。TASK.md の「未リリース」が出ていれば、リリースしていない変更が溜まっていることも伝える。
     - 期限切れ：`plan` の期限チェックで範囲を見直すことを提案する。
     - 工程で切った目標（例：「設計を完了させる」）が、機能で切った目標と範囲が重なっている場合：機能ごとの目標へ Issue を移し、工程の目標を閉じる案を出す（目標は「機能ごとに、要件から実装まで」で切るのを勧める）。決めるのはユーザー。
     - 人の作業（`ops`）・人の判断（`decision`）が Milestone なしなら、待っている Issue と同じ目標を付ける案を出す。
     - 「対象の工程が重なる」：両方の目標の範囲に入る Issue は、この点検では付け替えない（どちらで扱うかは人が決める）。`milestone_scan.py scope "<目標>"` の「範囲の重複（要判断）」で一覧し、`plan` の手順3の (c) で決めることを提案する。
   - 目標の側に問題がある場合（対象の工程が未記入など）は、付け替えより先に直すと候補が正しくなることを伝える。
4. 承認された分だけ付け替える。`--auto` のときは、「要確認」でも「（なし）」でもない候補だけを付け替え、残りは報告に回す。
   ```bash
   gh issue edit <番号> --milestone "<付け先>"
   ```
   Milestone の説明を直す場合は、承認を得た文面で更新する。
   ```bash
   gh api -X PATCH "repos/{owner}/{repo}/milestones/<番号>" -F description=@/tmp/milestone.md
   ```
5. もう一度 `scan` を実行し、候補が残っていないか（残っているなら理由）を確かめる。
6. 報告する：付け替えた Issue（番号、タスクID、前 → 後）、残した Issue とその理由、Milestone の所見と次の一手。TASK.md と依存関係の図は Issue の変更をきっかけに自動で更新される（手動で実行しない）。

## 守ること

- Milestone のクローズ・削除・作成は、この点検では行わない（提案だけ）。
- Issue のラベル `phase:*` が付いていない場合は、勝手に付けず、どの工程かを質問する。
- 何度実行しても同じ結果になる（付け替え済みの Issue は候補に出ない）。
