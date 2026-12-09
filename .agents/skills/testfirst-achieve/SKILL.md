---
name: testfirst-achieve
description: >
  This skill should be used when the user runs $testfirst-achieve or asks
  "Milestone #7 を完了させて", "設計を完了させるを進めて", "この目標を終わらせて", "続きを進めて",
  or "complete milestone 7" in a repository using the test-first waterfall method. Given only a
  Milestone, it links Issues to it, decomposes it with plan, then autonomously runs start → phase
  work → finish → merge for each ready Issue, deferring human review to one batch review Issue
  that the user works through after the Milestone's work is done.
---

<!-- testfirst-waterfall プラグインから自動生成（tools/build_codex_assets.py）。直接編集しない。 -->

# Milestone（目標）を完了させる（自律実行）

引数: ユーザーの依頼文から読み取る。

## 考え方

- **Milestone を指定することは、その範囲の自律実行を許可すること。** 範囲は、Milestone の説明の「対象の工程」と「スコープ（含む／含まない）」、つまり Milestone に入っている Issue の集合。ユーザーは「#7 を完了させて」と言うだけでよい。
- **人のレビューは、目標の作業が終わってからまとめて行う。** 実行中は、PR ごとのレビュー（DD のレビューのゲートを含む）を保留し、AI がマージして先へ進む。保留した PR はすべて「まとめレビュー」の Issue（ラベル `review-batch`）に記録する。この Issue が閉じるまで、Milestone は完了しない。
- **機械のゲートは保留しない。** テスト（`test_command`）、工程のゲート（`finish` の確認）、CI（`test`・`tooling`・`link`）、フックのルールは、すべて満たしてからマージする。
- **1件ずつ、要件の木ごとに縦に進める。** 着手できる Issue（親と依存先が完了している、担当がいない）を選び、`start` → 工程の作業 → `finish` → マージを繰り返す。既定（設定 `achieve_order: "tree"`）では、着手済みの要件の木を実装と受入テストの接続まで通してから、次の木へ進む（動くものと仮定の当否を早く確かめるため）。`"phase"` にすると、全要件 → 全基本設計 →…と工程ごとに横に進む。
- **人の作業（`ops`）と人の判断（`decision`）には着手しない。** 一覧にして報告し、判断を待つ Issue の下流だけを止めて、ほかは進める。
- **目標の完了は、完了条件で判定する。** Issue をすべて閉じても、完了条件の各項目に対応する Issue（説明の「→ #番号」）が満たされていなければ完了ではない。
- **状態は毎回 GitHub から読み直す。** 途中で止まっても、再実行すると続きから進む。
- 判定はスクリプトで行う：
  ```bash
  python3 "$(git rev-parse --show-toplevel)/.agents/skills/testfirst-workflow/scripts/milestone_scan.py" next "<Milestone>"
  ```
  出力：進捗、期限と残りの見積もり、着手できる Issue（この順に進める）、作業中、人の判断待ち、待ち、ほかの人が担当、まとめレビュー。

## オプション

| オプション | 意味 |
|---|---|
| `--review-each` | 自律マージをやめ、PR ごとに人のレビューとマージを待つ（v0.5 までの動き）。PR を作ったら次の着手できる Issue へ進み、人の判断待ちだけになったら止まる |
| `--max <件数>` | この実行でマージまで進める Issue の数の上限。省略時は、作業の Issue がなくなるか、止まる条件に当たるまで続ける |

## 手順

### 1. 目標を確かめる
1. `.testfirst-waterfall.json` と `test_command` があることを確かめる（なければ Claude Code の `/testfirst-waterfall:setup` を提案して止まる）。
2. `milestone_scan.py next "<Milestone>"` を実行する。
3. 「対象の工程」：
   - 説明に書かれていれば、それに従う。
   - タイトルからの推定なら、推定した工程を「仮定」として記録して進む（手順5のまとめレビューで確認してもらう）。
   - 推定もできない、または完了条件もスコープも空で範囲が決められない場合だけ、`plan` の手順1に従ってユーザーに質問して止まる。
