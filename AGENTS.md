<!-- testfirst-waterfall:begin -->
## 開発ルール（testfirst-waterfall）

このリポジトリは `DEVELOPMENT_RULES.md` に従う。詳しい手順は `.agents/skills/testfirst-workflow/` のスキルにある。要点:

- タスクの正は GitHub Issue。`docs/TASK.md` / `docs/ARCHIVE.md` / `docs/DEPENDENCIES.md`（依存関係の図）は自動生成なので編集しない。
- 上流でテストを先に書き、実装は Canon TDD（テストより先に実装コードを書かない）。テストは `.testfirst-waterfall.json` の `test_command` で実行する。
- 作業は `feature/<タスクID>-<名前>` ブランチで行い、main / develop へは PR で取り込む。
- コミットは `<type>(<タスクID>): <内容>`。メッセージは `-m` に直接書く。
- 作業の入口: `$testfirst-achieve`（「Milestone #7 を完了させて」）、`$testfirst-triage`（Issue と Milestone の紐付けの点検）、`$testfirst-plan`（Milestone からの分解）、`$testfirst-new-task`、`$testfirst-start`、`$testfirst-finish`、`$testfirst-release`。
<!-- testfirst-waterfall:end -->
