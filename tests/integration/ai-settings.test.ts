// 結合テスト: AI 用コピー・設定・公開要件(基本設計 docs/design/basic/ai-settings.md)
// すべて pending(失敗を期待する)。理由の欄のタスクIDは、印を外す実装 Issue に置き換える。
import { describe, expect, it } from "vitest";
import { buildAiText, buildDayAiText, collectDayAiInput, defaultInstruction, extractTexts, previousMatch } from "../../src/ai/prompt";
import { copyDayForAi, currentDay } from "../../src/ai/copy";
import { addDerived, removeDerived, addField, addOption, defaultAgents, defaultMaps, defaultSettings, moveOption, optionsWithCurrent, removeOption, resetOptions, loadSettings, moveField, removeField, renameField, resetTemplates, saveSettings } from "../../src/settings/settings";
import { findForbiddenImports, missingRootFiles, validateManifest } from "../../src/publish/manifest";
import type { MatchPoint } from "../../src/graph/types";
import { applyDerived, evalFormula, formulaNames, parseFormula } from "../../src/graph/formula";
import { metricValue } from "../../src/graph/aggregate";
import type { NoteStore } from "../../src/core/types";
import type { KeyValueStore } from "../../src/wizard/types";

const SECTION = "## 2戦目\n### ブリーフィング\n- 詰める\n### 分析\n- 良かった\n\n```scoreboard\nresult: VICTORY\n```\n";
const mp = (day: number, n: number): MatchPoint => ({ day, matchNumber: n, path: `Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {} } });

describe("AI 用コピー(REQ-070〜072)", () => {
  it("defaultInstruction: 空でない依頼文の初期値", () => {
    expect(defaultInstruction().length).toBeGreaterThan(0);
  });
  it("extractTexts: 分析・ブリーフィング・対戦結果を取り出す", () => {
    const t = extractTexts(SECTION);
    expect(t.briefing).toContain("詰める");
    expect(t.analysis).toContain("良かった");
    expect(t.scoreboard).toBe("result: VICTORY");
  });
  it("previousMatch: 同じ Day の1つ前、最初なら前の Day の最後、なければ null", () => {
    const pts = [mp(1, 1), mp(1, 2), mp(2, 1)];
    expect(previousMatch(pts, pts[1])?.label).toBe("D1-1");
    expect(previousMatch(pts, pts[2])?.label).toBe("D1-2");
    expect(previousMatch(pts, pts[0])).toBeNull();
  });
  it("buildAiText: 前の試合の分析 → ブリーフィング → 対戦結果の順に、依頼文を付ける", () => {
    const text = buildAiText({ analysis: "A", briefing: "B", scoreboard: "S" }, { analysis: "", briefing: "b", scoreboard: "s" }, "依頼");
    expect(text.indexOf("A")).toBeLessThan(text.indexOf("B"));
    expect(text.indexOf("B")).toBeLessThan(text.indexOf("S"));
    expect(text).toContain("依頼");
  });
  it("currentDay: 最大の Day 番号、なければ null", () => {
    expect(currentDay(["Day 1.md", "Day 3.md"])).toBe(3);
    expect(currentDay([])).toBeNull();
  });
  it("copyDayForAi: 1回の呼び出しでクリップボードにコピーする", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": SECTION };
    const store: NoteStore = { listNotes: async () => Object.keys(files), read: async (p) => files[p], create: async () => {}, process: async () => {} };
    let copied = "";
    await copyDayForAi(store, "試合メモ/", 1, "依頼", { writeText: async (t) => { copied = t; } });
    expect(copied).toContain("依頼");
  });
});

describe("設定(REQ-002, 055, 071, 080, 094)", () => {
  it("defaultSettings: 保存先は `試合メモ/`、移動平均はオフ", () => {
    expect(defaultSettings().folder).toBe("試合メモ/");
    expect(defaultSettings().movingAverage).toBe(false);
  });
  it("saveSettings / loadSettings: 保存して復元し、壊れた項目は初期値で補う", async () => {
    let data: Record<string, unknown> = { folder: 5 };
    const store: KeyValueStore = { load: async () => data, save: async (d) => { data = d; } };
    expect((await loadSettings(store)).folder).toBe("試合メモ/");
    await saveSettings(store, { ...defaultSettings(), folder: "別/" });
    expect((await loadSettings(store)).folder).toBe("別/");
  });
  it("addField / removeField / renameField / moveField: 元を変えず、欄を編集する", () => {
    const base = defaultSettings();
    const added = addField(base, "analysis", "メモ", "text");
    const analysis = (s: typeof base) => s.templates.find((t) => t.step === "analysis")!.fields;
    expect(analysis(added)).toHaveLength(analysis(base).length + 1);
    const id = analysis(added)[0].id;
    expect(analysis(removeField(added, "analysis", id))).toHaveLength(analysis(base).length);
    expect(analysis(renameField(base, "analysis", id, "新名"))[0].label).toBe("新名");
    expect(analysis(moveField(base, "analysis", id, 1))[1].id).toBe(id);
  });
  it("resetTemplates: 各ステップの欄を初期値に戻す", () => {
    const changed = addField(defaultSettings(), "analysis", "メモ", "text");
    expect(resetTemplates(changed).templates).toEqual(defaultSettings().templates);
  });
});

describe("Day の AI 用コピーと設定の補完(REQ-070, 017, 080)", () => {
  const NEW1 = "記入日時: x\n\n## ブリーフィング\n前のブリーフ\n\n## 1戦目\n### 試合結果\n```scoreboard\nps: 1\n```\n\n### 振り返り\n前の振り返り\n\n## 分析\n前の分析\n";
  const NEW2 = "記入日時: x\n\n## ブリーフィング\n今のブリーフ\n\n## 1戦目\n### 試合結果\n```scoreboard\nps: 2\n```\n\n### 振り返り\n今の振り返り\n\n## 分析\n今の分析\n";
  it("collectDayAiInput: 前の Day の分析、ブリーフィング、各試合の対戦結果と振り返り、この Day の分析を取り出す", () => {
    const i = collectDayAiInput(NEW1, NEW2);
    expect(i).toEqual({ prevAnalysis: "前の分析", briefing: "今のブリーフ", matches: [{ matchNumber: 1, scoreboard: "ps: 2", reflection: "今の振り返り" }], analysis: "今の分析" });
    expect(collectDayAiInput(null, NEW2).prevAnalysis).toBe("");
  });
  it("collectDayAiInput: 旧形式は試合の中の ブリーフィング・分析 を拾う", () => {
    const old = "## 1戦目\n### ブリーフィング\n旧ブリーフ\n### 分析\n旧分析\n\n```scoreboard\nps: 5\n```\n";
    const i = collectDayAiInput(old, old);
    expect(i.briefing).toBe("旧ブリーフ");
    expect(i.prevAnalysis).toBe("旧分析");
    expect(i.matches[0]).toMatchObject({ matchNumber: 1, scoreboard: "ps: 5", reflection: "旧分析" });
  });
  it("buildDayAiText: 前の Day の分析 → ブリーフィング → 各試合(対戦結果・振り返り)→ この Day の分析 の順に、依頼文を付ける", () => {
    const t = buildDayAiText(collectDayAiInput(NEW1, NEW2), "依頼");
    const order = ["依頼", "前の分析", "今のブリーフ", "ps: 2", "今の振り返り", "今の分析"].map((x) => t.indexOf(x));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(t).not.toContain("前のブリーフ");
  });
  it("copyDayForAi: 新しい構成の Day を buildDayAiText の順でコピーする", async () => {
    const files: Record<string, string> = { "試合メモ/Day 1.md": NEW1, "試合メモ/Day 2.md": NEW2 };
    const store: NoteStore = { listNotes: async (f) => Object.keys(files).filter((p) => p.startsWith(f)), read: async (p) => files[p], create: async () => {}, process: async () => {} };
    const got: string[] = [];
    const text = await copyDayForAi(store, "試合メモ/", 2, "依頼", { writeText: async (t) => { got.push(t); } });
    expect(got[0]).toBe(text);
    expect(text.indexOf("前の分析")).toBeLessThan(text.indexOf("今のブリーフ"));
  });
  it("loadSettings: 保存済みのテンプレートに reflection がなければ補い、freeform を取り除く", async () => {
    const old = { settings: { templates: [{ step: "info", heading: "試合の情報", fields: [] }, { step: "briefing", heading: "ブリーフィング", fields: [{ id: "x", label: "X", kind: "text" }] }, { step: "freeform", heading: "自由記述", fields: [] }] } };
    const s = await loadSettings({ load: async () => old, save: async () => {} });
    expect(s.templates.map((t) => t.step)).toEqual(["info", "briefing", "reflection", "analysis"]);
    expect(s.templates.find((t) => t.step === "briefing")?.fields[0].id).toBe("x"); // 保存済みの内容は保つ
  });
});

describe("計算で作る特徴量(REQ-105)", () => {
  const pt = (day: number, n: number, v: Partial<MatchPoint["values"]>): MatchPoint => ({ day, matchNumber: n, path: `試合メモ/Day ${day}.md`, label: `D${day}-${n}`, values: { custom: {}, ...v } });
  const names = () => formulaNames(["ヘッドショット"]);
  const calc = (src: string, vars: Record<string, number | null>) => {
    const r = parseFormula(src, names());
    if (!r.ok) throw new Error(r.error);
    return evalFormula(r.ast, (n) => vars[n] ?? null);
  };
  it.fails("formulaNames: 標準の指標のキー・kd・rounds・手入力の特徴量の名前 [T-0243]", () => {
    for (const n of ["ps", "k", "d", "a", "dmg_r", "trade_r", "kd", "rounds", "ヘッドショット"]) expect(names()).toContain(n);
  });
  it.fails("parseFormula / evalFormula: 四則演算・かっこ・数・符号・優先順位 [T-0243]", () => {
    expect(calc("(k+a)/d", { k: 4, a: 2, d: 3 })).toBe(2);
    expect(calc("k+a*2", { k: 1, a: 3 })).toBe(7);
    expect(calc("-(k-5)*2", { k: 3 })).toBe(4);
    expect(calc("ps / 2.5", { ps: 10 })).toBe(4);
    expect(calc("ヘッドショット/k", { ヘッドショット: 3, k: 6 })).toBe(0.5);
  });
  it.fails("evalFormula: 値のない名前・0で割る・有限でない結果は null [T-0243]", () => {
    expect(calc("k/d", { k: 1, d: 0 })).toBeNull();
    expect(calc("k/d", { k: 1 })).toBeNull();
    expect(calc("k+1", {})).toBeNull();
  });
  it.fails("parseFormula: 構文の誤り・未知の名前は理由つきのエラー [T-0243]", () => {
    for (const bad of ["(k+", "k+*2", "", "k k", "foo+1", "k)", "1/"]) {
      const r = parseFormula(bad, names());
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
    }
    expect((parseFormula("foo+1", names()) as { error: string }).error).toContain("foo");
  });
  it.fails("applyDerived: 計算結果を values.custom に足した試合を返し、元は変えず、値が出ない試合には足さない [T-0243]", () => {
    const pts = [pt(1, 1, { k: 4, a: 2, d: 3 }), pt(1, 2, { k: 5, a: 1, d: 0 })];
    const out = applyDerived(pts, [{ name: "KA/D", formula: "(k+a)/d" }]);
    expect(out[0].values.custom["KA/D"]).toBe(2);
    expect("KA/D" in out[1].values.custom).toBe(false);
    expect(pts[0].values.custom).toEqual({});
    expect(metricValue(out[0], "custom.KA/D")).toBe(2);
    expect(applyDerived(pts, [{ name: "bad", formula: "(k+" }])[0].values.custom).toEqual({});
  });
  it.fails("addDerived / removeDerived: 検査して足し、元を変えない [T-0243]", () => {
    const base = { ...defaultSettings(), customMetrics: ["ヘッドショット"] };
    const ok = addDerived(base, "KA/D", "(k+a)/d");
    expect(ok.error).toBeNull();
    expect(ok.settings.derivedMetrics).toEqual([{ name: "KA/D", formula: "(k+a)/d" }]);
    expect(base.derivedMetrics).toEqual([]);
    for (const [name, formula] of [["", "k"], ["x", "(k+"], ["x", "foo"], ["ps", "k+a"], ["ヘッドショット", "k"], ["KA/D", "k"]] as const) {
      const r = addDerived(ok.settings, name, formula);
      expect(r.error === null).toBe(false);
      expect(r.settings).toEqual(ok.settings);
    }
    expect(removeDerived(ok.settings, "KA/D").derivedMetrics).toEqual([]);
  });
  it.fails("saveSettings / loadSettings: derivedMetrics を保存して復元し、壊れた値は取り除く [T-0243]", async () => {
    let data: Record<string, unknown> = {};
    const store: KeyValueStore = { load: async () => data, save: async (d) => { data = d; } };
    await saveSettings(store, { ...defaultSettings(), derivedMetrics: [{ name: "KA/D", formula: "(k+a)/d" }] });
    expect((await loadSettings(store)).derivedMetrics).toEqual([{ name: "KA/D", formula: "(k+a)/d" }]);
    const broken = await loadSettings({ load: async () => ({ settings: { derivedMetrics: [{ name: 5 }, "x", { name: "ok", formula: "k" }] } }), save: async () => {} });
    expect(broken.derivedMetrics).toEqual([{ name: "ok", formula: "k" }]);
  });
});

describe("選択肢の一覧(REQ-024, 025)", () => {
  it("defaultAgents / defaultMaps: 標準の一覧(カタカナ)で、defaultSettings に入る", () => {
    expect(defaultAgents()).toContain("ジェット");
    expect(defaultMaps()).toContain("アセント");
    expect(new Set(defaultAgents()).size).toBe(defaultAgents().length);
    expect(defaultSettings().agents).toEqual(defaultAgents());
    expect(defaultSettings().maps).toEqual(defaultMaps());
  });
  it("loadSettings / saveSettings: 一覧を保存して復元し、無い・壊れていれば標準で補う", async () => {
    let data: Record<string, unknown> = { settings: { agents: 5 } };
    const store: KeyValueStore = { load: async () => data, save: async (d) => { data = d; } };
    expect((await loadSettings(store)).agents).toEqual(defaultAgents());
    await saveSettings(store, { ...defaultSettings(), agents: ["A"], maps: ["M"] });
    const loaded = await loadSettings(store);
    expect(loaded.agents).toEqual(["A"]);
    expect(loaded.maps).toEqual(["M"]);
  });
  it("addOption / removeOption / moveOption / resetOptions: 元を変えず、重複と空は足さない", () => {
    const base = { ...defaultSettings(), agents: ["A", "B"] };
    expect(addOption(base, "agents", "C").agents).toEqual(["A", "B", "C"]);
    expect(addOption(base, "agents", "A").agents).toEqual(["A", "B"]);
    expect(addOption(base, "agents", "  ").agents).toEqual(["A", "B"]);
    expect(removeOption(base, "agents", "A").agents).toEqual(["B"]);
    expect(moveOption(base, "agents", "B", 0).agents).toEqual(["B", "A"]);
    expect(resetOptions(base, "agents").agents).toEqual(defaultAgents());
    expect(base.agents).toEqual(["A", "B"]);
  });
  it("optionsWithCurrent: 現在の値が一覧になければ末尾に足し、あれば一覧のまま", () => {
    expect(optionsWithCurrent(["A"], "B")).toEqual(["A", "B"]);
    expect(optionsWithCurrent(["A"], "A")).toEqual(["A"]);
    expect(optionsWithCurrent(["A"], undefined)).toEqual(["A"]);
    expect(optionsWithCurrent(["A"], "")).toEqual(["A"]);
  });
});

describe("公開と非機能(REQ-090, 095)", () => {
  const OK = { id: "match-memo", name: "試合メモ", version: "0.1.0", minAppVersion: "1.5.0", description: "Record Valorant matches and chart their scores.", author: "x", isDesktopOnly: false };
  it("validateManifest: 正しい manifest は誤りなし、違反は一覧にする", () => {
    expect(validateManifest(OK)).toEqual([]);
    expect(validateManifest({ ...OK, isDesktopOnly: true, id: "obsidian-memo", version: "1.0" }).length).toBe(3);
  });
  it("missingRootFiles: README.md・LICENSE・manifest.json の不足を返す", () => {
    expect(missingRootFiles(["README.md", "manifest.json"])).toEqual(["LICENSE"]);
  });
  it("findForbiddenImports: Node.js・Electron の import を見つける", () => {
    expect(findForbiddenImports({ "a.ts": "import fs from 'fs';" })).toHaveLength(1);
    expect(findForbiddenImports({ "b.ts": "import { Modal } from 'obsidian';" })).toEqual([]);
  });
});