4. 期限：残りの見積もりが期限までの日数×人数を超えるなら、警告を報告に含めて進む（範囲は勝手に削らない）。
5. ほかに期限を過ぎた目標があれば、報告の最初に書く（この目標の自律実行は続ける。どちらを先にするかはユーザーが決める）。
6. 完了条件：出力の「完了条件」に「対応なし」の項目があれば、手順2で Issue に落とす。完了条件が書かれていなければ、手順1の3と同じく質問して止まる。

### 2. 範囲を整える（初回、または Issue が足りないとき）
1. **紐付け**：`$testfirst-triage` の手順2〜4を、付け先か今の Milestone がこの Milestone の候補に限って、承認を省略して行う（`--auto` と同じ。「要確認」と「（なし）」は付け替えず、報告に回す）。
2. **分解**：`$testfirst-plan <Milestone> --auto` の手順2〜6に従う（完了条件の対応表、足りない REQ / BD / DD の起票、人の作業・人の判断の起票、上流待ちの仮の Issue、期限のチェック）。完了条件の項目に「→ #番号」を書き足すのも、自律実行の許可の範囲で行い、まとめレビューに記録する。
3. 規則に反する実装の仮 Issue（`milestone_scan.py scan` の同名の表のうち、この Milestone のもの）は、`not planned` で閉じる（実装の Issue は詳細設計の finish で起票し直される）。
4. 付け替え・起票・クローズの内容は、まとめレビューの Issue（手順4の1）に「範囲の調整」として記録する。`plan` の「範囲の重複（要判断）」の Issue は付け替えず、その Issue と同じ内容の起票もしない。どの目標で扱うかの判断として、まとめレビューの「範囲の調整」に一覧を書く。

### 3. 1件ずつ進める（繰り返し）
1. `milestone_scan.py next "<Milestone>"` で状況を読み直す。
2. 次の順で、取り組む Issue を1件決める。
   0. 「PR の判断待ち」に、前回の実行で作ってマージしていない PR（この Milestone の Issue のもの）があれば、手順5の CI の確認から再開する（`--review-each` のときを除く）。
   1. 「作業中（自分）」があれば、その続き（ブランチ `feature/<タスクID>-…` に切り替える）。
   2. なければ「着手できる」の先頭。
   3. どちらもなければ、手順5へ。
3. `$testfirst-start <番号>` の手順で着手する。DD のレビューが保留（PR にラベル `review-deferred`）でも、IMP に着手してよい。
4. `testfirst-workflow` スキルの `references/phases.md` の、その工程の作業を行う（IMP は `references/tdd-loop.md` の Canon TDD）。
   - Issue・設計書・Milestone の記述から決められない判断は、重さで扱いを分ける。
     - **小さい判断**（その Issue の中で閉じる、あとで直しても影響が小さい）：いちばん妥当な読み方を選んで進め、PR の本文の `## 仮定（まとめレビューで確認）` に書く。
     - **重い判断**（範囲や方針が変わる、下流の多くの Issue の前提になる、外部の人や運用が関わる）：ラベル `decision` の Issue を起票し（テンプレート `decision.md`）、止まる Issue の blocked by に登録する。この Issue は進めずに、次の着手できる Issue へ移る。
   - 設定 `confirm_req_assumptions` が `true` のときは、要件の PR をマージしたあと、その PR に仮定があれば `decision` の Issue「要件 #<番号> の仮定の確認」を起票し、子の基本設計の blocked by に登録する（その木は確認まで止まり、ほかの木を進める）。
5. `$testfirst-finish` の手順で、ゲートを確かめて PR を作り、CI を待つ（セルフレビューのコメントは投稿しない。手順4で記録する）。
   - CI が失敗したら、原因を直して再実行する。2回直しても通らなければ、その Issue を止めて報告に回し、ほかの着手できる Issue へ進む。
