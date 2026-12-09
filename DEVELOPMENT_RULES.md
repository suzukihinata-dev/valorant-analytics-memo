# DEVELOPMENT RULES — テストファースト・ウォーターフォール × gitflow

V字モデルの上流工程で対応するテストを先に書き、実装は Canon TDD で進める。
タスクの正は GitHub Issue とし、`docs/TASK.md` / `docs/ARCHIVE.md` / `docs/DEPENDENCIES.md` は Issue から自動生成する。ブランチは gitflow で運用する。

---

## 0. 用語と前提

| 用語 | 意味 |
|---|---|
| Milestone | 目標の単位（例:「設計を完了させる」「Sonovade への接続」）。名前は自由。説明に「対象の工程」と期限を書く |
| リリース | gitflow の release 単位。バージョンのタグ（例: `v0.1.0`）と `release/<バージョン>` ブランチで表す |
| タスクID | `T-<Issue番号4桁>`（例: Issue #12 → `T-0012`）。Milestone に依存しない（§3.7）。旧方式の `R1-0012` / `BL-0012` も引き続き有効 |
| `agents` | 使う AI エージェント。`claude-code` と `codex`。§3.10 |
| `review` | レビューの方式。`approve`（他のメンバーの Approve）か `self`（セルフレビュー）。§3.9 |
| `test_command` | テストを実行するコマンド。`.testfirst-waterfall.json` に書き、手元・AI・CI で同じものを使う |
| フェーズ | `REQ`（要件定義）/ `BD`（基本設計）/ `DD`（詳細設計）/ `IMP`（実装）/ `ST`（システム・受入テスト） |
| pending テスト | 上流で先に書いたが、まだ実装がないためスキップ扱いにしているテスト |

### ディレクトリ

```
.github/workflows/      # sync-tasks.yml, guard-generated-docs.yml
scripts/                # gen_tasks.py とそのテスト
docs/
  TASK.md               # 未完了タスクのスタック（自動生成）
  ARCHIVE.md            # 処理済みタスク（リリースごと、自動生成）
  DEPENDENCIES.md       # Issue の依存関係の Mermaid 図（自動生成）
  requirements/         # 要件定義書（REQ）
  design/basic/         # 基本設計書（BD）
  design/detail/        # 詳細設計書＝テストリスト（DD）
tests/
  acceptance/           # REQ で書く受入テスト
  integration/          # BD で書く結合・システムテスト
  unit/                 # IMP で TDD により生まれる単体テスト
```

---

## 1. タスク管理

**タスクの正は GitHub Issue だけ。** `docs/TASK.md`・`docs/ARCHIVE.md`・`docs/DEPENDENCIES.md` は Issue から自動生成される（§1.6）。人はこの3ファイルを手で編集しない。

### 1.1 TASK.md の書式（自動生成）

```markdown
# TASK

## ⚠ 止まっている作業（3 日以上動きなし）

- T-0015 [BD] auth モジュールのIF設計 (#15) @suzukihinata-dev — 4 日動きなし（最後の動き 2026-12-04）

## 設計を完了させる（期限 2026-12-20）

進捗：1 / 3 件完了
完了見込み：2026-12-15（直近の実績 0.80 人日/日、残り 4 人日）

- [x] T-0012 [REQ] ログイン要件と受入テスト (#12) @suzukihinata-dev
- [ ] T-0015 [BD] auth モジュールのIF設計 (#15) @suzukihinata-dev
- [ ] T-0016 [DD] auth モジュールの詳細設計 (#16) （上流待ち）

## ログイン機能のリリース（期限 2027-01-31）

- [ ] T-0018 [IMP] auth: パスワード照合 (#18)

## Backlog（Milestone 未設定）

- [ ] T-0020 [?] ログ基盤の調査 (#20)
```

