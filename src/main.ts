import { FuzzySuggestModal, ItemView, MarkdownRenderer, Modal, Notice, TFile, requestUrl, Plugin, PluginSettingTab, type App, type MarkdownPostProcessorContext, type WorkspaceLeaf } from "obsidian";
import { copyDayForAi, currentDay } from "./ai/copy";
import { renameCustomKey, replaceEnemyBlock, replaceScoreboardBlock, replaceTeamBlock, splitMatches } from "./core/note";
import { parseScoreboard, serializeScoreboard } from "./core/scoreboard";
import { mergeMembers, parseTeam, serializeTeam, splitMembers, teamToInput, toTeamMembers, type TeamMemberInput } from "./core/team";
import type { NoteStore, ScoreboardValues } from "./core/types";
import { collectLevels, collectPoints } from "./graph/aggregate";
import { applyDerived } from "./graph/formula";
import { createDebouncer, isTargetPath, loadDashboardState, loadGraphState, renameMetricRefs, saveDashboardState, saveGraphState } from "./graph/refresh";
import { effectiveFavoriteAgent, loadSettings, metricNames, saveSettings, type PluginSettings } from "./settings/settings";
import { parseDayLevel, parseLevelInput } from "./core/day";
import { commandDefinitions, currentDayPath, saveDayLevel, saveDaySection, saveMatch, startNewDay } from "./shell/commands";
import { renderCard, renderDashboard, renderDayForm, renderGraphView, renderSettings, renderTeamTable, renderWizardStep } from "./shell/dom";
import { createVaultNoteStore, type VaultLike } from "./shell/vault-store";
import { buildCardModel, buildMatchCompare, recentMatches } from "./view/card";
import { createDraftManager } from "./wizard/draft";
import { buildDayReferences, createInitialState, goBack, goNext, membersOf } from "./wizard/flow";
import { applyPaste, parsePaste } from "./wizard/paste";
import type { FieldError, KeyValueStore, ScoreboardInput, WizardState } from "./wizard/types";
import { checkConsistency, scoreboardToInput, toScoreboardValues } from "./wizard/validation";
import { loadMatches } from "./core/note";
import { composeBackgroundPng } from "./shell/compose";
import { openStage, type WorkspaceLike } from "./shell/open-stage";
import { bestPracticeEntries, ensureBestPracticeNotes, ensureMapImage, ensureStageCanvas, migrateStageFiles, stagePaths, type StageEnv } from "./shell/stage";

export const GRAPH_VIEW_TYPE = "match-memo-graph";
export const DASHBOARD_VIEW_TYPE = "match-memo-dashboard";

/** この Plugin は接続だけを持つ。ロジックは src/shell と純粋な層にある。 */
export default class MatchMemoPlugin extends Plugin {
  declare settings: PluginSettings;
  store!: NoteStore;
  kv!: KeyValueStore;

  async onload(): Promise<void> {
    this.kv = { load: async () => ((await this.loadData()) as Record<string, unknown> | null) ?? {}, save: (d) => this.saveData(d) };
    this.settings = await loadSettings(this.kv);
    this.store = createVaultNoteStore(this.app.vault as unknown as VaultLike);

    this.registerView(GRAPH_VIEW_TYPE, (leaf) => new GraphView(leaf, this));
    this.registerView(DASHBOARD_VIEW_TYPE, (leaf) => new DashboardView(leaf, this));
    this.registerMarkdownCodeBlockProcessor("scoreboard", (source, el, ctx) => this.renderBlock(source, el, ctx));
    this.registerMarkdownCodeBlockProcessor("team", (source, el) => { renderTeamTable(el, parseTeam(source).members); }); // 他のメンバーのスコアボード(REQ-115)
    this.registerMarkdownCodeBlockProcessor("enemy", (source, el) => { renderTeamTable(el, parseTeam(source).members, "enemy"); }); // 敵チームのスコアボード(T-0343)

    const actions: Record<string, () => Promise<void>> = {
      "start-new-day": () => this.startDay(),
      "add-match-today": () => this.openWizard(),
      "record-match": () => this.openWizard(),
      "write-day-analysis": () => this.writeDayAnalysis(),
      "open-score-graph": () => this.openGraph(),
      "open-dashboard": () => this.openDashboard(),
      "copy-day-for-ai": () => this.copyDay(),
      "open-stage-canvas": () => this.chooseStageCanvas(),
      "show-best-practice": () => this.showBestPractice(),
    };
    for (const def of commandDefinitions()) {
      this.addCommand({ id: def.id, name: def.name, callback: () => void this.guard(actions[def.id]) });
    }
    this.addRibbonIcon("bar-chart-2", "スコアの推移を開く", () => void this.guard(actions["open-score-graph"]));
    this.addRibbonIcon("layout-dashboard", "ダッシュボードを開く", () => void this.guard(actions["open-dashboard"]));
    this.addRibbonIcon("map", "ステージのキャンバスを開く", () => void this.guard(actions["open-stage-canvas"]));
    this.addRibbonIcon("pencil", "試合を記録", () => void this.guard(actions["record-match"]));
    this.addSettingTab(new MatchMemoSettingTab(this.app, this));
    // 古い形式のステージの描画(.excalidraw.md)は、起動時に自動で新しい形式に更新する(削除して作り直さなくてよい。T-0417)
    this.app.workspace.onLayoutReady(() => void this.migrateStages());
  }