6. **マージ**（`--review-each` のときは行わず、次の Issue へ）：
   1. CI のチェックがすべて成功し、PR が Draft でないことを確かめる（`gh pr checks <PR番号>`）。ブランチ保護で必須チェックを設定できないリポジトリ（無料プランの private など）もあるので、ここで必ず確かめる。
   2. 要件・基本設計・詳細設計の PR なら、分け直しの検査 `python3 "$(git rev-parse --show-toplevel)/.agents/skills/testfirst-workflow/scripts/milestone_scan.py" split-check <Issue番号>` が通ることを確かめる（CI の `link` も同じ検査をする）。通らなければ子の Issue を分け直してから戻る。
   3. まとめレビューに記録する（手順4の2）。
   4. ラベルを付けてマージし、develop を最新にする。
      ```bash
      gh pr edit <PR番号> --add-label review-deferred
      gh pr merge <PR番号> --merge --delete-branch
      git switch develop && git pull --ff-only
      ```
   5. ブランチ保護（Approve が必須など）でマージできない場合は、保護を迂回せず（`--admin` は使わない）止まり、ブランチ保護の設定（Approve を必須にしない）を案内する。
7. `--max` に達したら手順5へ。そうでなければ1へ戻る。

### 4. まとめレビューの記録
`testfirst-workflow` スキルの `references/review.md` の「まとめレビュー」に従う。
1. Milestone にまとめレビューの Issue（`まとめレビュー: <Milestone 名>`、ラベル `review-batch`、同じ Milestone、担当はユーザー）がなければ作る。
2. マージした PR ごとに、Issue の本文の末尾へ1項目を追記する（既存の行とチェックは変えない）。DD の PR には、DD のレビューの観点を子項目として付ける。PR の「仮定」も書き写す。

### 5. 止まる・完了する
- **作業の Issue がすべて完了したら**：出力の「完了条件」を1項目ずつ確かめる（対応する Issue の完了に加えて、テストの実行や成果物の存在も見る）。「対応なし」や満たしていない項目は、不足分を Issue（開発・`ops`・`decision`）として起票し、開発の分は手順3へ戻る。そのうえで、まとめレビューの Issue をユーザーに渡す（何件の PR を、どの観点で見てほしいか、残っている人の作業と人の判断）。
- **まとめレビューが閉じていて、完了条件をすべて満たしていたら**（再実行したとき）：Milestone のクローズと、リリース（`$testfirst-release <Milestone> <版>`）を提案する。どちらもユーザーの確認を得てから行う。リリースしないまま次の目標へ進むと、main が古いまま変更が溜まる（TASK.md の「未リリース」に出る）。
- **止まる条件**：残りが人の作業・人の判断・まとめレビューだけになった、範囲が決められない（手順1の3）、ブランチ保護でマージできない、CI を2回直しても通らない Issue しか残らない、ほかの人の担当や外部の待ちしか残らない、`--max` に達した。いずれも、何を待っているかを示して終わる。再実行すると続きから進む。

### 6. 報告する
- 進捗（完了 / 全体）、期限と残りの見積もり（間に合わない見込みなら警告）。
- この実行でマージした PR（Issue、タスクID、工程）と、止めた Issue とその理由。
- 記録した仮定と、起票した人の判断（`decision`）・人の作業（`ops`）。まとめレビューの Issue の URL と、残っている確認の件数。
- 完了条件ごとの状況（満たした見込み／未完了／対応なし）。
- 次の一手（再実行のコマンド `$testfirst-achieve <Milestone>`、またはまとめレビュー）。

## 守ること

- 保留するのは人のレビューだけ。テスト、工程のゲート、CI、フックは飛ばさない。ブランチ保護を迂回しない。
- マージするのは、この Milestone の Issue の PR だけ。main へのマージ、release、タグ、Milestone のクローズは行わない。
- まとめレビューのチェックを AI が付けない。まとめレビューの Issue を AI が閉じない。
- 1件ずつ進める。複数の Issue を1つのブランチや PR にまとめない。
- まとめレビューで問題が見つかったら、`change-request` の Issue として起票し、同じ Milestone で直す（`testfirst-workflow` スキルの「作業中に新しいタスクが出たとき」）。
