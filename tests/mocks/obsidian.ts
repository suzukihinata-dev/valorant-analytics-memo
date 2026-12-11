// Obsidian の実行時 API の最小のモック(vitest で `obsidian` をこれに差し替える)。
export class Plugin {
  app: any = { vault: {}, workspace: { onLayoutReady: () => {}, iterateAllLeaves: () => {}, getLeavesOfType: () => [], getRightLeaf: () => null, revealLeaf: () => {}, openLinkText: async () => {} } };
  calls = { commands: [] as any[], ribbons: [] as any[], views: [] as any[], processors: [] as any[], tabs: [] as any[] };
  stored: unknown = null;
  addCommand(c: any) { this.calls.commands.push(c); return c; }
  addRibbonIcon(icon: string, title: string, cb: () => void) { this.calls.ribbons.push({ icon, title, cb }); return document.createElement("div"); }
  registerView(type: string, creator: any) { this.calls.views.push({ type, creator }); }
  registerMarkdownCodeBlockProcessor(lang: string, fn: any) { this.calls.processors.push({ lang, fn }); }
  addSettingTab(tab: any) { this.calls.tabs.push(tab); }
  async loadData() { return this.stored; }
  async saveData(d: unknown) { this.stored = d; }
  registerEvent() {}
}
export class ItemView { containerEl = document.createElement("div"); contentEl = document.createElement("div"); constructor(public leaf: unknown) {} }
export class MarkdownRenderer { static calls: string[] = []; static async render(_app: unknown, md: string, el: HTMLElement) { MarkdownRenderer.calls.push(md); el.innerHTML = `<div class="mock-md">${md}</div>`; } }
export class FuzzySuggestModal<T> { constructor(public app: unknown) {} setPlaceholder() {} open() {} close() {} getItems(): T[] { return []; } getItemText(_i: T): string { return ""; } onChooseItem(_i: T) {} }
export async function requestUrl(_o: unknown) { return { status: 200, json: {}, arrayBuffer: new ArrayBuffer(0) }; }
export class Modal { contentEl = document.createElement("div"); modalEl = document.createElement("div"); constructor(public app: unknown) {} open() { (this as any).onOpen?.(); } close() { (this as any).onClose?.(); } }
export class PluginSettingTab { containerEl = document.createElement("div"); constructor(public app: unknown, public plugin: unknown) {} }
export class Notice { static messages: string[] = []; constructor(m: string) { Notice.messages.push(m); } }
export class WorkspaceLeaf {}
export class TFile {}
