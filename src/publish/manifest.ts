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
  throw new Error("未実装: missingRootFiles");
}
/** ソースが Node.js・Electron の API を import していないか。違反したファイルと理由の一覧。 */
export function findForbiddenImports(sources: Record<string, string>): string[] {
  throw new Error("未実装: findForbiddenImports");
}