| TASK.md の要素 | 生成元（Issue 側で操作するもの） |
|---|---|
| `## 設計を完了させる（期限 …）` の見出し | Open な Milestone（期限の近い順。期限がなければ最後） |
| `[ ]` / `[x]` | Issue が Open / Closed |
| `T-0018` | `T-` + Issue 番号4桁（`task_id_style` が `milestone` の旧方式では `R1-0018` / `BL-0018`） |
| `（上流待ち）` | ラベル `blocked-by-upstream`（上流の Issue が終わるまで着手できない仮の Issue） |
| `[IMP]` | ラベル `phase:imp`（なければ `[?]`） |
| `@suzukihinata-dev` | Assignee |
| 並び順 | REQ → BD → DD → IMP → ST、同じフェーズの中は Issue 番号順 |
| `進捗：1 / 3 件完了` | その Milestone の Issue の数（「not planned」は数えない）。期限を過ぎて未完了が残ると「⚠ 期限を過ぎています」 |
| `完了見込み：…` | 直近 `forecast_days` 日（既定 14）に完了した Issue の規模（本文の「規模」、なければ中）の合計 ÷ 日数を速度とし、残りの規模を割った日。期限より後なら「⚠ 期限に間に合わない見込み」 |
| `⚠ 止まっている作業` | 担当が付いたまま `stale_days` 日（既定 3）動きのない Issue（Issue・PR・feature ブランチの最終更新で判定）と、更新のない Open な PR |
| Issue のない目標 | 節だけ出て、`plan` で分解するよう案内される |

- 完了見込みと「止まっている作業」は日付で変わるので、毎日の定期実行で更新される（そのたびに bot のコミットが1つ増える）。

- Issue のタイトルには `[IMP]` のような接頭辞を付けなくてよい（付けても二重には表示されない）。
- 「not planned」でクローズした Issue と Pull Request は載らない。

### 1.2 起票（新しいタスクが出たとき）

1. GitHub に Issue を起票する。Milestone（目標）、ラベルに `phase:*` を付ける。Milestone は、Issue の工程を「対象の工程」に含む目標にする。まとめて洗い出すときは `/testfirst-waterfall:plan <Milestone>`、目標を最後まで進めるときは `/testfirst-waterfall:achieve <Milestone>`、紐付けの点検は `/testfirst-waterfall:triage` を使う。
   ```bash
   gh issue create --title "auth: パスワード照合" \
     --label phase:imp --milestone "ログイン機能のリリース" --body-file .github/ISSUE_TEMPLATE/imp.md
   ```
   - 目標が未定の場合は Milestone を付けずに起票する（TASK.md の Backlog に入る）。
2. 依存する Issue がある場合は、その Issue の **Sub-Issue** にする（GitHub の UI から追加）。
   - Issue の階層は V字の上流 → 下流に対応させる。
     ```
     [REQ] 要件 Issue
       └─ [BD] 基本設計 Issue（モジュールごと）
            └─ [DD] 詳細設計 Issue
                 └─ [IMP] 実装 Issue（テストリストのまとまりごと）
     ```
3. TASK.md へのスタックは自動で行われる（作業不要）。

### 1.3 着手

1. Issue に自分を Assignee として割り当てる。TASK.md の `@mention` は自動で付く。
   ```bash
   gh issue edit 18 --add-assignee @me
   ```
2. feature ブランチを切る。
   ```bash
   git switch develop && git pull
   git switch -c feature/T-0018-password-verify
   ```

> **元ルールからの変更点**: 元ルールの「TASK に自分のメンションを付けて main へ push する」は、Assignee の割り当てに置き換えた。
> 生成された TASK.md は bot が `develop` に push する（gitflow では `main` はリリース専用のため）。

### 1.4 完了

- PR 本文に `Closes #18` を書く。`develop` にマージされると Issue が自動でクローズされ、TASK.md の該当行が `[x]` になる。
  - GitHub が `Closes` で Issue を自動クローズするのは、**デフォルトブランチへのマージ時だけ**。そのため `develop` をデフォルトブランチにする（§1.6）。
- やらないことにした Issue は「Close as not planned」でクローズする（TASK.md から消える）。

### 1.5 アーカイブ

- Milestone の目標を達成したら、GitHub でその Milestone をクローズする（リリースを伴う Milestone は、`main` へのマージのあと）。
- その Milestone の完了 Issue が、TASK.md から ARCHIVE.md の `## <Milestone 名> (YYYY-MM-DD 完了)` に自動で移る。
- Milestone なしで完了した Issue は ARCHIVE.md の `## その他` に入る。

### 1.5.1 依存関係の図（DEPENDENCIES.md）

