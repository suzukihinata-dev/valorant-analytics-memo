// @vitest-environment happy-dom
// カードの比較表の色分けと、アウトパフォーム/アンダーパフォームの印
import { describe, expect, it } from "vitest";
import { parseScoreboard } from "../../src/core/scoreboard";
import { buildCardModel, buildMatchCompare } from "../../src/view/card";
import { renderCard } from "../../src/shell/dom";
import type { MatchPoint } from "../../src/graph/types";
import { pastMatches } from "../history-helper";

const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "p.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });
// PS は 100×4 と、極端に低い・高い試合。デスは 10×4 と極端に少ない試合。
const DAY = [100, 100, 100, 100, 0, 400].map((ps, i) => pt(i + 1, { ps, k: 5, d: i === 5 ? 2 : 10, a: 1 }));
const row = (n: number, id: string) => buildMatchCompare(DAY, n).rows.find((r) => r.id === id)!;
// 成績はその試合より前の全履歴で判定する(T-0469)。基準になる過去20試合
const HISTORY = [...pastMatches((i) => ({ ps: i % 2 ? 110 : 90, k: 5, d: i % 2 ? 11 : 9, a: 1 }), 0).map((p) => ({ ...p, path: "p0.md" })), ...DAY];

describe("buildMatchCompare の色分け", () => {
  it("平均より良ければ good、悪ければ bad、標準偏差1つ分以上なら strong", () => {
    expect(row(6, "ps")).toMatchObject({ tone: "good", strong: true });
    expect(row(5, "ps")).toMatchObject({ tone: "bad", strong: true });
    expect(row(1, "ps")).toMatchObject({ tone: "bad", strong: false });
  });
  it("デス数は少ないほうが良い。値のない指標は neutral", () => {
    expect(buildMatchCompare(DAY, 6).rows.find((r) => r.id === "kd")).toMatchObject({ tone: "good" });
    expect(row(1, "dmg_r")).toMatchObject({ tone: "neutral", strong: false });
  });
  it("試合の成績: その試合より前の全履歴で out / under / even、履歴が足りなければ unavailable(T-0469)", () => {
    expect(buildMatchCompare(DAY, 6, [], "p.md", HISTORY).performance).toBe("out");
    expect(buildMatchCompare(DAY, 5, [], "p.md", HISTORY).performance).toBe("under");
    expect(buildMatchCompare(DAY, 1, [], "p.md", HISTORY).performance).toBe("even");
    expect(buildMatchCompare(DAY, 6, [], "p.md", DAY).performance).toBe("unavailable"); // 6試合しかない
    expect(buildMatchCompare(DAY, 6).performance).toBe("unavailable"); // 全履歴を渡していない
  });
});
describe("比較表の表示", () => {
  const draw = (n: number) => {
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard("ps: 20")), () => {}, buildMatchCompare(DAY, n, [], "p.md", HISTORY));
    return el;
  };
  it("試合結果のカードに、アウトパフォームは緑の印、アンダーパフォームは赤の印、どちらでもなければ灰色の印を出す", () => {
    const out = draw(6).querySelector(".mm-card .mm-perf-badge") as HTMLElement;
    expect(out.className).toContain("mm-perf-out");
    expect(out.textContent).toContain("アウトパフォーム");
    const under = draw(5).querySelector(".mm-card .mm-perf-badge") as HTMLElement;
    expect(under.className).toContain("mm-perf-under");
    expect(under.textContent).toContain("アンダーパフォーム");
    const even = draw(1).querySelector(".mm-card .mm-perf-badge") as HTMLElement;
    expect(even.className).toContain("mm-perf-even");
    expect(even.textContent).toContain("平均的");
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard("ps: 20")), () => {}, buildMatchCompare(DAY, 6, [], "p.md", DAY));
    const none = el.querySelector(".mm-card .mm-perf-badge") as HTMLElement; // 判定対象外は平均的と区別する(T-0469)
    expect(none.className).toContain("mm-perf-unavailable");
    expect(none.textContent).toContain("判定対象外");
    expect(none.textContent).not.toContain("平均的");
    expect(none.title).toContain("20試合");
    expect(draw(6).querySelectorAll(".mm-perf-badge")).toHaveLength(1); // 比較表の見出しには重ねて出さない
  });
  it("Day の比較がない(試合が1つ)ときは、印を出さない", () => {
    const el = document.createElement("div");
    renderCard(el, buildCardModel(parseScoreboard("ps: 20")), () => {});
    expect(el.querySelector(".mm-perf-badge")).toBeNull();
  });
  it("値と差のセルを緑・赤にし、大きく上回れば太字と▲、大きく下回れば▼", () => {
    const ps = (n: number) => Array.from(draw(n).querySelectorAll(".mm-compare-table tbody tr")).find((r) => r.querySelector("th")?.textContent === "PS")!;
    const up = ps(6).querySelectorAll("td");
    expect(up[0].classList.contains("mm-good")).toBe(true);
    expect(up[2].classList.contains("mm-good") && up[2].classList.contains("mm-strong")).toBe(true);
    expect(up[2].textContent).toContain("▲");
    const down = ps(5).querySelectorAll("td");
    expect(down[2].classList.contains("mm-bad")).toBe(true);
    expect(down[2].textContent).toContain("▼");
    expect(ps(1).querySelectorAll("td")[2].textContent).not.toMatch(/[▲▼]/);
  });
  it("色の意味の凡例を出す", () => {
    const t = draw(6).querySelector(".mm-compare .mm-legend")?.textContent ?? "";
    for (const w of ["緑", "平均より良い", "赤", "平均より悪い", "▲", "▼", "アウトパフォーム", "アンダーパフォーム"]) expect(t).toContain(w);
  });
});
