// 結合テスト: v0.9.0(基本設計 view-graph.md §8、data-core.md §9、wizard.md §8)。すべて pending(実装 Issue T-0263・T-0265・T-0267)。
import { describe, expect, it } from "vitest";
import * as aggregate from "../../src/graph/aggregate";
import * as stats from "../../src/graph/stats";
import * as note from "../../src/core/note";
import * as team from "../../src/core/team";
import type { MatchPoint } from "../../src/graph/types";
import { historicalPerformance } from "../../src/graph/performance-history";
import { pastMatches } from "../history-helper";

type Fn = (...a: unknown[]) => unknown;
const fn = (m: unknown, name: string): Fn => (m as Record<string, Fn>)[name];
const pt = (n: number, v: object): MatchPoint => ({ day: 1, matchNumber: n, path: "試合メモ/Day 1.md", label: `D1-${n}`, values: { custom: {}, ...v } as MatchPoint["values"] });

describe("v0.9.0 結合", () => {
  it("指標(勝利・ピック・ステージ)が metricValue と相関行列でつながる", () => {
    const pts = [pt(1, { result: "VICTORY", agent: "セージ" }), pt(2, { result: "VICTORY", agent: "セージ" }), pt(3, { result: "DEFEAT", agent: "ジェット" }), pt(4, { result: "DEFEAT", agent: "ジェット" })];
    const cm = stats.correlationMatrix(pts, ["win", "agent:セージ"]);
    expect(cm.r[0][1]).toBeCloseTo(1, 5);
    expect(cm.metrics[1].label).toBe("ピック: セージ");
    expect((fn(aggregate, "categoryMetrics")(pts) as { id: string }[]).map((m) => m.id)).toEqual(expect.arrayContaining(["agent:セージ", "agent:ジェット"]));
  });
  it("成績の判定と絞り込みがつながる", () => {
    // 成績はその試合より前の全履歴で判定する(T-0469)
    const pts = [...pastMatches(), ...[100, 100, 100, 100, 500].map((ps, i) => pt(i + 1, { ps, agent: "セージ" }))];
    expect(historicalPerformance(pts, ["ps"]).get(pts[24])).toBe("out");
    const kept = fn(stats, "applyDashboardFilter")(pts, { range: { kind: "all" }, agents: [], maps: [], performance: "out" }, ["ps"]) as MatchPoint[];
    expect(kept).toEqual([pts[24]]);
  });
  it("team ブロックがノートの読み書きでつながる", () => {
    const members = [{ name: "Ann", ps: 80, k: 20, d: 10, a: 5 }];
    const body = fn(team, "serializeTeam")(members) as string;
    expect((fn(team, "parseTeam")(body) as { members: unknown[] }).members).toEqual(members);
    const text = "## 1戦目\n### 試合結果\n```scoreboard\nps: 1\n```\n";
    const next = fn(note, "replaceTeamBlock")(text, 1, body) as string;
    expect((note.splitMatches(next)[0] as unknown as { teamBody?: string }).teamBody).toBe(body);
    expect(fn(note, "replaceTeamBlock")(next, 1, null)).toBe(text);
  });
});