- Open な Milestone ごと（と Backlog）に、Issue の依存関係を Mermaid の図で描く。GitHub 上ではそのまま図として表示される。
- 実線 `A --> B`：B は A の Sub-Issue。点線 `A -.-> B`：B は A の完了待ち。
- 親子以外の依存は、B に A を「blocked by」として登録し（Issue の画面の Relationships、または API）、B の本文の冒頭に `> 依存: #A` と書く。図はどちらも読む。
- ノードの色：緑＝完了、黄＝作業中、灰の破線＝待ち（上流待ち、または親か依存先が未完了）、青＝着手できる、白の点線＝別の Milestone の Issue。
- 依存が循環していると、図の前に「循環している依存」として一覧が出る。見つけたら親子か依存を見直す。
- Sub-Issue と「blocked by」の付け外しだけでは再生成されない（GitHub Actions にそのきっかけがない）。次に Issue が変わったときか、毎日の定期実行で反映される。

### 1.6 自動生成の仕組み

| ファイル | 役割 |
|---|---|
| `scripts/gen_tasks.py` | Issue 一覧と親子・依存を取得し、TASK.md・ARCHIVE.md・DEPENDENCIES.md を生成する（標準ライブラリのみ） |
| `scripts/tests/test_gen_tasks.py` | 生成ルールのテスト（`python -m pytest scripts/tests`） |
| `.github/workflows/sync-tasks.yml` | Issue / Milestone の変更時、生成スクリプトの更新時、毎日1回、生成して `develop` に push する（手動実行は不要） |
| `.github/workflows/guard-generated-docs.yml` | feature ブランチの PR で TASK.md / ARCHIVE.md / DEPENDENCIES.md を手で編集していたら失敗させる |
| `.github/workflows/test.yml` | PR と、develop / main / release / hotfix への push で `test_command` を実行する。main 向けの PR と release / hotfix ブランチでは、pending テストが残っていないかも確認する |
| `.github/workflows/link-check.yml` と `scripts/check_pr_link.py` | feature ブランチの PR で、ブランチ名のタスクID・本文の `Closes #N`・Issue の `phase:*` ラベル・Open な Milestone・Milestone の「対象の工程」を検査する（ジョブ名 `link`）。目標に属さない保守作業は、Issue にラベル `maintenance` を付けると Milestone を問わない |

**初期設定（1回だけ）**
1. Settings → General で、デフォルトブランチを `develop` にする。
   - `Closes #番号` による Issue の自動クローズは、デフォルトブランチへのマージでしか動かないため。
   - Issue / Milestone / schedule のイベントも、デフォルトブランチにあるワークフローだけが動く。
   - `main` をデフォルトのままにする場合は、上の4ファイルを `main` にも置き、PR マージ後に Issue を手でクローズする。
2. Settings → Actions → General → Workflow permissions を「Read and write permissions」にする。
3. `develop` にブランチ保護をかけている場合は、bot（`github-actions[bot]`）の push を許可する。
   - Rulesets なら bypass list に GitHub Actions を追加する。
   - 許可できない場合は、push 権限を持つ GitHub App のトークンに差し替える。
4. Milestone `R1` とラベル `phase:req` / `phase:bd` / `phase:dd` / `phase:imp` / `phase:st` を作る。
5. 導入の PR をマージすると、TASK.md が自動で初回生成される。以後も手動で実行する必要はない（Issue・Milestone の変更、生成スクリプトの更新、毎日1回の定期実行で自動的に同期される）。

**手元で確認する場合**
```bash
GITHUB_TOKEN=$(gh auth token) GITHUB_REPOSITORY=<owner>/<repo> python scripts/gen_tasks.py --out /tmp/preview
```

---

## 2. フェーズごとの手順

各フェーズの成果物は feature ブランチで作り、PR で `develop` にマージする。
**ゲート**は、そのフェーズの Issue をクローズしてよい条件。

**分け直し**：`plan` は目標の全体像を見せるために、基本設計・詳細設計を「親1件につき1件」の仮 Issue（本文に「上流完了後に確定」）として先に起票する。これは骨組みで、実際の単位の数ではない。REQ・BD・DD のゲートでは、自分の成果物（要件定義書・基本設計書・詳細設計書）の単位に合わせて子の Issue をそろえる（仮 Issue は1つ目の単位に書き直し、残りは起票する）。仮のままの子が残っていればゲートを満たさない（`milestone_scan.py split-check <番号>` で確かめる）。設計の中で見つかった別の設計課題（共有の基盤など）は `change-request` の BD として起票し、依存に書く。実装の Issue は、`plan` では作らず、詳細設計のゲートでテストリストのまとまり（目安10項目以内）ごとに起票し、順序を依存に書く。

