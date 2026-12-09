---
name: testfirst-plan
description: >
  This skill should be used when the user runs $testfirst-plan or asks
  "このマイルストーンを分解して", "Milestone から Issue を起票して", "次に起票すべきタスクは？",
  "設計を完了させるの計画を立てて", "期限に間に合う？", or "plan this milestone" in a repository using
  the test-first waterfall method. It reads a Milestone's goal, phase scope and due date, lays out the
  whole V-model tree (REQ → BD → DD, with BD/DD filed as upstream-wait placeholders), checks the
  deadline, and files Issues after approval.
---

<!-- testfirst-waterfall プラグインから自動生成（tools/build_codex_assets.py）。直接編集しない。 -->

# Milestone からのタスク分解

引数: ユーザーの依頼文から読み取る。

## 考え方

- **Milestone は「目標」**（例：「設計を完了させる」「Sonovade への接続」）。リリース名である必要はない。
- **Milestone ごとに「対象の工程」がある。** 説明の「対象の工程」（なければ目的と完了条件）から、その Milestone に入れる工程（REQ / BD / DD / IMP / ST）を決める。「設計を完了させる」なら REQ・BD・DD。
- **全体を先に見せ、着手は V字の順序で。** BD と DD は、上流が終わる前でも「上流待ち」の仮の Issue として起票してよい（全体量と進み具合を見えるようにするため）。着手は `start` が上流のゲートを確かめるまで止まるので、手法は崩れない。
- **IMP は先に作らない。** 実装の分け方は詳細設計のテストリストで決まるため、DD が完了してから分解する。
- **起票の前に計画を示し、承認を得る。** `--auto` があるときだけ省略してよい。
- **重複しない。** 何度実行しても、既にある Issue と同じものは作らない。

## 手順

### 1. Milestone を読む
引数は Milestone の名前、番号、URL（`…/milestone/7`）のどれでもよい。
```bash
gh api "repos/{owner}/{repo}/milestones?state=all" --jq '.[] | {number, title, due_on, open_issues, closed_issues}'
gh api "repos/{owner}/{repo}/milestones/<番号>" --jq '{title, description, due_on, state}'
```
- 見つからなければ止めて、作るかユーザーに聞く。
- 説明が空、またはテンプレートが未記入なら、`assets/milestone-template.md` の項目（目的、対象の工程、スコープ、完了条件、期限・制約）をユーザーに質問する。回答から説明文を作って示し、承認を得たら更新する（`-F description=@/tmp/milestone.md`）。
- 期限（`due_on`）がなければ、期限のチェック（手順4）は「期限なし」として飛ばす。
- **目標の切り方**：目標は「機能ごとに、要件から実装まで」（縦）で切ることを勧める。工程で切った目標（例：「設計を完了させる」）は、機能の目標と範囲が重なりやすく、どちらで進めるかが決まらずに止まりやすい。工程で切った目標を新しく作ろうとしているときは、機能ごとの目標に分ける案を先に示す（既存の目標を変えるかはユーザーが決める）。
- **完了条件は、確かめられる文にする**（例：「対応必須の自治体すべてで、クロール先が確認済み」）。機能を作るだけでは満たせない条件（実データの投入、人の確認、運用）も、ここに書く。

### 2. 現状のツリーを把握する
- まず範囲を点検する（読み取りだけ）。
  ```bash
  python3 "$(git rev-parse --show-toplevel)/.agents/skills/testfirst-workflow/scripts/milestone_scan.py" scope "<Milestone>"
  ```
  出力は4つ：「付け替え（迷いなし）」「範囲の重複（要判断）」「ほかの目標で完了済み（起票し直さない）」「この目標の Issue」。手順3の (b) と (c) はこの結果だけを使う。
- この Milestone の Issue と、Milestone のない Open な Issue と、ほかの Milestone の Issue のうちこの Milestone の範囲に関係しそうなものを一覧する。
  ```bash
  gh issue list --milestone "<名前>" --state all --limit 300 --json number,title,state,labels,milestone
  gh issue list --state open --limit 300 --json number,title,labels,milestone
  ```
- 各 Issue のフェーズ（`phase:*`）、状態、親子関係（`testfirst-workflow` スキルの `references/github-ops.md` の Sub-Issue）を調べ、REQ を根とするツリーにする。
- 各 Issue のゲートの状態を調べる（`testfirst-workflow` スキルの `references/phases.md`、DD は `references/review.md`）。

### 3. 計画を作る

