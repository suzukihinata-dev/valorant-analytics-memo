// 受入テスト: F4 スコアボードの入力
// 要件: docs/requirements/match-memo-plugin.md
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, it } from "vitest";

describe("F4 スコアボードの入力", () => {
  // Given: 対戦結果の画面を開いた
  // When: 各項目に範囲内の値を入れる
  // Then: すべて受理され、範囲外の値は受理されない
  it.fails("REQ-030 スコアボードの項目定義 [T-0003]", () => {
    throw new Error("未実装: REQ-030");
  });

  // Given: 対戦結果の画面を開いた
  // When: 画面幅を広い・狭いに切り替える
  // Then: 広い画面で4列、スマホで2列になる
  it.fails("REQ-031 数値欄の格子とレスポンシブ [T-0003]", () => {
    throw new Error("未実装: REQ-031");
  });

  // Given: 任意項目を空欄にして入力した
  // When: 保存する
  // Then: 保存した scoreboard ブロックに空欄の項目の行がない
  it.fails("REQ-032 任意項目の空欄は保存しない [T-0003]", () => {
    throw new Error("未実装: REQ-032");
  });

  // Given: k=16、d=0、score が 0-0
  // When: 表示用の値を計算する
  // Then: K/D は 16、ラウンド数は「−」になり、計算結果はノートに保存されない
  it.fails("REQ-033 自動計算する値 [T-0003]", () => {
    throw new Error("未実装: REQ-033");
  });

  // Given: 必須の acs が空である
  // When: 対戦結果の画面で「次へ」を押す
  // Then: 先に進めず、acs が赤枠になり理由が欄の下に表示される
  it.fails("REQ-034 「次へ」での入力チェック [T-0003]", () => {
    throw new Error("未実装: REQ-034");
  });

  // Given: result が VICTORY で score が 5-13 である
  // When: 「次へ」を押して保存する
  // Then: 警告が表示されるが保存できる
  it.fails("REQ-035 勝敗とスコアの矛盾の警告 [T-0003]", () => {
    throw new Error("未実装: REQ-035");
  });

  // Given: dmg_r に全角「３８，９」を入力した
  // When: 保存する
  // Then: `dmg_r: 38.9` として保存される
  it.fails("REQ-036 小数の正規化 [T-0003]", () => {
    throw new Error("未実装: REQ-036");
  });

  // Given: 貼り付け欄に `VICTORY 13 : 2` と `57 | 1 / 8 / 7 | 2 | 0 | 1 | 1` を貼る
  // When: 貼り付ける
  // Then: result=VICTORY、score_ally=13、score_enemy=2、acs=57、k=1、d=8、a=7、econ=2、fb=0、plants=1、defuses=1 が入る
  it.fails("REQ-037 貼り付けによる自動入力 [T-0003]", () => {
    throw new Error("未実装: REQ-037");
  });

  // Given: 貼り付けで3項目が拾えた
  // When: 貼り付ける
  // Then: 3項目が2秒間ハイライトされ「3項目」と表示される
  it.fails("REQ-038 自動入力のハイライトと件数 [T-0003]", () => {
    throw new Error("未実装: REQ-038");
  });

});