### REQ — 要件定義
- やること
  - `docs/requirements/<要件名>.md` に要件を書く。
  - 要件ごとに受入テストを `tests/acceptance/` に書く（Given/When/Then）。
  - 書いたテストはすべて pending にする（§3.2）。
- 次に作る Issue: モジュールごとの `[BD]` Sub-Issue
- ゲート: すべての要件に受入テストが1つ以上対応している。子の基本設計が、要件の単位でそろっている（分け直し）。

### BD — 基本設計
- やること
  - `docs/design/basic/<モジュール>.md` にモジュールの責務とインターフェースを書く。
  - 結合テスト・システムテストを `tests/integration/` に書く（pending）。
  - インターフェースのスタブ（シグネチャだけ）をコミットする。
- 新しい技術を使う場合は、試作の `[BD] spike` Issue を作り、TDD で使い捨ての試作をしてから設計を確定する（Royce の「二度作る」）。
- 次に作る Issue: `[DD]` Sub-Issue
- ゲート: インターフェースごとに結合テストがあり、スタブがビルドできる。子の詳細設計が、モジュール・公開インターフェースの単位でそろっている（分け直し）。

### DD — 詳細設計
- やること
  - `docs/design/detail/<モジュール>.md` に**テストリスト**を書く（Canon TDD のステップ1）。
    ```markdown
    ## auth.verify_password
    - [ ] 正しいパスワードで true
    - [ ] 誤ったパスワードで false
    - [ ] 空文字で ValidationError
    ```
  - テストリストを、まとまりごとに `[IMP]` Sub-Issue に分ける。Issue 本文にも同じチェックリストを貼る。
- ゲート: 子の実装の Issue が、テストリストのまとまりごとに起票され、順序が依存に書かれている（分け直し）。テストリストがレビュー済み。満たし方は `.testfirst-waterfall.json` の `review` で決める（§3.9）。

### IMP — 実装（二重ループ TDD）

```
外側ループ: pending の受入テスト／結合テストを1つ外して Red にする
  内側ループ（Canon TDD）:
    1. Issue のテストリストから1項目選ぶ
    2. 単体テストを1つ書く ............ commit: test(T-0018): <項目> [red]
    3. 全テストを Green にする ........ commit: feat(T-0018): <項目> [green]
    4. 必要ならリファクタリング ....... commit: refactor(T-0018): <内容>
    5. Issue と詳細設計書のテストリストの項目にチェックを付け、2 に戻る
  外側のテストが Green になったら次の外側テストへ
```

- ルール
  - Red のコミットは feature ブランチの中だけで許す。`develop` への PR は全テストが Green であること。
  - リファクタリングと機能追加を同じコミットに入れない。
- ゲート（PR マージ条件）
  - CI が Green。
  - この Issue に紐づく pending テストの印がすべて外れている。
  - Issue のテストリストがすべてチェック済み。

### ST — システム・受入テスト（gitflow の release）

1. リリースに含める Milestone の Issue がすべてクローズされたら、release ブランチを切る。
   ```bash
   git switch -c release/v0.1.0 develop
   ```
2. release ブランチを push すると、CI が全テストと pending の検査を実行する。**release ブランチの最新コミットで `test`・`tooling`・`no-pending` がすべて成功していること**を確かめてから先に進む（main 向けの PR ではイベントが来ないことがあるため、release ブランチの結果を正とする）。
3. 人による探索的テストをする。不具合は `[ST]` Issue として起票し、release ブランチ上で TDD で修正する（再現テスト → 修正）。
4. 顧客（または担当者）が承認したら、PR で `main` に取り込み、タグを付け、`develop` にも PR で戻す。
   main / develop へのローカルでのマージと直接の push はしない（フックでブロックされる）。
   ```bash
   git push -u origin release/v0.1.0
   gh pr create --base main --head release/v0.1.0 --title "release: R1" --body "Milestone R1"
   gh pr merge <PR番号> --merge            # squash しない（Red/Green の履歴を残す）
   gh release create v1.0.0 --target main --title "v1.0.0 (R1)" --generate-notes
   gh pr create --base develop --head release/v0.1.0 --title "release: R1 を develop に戻す" --body ""
   gh pr merge <PR番号> --merge
   ```
5. リリースに含めた Milestone をクローズする（§1.5。ARCHIVE.md へ自動で移る）。

---

## 3. 補足ルール

