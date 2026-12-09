// 受入テスト: F6/F7 AI 用コピーと設定
// 要件: docs/requirements/match-memo-plugin.md
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, it } from "vitest";

describe("F6/F7 AI 用コピーと設定", () => {
  // Given: 分析・ブリーフィング・対戦結果が書かれた試合がある
  // When: 試合を選んで AI 用にコピーする
  // Then: 前の試合の分析、ブリーフィング、対戦結果、依頼文の順の文章がクリップボードに入る
  it.fails("REQ-070 AI 用にコピー [T-0003]", () => {
    throw new Error("未実装: REQ-070");
  });

  // Given: 設定で依頼文を書き換えた
  // When: AI 用にコピーする
  // Then: 書き換えた依頼文が付く
  it.fails("REQ-071 依頼文の編集 [T-0003]", () => {
    throw new Error("未実装: REQ-071");
  });

  // Given: 現在の Day がある
  // When: コマンドを実行する
  // Then: 追加の操作なしに、現在の Day がクリップボードにコピーされる
  it.fails("REQ-072 「現在のDayをAI用にコピー」コマンド [T-0003]", () => {
    throw new Error("未実装: REQ-072");
  });

  // Given: 設定画面を開いた
  // When: 各項目を変更する
  // Then: 変更が保存され、初期値に戻す操作で仮のテンプレートに戻る
  it.fails("REQ-080 設定項目 [T-0003]", () => {
    throw new Error("未実装: REQ-080");
  });

});
