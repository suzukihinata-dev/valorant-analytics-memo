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
export function validateManifest(manifest: Manifest): string[] {
  throw new Error("未実装: validateManifest");
}
/** 直下に README.md、LICENSE、manifest.json があるか。足りないファイル名の一覧。 */
export function missingRootFiles(rootFileNames: string[]): string[] {
  throw new Error("未実装: missingRootFiles");
}
/** ソースが Node.js・Electron の API を import していないか。違反したファイルと理由の一覧。 */
export function findForbiddenImports(sources: Record<string, string>): string[] {
  throw new Error("未実装: findForbiddenImports");
}
