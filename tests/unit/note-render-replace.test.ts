import { describe, expect, it } from "vitest";
import { renderMatchSection, replaceScoreboardBlock } from "../../src/core/note";

const block = (b: string, nl = "\n") => ["```scoreboard", b, "```"].join(nl);

describe("renderMatchSection", () => {
  const out = renderMatchSection(2, [{ heading: "ブリーフィング", markdown: "- a" }, { heading: "分析", markdown: "- b" }], "acs: 1");
  it("`## N戦目` の見出しで始める", () => expect(out.startsWith("## 2戦目\n")).toBe(true));
  it("`### <見出し>` を渡された順に出力する", () => expect(out.indexOf("### ブリーフィング")).toBeLessThan(out.indexOf("### 分析")));
  it("各見出しの下に本文を置く", () => {
    expect(out).toContain("### ブリーフィング\n- a\n");
    expect(out).toContain("### 分析\n- b\n");
  });
  it("最後に ```scoreboard ブロックを置く", () => expect(out.endsWith("```scoreboard\nacs: 1\n```\n")).toBe(true));
});

describe("replaceScoreboardBlock", () => {
  const note = `## 1戦目\na\n${block("acs: 1")}\n\n## 2戦目\nb\n${block("acs: 2")}\n`;
  it("N戦目のブロックの本文だけを置き換える", () => {
    expect(replaceScoreboardBlock(note, 1, "acs: 99")).toBe(note.replace("acs: 1\n", "acs: 99\n"));
  });
  it("ほかの部分は 1 文字も変えない", () => {
    const next = replaceScoreboardBlock(note, 2, "acs: 7\nk: 3");
    expect(next.startsWith(`## 1戦目\na\n${block("acs: 1")}\n\n## 2戦目\nb\n`)).toBe(true);
    expect(next).toBe(note.replace("acs: 2", "acs: 7\nk: 3"));
  });
  it("改行コード(CRLF)を保つ", () => {
    const crlf = note.replace(/\n/g, "\r\n");
    const next = replaceScoreboardBlock(crlf, 1, "acs: 5\nk: 1");
    expect(next).toBe(crlf.replace("acs: 1", "acs: 5\r\nk: 1"));
  });
  it("N戦目にブロックがなければセクションの末尾に追加する", () => {
    const n = "## 1戦目\nabc\n\n## 2戦目\nz\n";
    expect(replaceScoreboardBlock(n, 1, "acs: 1")).toBe("## 1戦目\nabc\n\n```scoreboard\nacs: 1\n```\n\n## 2戦目\nz\n");
  });
  it("N戦目がなければ Error", () => {
    expect(() => replaceScoreboardBlock(note, 9, "acs: 1")).toThrow(Error);
  });
  it("ほかの試合のブロックには触れない", () => {
    const next = replaceScoreboardBlock(note, 1, "acs: 5");
    expect(next).toContain(block("acs: 2"));
  });
});