  /** 古い形式のステージの描画を、自動で更新する。開いている描画は飛ばす。失敗してもプラグインの起動は止めない。 */
  async migrateStages(): Promise<void> {
    try {
      const s = this.settings;
      const open = new Set<string>();
      this.app.workspace.iterateAllLeaves((leaf) => {
        const path = (leaf.view as unknown as { file?: { path?: string } }).file?.path;
        if (path) open.add(path);
      });
      const points = applyDerived(await collectPoints(this.store, s.folder), s.derivedMetrics, metricNames(s));
      const r = await migrateStageFiles(this.stageEnv(), s, points, { isOpen: (path) => open.has(path) });
      for (const w of r.warnings) console.warn(`試合メモ: ${w}`);
      if (r.updated.length > 0) new Notice(`試合メモ: ステージの描画を新しい形式に更新しました(${r.updated.length}件)`);
    } catch (e) {
      console.warn("試合メモ: ステージの描画の自動更新に失敗しました", e);
    }
  }

  async persistSettings(next: PluginSettings): Promise<void> {
    this.settings = next;
    await saveSettings(this.kv, next);
  }

  /** Vault とネットワークを StageEnv にする(ステージのキャンバス・ベストプラクティスのノート用)。 */
  stageEnv(): StageEnv {
    const vault = this.app.vault;
    const ensureFolder = async (path: string) => {
      const parts = path.split("/").filter((x) => x !== "");
      for (let i = 1; i <= parts.length; i++) {
        const d = parts.slice(0, i).join("/");
        if (vault.getAbstractFileByPath(d) === null) await vault.createFolder(d);
      }
    };
    return {
      fetchJson: async (url) => (await requestUrl({ url })).json,
      fetchBinary: async (url) => (await requestUrl({ url })).arrayBuffer,
      composeImage: composeBackgroundPng,
      exists: (p) => vault.adapter.exists(p),
      readText: (p) => vault.adapter.read(p),
      writeText: async (p, c) => {
        const f = vault.getAbstractFileByPath(p);
        if (f instanceof TFile) await vault.modify(f, c); else await vault.create(p, c);
      },
      writeBinary: async (p, d) => {
        const f = vault.getAbstractFileByPath(p);
        if (f instanceof TFile) await vault.modifyBinary(f, d); else await vault.createBinary(p, d);
      },
      ensureFolder,
      listFiles: async (folder) => (typeof vault.getFiles === "function" ? vault.getFiles().map((f) => f.path).filter((path) => path.startsWith(folder)) : []),
    };
  }

