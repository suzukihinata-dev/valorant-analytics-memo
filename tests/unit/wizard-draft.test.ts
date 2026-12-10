import { describe, expect, it } from "vitest";
import { createDraftManager } from "../../src/wizard/draft";
import type { Draft, KeyValueStore } from "../../src/wizard/types";

const draft = (over: Partial<Draft> = {}): Draft => ({
  state: { step: "result", matchNumber: 3, fields: { a: "x" }, scoreboard: { acs: "5" } },
  target: null,
  savedAt: "2026-12-09T21:00:00Z",
  ...over,
});
function memory(initial: Record<string, unknown> = {}) {
  const box = { data: initial };
  const store: KeyValueStore = { load: async () => box.data, save: async (d) => { box.data = d; } };
  return { box, store };
}

describe("createDraftManager", () => {
  it("save した下書きを load で読める", async () => {
    const m = createDraftManager(memory().store);
    await m.save(draft());
    expect(await m.load()).toEqual(draft());
  });
  it("下書きがなければ load は null", async () => {
    expect(await createDraftManager(memory().store).load()).toBeNull();
  });
  it("clear すると load は null", async () => {
    const m = createDraftManager(memory().store);
    await m.save(draft());
    await m.clear();
    expect(await m.load()).toBeNull();
  });
  it("壊れたデータ(型が違う)は null", async () => {
    expect(await createDraftManager(memory({ draft: "壊れた" }).store).load()).toBeNull();
    expect(await createDraftManager(memory({ draft: { state: 1 } }).store).load()).toBeNull();
  });
  it("保存は `draft` のキーに行う", async () => {
    const { box, store } = memory();
    await createDraftManager(store).save(draft());
    expect(Object.keys(box.data)).toEqual(["draft"]);
  });
  it("ほかのキー(設定)を壊さない", async () => {
    const { box, store } = memory({ folder: "試合メモ/" });
    const m = createDraftManager(store);
    await m.save(draft());
    expect(box.data.folder).toBe("試合メモ/");
    await m.clear();
    expect(box.data.folder).toBe("試合メモ/");
    expect("draft" in box.data).toBe(false);
  });
  it("target(新規は null、再編集は path と matchNumber)を保つ", async () => {
    const m = createDraftManager(memory().store);
    await m.save(draft({ target: { path: "試合メモ/Day 1.md", matchNumber: 2 } }));
    expect((await m.load())?.target).toEqual({ path: "試合メモ/Day 1.md", matchNumber: 2 });
  });
  it("savedAt を保つ", async () => {
    const m = createDraftManager(memory().store);
    await m.save(draft({ savedAt: "2026-01-01T00:00:00Z" }));
    expect((await m.load())?.savedAt).toBe("2026-01-01T00:00:00Z");
  });
});

describe("旧版の下書き(T-0226)", () => {
  it.fails("旧版の画面(freeform・briefing・analysis)の下書きは読まなかったことにする [T-0226]", async () => {
    for (const step of ["freeform", "briefing", "analysis"]) {
      const m = createDraftManager(memory({ draft: { ...draft(), state: { ...draft().state, step } } }).store);
      expect(await m.load()).toBeNull();
    }
  });
  it("新しい画面(reflection)の下書きは読める", async () => {
    const d = draft({ state: { step: "reflection", matchNumber: 3, fields: { review: "x" }, scoreboard: {} } });
    const m = createDraftManager(memory().store);
    await m.save(d);
    expect(await m.load()).toEqual(d);
  });
});
