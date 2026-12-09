import { describe, expect, it } from "vitest";
import { findForbiddenImports, missingRootFiles } from "../../src/publish/manifest";

describe("missingRootFiles", () => {
  it("README.md・LICENSE・manifest.json が揃えば空配列", () => expect(missingRootFiles(["README.md", "LICENSE", "manifest.json", "main.js"])).toEqual([]));
  it("足りないものを返す", () => {
    expect(missingRootFiles(["README.md", "manifest.json"])).toEqual(["LICENSE"]);
    expect(missingRootFiles([])).toEqual(["README.md", "LICENSE", "manifest.json"]);
  });
  it("サブフォルダのファイルはルートとみなさない", () => expect(missingRootFiles(["docs/README.md", "LICENSE", "manifest.json"])).toEqual(["README.md"]));
});

describe("findForbiddenImports", () => {
  const one = (code: string) => findForbiddenImports({ "a.ts": code });
  it("`fs`・`path`・`os` などの Node.js の import を検出", () => {
    expect(one("import fs from 'fs';")).toHaveLength(1);
    expect(one('import { join } from "path";')).toHaveLength(1);
    expect(one("import * as os from 'os'")).toHaveLength(1);
  });
  it("`electron` の import を検出", () => expect(one("import { shell } from 'electron';")).toHaveLength(1));
  it("`node:` プレフィックスの import を検出", () => expect(one("import { readFile } from 'node:fs/promises';")).toHaveLength(1));
  it("`require('fs')` も検出", () => expect(one("const fs = require('fs');")).toHaveLength(1));
  it("`obsidian` の import は許す", () => {
    expect(one("import { Modal } from 'obsidian';")).toEqual([]);
    expect(one("import { x } from './fs-utils';")).toEqual([]);
  });
  it("違反したファイル名と理由を返す", () => {
    const r = findForbiddenImports({ "ok.ts": "import { Modal } from 'obsidian';", "bad.ts": "import fs from 'fs';\nimport path from 'path';" });
    expect(r).toHaveLength(2);
    expect(r.every((m) => m.startsWith("bad.ts"))).toBe(true);
    expect(r[0]).toContain("fs");
  });
});
