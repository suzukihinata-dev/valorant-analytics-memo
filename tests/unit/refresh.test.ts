import { afterEach, describe, expect, it, vi } from "vitest";
import { createDebouncer, isTargetPath } from "../../src/graph/refresh";

afterEach(() => vi.useRealTimers());

describe("createDebouncer", () => {
  it("最後の call から 500ms 後に1回だけ実行する", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = createDebouncer(fn);
    d.call();
    vi.advanceTimersByTime(499);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it("続けて call しても1回", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = createDebouncer(fn);
    d.call(); vi.advanceTimersByTime(300); d.call(); vi.advanceTimersByTime(300); d.call();
    vi.advanceTimersByTime(499);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it("cancel すると実行しない", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const d = createDebouncer(fn);
    d.call();
    d.cancel();
    vi.advanceTimersByTime(1000);
    expect(fn).not.toHaveBeenCalled();
  });
  it("ms を指定できる", () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    createDebouncer(fn, 100).call();
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("isTargetPath", () => {
  it("保存先フォルダの中のノートは true", () => expect(isTargetPath("試合メモ/Day 1.md", "試合メモ/")).toBe(true));
  it("サブフォルダも true", () => expect(isTargetPath("試合メモ/sub/dir/Day 1.md", "試合メモ/")).toBe(true));
  it("保存先の外は false", () => expect(isTargetPath("その他/Day 1.md", "試合メモ/")).toBe(false));
  it("フォルダ名が前方一致だけの別フォルダは false", () => {
    expect(isTargetPath("試合メモ2/Day 1.md", "試合メモ/")).toBe(false);
    expect(isTargetPath("試合メモ/Day 1.md", "試合メモ")).toBe(true);
  });
});
