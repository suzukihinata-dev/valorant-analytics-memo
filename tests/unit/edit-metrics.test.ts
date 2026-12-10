// @vitest-environment happy-dom
// 既存の特徴量(手入力・計算式)の編集(T-0323)
import { describe, expect, it } from "vitest";
import { renameCustomKey } from "../../src/core/note";
import { defaultDashboard, renameMetricRefs } from "../../src/graph/refresh";
import { defaultSettings, renameCustom, updateDerived, type PluginSettings } from "../../src/settings/settings";
import { renderSettings } from "../../src/shell/dom";
import { memoryStore } from "../acceptance/helpers";

const S = (over: Partial<PluginSettings> = {}): PluginSettings => ({ ...defaultSettings(), customMetrics: ["AFK", "HS"], derivedMetrics: [{ name: "KA/D", formula: "(k+a)/d" }, { name: "PS差", formula: "ps-100" }], ...over });

describe("updateDerived(計算式の特徴量の編集)", () => {
  it("名前と式を変えられる(位置は変わらない)", () => {
    const r = updateDerived(S(), "KA/D", "K+A/D", "(k+a)/(d+1)");
    expect(r.error).toBeNull();
    expect(r.settings.derivedMetrics).toEqual([{ name: "K+A/D", formula: "(k+a)/(d+1)" }, { name: "PS差", formula: "ps-100" }]);
  });
  it("式だけの変更・自分自身と同じ名前は重複にしない。元は変えない", () => {
    const s = S();
    expect(updateDerived(s, "KA/D", "KA/D", "k+a").settings.derivedMetrics[0]).toEqual({ name: "KA/D", formula: "k+a" });
    expect(s.derivedMetrics[0].formula).toBe("(k+a)/d");
  });
  it("誤りは理由を返して設定を変えない(空の名前、ほかとの重複、標準の指標との重複、式が読めない)", () => {
    const s = S();
    for (const [name, formula, word] of [["", "k", "名前"], ["PS差", "k", "すでに"], ["HS", "k", "すでに"], ["ps", "k", "すでに"], ["X", "(k+", ""], ["X", "zzz", "zzz"]] as const) {
      const r = updateDerived(s, "KA/D", name, formula);
      expect(r.error).not.toBeNull();
      expect(r.error).toContain(word);
      expect(r.settings).toBe(s);
    }
  });
  it("存在しない名前の編集は誤り", () => {
    expect(updateDerived(S(), "なし", "X", "k").error).not.toBeNull();
  });
});
describe("renameCustom(手入力の特徴量の名前の変更)", () => {
  it("名前を変える(位置は変わらない)。式で使われていなければ通る", () => {
    const r = renameCustom(S(), "AFK", "放置");
    expect(r.error).toBeNull();
    expect(r.settings.customMetrics).toEqual(["放置", "HS"]);
  });
  it("重複・空は誤り", () => {
    const s = S();
    expect(renameCustom(s, "AFK", "HS").error).toContain("すでに");
    expect(renameCustom(s, "AFK", "ps").error).toContain("すでに");
    expect(renameCustom(s, "AFK", "KA/D").error).toContain("すでに");
    expect(renameCustom(s, "AFK", " ").error).toContain("名前");
    expect(renameCustom(s, "AFK", "x").settings).not.toBe(s);
  });
  it("計算式で使われている名前は、式が読めなくなるので変えない(理由に式の名前を出す)", () => {
    const s = S({ derivedMetrics: [{ name: "HS率", formula: "HS/k" }] });
    const r = renameCustom(s, "HS", "ヘッドショット");
    expect(r.error).toContain("HS率");
    expect(r.settings).toBe(s);
  });
});
describe("renameMetricRefs(保存済みの設定の中の特徴量 ID を新しい名前に移す)", () => {
  it("custom.<旧名> を custom.<新名> にし、ヒートマップの非表示の組・テンプレート・分析設定も直す。ほかは変えない", () => {
    const d = defaultDashboard();
    const st = {
      ...d,
      filter: { ...d.filter, conditions: [{ metric: "custom.AFK", op: "!=" as const, value: 1 }], missing: { mode: "without" as const, metrics: ["ps", "custom.AFK"] } },
      trend: { metrics: ["ps", "custom.AFK"], overlay: false },
      heatmap: { metrics: ["custom.AFK", "k"], hidden: ["custom.AFK\tk", "d\tk"] },
      table: { metrics: ["custom.AFK"], filter: { conditions: [{ metric: "custom.AFK", op: ">=" as const, value: 0 }] } },
      templates: { trend: [{ name: "T", value: { metrics: ["custom.AFK"], overlay: true } }] },
      presets: [{ name: "P", value: { filter: d.filter, trend: { metrics: ["custom.AFK"], overlay: false }, heatmap: d.heatmap, table: d.table } }],
    };
    const out = renameMetricRefs(st, "custom.AFK", "custom.放置");
    const json = JSON.stringify(out);
    expect(json).not.toContain("custom.AFK");
    expect(out.trend.metrics).toEqual(["ps", "custom.放置"]);
    expect(out.heatmap.hidden).toEqual(["custom.放置\tk", "d\tk"]);
    expect(out.filter.conditions?.[0].metric).toBe("custom.放置");
    expect(out.presets?.[0].value.trend.metrics).toEqual(["custom.放置"]);
    expect(st.trend.metrics).toEqual(["ps", "custom.AFK"]); // 元は変えない
    expect(out.heatmap.metrics).toEqual(["custom.放置", "k"]);
  });
  it("名前の一部が同じだけのものには触れない", () => {
    expect(renameMetricRefs({ m: ["custom.AFK2", "custom.AFK"] }, "custom.AFK", "custom.X")).toEqual({ m: ["custom.AFK2", "custom.X"] });
  });
});
describe("renameCustomKey(ノートの scoreboard の `custom.<名前>:` を書き換える)", () => {
  it("該当する行だけを書き換え、ほかのノート・行は変えない。書き換えたノートの数を返す", async () => {
    const files: Record<string, string> = {
      "試合メモ/Day 1.md": "## 1戦目\n```scoreboard\nps: 1\ncustom.AFK: 1\ncustom.AFK2: 5\n```\n## 2戦目\n```scoreboard\ncustom.AFK: 0\n```\n",
      "試合メモ/Day 2.md": "## 1戦目\n```scoreboard\nps: 2\n```\n",
      "試合メモ/Day 3.md": "本文に custom.AFK: と書いてある行も、行頭でなければ変えない\n  custom.AFK: 2\n",
    };
    const log: string[] = [];
    const n = await renameCustomKey(memoryStore(files, log), "試合メモ/", "AFK", "放置");
    expect(n).toBe(2);
    expect(files["試合メモ/Day 1.md"]).toBe("## 1戦目\n```scoreboard\nps: 1\ncustom.放置: 1\ncustom.AFK2: 5\n```\n## 2戦目\n```scoreboard\ncustom.放置: 0\n```\n");
    expect(files["試合メモ/Day 2.md"]).toBe("## 1戦目\n```scoreboard\nps: 2\n```\n");
    expect(files["試合メモ/Day 3.md"]).toContain("custom.放置: 2");
    expect(files["試合メモ/Day 3.md"]).toContain("本文に custom.AFK: と書いてある");
    expect(log.filter((l) => l.startsWith("process"))).toHaveLength(2); // 該当のないノートは書き換えない
  });
  it("正規表現の記号を含む名前でも使える", async () => {
    const files = { "試合メモ/Day 1.md": "```scoreboard\ncustom.K/D+(a): 3\n```\n" };
    expect(await renameCustomKey(memoryStore(files), "試合メモ/", "K/D+(a)", "X")).toBe(1);
    expect(files["試合メモ/Day 1.md"]).toContain("custom.X: 3");
  });
});

