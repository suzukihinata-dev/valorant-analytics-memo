import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "..", "..", "styles.css"), "utf-8");

describe("styles.css", () => {
  it("mm-result-win・loss・draw・none のクラスを定義する", () => {
    for (const c of ["mm-result-win", "mm-result-loss", "mm-result-draw", "mm-result-none", "mm-invalid", "mm-cols-2"]) expect(css).toContain(`.${c}`);
  });
  it.fails(".mm-num-table を定義し、数値欄の .mm-grid を使わず、横スクロールを付けない [T-0154]", () => {
    expect(css).toMatch(/\.mm-num-table\s*\{/);
    expect(css).not.toMatch(/\.mm-grid\s*\{/);
    expect(css).not.toMatch(/\.mm-num-table[^}]*overflow-x/);
  });
  it("色は Obsidian の CSS 変数(var(--...))だけで、固定の色を書かない", () => {
    expect(css).toContain("var(--");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(?:rgb|rgba|hsl|hsla)\(/);
    expect(css).not.toMatch(/:\s*(?:red|green|blue|gray|grey|black|white|orange|yellow)\b/);
  });
});
