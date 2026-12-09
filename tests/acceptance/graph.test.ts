// 受入テスト: F5 グラフ画面
// 要件: docs/requirements/match-memo-plugin.md
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, it } from "vitest";

describe("F5 グラフ画面", () => {
  // Given: 保存先とそのサブフォルダにノートがあり、1つの試合に scoreboard ブロックが2つある
  // When: 集計する
  // Then: サブフォルダも含まれ、1試合あたり最初のブロックだけが使われる
  it.fails("REQ-050 集計の対象 [T-0003]", () => {
    throw new Error("未実装: REQ-050");
  });

  // Given: Day 2 の2戦目、Day 1 の1戦目、Day 2 の1戦目がある
  // When: 並べる
  // Then: Day1-1、Day2-1、Day2-2 の順になる
  it.fails("REQ-051 並べ順 [T-0003]", () => {
    throw new Error("未実装: REQ-051");
  });

  // Given: acs が欠けた試合がある
  // When: 集計する
  // Then: その試合は一覧に残り、ACS だけが「値なし」になる
  it.fails("REQ-052 必須項目が欠けた試合も対象 [T-0003]", () => {
    throw new Error("未実装: REQ-052");
  });

  // Given: 試合が1件以上ある
  // When: 「スコアの推移を開く」を実行する
  // Then: 5つの部分が上から順に表示される
  it.fails("REQ-053 画面の構成 [T-0003]", () => {
    throw new Error("未実装: REQ-053");
  });

  // Given: 範囲を「直近5試合」、指標を ACS だけにして閉じた
  // When: 画面を開き直す
  // Then: 同じ絞り込みと指標で表示される
  it.fails("REQ-054 絞り込み・指標の選択と設定への保存 [T-0003]", () => {
    throw new Error("未実装: REQ-054");
  });

  // Given: 値が1つ欠けた5試合分のデータがある
  // When: グラフを描く
  // Then: 欠けた試合で線が切れ(0として描かない)、平均線と3本の目盛りがあり、勝ち・負け・引き分けで点の見た目が違う
  it.fails("REQ-055 指標ごとの折れ線グラフ [T-0003]", () => {
    throw new Error("未実装: REQ-055");
  });

  // Given: 勝ち3・負け1・引き分け1の5試合
  // When: まとめの数字を計算する
  // Then: 試合数は「3勝 1敗 1分」、勝率は 75% になる
  it.fails("REQ-056 まとめの数字 [T-0003]", () => {
    throw new Error("未実装: REQ-056");
  });

  // Given: グラフと一覧表が表示されている
  // When: 点を押し、列の見出しを押す
  // Then: 該当の見出しが開き、一覧表が並べ替わる
  it.fails("REQ-057 操作(吹き出し・ジャンプ・並べ替え) [T-0003]", () => {
    throw new Error("未実装: REQ-057");
  });

  // Given: グラフ画面を開いている
  // When: 0.3秒間隔でノートを3回変更する
  // Then: 描き直しは最後の変更から0.5秒後に1回だけ行われる
  it.fails("REQ-058 自動再描画 [T-0003]", () => {
    throw new Error("未実装: REQ-058");
  });

  // Given: 500試合分のデータがある
  // When: グラフ画面を開く
  // Then: 1秒以内に表示される
  it.fails("REQ-059 表示の速さ [T-0003]", () => {
    throw new Error("未実装: REQ-059");
  });

  // Given: 試合が0件、または1件である
  // When: グラフ画面を開く
  // Then: 0件では案内文とボタンが、1件では中央に点が1つだけ表示される
  it.fails("REQ-060 データがないときの表示 [T-0003]", () => {
    throw new Error("未実装: REQ-060");
  });

});
