/** manifest とコミュニティプラグインの提出要件の検査(REQ-090, 095)。 */
export interface Manifest {
  id: string;
  name: string;
  version: string;
  minAppVersion: string;
  description: string;
  author: string;
  isDesktopOnly: boolean;
}

/** manifest の誤りの一覧(version は x.y.z、isDesktopOnly は false、id に「obsidian」を含めない、説明は250字未満で動詞から始める)。 */
const NOT_VERBS = new Set(["a", "an", "the", "this", "that", "my", "your", "our", "it", "plugin"]);

export function validateManifest(manifest: Manifest): string[] {
  const errors: string[] = [];
  if (manifest.id.trim() === "") errors.push("id が空です");
  else if (/obsidian/i.test(manifest.id)) errors.push("id に「obsidian」を含めてはいけません");
  if (manifest.name.trim() === "") errors.push("name が空です");
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) errors.push("version は x.y.z の形にしてください");
  if (manifest.isDesktopOnly !== false) errors.push("isDesktopOnly は false にしてください(スマホ対応)");
  const d = manifest.description;
  if ([...d].length >= 250) errors.push("description は250字未満にしてください");
  const first = /^[A-Za-z]+/.exec(d)?.[0] ?? "";
  if (first === "" || NOT_VERBS.has(first.toLowerCase()) || /(s|ing)$/i.test(first)) {
    errors.push("description は動作を表す英語の動詞(命令形)から始めてください");
  }
  return errors;
}
/** 直下に README.md、LICENSE、manifest.json があるか。足りないファイル名の一覧。 */
export function missingRootFiles(rootFileNames: string[]): string[] {
  const present = new Set(rootFileNames.filter((n) => !n.includes("/")));
  return ["README.md", "LICENSE", "manifest.json"].filter((n) => !present.has(n));
}
/** ソースが Node.js・Electron の API を import していないか。違反したファイルと理由の一覧。 */
const NODE_BUILTINS = new Set(["fs", "path", "os", "child_process", "crypto", "http", "https", "http2", "net", "tls", "dgram", "dns", "stream", "util", "url", "zlib", "buffer", "events", "readline", "worker_threads", "cluster", "vm", "assert", "process", "module", "perf_hooks", "querystring", "string_decoder", "timers", "tty"]);

function forbiddenReason(spec: string): string | null {
  if (spec === "electron" || spec.startsWith("electron/")) return "Electron の API";
  if (spec.startsWith("node:")) return "Node.js の API";
  const root = spec.split("/")[0];
  return NODE_BUILTINS.has(root) ? "Node.js の API" : null;
}

export function findForbiddenImports(sources: Record<string, string>): string[] {
  const out: string[] = [];
  const re = /(?:\bimport\s+(?:[^'"]*?\s+from\s+)?|\brequire\s*\(\s*)['"]([^'"]+)['"]/g;
  for (const [file, code] of Object.entries(sources)) {
    for (const m of code.matchAll(re)) {
      const reason = forbiddenReason(m[1]);
      if (reason) out.push(`${file}: '${m[1]}' は ${reason}です(スマホで動きません)`);
    }
  }
  return out;
}