**(0) 完了条件の対応表（最初に作る）**
- 手順2の `scope` の出力「完了条件と Issue の対応」を見る。完了条件の各項目について、どの Issue で満たすかを決める。
- 対応する Issue がない項目は、次のどれかとして起票する案にする（下の (a) の表に加える）。
  - **開発の Issue**：機能が足りない（要件から始める）。
  - **人の作業**（ラベル `ops`、工程ラベルなし）：実データの投入、人による調査や確認、外部への依頼など、AI が行わない作業。本文に「何を、どこまで行えば済むか」を書く。
  - **人の判断**（ラベル `decision`、工程ラベルなし）：方針や範囲を人が決めないと先へ進めない問い。本文に「問い」「選択肢」「決まらないと止まる Issue」を書き、止まる Issue の「blocked by」に登録する。
- 承認を得たら、Milestone の説明の完了条件の各項目の末尾に「→ #番号, #番号」を書き足す（`scope` と `achieve` がこれを読んで、満たしたかを判定する）。

**(a) 不足している Issue**

| 層 | 起票してよい条件 | 状態 | 分け方 |
|---|---|---|---|
| REQ | Milestone の範囲に REQ が含まれる | 通常 | スコープの「含む」のうち、リポジトリのどの REQ Issue（Milestone と状態を問わない。「not planned」は除く）にも対応していない機能ごとに1件 |
| BD | 範囲に BD が含まれ、親の REQ に BD の子がない | 親 REQ が完了済みなら通常、未完了なら **上流待ち** | 親 REQ ごとに1件（「<REQ の題名> の基本設計」）。REQ 完了後に、必要ならモジュールごとに分け直す |
| DD | 範囲に DD が含まれ、親の BD に DD の子がない | 親 BD が完了済みなら通常、未完了なら **上流待ち** | 親 BD ごとに1件 |
| OPS | 完了条件のうち、人が行う作業 | 通常（ラベル `ops`） | 作業のまとまりごとに1件。依存（何が終わったら始められるか）を書く |
| DECISION | 完了条件や設計に、人が決めないと進めない問いがある | 通常（ラベル `decision`） | 問いごとに1件。止まる Issue の blocked by にする |
| IMP | **plan では起票しない** | — | 実装の Issue は、詳細設計のテストリストが確定してから、詳細設計の finish で10項目以内ごとに起票する。範囲に実装が含まれていても、仮の実装 Issue は作らない（フックが止める） |

- 上流待ちの Issue は、ラベル `blocked-by-upstream` を付け、本文に「上流（#<親>）の完了後に内容を確定する」と書き、空欄には「（上流完了後に確定）」と書く。これが仮 Issue の印になり、親の finish の分け直しの検査と、TASK.md の「分け直し待ち」に使われる。仮 Issue は**親1件につき1件の骨組み**で、親の成果物ができたら分け直す前提のもの（実際の単位の数とは限らない）。
- 範囲に実装が含まれる目標でも、仮 Issue は詳細設計まで。手順2の点検で「規則に反する実装の仮 Issue」（`milestone_scan.py scan`）が見つかったら、`not planned` で閉じる案を出す。
- Milestone の「含まない」に当たるものは作らない。
- **規模は必ず書く。** 本文の冒頭の `> 規模: 小／中／大` を省かない（完了見込みと期限のチェックに使う。目安：小＝半日、中＝1日、大＝2日）。
- **重複の判定は、リポジトリの全 Issue を相手に行う。** ほかの目標や Milestone なしにある Issue、完了済みの Issue（手順2の「ほかの目標で完了済み」）と同じ内容のものは作らない。「範囲の重複（要判断）」の Issue と同じ内容のものも、(c) で決まるまで作らない。
- BD / DD を作るときの親は、(b)・(c) で付け替えたあとの REQ / BD を使う（親が「残す」になった REQ の子は、この目標には作らない）。

**(b) 付け替え（迷いなし）**
- 手順2の「付け替え（迷いなし）」の Issue を、この Milestone へ付け替える案に入れる（工程がこの目標の範囲にだけ入る Issue。例：Milestone なしの REQ、対象の工程が書かれていない R1 に入っている REQ）。
- タスクIDの方式が `number`（`T-0003`）なら、付け替えてもタスクIDは変わらない。`milestone`（旧方式、`R1-0003`）の場合は、着手済みの Issue を付け替えると ID が食い違うので、付け替えを提案せず、`setup` の更新モードで `number` 方式に切り替えることを勧める。
- 完了済みの Issue は付け替えない。