  /** 「ステージのキャンバスを開く」: マップを選ぶと、キャンバスを(なければ)作って開く。参考の戦いは開くたびに更新する。 */
  async chooseStageCanvas(): Promise<void> {
    new MapSuggestModal(this.app, this.settings.maps, (map) => void this.guard(() => this.openStageCanvas(map))).open();
  }
  async openStageCanvas(map: string): Promise<void> {
    const s = this.settings;
    const points = applyDerived(await collectPoints(this.store, s.folder), s.derivedMetrics, metricNames(s));
    const r = await ensureStageCanvas(this.stageEnv(), s, map, points);
    for (const w of r.warnings) new Notice(`試合メモ: ${w}`);
    const plugins = (this.app as unknown as { plugins?: { plugins?: Record<string, unknown> } }).plugins?.plugins;
    if (s.stageFormat === "excalidraw" && plugins !== undefined && plugins["obsidian-excalidraw-plugin"] === undefined) {
      new Notice("試合メモ: Excalidraw プラグインが見つかりません。インストールして有効にしてください(設定でCanvas形式にも切り替えられます)");
    }
    // Excalidraw のビューで開く(作ったばかりの描画も、通常のノートでなく、Excalidraw のビューで開く。T-0422)
    const excalidraw = s.stageFormat === "excalidraw" ? (plugins?.["obsidian-excalidraw-plugin"] as { excalidrawFileModes?: Record<string, string> } | undefined) : undefined;
    await openStage(this.app.workspace as unknown as WorkspaceLike, r.path, excalidraw);
  }
  async showBestPractice(): Promise<void> {
    new BestPracticeModal(this.app, this).open();
  }
  private bpTokens = new WeakMap<HTMLElement, number>();
  /**
   * ベストプラクティス(共通・ステージ・ピック)のノートを、箱に描く。ノートがなければ「作る」ボタンを出す。
   * マップ・エージェントを続けて選び直すと描画が重なって項目が重複したため、描き終えた最新の1回だけを箱に入れる。
   */
  async fillBestPractice(box: HTMLElement, map: string | undefined, agent: string | undefined): Promise<void> {
    const token = (this.bpTokens.get(box) ?? 0) + 1;
    this.bpTokens.set(box, token);
    const env = this.stageEnv();
    const staging = document.createElement("div");
    staging.className = "mm-bp-list";
    for (const entry of bestPracticeEntries(this.settings, map, agent)) {
      const item = staging.createDiv({ cls: `mm-bp-item mm-bp-${entry.kind}` });
      item.createDiv({ cls: "mm-bp-title", text: entry.title });
      if (await env.exists(entry.path)) {
        const body = item.createDiv({ cls: "mm-bp-body markdown-rendered" });
        await MarkdownRenderer.render(this.app, await env.readText(entry.path), body, entry.path, this);
      } else {
        const empty = item.createDiv({ cls: "mm-bp-empty", text: "メモがありません" });
        const make = empty.createEl("button", { text: "作る" });
        make.addEventListener("click", () => void this.guard(async () => {
          await ensureBestPracticeNotes(env, this.settings, map, agent);
          await this.app.workspace.openLinkText(entry.path, "", true);
          await this.fillBestPractice(box, map, agent);
        }));
      }
      if (this.bpTokens.get(box) !== token) return; // 後から選び直されたので、この描画は捨てる
    }
    box.replaceChildren(...Array.from(staging.childNodes));
  }

  /** 特徴量の名前を変えたとき、保存済みのダッシュボード・グラフの設定と(手入力の特徴量なら)ノートの値を新しい名前に移す。 */
  async migrateMetricName(kind: "custom" | "derived", from: string, to: string): Promise<void> {
    const fromId = `custom.${from}`;
    const toId = `custom.${to}`;
    await saveDashboardState(this.kv, renameMetricRefs(await loadDashboardState(this.kv), fromId, toId));
    await saveGraphState(this.kv, renameMetricRefs(await loadGraphState(this.kv), fromId, toId));
    if (kind === "custom") {
      const n = await renameCustomKey(this.store, this.settings.folder, from, to);
      new Notice(`「${from}」を「${to}」に変えました(${n}件のノートを書き換えました)`);
    }
  }