### 3.1 作業中に新しいタスクが出たとき

| 状況 | 対応 |
|---|---|
| 今の Issue のテストリストに収まる | Issue 本文と詳細設計書のテストリストに1行足す（TASK 起票は不要） |
| 新しい作業だが設計は変わらない | §1.2 で起票する（今の Issue の親の Sub-Issue にする） |
| 設計の変更が必要 | ラベル `change-request` を付けて `[BD]` または `[DD]` Issue を起票し、設計書を直す PR を先にマージする。今の `[IMP]` Issue はその Sub-Issue にして待つ |

### 3.2 pending テストの書き方

上流で先に書いたテストは「タスクIDつきの pending」にする。実装したらその印を外す。

- pytest: `@pytest.mark.xfail(strict=True, reason="T-0018")`
  - `strict=True` にすると、実装が終わったのに印を外し忘れたテストが失敗するので、外し忘れに気づける。
- JUnit 5: `@Disabled("T-0018")`
- Rust: `#[ignore = "T-0018"]`

release ブランチの CI では、pending の印が残っていないかを確認する。
```bash
! grep -rnE 'xfail\(strict=True, reason="R[0-9]+-|@Disabled\("R[0-9]+-|ignore = "R[0-9]+-' tests/
```

### 3.3 ブランチとコミットの命名

| 種類 | 形式 |
|---|---|
| feature | `feature/T-0018-<短い英語名>` |
| release | `release/v0.1.0` |
| hotfix | `hotfix/T-0031-<短い英語名>`（`main` から切り、`main` と `develop` の両方へ PR で取り込む） |
| コミット | `<type>(T-0018): <内容>`。type は `test` / `feat` / `refactor` / `docs` / `chore` / `fix` |

### 3.4 Issue テンプレート（`.github/ISSUE_TEMPLATE/imp.md` の例）

```markdown
## 対応する設計
- 詳細設計: docs/design/detail/<module>.md
- 親 Issue: #

## テストリスト
- [ ]

## 外側のテスト（pending を外す対象）
- tests/acceptance/...
- tests/integration/...

## 完了条件
- [ ] CI Green
- [ ] pending の印を外した
- [ ] PR 本文に Closes #<この Issue> を書いた
```

### 3.5 マージ方法

- PR は **merge commit（`gh pr merge --merge`）** で取り込む。squash と rebase マージは使わない（TDD の Red → Green → Refactor のコミット履歴を残すため）。

### 3.6 AI エージェント（Claude Code）

- リポジトリ直下の `.testfirst-waterfall.json` は、Claude Code プラグイン `testfirst-waterfall` がこのリポジトリを対象と判断するための目印と設定。
- プラグインのフックが、次の操作をブロックする。
  - `docs/TASK.md` / `docs/ARCHIVE.md` / `docs/DEPENDENCIES.md` の編集
  - main / develop 上での commit・merge・rebase など、および main / develop への直接の push
  - force push（`--force-with-lease` は `feature/*` だけ許可）、`--no-verify`
  - `<type>(<タスクID>): <内容>` の形でないコミットメッセージ

### 3.7 タスクIDと Milestone

- タスクIDは `T-<Issue番号4桁>`。Milestone に依存しないので、Issue を別の Milestone に付け替えても変わらない。
- Milestone は「目標」。説明に、目的・対象の工程（例: 要件定義〜詳細設計）・スコープ・完了条件・期限を書く（`/testfirst-waterfall:plan` が読む）。
- 1つの Issue に付けられる Milestone は1つだけ（GitHub の仕様）。工程ごとに目標が分かれる場合（設計の Milestone と実装の Milestone など）は、工程に合う Milestone に入れる。
- 旧方式（`task_id_style: "milestone"`）では、タスクIDが `R<n>-<番号>` / `BL-<番号>` になり、Milestone を付け替えると TASK.md 上の ID が変わる。旧方式のリポジトリは `setup` の更新モードで新方式に切り替えられる（過去のコミットの旧IDは、そのまま有効）。

### 3.8 テストの実行

- テストは必ず `.testfirst-waterfall.json` の `test_command` で実行する（手元、AI、CI のすべてで同じコマンド）。
- Red のコミットは、`test_command` を実行して失敗を実際に確認してから行う。コマンドが実行できない状態ではコミットしない。
- PR のゲート「CI Green」は `Test` ワークフローの結果で判断する。

### 3.9 レビューの方式（`review`）

