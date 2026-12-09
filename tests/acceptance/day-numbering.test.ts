// 受入テスト: F1 Day の自動採番
// 要件: docs/requirements/match-memo-plugin.md
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, it } from "vitest";

describe("F1 Day の自動採番", () => {
  // Given: 保存先に Day 1 と Day 3 のノートがある
  // When: 「新しいDayを始める」を実行する
  // Then: Day 4 が作られる(欠番は埋めない)
  it.fails("REQ-001 Day の自動採番 [T-0003]", () => {
    throw new Error("未実装: REQ-001");
  });

  // Given: 保存先の設定が初期値である
  // When: 新しい Day を始める
  // Then: `試合メモ/Day 1.md` が作られる
  it.fails("REQ-002 ノート名と保存先 [T-0003]", () => {
    throw new Error("未実装: REQ-002");
  });

  // Given: 新しい Day のノートを作る
  // When: ノートの本文を読む
  // Then: 先頭に記入日時があり、Day 番号は日時と無関係である
  it.fails("REQ-003 記入日時の記録 [T-0003]", () => {
    throw new Error("未実装: REQ-003");
  });

  // Given: Day 2 を始めてから日付をまたいだ
  // When: 「今のDayに試合を足す」を実行する
  // Then: 新しい Day は作られず Day 2 に試合が足される
  it.fails("REQ-004 Day の切り替えは明示操作だけ [T-0003]", () => {
    throw new Error("未実装: REQ-004");
  });

});