  /** 失敗は Notice で通知する(保存・コピーの Error など)。 */
  async guard(fn: () => Promise<void>): Promise<void> {
    try {
      await fn();
    } catch (e) {
      new Notice(`試合メモ: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async startDay(): Promise<void> {
    const path = await startNewDay(this.store, this.settings, new Date());
    await this.app.workspace.openLinkText(path, "", false);
    new Notice(`${path} を作りました`);
    new DayModal(this.app, this, path, "briefing").open(); // Day のブリーフィングを書く(REQ-015)
  }

  /** 「Dayの分析を書く」: 現在の Day の分析の画面を開く(REQ-016)。 */
  async writeDayAnalysis(): Promise<void> {
    const names = await this.store.listNotes(this.settings.folder);
    const day = currentDay(names.map((p) => p.split("/").pop() ?? p));
    if (day === null) throw new Error("Day のノートがありません");
    const path = names.find((p) => (p.split("/").pop() ?? p) === `Day ${day}.md`);
    if (path === undefined) throw new Error(`Day ${day} のノートが見つかりません`);
    new DayModal(this.app, this, path, "analysis").open();
  }

  async openWizard(): Promise<void> {
    const path = await currentDayPath(this.store, this.settings, new Date());
    new WizardModal(this.app, this, { kind: "new", path }).open();
  }

  async openGraph(): Promise<void> {
    const existing = this.app.workspace.getLeavesOfType(GRAPH_VIEW_TYPE)[0];
    const leaf = existing ?? this.app.workspace.getLeaf("tab");
    await leaf.setViewState({ type: GRAPH_VIEW_TYPE, active: true });
    void this.app.workspace.revealLeaf(leaf);
  }

  async openDashboard(): Promise<void> {
    const existing = this.app.workspace.getLeavesOfType(DASHBOARD_VIEW_TYPE)[0];
    const leaf = existing ?? this.app.workspace.getLeaf("tab");
    await leaf.setViewState({ type: DASHBOARD_VIEW_TYPE, active: true });
    void this.app.workspace.revealLeaf(leaf);
  }

  async copyDay(): Promise<void> {
    const names = (await this.store.listNotes(this.settings.folder)).map((p) => p.split("/").pop() ?? p);
    const day = currentDay(names);
    if (day === null) throw new Error("Day のノートがありません");
    await copyDayForAi(this.store, this.settings.folder, day, this.settings.instruction, navigator.clipboard);
    new Notice(`Day ${day} を AI 用にコピーしました`);
  }

  async renderBlock(source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext): Promise<void> {
    const parsed = parseScoreboard(source);
    const onEdit = () => void this.guard(async () => {
      const info = ctx.getSectionInfo(el);
      const sections = splitMatches(await this.store.read(ctx.sourcePath));
      const line = info?.lineStart ?? -1;
      const owner = [...sections].reverse().find((s) => s.headingLine <= line);
      if (!owner) throw new Error("この scoreboard が属する N戦目が見つかりません");
      const input: ScoreboardInput = scoreboardToInput(parsed.values);
      const team = parseTeam(owner.teamBody ?? "");
      const enemy = parseTeam(owner.enemyBody ?? "");
      new WizardModal(this.app, this, { kind: "block", path: ctx.sourcePath, matchNumber: owner.matchNumber, input, unknownLines: parsed.unknownLines, members: mergeMembers(teamToInput(team.members), teamToInput(enemy.members)), teamUnreadable: team.unreadable.map((u) => u.text), enemyUnreadable: enemy.unreadable.map((u) => u.text) }).open();
    });
    renderCard(el, buildCardModel(parsed), onEdit);
    // この試合と直近10試合の平均の比較(比べる試合が2つ以上あるとき。REQ-048。T-0373 で Day から変更)
    void this.guard(async () => {
      const info = ctx.getSectionInfo(el);
      const owner = [...splitMatches(await this.store.read(ctx.sourcePath))].reverse().find((s) => s.headingLine <= (info?.lineStart ?? -1));
      if (!owner) return;
      const recent = recentMatches(await collectPoints(this.store, this.settings.folder), ctx.sourcePath, owner.matchNumber);
      if (recent.length < 2) return;
      renderCard(el, buildCardModel(parsed), onEdit, buildMatchCompare(recent, owner.matchNumber, metricNames(this.settings), ctx.sourcePath));
    });
  }
}

/** Day のブリーフィング・分析を書く画面(隣に前の Day の分析・各試合の振り返り)。欄の初期値は空で、保存すると同じ節を置き換える。 */
class DayModal extends Modal {
  private fields: WizardState["fields"] = {};
  private levelRaw = "";

  constructor(app: App, private plugin: MatchMemoPlugin, private path: string, private kind: "briefing" | "analysis") {
    super(app);
  }

  async onOpen(): Promise<void> {
    this.modalEl.classList.add("mm-modal-wide"); // 前回の分析を見ながら書けるよう、ウィンドウを大きくする
    const store = this.plugin.store;
    const here = await store.read(this.path);
    const dayOf = (p: string) => Number(/^Day (\d+)\.md$/.exec(p.split("/").pop() ?? "")?.[1] ?? NaN);
    const mine = dayOf(this.path);
    const earlier = (await store.listNotes(this.plugin.settings.folder)).filter((p) => dayOf(p) < mine).sort((a, b) => dayOf(b) - dayOf(a));
    const prev = earlier.length > 0 ? await store.read(earlier[0]) : null;
    const references = buildDayReferences(this.kind, prev, here);
    const level = parseDayLevel(here);
    this.levelRaw = level === null ? "" : String(level);
    renderDayForm(this.contentEl, this.kind, this.plugin.settings.templates, this.fields, references, {
      level,
      onLevel: (raw) => { this.levelRaw = raw; },
      onChange: (f) => { this.fields = f; },
      onSave: () => void this.save(),
      renderMarkdown: (el, text) => { void MarkdownRenderer.render(this.app, text, el, this.path, this.plugin); },
    });
  }

  private async save(): Promise<void> {
    await this.plugin.guard(async () => {
      if (this.kind === "analysis") {
        const lv = parseLevelInput(this.levelRaw);
        if (!lv.ok) { new Notice(`試合メモ: ${lv.message}`); return; }
        await saveDayLevel(this.plugin.store, this.path, lv.level);
      }
      await saveDaySection(this.plugin.store, this.path, this.kind, this.fields, this.plugin.settings);
      this.close();
      new Notice("保存しました");
    });
  }
}

type WizardTarget =
  | { kind: "new"; path: string }
  | { kind: "block"; path: string; matchNumber: number; input: ScoreboardInput; unknownLines: string[]; members: TeamMemberInput[]; teamUnreadable: string[]; enemyUnreadable: string[] };

class WizardModal extends Modal {
  private state!: WizardState;
  private errors: FieldError[] = [];

  constructor(app: App, private plugin: MatchMemoPlugin, private target: WizardTarget) {
    super(app);
  }

  async onOpen(): Promise<void> {
    this.modalEl.classList.add("mm-modal-wizard"); // 表が見切れないよう、ウィンドウを広げる
    const matches = (await loadMatches(this.plugin.store, this.plugin.settings.folder)).map((m) => m.match);
    if (this.target.kind === "block") {
      this.state = { step: "result", matchNumber: this.target.matchNumber, fields: {}, scoreboard: this.target.input, members: this.target.members };
    } else {
      const draft = await createDraftManager(this.plugin.kv).load();
      const here = matches.length; // 1つ前までの試合から、前回値を初期値にする
      const inPath = (await loadMatches(this.plugin.store, this.plugin.settings.folder)).filter((m) => m.path === (this.target as { path: string }).path);
      const next = inPath.reduce((max, m) => Math.max(max, m.match.matchNumber), 0) + 1;
      this.state = draft && draft.target === null ? draft.state : createInitialState(matches.slice(0, here), next, effectiveFavoriteAgent(this.plugin.settings));
    }
    this.render();
  }

  private render(): void {
    renderWizardStep(this.contentEl, this.state, this.plugin.settings.templates, this.errors, {
      onChange: (s) => {
        this.state = s;
        if (this.target.kind === "new") void createDraftManager(this.plugin.kv).save({ state: s, target: null, savedAt: new Date().toISOString() });
      },
      onNext: () => void this.next(),
      onBack: () => { this.errors = []; this.state = goBack(this.state); this.render(); },
      onSave: () => void this.save(),
      onPaste: (text) => this.paste(text),
    }, { agents: this.plugin.settings.agents, maps: this.plugin.settings.maps, customMetrics: metricNames(this.plugin.settings), bestPractice: (box, map, agent) => void this.plugin.fillBestPractice(box, map, agent), mapImagePath: (map) => (map && map !== "?" ? stagePaths(this.plugin.settings, map).pngAtk : undefined) });
  }

  private async next(): Promise<void> {
    const r = goNext(this.state);
    this.errors = r.errors;
    if (r.errors.length === 0 && this.state.step === "result") {
      for (const w of checkConsistency(toScoreboardValues(this.state.scoreboard))) new Notice(w.message);
      if (this.target.kind === "block") { await this.save(); return; }
    }
    this.state = r.state;
    this.render();
  }

  private paste(text: string): void {
    const result = parsePaste(text);
    this.state = { ...this.state, scoreboard: applyPaste(this.state.scoreboard, result) };
    this.render();
    for (const key of result.filled) this.contentEl.querySelector(`[data-field="${key}"]`)?.classList.add("mm-hl");
    setTimeout(() => this.contentEl.querySelectorAll(".mm-hl").forEach((e) => e.classList.remove("mm-hl")), 2000);
    new Notice(`${result.filled.length}項目を入力しました`);
  }

  private async save(): Promise<void> {
    await this.plugin.guard(async () => {
      if (this.target.kind === "block") {
        const body = serializeScoreboard(toScoreboardValues(this.state.scoreboard) as ScoreboardValues, this.target.unknownLines);
        const n = this.target.matchNumber;
        // 他のメンバーのブロックも書き換える(読めなかった行は残す。メンバーも読めない行もなければブロックを消す)
        const teamLines = [serializeTeam(toTeamMembers(splitMembers(membersOf(this.state)).team)), ...this.target.teamUnreadable].filter((l) => l !== "");
        const teamBody = teamLines.length === 0 ? null : teamLines.join("\n");
        const enemyLines = [serializeTeam(toTeamMembers(splitMembers(membersOf(this.state)).enemy)), ...this.target.enemyUnreadable].filter((l) => l !== "");
        const enemyBody = enemyLines.length === 0 ? null : enemyLines.join("\n");
        await this.plugin.store.process(this.target.path, (t) => replaceEnemyBlock(replaceTeamBlock(replaceScoreboardBlock(t, n, body), n, teamBody), n, enemyBody));
      } else {
        // マップの画像(なければ公開 API から保存)を、N戦目の直下に埋め込む。取得できなくても保存は進める
        const img = await ensureMapImage(this.plugin.stageEnv(), this.plugin.settings, this.state.scoreboard.map as string | undefined);
        for (const w of img.warnings) new Notice(`試合メモ: ${w}`);
        await saveMatch(this.plugin.store, this.target.path, this.state, this.plugin.settings, "append", img.path ?? undefined);
        await createDraftManager(this.plugin.kv).clear();
      }
      this.close();
      new Notice("保存しました");
    });
  }
}

/** ステージのキャンバスを開くマップの選択。 */
class MapSuggestModal extends FuzzySuggestModal<string> {
  constructor(app: App, private maps: string[], private onChoose: (map: string) => void) {
    super(app);
    this.setPlaceholder("マップを選んでください");
  }
  getItems(): string[] { return this.maps; }
  getItemText(map: string): string { return map; }
  onChooseItem(map: string): void { this.onChoose(map); }
}

/** 試合前に見る、ベストプラクティス(共通 + ステージ + ピック)の表示。 */
class BestPracticeModal extends Modal {
  constructor(app: App, private plugin: MatchMemoPlugin) {
    super(app);
  }
  onOpen(): void {
    this.modalEl.classList.add("mm-modal-wide");
    const s = this.plugin.settings;
    this.contentEl.addClass("mm-bp-modal");
    this.contentEl.createEl("h2", { cls: "mm-bp-heading", text: "ベストプラクティス" });
    const bar = this.contentEl.createDiv({ cls: "mm-bp-bar" });
    const select = (label: string, options: string[]) => {
      const field = bar.createDiv({ cls: "mm-bp-field" });
      field.createSpan({ cls: "mm-bp-label", text: label });
      const sel = field.createEl("select");
      for (const [v, t] of [["", "選ばない"], ...options.map((o) => [o, o])]) sel.createEl("option", { value: v, text: t });
      return sel;
    };
    const mapSel = select("マップ", s.maps);
    const agentSel = select("エージェント", s.agents);
    const box = this.contentEl.createDiv({ cls: "mm-best-practice" });
    const draw = () => void this.plugin.fillBestPractice(box, mapSel.value || undefined, agentSel.value || undefined);
    mapSel.addEventListener("change", draw);
    agentSel.addEventListener("change", draw);
    draw();
  }
}

class GraphView extends ItemView {
  private refresh = createDebouncer(() => void this.render(), 500);

  constructor(leaf: WorkspaceLeaf, private plugin: MatchMemoPlugin) {
    super(leaf);
  }
  getViewType(): string { return GRAPH_VIEW_TYPE; }
  getDisplayText(): string { return "スコアの推移"; }
  getIcon(): string { return "bar-chart-2"; }

  async onOpen(): Promise<void> {
    const touch = (path: string) => { if (isTargetPath(path, this.plugin.settings.folder)) this.refresh.call(); };
    const vault = this.app.vault;
    this.registerEvent(vault.on("create", (f) => touch(f.path)));
    this.registerEvent(vault.on("modify", (f) => touch(f.path)));
    this.registerEvent(vault.on("delete", (f) => touch(f.path)));
    this.registerEvent(vault.on("rename", (f, old) => { touch(f.path); touch(old); }));
    new ResizeObserver(() => this.refresh.call()).observe(this.contentEl);
    await this.render();
  }
  async onClose(): Promise<void> { this.refresh.cancel(); }

  private async render(): Promise<void> {
    const s = this.plugin.settings;
    const points = applyDerived(await collectPoints(this.plugin.store, s.folder), s.derivedMetrics, metricNames(s));
    const state = { ...(await loadGraphState(this.plugin.kv)) };
    state.movingAverage = state.movingAverage || s.movingAverage;
    renderGraphView(this.contentEl, points, state, [...metricNames(s), ...s.derivedMetrics.map((d) => d.name)], {
      onState: (next) => void saveGraphState(this.plugin.kv, next).then(() => this.render()),
      onOpenMatch: (path, n) => void this.app.workspace.openLinkText(`${path}#${n}戦目`, "", false),
      onRecord: () => void this.plugin.openWizard(),
    });
  }
}