describe("設定画面の編集", () => {
  const mount = (s = S()) => {
    const changes: PluginSettings[] = [];
    const renames: [string, string, string][] = [];
    const el = document.createElement("div");
    renderSettings(el, s, (n) => changes.push(n), { onRenameMetric: (kind, from, to) => renames.push([kind, from, to]) });
    return { el, changes, renames };
  };
  const q = <E extends Element>(el: Element, sel: string) => el.querySelector(sel) as E;
  const type = (i: HTMLInputElement, v: string) => { i.value = v; i.dispatchEvent(new Event("input")); };
  it("計算式の特徴量: 「編集」で名前と式の入力欄になり、保存すると onChange と onRenameMetric(名前が変わったとき)が呼ばれる", () => {
    const m = mount();
    q<HTMLButtonElement>(m.el, "[data-derived] .mm-derived-row button.mm-derived-edit").click();
    const name = q<HTMLInputElement>(m.el, "[data-derived] input.mm-derived-edit-name");
    const formula = q<HTMLInputElement>(m.el, "[data-derived] input.mm-derived-edit-formula");
    expect([name.value, formula.value]).toEqual(["KA/D", "(k+a)/d"]);
    type(name, "KAD");
    type(formula, "(k+a)/(d+1)");
    q<HTMLButtonElement>(m.el, "[data-derived] button.mm-derived-save").click();
    expect(m.changes.at(-1)?.derivedMetrics[0]).toEqual({ name: "KAD", formula: "(k+a)/(d+1)" });
    expect(m.renames).toEqual([["derived", "KA/D", "KAD"]]);
    expect(m.el.querySelector("input.mm-derived-edit-name")).toBeNull(); // 編集モードを閉じる
    expect(m.el.querySelector("[data-derived]")?.textContent).toContain("KAD");
  });
  it("式だけの変更では onRenameMetric を呼ばない。誤りは理由を出して保存せず、編集モードのまま", () => {
    const m = mount();
    q<HTMLButtonElement>(m.el, "[data-derived] .mm-derived-row button.mm-derived-edit").click();
    type(q<HTMLInputElement>(m.el, "[data-derived] input.mm-derived-edit-formula"), "zzz+");
    q<HTMLButtonElement>(m.el, "[data-derived] button.mm-derived-save").click();
    expect(m.changes).toHaveLength(0);
    expect(q(m.el, "[data-derived] .mm-derived-error").textContent).not.toBe("");
    type(q<HTMLInputElement>(m.el, "[data-derived] input.mm-derived-edit-formula"), "k+a");
    q<HTMLButtonElement>(m.el, "[data-derived] button.mm-derived-save").click();
    expect(m.changes.at(-1)?.derivedMetrics[0]).toEqual({ name: "KA/D", formula: "k+a" });
    expect(m.renames).toEqual([]);
  });
  it("キャンセルで元に戻る", () => {
    const m = mount();
    q<HTMLButtonElement>(m.el, "[data-derived] .mm-derived-row button.mm-derived-edit").click();
    q<HTMLButtonElement>(m.el, "[data-derived] button.mm-derived-cancel").click();
    expect(m.el.querySelector("input.mm-derived-edit-name")).toBeNull();
    expect(m.changes).toHaveLength(0);
  });
  it("手入力の特徴量: 名前を変えると onChange と onRenameMetric('custom')。ノートの値も移ることを案内する", () => {
    const m = mount();
    q<HTMLButtonElement>(m.el, ".mm-metric-row button.mm-metric-edit").click();
    expect(m.el.querySelector(".mm-metric-edit-note")?.textContent).toContain("ノート");
    type(q<HTMLInputElement>(m.el, "input.mm-metric-edit-name"), "放置");
    q<HTMLButtonElement>(m.el, "button.mm-metric-save").click();
    expect(m.changes.at(-1)?.customMetrics).toEqual(["放置", "HS"]);
    expect(m.renames).toEqual([["custom", "AFK", "放置"]]);
  });
  it("手入力の特徴量の名前が誤り(重複)なら理由を出して保存しない", () => {
    const m = mount();
    q<HTMLButtonElement>(m.el, ".mm-metric-row button.mm-metric-edit").click();
    type(q<HTMLInputElement>(m.el, "input.mm-metric-edit-name"), "HS");
    q<HTMLButtonElement>(m.el, "button.mm-metric-save").click();
    expect(m.changes).toHaveLength(0);
    expect(q(m.el, ".mm-metric-edit-error").textContent).toContain("すでに");
  });
});
