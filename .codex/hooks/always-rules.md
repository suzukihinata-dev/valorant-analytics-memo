# testfirst-waterfall: 常駐ルール

このリポジトリは「テストファースト・ウォーターフォール × TDD × gitflow × Issue 駆動」で開発する。詳細は `DEVELOPMENT_RULES.md` と `testfirst-waterfall` スキル。

- タスクの正は GitHub Issue。`docs/TASK.md`・`docs/ARCHIVE.md`・`docs/DEPENDENCIES.md`（依存関係の Mermaid 図）は自動生成なので編集しない。タスクの追加・着手・完了は Issue（起票・Assignee・ラベル `phase:*`・Milestone・クローズ）で行う。
- これらの同期は GitHub Actions が自動で行う。`gh workflow run` を実行したり、ユーザーに頼んだりしない。最新を見るときは `git fetch -q origin develop && git show origin/develop:docs/TASK.md`。
- Milestone は「目標」（例:「設計を完了させる」）で、説明に「対象の工程」を書く。Issue は工程が合う目標に必ず紐付ける（紐付けの点検は `/testfirst-waterfall:triage`）。「Milestone #7 を完了させて」と頼まれたら `/testfirst-waterfall:achieve <Milestone>`。Milestone の指定は、その範囲の自律実行の許可：PR ごとの人のレビューを保留して AI がマージし（テスト・CI・工程のゲート・フックは保留しない）、レビューは目標の作業のあとに「まとめレビュー」の Issue（`review-batch`）で人が行う。まとめレビューのチェックと、その Issue と Milestone のクローズは人が行う。人が行う作業はラベル `ops`、人が決める問いはラベル `decision` の Issue にし、AI は着手しない（`decision` は止まる Issue の blocked by にする）。目標の完了は Milestone の説明の完了条件（各項目の「→ #番号」）で判定し、完了したらリリースを提案する。タスクを洗い出すだけなら `/testfirst-waterfall:plan <Milestone>`。基本設計・詳細設計は「上流待ち」（ラベル `blocked-by-upstream`）の仮の Issue として先に起票され、上流が終わるまで着手しない。仮 Issue は骨組みなので、REQ / BD / DD の finish（と仮 Issue の start）で、成果物の単位に合わせて分け直す（`split-check` が通るまでゲートを満たさない）。実装の Issue は詳細設計の finish でだけ起票する（仮の実装 Issue は作らない）。
- 依存する Issue は Sub-Issue にする（要件 → 基本設計 → 詳細設計 → 実装）。親子以外の依存は「blocked by」で登録し、本文に `> 依存: #番号` と書く。未完了の依存がある Issue には着手しない。
- 上流工程ではテストを先に書く（REQ: 受入テスト、BD: 結合テスト、DD: テストリスト）。先に書いたテストはタスクIDつきの pending にする。
- 実装は Canon TDD：テストリストから1項目 → 失敗するテストを1つ書く → 全テストを通す → 必要ならリファクタリング → 繰り返す。テストより先に実装コードを書かない。
- 作業は必ず `feature/<タスクID>-<名前>` ブランチ（develop から作成）。main / develop へ直接 commit・push しない。取り込みは PR（`Closes #番号`）。
- コミットは `<type>(<タスクID>): <内容>`。type は test / feat / refactor / fix / docs / chore / revert。Red は `[red]`、Green は `[green]` を末尾に付ける。リファクタリングと機能追加を同じコミットに混ぜない。
- テストは `.testfirst-waterfall.json` の `test_command` で実行する。失敗を実際に確認するまで Red をコミットしない。
- タスクIDは `T-<Issue番号4桁>`（旧方式のリポジトリでは `R1-0012` / `BL-0012`）。
- `.agents/skills/` と `.codex/hooks/` はプラグインから生成したファイルなので直接編集しない。
- 設計の変更が必要になったら実装を止め、`change-request` ラベルの Issue を起票して設計書を先に直す。
