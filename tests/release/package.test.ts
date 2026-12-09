import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findForbiddenImports, missingRootFiles, validateManifest } from "../../src/publish/manifest";

const ROOT = join(__dirname, "..", "..");
const read = (f: string) => readFileSync(join(ROOT, f), "utf-8");
const manifest = () => JSON.parse(read("manifest.json"));
function sources(dir: string, acc: Record<string, string> = {}): Record<string, string> {
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(ROOT, rel)).isDirectory()) sources(rel, acc);
    else if (name.endsWith(".ts")) acc[rel] = read(rel);
  }
  return acc;
}

describe("manifest.json", () => {
  it("validateManifest が空配列を返す", () => expect(validateManifest(manifest())).toEqual([]));
  it("id は match-memo、isDesktopOnly は false", () => {
    expect(manifest().id).toBe("match-memo");
    expect(manifest().isDesktopOnly).toBe(false);
  });
  it("version は package.json の version と同じ", () => expect(manifest().version).toBe(JSON.parse(read("package.json")).version));
  it("minAppVersion を持つ", () => expect(manifest().minAppVersion).toMatch(/^\d+\.\d+\.\d+$/));
});

describe("ファイル構成", () => {
  it("リポジトリの直下に README.md・LICENSE・manifest.json がある", () => {
    expect(missingRootFiles(readdirSync(ROOT))).toEqual([]);
  });
  it("src/ の全ファイルに findForbiddenImports の違反がない", () => {
    expect(findForbiddenImports(sources("src"))).toEqual([]);
  });
  it("README.md に説明、インストール、使い方、プライバシーの節がある", () => {
    const readme = read("README.md");
    for (const h of ["## 概要", "## インストール", "## 使い方", "## プライバシー"]) expect(readme).toContain(h);
  });
});

describe("esbuild ビルド", () => {
  it("`npm run build` が main.js を作る", () => {
    execFileSync("npm", ["run", "build"], { cwd: ROOT, stdio: "pipe" });
    expect(existsSync(join(ROOT, "main.js"))).toBe(true);
  }, 60_000);
  it("main.js は obsidian と electron を external にする", () => {
    const js = read("main.js");
    expect(js).toMatch(/require\(["']obsidian["']\)/);
    expect(js).not.toMatch(/require\(["']electron["']\)/);
    expect(js.length).toBeLessThan(2_000_000);
  });
  it("ビルドは型チェック(tsc)を先に通す", () => {
    expect(JSON.parse(read("package.json")).scripts.build).toMatch(/^tsc --noEmit .*&& node esbuild\.config\.mjs/);
  });
});
