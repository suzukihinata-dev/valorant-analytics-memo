# フェーズごとの手順

各フェーズの成果物は `feature/<ID>-<名前>` ブランチで作り、PR で develop に取り込む。
PR 本文には `Closes #<Issue番号>` を書く。マージ方法は `--merge`（squash しない）。

---

## REQ — 要件定義

**入力**：ユーザーの要望、既存の要件定義書
**手順**
1. `docs/requirements/<要件名>.md` に要件を書く。各要件に `REQ-<連番>` を振る。
   - 書く項目：目的、利用者、振る舞い（入力 → 出力）、制約、受入基準
   - あいまいな点はユーザーに質問する。推測で埋めない。
2. 要件ごとに受入テストを `tests/acceptance/` に書く（Given/When/Then）。
   - テスト名かコメントに `REQ-<連番>` を入れ、要件と対応させる。
   - すべて pending にする（`pending-tests.md`）。理由の欄にこの Issue のタスクIDを入れる。
3. 基本設計の Issue を、要件定義書から決まる単位（機能のまとまり・モジュール）ごとにそろえ、この Issue の Sub-Issue にする（**分け直し**）。`plan` が作った仮の基本設計（本文に「上流完了後に確定」）があれば、1つ目の単位に中身を書き直し、残りの単位は新しく起票する。仮のまま残さない。

**ゲートの確認**
- 分け直しの検査 `python3 "$(git rev-parse --show-toplevel)/.agents/skills/testfirst-workflow/scripts/milestone_scan.py" split-check <番号>` が通る（子の基本設計があり、仮のままのものがない）。
- 要件の `REQ-*` がすべて、どれかの受入テストから参照されている（grep で照合する）。
- 受入テストを実行すると、pending として扱われ、失敗にならない。

---

## BD — 基本設計

**入力**：親の REQ Issue、要件定義書
**手順**
1. `docs/design/basic/<モジュール>.md` に書く。
   - 書く項目：責務、公開インターフェース（関数・クラス・API のシグネチャ）、依存関係、エラーの扱い
2. インターフェースのスタブを実装する（シグネチャだけ、本体は未実装の例外を投げる）。
3. 結合テスト・システムテストを `tests/integration/` に書き、pending にする。
4. 新しい技術を使う場合は、試作用の Issue（`[BD] spike: <内容>`）を起票する。試作は TDD で行い、使い捨てる。設計が固まったら試作ブランチは PR せずに閉じる。
5. 詳細設計の Issue を、基本設計書のモジュール・公開インターフェースの単位ごとにそろえ、Sub-Issue にする（**分け直し**）。仮の詳細設計（本文に「上流完了後に確定」）は1つ目の単位に書き直し、残りは新しく起票する。設計の中で別の設計課題（共有の基盤、横断的な規則など）が見つかったら、`change-request` の BD として起票し、それに依存する Issue の「依存」に書く。

**ゲートの確認**
- 分け直しの検査 `python3 "$(git rev-parse --show-toplevel)/.agents/skills/testfirst-workflow/scripts/milestone_scan.py" split-check <番号>` が通る（子の詳細設計があり、仮のままのものがない）。
- 設計書のインターフェースそれぞれに、結合テストが1つ以上ある。
- ビルドと型チェックが通る（スタブを含む）。

---

## DD — 詳細設計

**入力**：親の BD Issue、基本設計書、スタブ
**手順**
1. `docs/design/detail/<モジュール>.md` に、関数ごとのテストリストを書く。
   ```markdown
   ## auth.verify_password
   - [ ] 正しいパスワードで true
   - [ ] 誤ったパスワードで false
   - [ ] 空文字で ValidationError
   ```
   - 正常系 → 境界値 → 異常系の順に並べる。
   - 1項目 = 1つの単体テストで確かめられる振る舞い。
2. テストリストを、半日〜1日で終わるまとまり（目安：10項目以内）に分ける。
3. まとまりごとに IMP の Issue を起票し、本文のテストリスト欄に項目を貼り、Sub-Issue にする。実装の順序（あるまとまりが別のまとまりの関数を使う、など）があれば、後のまとまりに先のまとまりを「blocked by」で登録し、本文に `> 依存: #N` と書く（`references/github-ops.md` の「依存」）。実装の Issue は、ここ（詳細設計）でだけ起票する。`plan` は実装の Issue を作らない。

**ゲートの確認**
- 分け直しの検査 `python3 "$(git rev-parse --show-toplevel)/.agents/skills/testfirst-workflow/scripts/milestone_scan.py" split-check <番号>` が通る（子の実装があり、どれもテストリストが1〜10項目で、仮のままのものがない）。
- 設計書の PR がレビュー済み。満たし方は `.testfirst-waterfall.json` の `review` で決まる（`references/review.md`）。
  - `approve`：他のメンバーの Approve（`reviewDecision` が `APPROVED`）
  - `self`：PR のセルフレビューのコメントで、人がすべての項目にチェックを付けている

---

## IMP — 実装

`tdd-loop.md` に従う。

**ゲートの確認（`$testfirst-finish` で行う）**
- 全テストが Green（ローカルと CI）。
- この Issue のタスクIDが付いた pending の印が、テストコードに残っていない。
  ```bash
  grep -rn "<タスクID>" tests/
  ```
- Issue 本文のテストリストがすべてチェック済み。

---

## ST — システム・受入テスト（release）

`$testfirst-release` に従う。

1. Milestone の IMP Issue がすべてクローズされていることを確認する。
2. `git switch -c release/<バージョン> develop` → `git push -u origin release/<バージョン>`
3. 全テストを実行する。pending の印が1つでも残っていたら止める（`pending-tests.md` の検査コマンド）。さらに、release ブランチの最新コミットで CI の `test`・`tooling`・`no-pending` がすべて成功していることを確かめる（`$testfirst-release` の手順4）。
4. 不具合は `[ST]` Issue として起票し、`feature/<ID>-<名前>` を release ブランチから切って TDD で修正する（再現テスト → 修正）。PR の base は `release/<バージョン>`。
5. 承認されたら PR で main に取り込み、タグを付ける。release ブランチに develop にない変更があるときだけ、develop にも PR で戻す。
6. Milestone をクローズする。ARCHIVE.md への移動は自動で行われる。
