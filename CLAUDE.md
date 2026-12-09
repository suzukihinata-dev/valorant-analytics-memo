<!-- testfirst-waterfall:begin -->
## 開発ルール（testfirst-waterfall）

このリポジトリは `DEVELOPMENT_RULES.md` に従う。要点:

- タスクの正は GitHub Issue。`docs/TASK.md` / `docs/ARCHIVE.md` / `docs/DEPENDENCIES.md`（依存関係の図）は自動生成なので編集しない。
- 上流でテストを先に書き、実装は Canon TDD（テストより先に実装コードを書かない）。
- 作業は `feature/<タスクID>-<名前>` ブランチで行い、main / develop へは PR で取り込む。
- コミットは `<type>(<タスクID>): <内容>`。
<!-- testfirst-waterfall:end -->