/** ダッシュボード(棒グラフ・相関のヒートマップ・色分けの表)。ノートの変更で描き直す。 */
class DashboardView extends ItemView {
  private refresh = createDebouncer(() => void this.render(), 500);

  constructor(leaf: WorkspaceLeaf, private plugin: MatchMemoPlugin) {
    super(leaf);
  }
  getViewType(): string { return DASHBOARD_VIEW_TYPE; }
  getDisplayText(): string { return "ダッシュボード"; }
  getIcon(): string { return "layout-dashboard"; }

  async onOpen(): Promise<void> {
    const touch = (path: string) => { if (isTargetPath(path, this.plugin.settings.folder)) this.refresh.call(); };
    const vault = this.app.vault;
    this.registerEvent(vault.on("create", (f) => touch(f.path)));
    this.registerEvent(vault.on("modify", (f) => touch(f.path)));
    this.registerEvent(vault.on("delete", (f) => touch(f.path)));
    this.registerEvent(vault.on("rename", (f, old) => { touch(f.path); touch(old); }));
    new ResizeObserver(() => this.refresh.call()).observe(this.contentEl);
    await this.render();
  }
  async onClose(): Promise<void> { this.refresh.cancel(); }

  private async render(): Promise<void> {
    const s = this.plugin.settings;
    const points = await collectPoints(this.plugin.store, s.folder);
    const state = await loadDashboardState(this.plugin.kv);
    renderDashboard(this.contentEl, points, state, { customMetrics: metricNames(s), derived: s.derivedMetrics, levels: await collectLevels(this.plugin.store, s.folder) }, {
      onState: (next) => void saveDashboardState(this.plugin.kv, next).then(() => this.render()),
      onOpenMatch: (path, n) => void this.app.workspace.openLinkText(`${path}#${n}戦目`, "", false),
      onRecord: () => void this.plugin.openWizard(),
    });
  }
}

class MatchMemoSettingTab extends PluginSettingTab {
  constructor(app: App, private plugin: MatchMemoPlugin) {
    super(app, plugin);
  }
  display(): void {
    renderSettings(this.containerEl, this.plugin.settings, (next) => void this.plugin.persistSettings(next), { onRenameMetric: (kind, from, to) => void this.plugin.guard(() => this.plugin.migrateMetricName(kind, from, to)) });
  }
}
