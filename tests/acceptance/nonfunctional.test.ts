// 受入テスト: 非機能要件
// 要件: docs/requirements/match-memo-plugin.md
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, it } from "vitest";

describe("非機能要件", () => {
  // Given: manifest.json とソースコードがある
  // When: manifest とソースを検査する
  // Then: `isDesktopOnly` が false で、Node.js・Electron の API を import していない
  it.fails("REQ-090 スマホ対応 [T-0003]", () => {
    throw new Error("未実装: REQ-090");
  });

  // Given: プラグインが作ったノートがある
  // When: ノートの内容を検査する
  // Then: プラグイン固有のバイナリや記法を含まない通常の Markdown である
  it.fails("REQ-091 保存するのは普通の Markdown だけ [T-0003]", () => {
    throw new Error("未実装: REQ-091");
  });

  // Given: Artifact 版の .md を Vault に置いた
  // When: グラフと AI コピーを実行する
  // Then: その試合が集計とコピーの対象に含まれる
  it.fails("REQ-092 Artifact 版の書き出しとの互換 [T-0003]", () => {
    throw new Error("未実装: REQ-092");
  });

  // Given: 書き換えの途中で同じノートが外部から変更された
  // When: 保存する
  // Then: 外部の変更が失われない
  it.fails("REQ-093 書き込みの安全性 [T-0003]", () => {
    throw new Error("未実装: REQ-093");
  });

  // Given: 設定を変更した
  // When: プラグインを再読み込みする
  // Then: 設定が保持される
  it.fails("REQ-094 設定の保存 [T-0003]", () => {
    throw new Error("未実装: REQ-094");
  });

  // Given: リポジトリの直下のファイルと manifest.json がある
  // When: 提出要件を検査する
  // Then: すべての要件を満たす
  it.fails("REQ-095 コミュニティプラグインの提出要件 [T-0003]", () => {
    throw new Error("未実装: REQ-095");
  });

});
