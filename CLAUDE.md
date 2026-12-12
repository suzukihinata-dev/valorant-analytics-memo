<!-- testfirst-waterfall:begin -->
## 開発ルール（testfirst-waterfall）

このリポジトリは `DEVELOPMENT_RULES.md` に従う。要点:

- タスクの正は GitHub Issue。`docs/TASK.md` / `docs/ARCHIVE.md` / `docs/DEPENDENCIES.md`（依存関係の図）は自動生成なので編集しない。
- 上流でテストを先に書き、実装は Canon TDD（テストより先に実装コードを書かない）。
- 作業は `feature/<タスクID>-<名前>` ブランチで行い、main / develop へは PR で取り込む。
- コミットは `<type>(<タスクID>): <内容>`。
<!-- testfirst-waterfall:end -->

## ステージの描画（.excalidraw.md）の形式
- 描画の中身（要素・配置・色・文章）を変えたら、`src/canvas/excalidraw.ts` の `STAGE_FORMAT` を 1 つ上げる。上げると、古い形式の描画が、プラグインの起動時に自動で更新される（利用者が削除して作り直さなくてよい）。
- 上げ忘れは `tests/unit/stage-format-guard.test.ts` が検知する。落ちたら、`STAGE_FORMAT` を上げ、テストの `SIGNATURES` に新しい署名を足す。