**(c) 範囲の重複（要判断）**
- 手順2の「範囲の重複（要判断）」の Issue は、工程がこの目標とほかの目標の両方の範囲に入っている。どちらの目標で扱うかは Milestone の記述だけでは決まらないので、1件ずつユーザーに選んでもらう。
  - **移す**：この Milestone へ付け替える。その Issue の子（Sub-Issue）で、同じくこの目標の範囲に入る Open なものも一緒に移す案にする。
  - **残す**：元の目標のままにする。この Milestone の説明のスコープ「含まない」に `#<番号> <タイトル>（「<元の目標>」で扱う）` を追記する案にする（次回からは判断済みとして扱える）。
- 選ばれるまでは、その Issue と同じ内容の Issue を起票せず、その Issue の下の BD / DD も作らない。
- `--auto` のときは、すべて「残す」と同じ扱い（付け替えず、起票もしない）にし、説明の追記もせずに報告へ回す。
- 判断材料として、各 Issue の親と子、今の目標の期限、どちらの目標の Issue と同じ要件の木にあるかを表に添える。

### 4. 期限のチェック
1. 見積もり：この Milestone の未完了の Issue（手順3で起票する予定の分を含む）の規模を合計する。規模は Issue 本文の「規模」欄（小・中・大）を使い、なければ「中」とする。換算は `.testfirst-waterfall.json` の `effort_days`（既定：小 0.5日、中 1日、大 2日）。
2. 使える量：期限までの残り日数（今日を含まない営業日ではなく暦日。土日を除くかはユーザーの説明に従う）× 並行して作業する人数。人数が説明にもなければ、ユーザーに1回だけ聞き、答えがなければ1人と仮定して明記する。
3. 比べて、見積もりが使える量を超えるなら、計画の表より**先に**警告する。
   - 何人日の超過か、どの工程が多くを占めるかを示す。
   - 対策の案を2〜3個出す（例：範囲を一部の REQ に絞って残りを次の Milestone に移す／期限を延ばす／深さを絞る＝基本設計まででいったん区切る）。
   - 決めるのはユーザー。勝手に範囲を削らない。
4. 見積もりは目安であることを必ず書く（規模の換算は仮定）。

### 5. 計画を示す
計画の表は3つ：(b) と (c) の付け替えの表（Issue、今の目標 → 付け先、理由。(c) は「移す／残す」の選択欄付き）、と起票の表（下）。

| # | 層 | タイトル案 | 状態（通常／上流待ち） | 親 | 根拠（Milestone の記述／設計書の節） | 規模 | 依存 |
- あわせて、付け替えの案、期限のチェックの結果、起票しないもの（範囲外、IMP の先送り）を示す。
- `--auto` がなければ、ここで承認を待つ。修正の指示があれば計画を直して示し直す。

### 6. 起票する（承認後）
- `$testfirst-new-task` と同じ手順で起票する（テンプレート、ラベル `phase:*`、Milestone、親への Sub-Issue 接続）。親から順に起票し、子を親につなぐ。
- 追加で、ラベル `planned` を付ける。上流待ちの Issue には `blocked-by-upstream` も付ける。なければ作る。
  ```bash
  gh label create planned --color 888780 --description "plan で起票" --force
  gh label create blocked-by-upstream --color D3D1C7 --description "上流の完了待ち（着手不可）" --force
  ```
- 本文の冒頭に次を書く。
  ```markdown
  > 起票元: $testfirst-plan（<Milestone 名>）
  > 根拠: <Milestone の記述、または設計書のパスと節>
  > 依存: #<番号>（なければ「なし」）
  > 規模: 小 / 中 / 大
  ```
- 「依存」に親以外の Issue があれば、「blocked by」としても登録する（`testfirst-workflow` スキルの `references/github-ops.md` の「依存（blocked by）」）。起票する Issue どうしの依存は、両方を起票し終えてから登録する。
- 承認された付け替えを行う：`gh issue edit <番号> --milestone "<名前>"`
- 「残す」に決まった Issue は、この Milestone の説明のスコープ「含まない」に追記する（承認を得た文面で。`gh api -X PATCH "repos/{owner}/{repo}/milestones/<番号>" -F description=@/tmp/milestone.md`）。
- 1件ずつ結果を確かめ、失敗したら止めて報告する（途中まで作った Issue は消さない）。

### 7. 報告する
- 起票した Issue（番号、タスクID、層、状態、親）と、付け替えた Issue。
- 期限のチェックの結果（見積もり、使える量、超過の有無）。
- 次に着手すべき Issue（上流待ちでないもののうち、上流の工程を優先）と、`$testfirst-start <番号>`。
- 依存関係の図は数分後に `docs/DEPENDENCIES.md`（develop）に自動で出ることを伝える（GitHub 上で Mermaid の図として表示される）。
