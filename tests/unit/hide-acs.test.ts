// @vitest-environment happy-dom
// 今の Valorant は試合後に ACS を表示しないので、ACS を画面から外す(昔のデータがあっても出さない。値はノートに残す。T-0329、T-0334)
import { describe, expect, it } from "vitest";
import { parseScoreboard, serializeScoreboard } from "../../src/core/scoreboard";
import { defaultDashboard } from "../../src/graph/refresh";
import { renderDashboard, renderGraphView, renderWizardStep } from "../../src/shell/dom";
import { defaultTemplates } from "../../src/wizard/flow";
import { scoreboardToInput, toScoreboardValues } from "../../src/wizard/validation";
import type { MatchPoint } from "../../src/graph/types";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ps: 50 * n, k: 1, d: 1, a: 1, result: "VICTORY", ...v } as MatchPoint["values"] });
const none = [pt(1, {}), pt(2, {})];
const legacy = [pt(1, { acs: 200 }), pt(2, {})];
const graph = (pts: MatchPoint[]) => {
  const el = document.createElement("div");
  renderGraphView(el, pts, { filter: { range: { kind: "all" }, agents: [], maps: [] }, metrics: ["ps"], movingAverage: false }, [], { onState() {}, onOpenMatch() {}, onRecord() {} });
  return el;
};
const dash = (pts: MatchPoint[]) => {
  const el = document.createElement("div");
  renderDashboard(el, pts, defaultDashboard(), { customMetrics: [], derived: [] }, { onState() {}, onOpenMatch() {}, onRecord() {} });
  return el;
};

describe("ACS を画面から外す", () => {
  it("入力画面に ACS の欄がない", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { step: "result", matchNumber: 1, fields: {}, scoreboard: {} }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} });
    expect(el.querySelector('[data-field="acs"]')).toBeNull();
  });
  it("ACS のデータがなければ、スコアの推移・ダッシュボードの特徴量の選択肢、一覧表の列、まとめに出さない", () => {
    const g = graph(none);
    expect(g.querySelector('button.mm-chip[data-metric="acs"]')).toBeNull();
    expect(g.querySelector('th[data-sort="acs"]')).toBeNull();
    expect(g.querySelector(".mm-summary")?.textContent).not.toContain("ACS");
    const d = dash(none);
    expect(d.querySelector('button[data-metric="acs"]')).toBeNull();
    expect(d.querySelector(".mm-dash-summary")?.textContent).not.toContain("ACS");
  });
  it("昔の ACS のデータがあっても、選択肢・列・まとめに出さない。保存した設定に ACS が残っていても出さない", () => {
    const g = graph(legacy);
    expect(g.querySelector('button.mm-chip[data-metric="acs"]')).toBeNull();
    expect(g.querySelector('th[data-sort="acs"]')).toBeNull();
    expect(g.querySelector(".mm-summary")?.textContent).not.toContain("ACS");
    const d = dash(legacy);
    expect(d.querySelector('button[data-metric="acs"]')).toBeNull();
    const el = document.createElement("div");
    renderDashboard(el, legacy, { ...defaultDashboard(), trend: { metrics: ["ps", "acs"], overlay: false }, table: { metrics: ["acs", "ps"] }, heatmap: { metrics: ["acs", "ps", "k"] } }, { customMetrics: [], derived: [] }, { onState() {}, onOpenMatch() {}, onRecord() {} });
    expect(el.querySelector('[data-metric="acs"]')).toBeNull();
    expect(Array.from(el.querySelectorAll(".mm-dash-table thead th")).map((t) => t.textContent)).not.toContain("acs");
    expect(el.textContent).not.toContain("ACS");
  });
  it("昔の ACS の値は、カードの編集で開いて保存しても消えない", () => {
    const parsed = parseScoreboard("result: VICTORY\nps: 57\nacs: 200\nkda: 1/2/3");
    const body = serializeScoreboard(toScoreboardValues(scoreboardToInput(parsed.values)));
    expect(body).toContain("acs: 200");
  });
  it("エコレーティングも今の Valorant に表示がないので、選択肢に出さない(ノートの値は消さない)", () => {
    const withEcon = [pt(1, { econ: 80 }), pt(2, { econ: 90 })];
    expect(graph(withEcon).querySelector('button.mm-chip[data-metric="econ"]')).toBeNull();
    expect(dash(withEcon).querySelector('button[data-metric="econ"]')).toBeNull();
    const body = serializeScoreboard(toScoreboardValues(scoreboardToInput(parseScoreboard("result: VICTORY\nps: 57\necon: 80\nkda: 1/2/3").values)));
    expect(body).toContain("econ: 80");
  });
});
