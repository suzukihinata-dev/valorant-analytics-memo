// 受入テスト: F4 スコアボードの保存形式と表示
// 要件: docs/requirements/match-memo-plugin.md
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, it } from "vitest";

describe("F4 スコアボードの保存形式と表示", () => {
  // Given: result=VICTORY、score 13-2、k=1、d=8、a=7 の試合を保存する
  // When: ノートを読む
  // Then: `score: 13-2` と `kda: 1/8/7` を含む scoreboard ブロックが F4-1 の順で書かれている
  it.fails("REQ-040 scoreboard ブロックの保存形式 [T-0003]", () => {
    throw new Error("未実装: REQ-040");
  });

  // Given: ブロックに `memo: 手書き` の行がある
  // When: ウィザードで編集して保存する
  // Then: `memo: 手書き` の行が残っている
  it.fails("REQ-041 知らないキーの保持 [T-0003]", () => {
    throw new Error("未実装: REQ-041");
  });

  // Given: ブロックの3行目が `キー: 値` の形でない
  // When: カードを表示する
  // Then: 「読めない行があります(3行目)」と表示される
  it.fails("REQ-042 読めない行の表示 [T-0003]", () => {
    throw new Error("未実装: REQ-042");
  });

  // Given: ブロックのキーが `結果`・`スコア`・`K` である
  // When: 読み込んで編集・保存する
  // Then: 値が読み込まれ、保存後は `result`・`score`・`kda` の形式になる
  it.fails("REQ-043 Artifact 版の日本語キーの読み込み [T-0003]", () => {
    throw new Error("未実装: REQ-043");
  });

  // Given: scoreboard ブロックがあるノートを閲覧モードで開く
  // When: ブロックを表示する
  // Then: 3段のカードとして表示され、素のテキストは見えない
  it.fails("REQ-044 閲覧モードのカード表示 [T-0003]", () => {
    throw new Error("未実装: REQ-044");
  });

  // Given: ライトテーマとダークテーマ
  // When: 勝ち・負け・引き分けのカードを表示する
  // Then: それぞれ緑・赤・灰色で、両テーマで読める
  it.fails("REQ-045 結果の色とテーマ対応 [T-0003]", () => {
    throw new Error("未実装: REQ-045");
  });

  // Given: カードを表示している
  // When: 「編集」を押して値を変え保存する
  // Then: 対戦結果の画面だけが開き、保存後はそのブロック以外のノートの内容が変わらない
  it.fails("REQ-046 カードの「編集」ボタン [T-0003]", () => {
    throw new Error("未実装: REQ-046");
  });

});
