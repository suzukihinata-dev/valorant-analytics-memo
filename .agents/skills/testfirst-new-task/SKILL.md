---
name: testfirst-new-task
description: >
  This skill should be used when the user runs $testfirst-new-task or asks to
  "タスクを起票して", "Issue を作って", "Sub-Issue にして", "要件を追加して", or when a new
  piece of work appears during a test-first waterfall task and needs its own Issue.
  It creates a GitHub Issue with the phase label, Milestone and template body, and links
  it as a Sub-Issue of its parent.
---

<!-- testfirst-waterfall プラグインから自動生成（tools/build_codex_assets.py）。直接編集しない。 -->

# タスク（Issue）の起票

引数: ユーザーの依頼文から読み取る。

## 手順

1. 引数からフェーズ（REQ / BD / DD / IMP / ST）または種類（人の作業 `ops`・人の判断 `decision`）、タイトル、親 Issue、Milestone を読み取る。足りないものは次の順で補う。
   - 人が行う作業（実データの投入、人による調査・確認、外部への依頼）は `ops`、人が決めないと進めない問いは `decision` にする（工程ラベルは付けない。テンプレートは `ops.md`・`decision.md`）。`decision` は、止まる Issue の blocked by に登録する。
   - フェーズが不明なら、V字の順序で親の1つ下（REQ → BD → DD → IMP）にする。
   - Milestone（目標）は、Issue の工程を「対象の工程」に含む Open な目標から、`$testfirst-triage` と同じ規則で決める。
     1. 親の目標が、この工程を対象にしているなら、それ（例：BD の下の DD は、同じ「設計を完了させる」へ）。
     2. そうでなければ、この工程を対象にする目標（例：DD の下の IMP は「実装を完了させる」へ）。複数あれば候補を示して質問する。
     3. 1つもなければ付けずに起票し（Backlog に入る）、目標を作るか「対象の工程」に追記するよう伝える。
     - 引数で指定された Milestone が工程に合わないときは、そのまま付けずに確認する。
     - 迷ったら `python3 "$(git rev-parse --show-toplevel)/.agents/skills/testfirst-workflow/scripts/milestone_scan.py" scan` の「Milestone ごとの所見」で各目標の対象の工程を確かめる。
   - それでも決まらない値はユーザーに質問する。
   - 旧方式（`task_id_style: milestone`）では、Milestone がタスクIDの一部になるので、着手後に変えない。
2. 同じ内容の Open な Issue がないか検索する（`gh issue list --search "<キーワード> in:title" --state open`）。あれば起票せずにユーザーに示す。
3. `.github/ISSUE_TEMPLATE/<フェーズ>.md` から本文を作り、分かっている欄（親 Issue、設計書のパス、テストリスト）を埋める。本文の冒頭に `> 規模: 小／中／大` を必ず書く（目安：小＝半日、中＝1日、大＝2日。完了見込みに使う）。
4. 起票し、親があれば Sub-Issue として接続する（`../testfirst-workflow/references/github-ops.md` の「Issue」「Sub-Issue」）。
   - 親以外に完了を待つ Issue があれば、「blocked by」として登録し、本文の冒頭に `> 依存: #<番号>` と書く（同じ文書の「依存（blocked by）」）。
5. 結果を報告する：Issue 番号、タスクID、URL、親子関係。
   - TASK.md と依存関係の図（`docs/DEPENDENCIES.md`）は自動で更新されるので、編集しない。

## 一度に複数作る場合（DD からの IMP 分割など）
- テストリストのまとまりごとに 3〜4 を繰り返す。
- 作る前に、作成する Issue の一覧（タイトル、フェーズ、親）をユーザーに示して確認を取る。
