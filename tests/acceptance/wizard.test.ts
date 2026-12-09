// 受入テスト: F2/F3 ウィザード入力
// 要件: docs/requirements/match-memo-plugin.md
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, it } from "vitest";

describe("F2/F3 ウィザード入力", () => {
  // Given: 「試合を記録」を開いた
  // When: 「次へ」を5回押す
  // Then: 順に6画面が表示され、確認画面で保存できる。「戻る」で前の画面へ戻れる
  it.fails("REQ-010 ウィザードの6画面 [T-0003]", () => {
    throw new Error("未実装: REQ-010");
  });

  // Given: ウィザードの途中まで入力して閉じた
  // When: 「試合を記録」を開き直す
  // Then: 入力済みの内容と閉じたときの画面から再開できる
  it.fails("REQ-011 下書きの保持と再開 [T-0003]", () => {
    throw new Error("未実装: REQ-011");
  });

  // Given: 前の試合に「次の試合で試すこと」が書いてある
  // When: ブリーフィング画面を開く
  // Then: 前の試合の「次の試合で試すこと」が参考として表示される
  it.fails("REQ-012 前回の「次に試すこと」を参考表示 [T-0003]", () => {
    throw new Error("未実装: REQ-012");
  });

  // Given: 保存済みの試合がある
  // When: その試合をウィザードで開いて内容を変えて保存する
  // Then: ノート内のその試合の部分だけが更新される
  it.fails("REQ-013 既存の試合の再編集 [T-0003]", () => {
    throw new Error("未実装: REQ-013");
  });

  // Given: 設定を変更していない
  // When: ウィザードを開く
  // Then: 各ステップに仮のテンプレートの欄が並んでいる
  it.fails("REQ-014 入力欄のテンプレートの初期値 [T-0003]", () => {
    throw new Error("未実装: REQ-014");
  });

  // Given: ウィザードを開いた
  // When: 全ステップを見る
  // Then: Markdown 記法を書かなければ入力できない欄がない
  it.fails("REQ-020 Markdown を直接書かない入力 [T-0003]", () => {
    throw new Error("未実装: REQ-020");
  });

  // Given: 箇条書きの欄がある
  // When: 「＋項目を追加」を押す
  // Then: 入力行が1行増える
  it.fails("REQ-021 箇条書き欄の追加ボタン [T-0003]", () => {
    throw new Error("未実装: REQ-021");
  });

  // Given: 1試合分を入力した
  // When: 保存する
  // Then: `## 1戦目` の下に `### ブリーフィング` などの見出しが同じ順で出力される
  it.fails("REQ-022 Artifact 版と同じ見出し構成での出力 [T-0003]", () => {
    throw new Error("未実装: REQ-022");
  });

});
