# GitHub 操作（gh コマンド集）

`{owner}/{repo}` は `gh api` が現在のリポジトリに置き換える。

## Issue

```bash
# テンプレートの本文（frontmatter を除いた部分）を作る
awk 'n>=2; /^---$/ && n<2 {n++}' .github/ISSUE_TEMPLATE/imp.md > /tmp/body.md

# 起票（出力の URL の末尾が Issue 番号）
url=$(gh issue create --title "auth: パスワード照合" --label phase:imp --milestone R1 --body-file /tmp/body.md)
num=${url##*/}

# 内容を見る
gh issue view "$num" --json number,title,body,labels,milestone,assignees,state

# 担当する
gh issue edit "$num" --add-assignee @me

# 本文を更新する（テストリストのチェックなど）
gh issue view "$num" --json body --jq .body > /tmp/body.md   # 編集してから
gh issue edit "$num" --body-file /tmp/body.md

# やらないことにした
gh issue close "$num" --reason "not planned" --comment "理由: ..."
```

- タイトルに `[IMP]` などの接頭辞は付けない（ラベルで表す）。
- タスクIDは `.testfirst-waterfall.json` の `task_id_style` で決まる。
  - `number`（推奨）：`T-<Issue番号4桁>`。Milestone を付け替えても変わらない。
  - `milestone`（旧方式）：`<Milestone名>-<Issue番号4桁>`（`R<n>` 形式の Milestone のみ。それ以外は `BL-`）。付け替えると TASK.md 上のIDが変わるので、着手後と完了後は Milestone を変えない。
  ```bash
  printf 'T-%04d\n' "$num"     # number 方式。旧方式なら Milestone 名（R<n>）か BL を前に付ける
  ```

## Sub-Issue

Sub-Issue の API は Issue **番号**ではなく、Issue の **id**（数値）を使う。

```bash
child_id=$(gh api "repos/{owner}/{repo}/issues/$CHILD" --jq .id)
gh api -X POST "repos/{owner}/{repo}/issues/$PARENT/sub_issues" -F sub_issue_id="$child_id"

# 一覧・親
gh api "repos/{owner}/{repo}/issues/$PARENT/sub_issues" --jq '.[] | "\(.number) \(.state) \(.title)"'
gh api "repos/{owner}/{repo}/issues/$CHILD/parent" --jq .number
```

- 失敗した場合（権限や組織の設定）は、ユーザーに GitHub の画面から追加するよう伝え、Issue 番号を示す。

## 依存（blocked by）

親子（Sub-Issue）以外で「A が終わらないと B に着手できない」ときは、B に A を「blocked by」として登録し、B の本文の冒頭にも `> 依存: #A` と書く。
両方とも依存関係の図（`docs/DEPENDENCIES.md`）に点線で描かれる。本文の行は、API が使えない環境での予備。
API は Sub-Issue と同じく、待たれる側（A）の **id** を使う。

```bash
blocker_id=$(gh api "repos/{owner}/{repo}/issues/$A" --jq .id)
gh api -X POST "repos/{owner}/{repo}/issues/$B/dependencies/blocked_by" -F issue_id="$blocker_id"

# B が待っている Issue（未完了のものがあれば B には着手しない）
gh api "repos/{owner}/{repo}/issues/$B/dependencies/blocked_by" --jq '.[] | "\(.number) \(.state) \(.title)"'
```

- 親子と重ねて登録しない（親は Sub-Issue で表す）。
- 依存が循環すると、図の先頭に「循環している依存」として出る。見つけたらユーザーに示し、どちらかを外す案を出す。
- 失敗した場合は、本文の `> 依存: #A` だけで続け、ユーザーに GitHub の画面から追加できることを伝える。

## Milestone

```bash
gh api "repos/{owner}/{repo}/milestones" -f title=R1                       # 作成
ms_no=$(gh api "repos/{owner}/{repo}/milestones?state=all" --jq '.[] | select(.title=="R1") | .number')
gh api "repos/{owner}/{repo}/milestones/$ms_no" --jq '{open: .open_issues, closed: .closed_issues}'
gh api -X PATCH "repos/{owner}/{repo}/milestones/$ms_no" -f state=closed   # クローズ（ARCHIVE へ移る）
gh api "repos/{owner}/{repo}/milestones/$ms_no" --jq '{title, description, due_on}'   # 目的・スコープを読む
gh api -X PATCH "repos/{owner}/{repo}/milestones/$ms_no" -F description=@/tmp/milestone.md  # 説明を更新
```

## ラベル

```bash
gh label create phase:req --color 7F77DD --description "要件定義" --force
gh label create phase:bd  --color 1D9E75 --description "基本設計" --force
gh label create phase:dd  --color 378ADD --description "詳細設計" --force
gh label create phase:imp --color D85A30 --description "実装" --force
gh label create phase:st  --color BA7517 --description "システム・受入テスト" --force
gh label create change-request --color E24B4A --description "設計変更が必要" --force
gh label create planned --color 888780 --description "plan で起票" --force
gh label create blocked-by-upstream --color D3D1C7 --description "上流の完了待ち（着手不可）" --force
gh label create maintenance --color 5F5E5A --description "目標に属さない保守作業（Milestone 不要）" --force
gh label create review-batch --color 993556 --description "まとめレビュー（achieve の自律実行のあと）" --force
gh label create review-deferred --color D4537E --description "レビューを保留してマージした PR" --force
gh label create ops --color 854F0B --description "人が行う作業（AI は着手しない）" --force
gh label create decision --color 3C3489 --description "人の判断待ち（止まる Issue の blocked by にする）" --force
```

## Pull Request

```bash
git push -u origin HEAD
gh pr create --base develop --title "feat(T-0018): パスワード照合" --body "Closes #18

## 変更内容
- ...

## ゲート
- [x] 全テスト Green
- [x] pending の印を外した
- [x] テストリスト完了"

gh pr checks --watch            # CI を待つ
gh pr merge <番号> --merge      # squash しない
```

- `Closes #番号` による自動クローズは、PR の base がデフォルトブランチのときだけ動く。デフォルトブランチが develop でない場合は、マージ後に `gh issue close` する。

## TASK.md と依存関係の図の同期（自動）

- TASK.md / ARCHIVE.md / DEPENDENCIES.md（依存関係の Mermaid 図）は、Issue・Milestone の変更と、生成スクリプトの更新のたびに自動で再生成される。`gh workflow run` を実行したり、ユーザーに実行を頼んだりしない。
- 最新の内容を見るときは、ブランチを切り替えずにリモートから読む。
  ```bash
  git fetch -q origin develop && git show origin/develop:docs/TASK.md
  git fetch -q origin develop && git show origin/develop:docs/DEPENDENCIES.md
  ```
- Sub-Issue と「blocked by」の付け外しだけでは再生成されない（Actions にそのきっかけがない）。次に Issue が変わったときか、毎日の定期実行で反映される。それまで図が古くても、手動で実行しない。
- Issue を変更してから2分たっても反映されない場合だけ、失敗していないか確認し、結果をユーザーに報告する。
  ```bash
  gh run list --workflow sync-tasks.yml --limit 5
  gh run view <run-id> --log-failed
  ```
  原因を直したあとの再実行（`gh run rerun <run-id>`）は、ユーザーの了承を得てから行う。
