// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import MatchMemoPlugin, { DASHBOARD_VIEW_TYPE, GRAPH_VIEW_TYPE } from "../../src/main";
import { commandDefinitions } from "../../src/shell/commands";

async function loaded() {
  const plugin = new MatchMemoPlugin({} as never, {} as never) as any;
  await plugin.onload();
  return plugin;
}

describe("main.ts", () => {
  it("onload が commandDefinitions の7コマンドを登録する", async () => {
    const p = await loaded();
    expect(p.calls.commands.map((c: any) => c.name)).toEqual(commandDefinitions().map((c) => c.name));
    expect(p.calls.commands.map((c: any) => c.id)).toEqual(commandDefinitions().map((c) => c.id));
    for (const c of p.calls.commands) expect(typeof (c.callback ?? c.checkCallback)).toBe("function");
  });
  it("team のコードブロックプロセッサが、他のメンバーのスコアボードを表にする", async () => {
    const p = await loaded();
    const team = p.calls.processors.find((x: any) => x.lang === "team");
    const el = document.createElement("div");
    await team.fn("- name: Ann | ps: 80 | kda: 20/10/5", el, { sourcePath: "試合メモ/Day 1.md", getSectionInfo: () => null });
    expect(el.querySelectorAll("table.mm-team tbody tr")).toHaveLength(1);
  });
  it("scoreboard のコードブロックプロセッサを登録する", async () => {
    const p = await loaded();
    expect(p.calls.processors.map((x: any) => x.lang)).toEqual(["scoreboard", "team", "enemy"]);
    const el = document.createElement("div");
    await p.calls.processors[0].fn("result: VICTORY\nscore: 13-2", el, { sourcePath: "試合メモ/Day 1.md", getSectionInfo: () => null });
    expect(el.querySelector(".mm-result-win")).not.toBeNull();
  });
  it("グラフとダッシュボードの ItemView を登録し、コマンドとリボンから開ける", async () => {
    const p = await loaded();
    expect(p.calls.views.map((v: any) => v.type)).toEqual([GRAPH_VIEW_TYPE, DASHBOARD_VIEW_TYPE]);
    expect(p.calls.ribbons.length).toBeGreaterThanOrEqual(1);
    expect(typeof p.calls.ribbons[0].cb).toBe("function");
  });
  it("設定タブを登録し、loadData/saveData で設定を読み書きする", async () => {
    const p = await loaded();
    expect(p.calls.tabs).toHaveLength(1);
    expect(p.settings.folder).toBe("試合メモ/");
    p.stored = { settings: { folder: "別/" } };
    const q = await loaded();
    q.stored = { settings: { folder: "別/" } };
    await q.onload();
    expect(q.settings.folder).toBe("別/");
    await q.persistSettings({ ...q.settings, folder: "更新/" });
    expect((q.stored as any).settings.folder).toBe("更新/");
  });
});
