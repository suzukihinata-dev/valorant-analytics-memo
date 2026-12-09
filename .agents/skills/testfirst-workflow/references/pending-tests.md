# pending テスト

上流（REQ / BD）で先に書いたテストは、実装がないので失敗する。develop の CI を赤にしないため、**タスクIDつきの pending** にしておく。実装する Issue でその印を外す。

## 書き方（理由の欄に、印を外す担当の IMP Issue のタスクIDを書く）

まだ IMP Issue がない場合は、書いた REQ / BD Issue のタスクIDを書き、IMP Issue を作るときに置き換える。

| 言語・フレームワーク | 書き方 | 外し忘れの検出 |
|---|---|---|
| Python / pytest | `@pytest.mark.xfail(strict=True, reason="T-0018")` | 実装後に通ると XPASS で失敗する（自動で気づける） |
| TypeScript / Jest 28+ | `test.failing("…  [T-0018]", () => {…})` | 通ると失敗する |
| TypeScript / Vitest | `it.fails("… [T-0018]", () => {…})` | 通ると失敗する |
| Java / JUnit 5 | `@Disabled("T-0018")` | 検出なし（grep で確認） |
| Rust | `#[ignore = "T-0018"]` | 検出なし（grep で確認） |
| C / C++ (GoogleTest) | テスト名を `DISABLED_` で始め、コメントに `// T-0018` | 検出なし（grep で確認） |

- 理由の欄のタスクIDは、**文字列リテラルで直接書く**（`reason="T-0018"`）。変数や定数を経由すると、release 前の検査（grep）で見つけられない。
- 「失敗を期待する」書き方（xfail strict、`test.failing`、`it.fails`）がある場合はそれを優先する。印を外し忘れても、実装が終わった時点でテストが失敗して気づける。

## 検査

```bash
# ある Issue の印が残っていないか（finish のゲート）
grep -rnE 'T-0018' tests/

# release の前に、pending が1つも残っていないか
grep -rnE 'xfail\(strict=True, reason="(T|R[0-9]+|BL)-|test\.failing\(|it\.fails\(|@Disabled\("(T|R[0-9]+|BL)-|ignore = "(T|R[0-9]+|BL)-|DISABLED_' tests/
```

- release の検査で見つかった場合は、対応する IMP Issue が漏れている。release を止めてユーザーに報告する。
