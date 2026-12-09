# レビューのゲート（`review` の設定）

詳細設計（DD）のゲート「テストリストがレビュー済み」の満たし方は、`.testfirst-waterfall.json` の `review` で決まる。

| `review` | 向いている体制 | ゲートを満たす条件 |
|---|---|---|
| `"approve"`（既定） | 2人以上のチーム | PR が他のメンバーに Approve されている（`reviewDecision` が `APPROVED`） |
| `"self"` | ひとりで開発 | PR のセルフレビューのコメントで、チェック項目がすべて人の手でチェックされている |

GitHub では、自分が作った PR を自分で Approve できない。ひとりで開発するリポジトリで `"approve"` にすると、このゲートは満たせない。

## `"self"` のときの手順

1. `finish` で DD の PR を作ったら、次のコメントを PR に投稿する（チェックは付けない）。
   ```bash
   gh pr comment <PR番号> --body-file /tmp/self-review.md
   ```
   ```markdown
   ## セルフレビュー（DD: <タスクID>）
   人が確認してチェックを付けてください。全部付いたらマージしてよい。

   - [ ] テストリストが、基本設計のインターフェースをすべて網羅している
   - [ ] 正常系・境界値・異常系がそろっている
   - [ ] 各項目が、単体テスト1つで確かめられる大きさになっている
   - [ ] IMP Issue への振り分けに漏れ・重複がない
   - [ ] pending テストの理由欄が、担当する IMP のタスクIDになっている
   ```
2. ユーザーに、GitHub の画面でコメントを開いて確認し、チェックを付けてからマージするよう伝える。
3. **AI はこのチェックを付けない。** 付けるよう頼まれた場合も、人の確認の代わりにならないことを伝え、ユーザー自身に付けてもらう。

## ゲートの確認方法

```bash
# approve
gh pr view <PR番号> --json reviewDecision --jq .reviewDecision      # APPROVED なら満たす

# self：セルフレビューのコメントがあり、未チェックの項目が残っていないこと
gh pr view <PR番号> --json comments \
  --jq '[.comments[] | select(.body | startswith("## セルフレビュー"))] | last | .body' > /tmp/sr.md
grep -q '^- \[x\]' /tmp/sr.md && ! grep -q '^- \[ \]' /tmp/sr.md && echo OK
```

- DD Issue のゲートは、PR のマージ後に `start` が子の IMP Issue に着手する前にも確認する。満たしていなければ着手しない。
- 例外：PR にラベル `review-deferred` があれば、レビューは「まとめレビュー」に保留されている（下の節）。ゲートは満たしたものとして扱い、IMP に着手してよい。

## まとめレビュー（`achieve` の自律実行）

`$testfirst-achieve <Milestone>` は、Milestone を指定された時点で、その範囲の自律実行を許可されたものとして動く。PR ごとの人のレビューは保留し、AI がマージする。レビューは、目標の作業が終わってから、次の Issue でまとめて人が行う。

- タイトル：`まとめレビュー: <Milestone 名>`
- ラベル：`review-batch`。Milestone：対象の Milestone（この Issue が閉じるまで目標は完了しない）。担当：ユーザー。
- 保留してマージした PR には、ラベル `review-deferred` を付ける（`gh pr list --label review-deferred --state merged` で一覧できる）。

Issue の本文（作成時）：
```markdown
## まとめレビュー（<Milestone 名>）
`achieve` が人のレビューを保留してマージした PR の一覧です。上から順に確認し、問題がなければチェックを付けてください。
問題があれば `change-request` の Issue を起票し（同じ Milestone）、この一覧にその番号を書き添えてください。
すべて確認したら、この Issue を閉じてください。そのあとで Milestone のクローズ（とリリース）を行います。

## 範囲の調整
<!-- achieve が行った付け替えと起票 -->

## 確認する PR
```

マージした PR ごとに、本文の末尾へ追記する（既存の行とチェックは変えない。本文を読み、末尾に足して `gh issue edit <番号> --body-file` で書き戻す）：
```markdown
- [ ] PR #<PR番号> <タスクID> [<工程>] <タイトル>
  - 仮定：<PR の「仮定」。なければ「なし」>
```
DD の PR には、DD のレビューの観点を子項目として付ける（上の「`"self"` のときの手順」の5項目と同じ文面）。

- **AI はまとめレビューのチェックを付けず、この Issue を閉じない。**
- 「範囲の調整」には、`achieve` が行った Milestone の付け替え・起票・タイトルから推定した対象の工程を書く。
- 人の判断（`decision`）と人の作業（`ops`）の Issue は、本文の問いとしてではなく、Issue 番号で「範囲の調整」に並べる（人はそれぞれの Issue で答える。答えると、止まっていた下流が進む）。
- まとめレビューを閉じたら、`achieve` を再実行すると、完了条件を確かめたうえで Milestone のクローズとリリースを提案する。