GitHub では自分が作った PR を自分で Approve できないため、体制に合わせて選ぶ。

| `review` | 体制 | 詳細設計のゲートを満たす条件 |
|---|---|---|
| `approve` | 2人以上 | PR が他のメンバーに Approve されている |
| `self` | ひとり | PR に投稿されたセルフレビューのチェックリストに、人がすべてチェックを付けている（AI は付けない） |

**人の作業と人の判断**

- AI が行わない作業（実データの投入、人による調査・確認、外部への依頼）は、ラベル `ops` の Issue にする（工程ラベルなし。テンプレート `ops.md`）。
- 人が決めないと先へ進めない問いは、ラベル `decision` の Issue にする（テンプレート `decision.md`）。止まる Issue の「blocked by」に登録し、決まったら結論を書いて閉じる。閉じると下流が進む。
- AI（`start`・`achieve`）は、この2種類には着手しない。

**目標の完了条件**

- Milestone の説明の「完了条件」は、確かめられる文で書く。機能を作るだけでは満たせない条件（実データ、人の確認）も書く。
- `plan` は、各項目の末尾に「→ #番号」を書き足して、どの Issue で満たすかを対応させる。対応のない項目は、開発の Issue・`ops`・`decision` のどれかとして起票する。
- 目標の完了は、この対応表で判定する（Issue をすべて閉じただけでは完了ではない）。完了したら、Milestone のクローズとリリースを行う。TASK.md の先頭の「未リリース」は、develop が前回のリリース（なければ main）よりどれだけ進んでいるかを示す。

**目標の切り方**

- 目標は「機能ごとに、要件から実装まで」（縦）で切るのを勧める。工程で切った目標（「設計を完了させる」など）は、機能の目標と範囲が重なりやすい。
- `achieve` は既定で、要件の木を1本ずつ実装まで通す（設定 `achieve_order: "tree"`）。`"phase"` にすると工程ごとに横に進む。
- 設定 `confirm_req_assumptions: true` にすると、要件の PR に仮定があった場合、`decision` の Issue で確認されるまで、その木の基本設計に進まない（ほかの木は進める）。

**まとめレビュー（`/testfirst-waterfall:achieve` の自律実行）**

- Milestone を指定して `achieve` を実行することは、その範囲の自律実行を許可すること。AI は PR ごとの人のレビュー（上の詳細設計のゲートを含む）を保留して、自分でマージして進む。
- 保留しないもの：テスト、工程のゲート、CI（`test`・`tooling`・`link`）、フックのルール、ブランチ保護。
- 保留した PR にはラベル `review-deferred` が付き、Milestone の中の Issue「まとめレビュー: <Milestone 名>」（ラベル `review-batch`）に1件ずつ記録される。AI が置いた仮定もそこに書かれる。
- 目標の作業が終わったら、人がその Issue で PR を順に確認してチェックを付け、閉じる。問題は `change-request` の Issue として同じ Milestone に起票する。この Issue が閉じるまで Milestone は完了しない。Milestone のクローズとリリースは、そのあとで人が行う。
- 受け入れるリスク：レビュー前のコードが develop に入る。main には入らない（release は人が行う）。
- ブランチ保護で Approve を必須にすると、自律実行はマージできずに止まる。

### 3.10 AI エージェント（Claude Code / Codex）

どちらのエージェントでも、同じルールとフックで作業する。

| | Claude Code | Codex |
|---|---|---|
| 常駐ルール | `CLAUDE.md` の節 + プラグインの SessionStart フック | `AGENTS.md` の節 + `.codex/hooks.json` の SessionStart フック |
| 手順書（スキル） | プラグイン `testfirst-waterfall`（`/testfirst-waterfall:start` など） | `.agents/skills/testfirst-*`（`$testfirst-start` など） |
| 違反のブロック | プラグインのフック | `.codex/hooks/testfirst_guard.py`（同じ判定。`apply_patch` によるファイル編集も検査） |
| 導入・更新 | `/testfirst-waterfall:setup` | Claude Code の `/testfirst-waterfall:setup` で Codex 用のファイルも入れる |

- Codex のフックは、プロジェクトを信頼済みにし、`/hooks` でフックを信頼済みにするまで動かない。
- `.agents/skills/` と `.codex/hooks/` はプラグインから生成したファイル。直接直さず、プラグイン側を直して `setup` の更新モードで反映する。

