/** 設定(REQ-002, 055, 071, 080, 094)。保存は loadData/saveData(KeyValueStore)。 */
import { DEFAULT_FOLDER } from "../core/day";
import { defaultInstruction } from "../ai/prompt";
import { defaultTemplates } from "../wizard/flow";
import { allMetrics } from "../graph/aggregate";
import { formulaNames, parseFormula } from "../graph/formula";
import type { DerivedDef } from "../graph/types";
import type { StepId, StepTemplate, KeyValueStore } from "../wizard/types";

export interface PluginSettings {
  folder: string;
  customMetrics: string[];
  templates: StepTemplate[];
  instruction: string;
  movingAverage: boolean;
  /** ウィザードのエージェントの選択肢 */
  agents: string[];
  /** ウィザードのマップの選択肢 */
  maps: string[];
  /** 計算で作る特徴量(名前と式。T-0243 で追加) */
  derivedMetrics: DerivedDef[];
  /** ステージのキャンバス・ノートを置くフォルダ(T-0345 で追加) */
  canvasFolder: string;
  /** ベストプラクティス(共通・ピック)のノートを置くフォルダ(T-0345 で追加) */
  bestPracticeFolder: string;
  /** お気に入りのエージェント(試合の記録で最初から選択する。空なら前の試合のエージェント。T-0387 で追加) */
  favoriteAgent: string;
  /** ステージのページの形式: Excalidraw(.excalidraw.md。マップの上に描ける)か Canvas(.canvas)か(T-0365 で追加) */
  stageFormat: "excalidraw" | "canvas";
}

export function defaultSettings(): PluginSettings {
  return { folder: DEFAULT_FOLDER, customMetrics: [], templates: defaultTemplates(), instruction: defaultInstruction(), movingAverage: false, agents: defaultAgents(), maps: defaultMaps(), derivedMetrics: [], canvasFolder: "ステージ/", bestPracticeFolder: "ベストプラクティス/", stageFormat: "excalidraw", favoriteAgent: "" };
}

const KEY = "settings";
const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const isDerived = (v: unknown): v is DerivedDef => typeof v === "object" && v !== null && typeof (v as DerivedDef).name === "string" && (v as DerivedDef).name !== "" && typeof (v as DerivedDef).formula === "string" && (v as DerivedDef).formula !== "";
const isTemplates = (v: unknown): v is StepTemplate[] =>
  Array.isArray(v) && v.every((t) => typeof t === "object" && t !== null && typeof t.step === "string" && typeof t.heading === "string" && Array.isArray(t.fields));
/** 旧版の初期の表示名 → 新しい名前(ユーザーが変えた名前は保つ)。 */
const RENAMED_LABELS: Record<string, string> = { "この試合で意識すること": "このDayで意識すること", "次の試合で試すこと": "次のDayで試すこと" };
/** 保存済みのテンプレートを info・briefing・reflection・analysis の順に整える(足りないステップは初期値で補い、廃止した freeform などは取り除く)。 */
function normalizeTemplates(saved: StepTemplate[]): StepTemplate[] {
  return defaultTemplates().map((d) => {
    const t = saved.find((x) => x.step === d.step);
    return t === undefined ? d : { ...t, fields: t.fields.map((f) => ({ ...f, label: RENAMED_LABELS[f.label] ?? f.label })) };
  });
}
/** 保存済みの設定を読む。壊れた・足りない項目は初期値で補う。 */
export async function loadSettings(store: KeyValueStore): Promise<PluginSettings> {
  const raw = (await store.load())[KEY];
  const base = defaultSettings();
  if (typeof raw !== "object" || raw === null) return base;
  const o = raw as Record<string, unknown>;
  return {
    folder: typeof o.folder === "string" ? o.folder : base.folder,
    customMetrics: isStrings(o.customMetrics) ? [...o.customMetrics] : base.customMetrics,
    templates: isTemplates(o.templates) ? normalizeTemplates(JSON.parse(JSON.stringify(o.templates)) as StepTemplate[]) : base.templates,
    instruction: typeof o.instruction === "string" ? o.instruction : base.instruction,
    movingAverage: typeof o.movingAverage === "boolean" ? o.movingAverage : base.movingAverage,
    agents: isStrings(o.agents) ? [...o.agents] : base.agents,
    maps: isStrings(o.maps) ? [...o.maps] : base.maps,
    derivedMetrics: Array.isArray(o.derivedMetrics) ? o.derivedMetrics.filter(isDerived).map((d) => ({ name: d.name, formula: d.formula })) : base.derivedMetrics,
    canvasFolder: typeof o.canvasFolder === "string" && o.canvasFolder !== "" ? o.canvasFolder : base.canvasFolder,
    bestPracticeFolder: typeof o.bestPracticeFolder === "string" && o.bestPracticeFolder !== "" ? o.bestPracticeFolder : base.bestPracticeFolder,
    favoriteAgent: typeof o.favoriteAgent === "string" ? o.favoriteAgent : base.favoriteAgent,
    stageFormat: o.stageFormat === "canvas" ? "canvas" : base.stageFormat,
  };
}
/** 手入力の特徴量の名前(AFK は実装側が管理する項目なので含めない。T-0380)。 */
export function metricNames(s: PluginSettings): string[] {
  return [...s.customMetrics];
}
export async function saveSettings(store: KeyValueStore, settings: PluginSettings): Promise<void> {
  await store.save({ ...(await store.load()), [KEY]: JSON.parse(JSON.stringify(settings)) });
}
/** 指定したステップの欄を差し替えた新しい設定を返す(元は変更しない)。 */
function withFields(s: PluginSettings, step: StepId, change: (fields: StepTemplate["fields"]) => StepTemplate["fields"]): PluginSettings {
  return { ...s, templates: s.templates.map((t) => (t.step === step ? { ...t, fields: change(t.fields.map((f) => ({ ...f }))) } : { ...t, fields: t.fields.map((f) => ({ ...f })) })) };
}

/** 各ステップの入力欄の編集(新しい設定を返す。元は変更しない)。 */
export function addField(s: PluginSettings, step: StepId, label: string, kind: "text" | "list"): PluginSettings {
  const used = new Set(s.templates.flatMap((t) => t.fields.map((f) => f.id)));
  let n = used.size + 1;
  while (used.has(`field-${n}`)) n++;
  return withFields(s, step, (fields) => [...fields, { id: `field-${n}`, label, kind }]);
}
export function removeField(s: PluginSettings, step: StepId, fieldId: string): PluginSettings {
  return withFields(s, step, (fields) => fields.filter((f) => f.id !== fieldId));
}
export function renameField(s: PluginSettings, step: StepId, fieldId: string, label: string): PluginSettings {
  return withFields(s, step, (fields) => fields.map((f) => (f.id === fieldId ? { ...f, label } : f)));
}
export function moveField(s: PluginSettings, step: StepId, fieldId: string, toIndex: number): PluginSettings {
  return withFields(s, step, (fields) => {
    const from = fields.findIndex((f) => f.id === fieldId);
    if (from < 0) return fields;
    const [item] = fields.splice(from, 1);
    fields.splice(Math.max(0, Math.min(toIndex, fields.length)), 0, item);
    return fields;
  });
}
/** 各ステップの入力欄を初期値(仮のテンプレート)に戻す。 */
export function resetTemplates(s: PluginSettings): PluginSettings {
  return { ...s, templates: defaultTemplates() };
}

/** 選択肢の一覧のキー。 */
export type OptionKey = "agents" | "maps";
/** エージェントの標準の一覧(カタカナ表記)。新しいエージェントは設定で足す。 */
export function defaultAgents(): string[] {
  return [
    "アストラ", "ブリムストーン", "ブリーチ", "チェンバー", "クローブ", "サイファー", "デッドロック", "フェード", "ゲッコー", "ハーバー", "アイソ", "ジェット", "KAY/O", "キルジョイ",
    "ネオン", "オーメン", "フェニックス", "レイズ", "レイナ", "セージ", "スカイ", "ソーヴァ", "テホ", "ヴァイパー", "ヴァイス", "ウェイレイ", "ヨル",
  ];
}
/** マップの標準の一覧(カタカナ表記)。 */
export function defaultMaps(): string[] {
  return ["アビス", "アセント", "バインド", "ブリーズ", "コロード", "フラクチャー", "ヘイヴン", "アイスボックス", "ロータス", "パール", "スプリット", "サンセット"];
}
const defaultOptions = (key: OptionKey): string[] => (key === "agents" ? defaultAgents() : defaultMaps());
/** 一覧に名前を足す。前後の空白は取り、空・重複は足さない(元は変更しない)。 */
export function addOption(s: PluginSettings, key: OptionKey, name: string): PluginSettings {
  const n = name.trim();
  if (n === "" || s[key].includes(n)) return { ...s, [key]: [...s[key]] };
  return { ...s, [key]: [...s[key], n] };
}
/** 一覧から名前を消す(元は変更しない)。 */
export function removeOption(s: PluginSettings, key: OptionKey, name: string): PluginSettings {
  return { ...s, [key]: s[key].filter((x) => x !== name) };
}
/** 一覧の名前を指定の位置へ動かす。範囲外は端に丸め、ない名前なら変えない(元は変更しない)。 */
export function moveOption(s: PluginSettings, key: OptionKey, name: string, toIndex: number): PluginSettings {
  const list = [...s[key]];
  const from = list.indexOf(name);
  if (from < 0) return { ...s, [key]: list };
  list.splice(from, 1);
  list.splice(Math.max(0, Math.min(toIndex, list.length)), 0, name);
  return { ...s, [key]: list };
}
/** 指定のキーの一覧を標準に戻す。 */
export function resetOptions(s: PluginSettings, key: OptionKey): PluginSettings {
  return { ...s, [key]: defaultOptions(key) };
}
/** 一覧に現在の値がなければ末尾に足した新しい配列を返す(保存済みの値を消さないため)。 */
/** 初期選択に使うお気に入りのエージェント。エージェントの一覧にあるものだけ(一覧から外した・未設定は undefined)。 */
export function effectiveFavoriteAgent(s: PluginSettings): string | undefined {
  return s.favoriteAgent !== "" && s.agents.includes(s.favoriteAgent) ? s.favoriteAgent : undefined;
}
export function optionsWithCurrent(options: string[], current: string | undefined): string[] {
  return current !== undefined && current !== "" && !options.includes(current) ? [...options, current] : [...options];
}

/** 計算で作る特徴量を足す。式・名前の誤り(名前が空、重複、式が読めない)は error に理由を入れ、設定は変えない。 */
export function addDerived(s: PluginSettings, name: string, formula: string): { settings: PluginSettings; error: string | null } {
  const n = name.trim();
  const f = formula.trim();
  const fail = (error: string) => ({ settings: s, error });
  if (n === "") return fail("名前を入力してください");
  if (allMetrics([]).some((m) => m.id === n) || s.customMetrics.includes(n) || s.derivedMetrics.some((d) => d.name === n)) return fail(`「${n}」はすでにある特徴量の名前です`);
  const parsed = parseFormula(f, formulaNames(s.customMetrics));
  if (!parsed.ok) return fail(parsed.error);
  return { settings: { ...s, derivedMetrics: [...s.derivedMetrics, { name: n, formula: f }] }, error: null };
}
/** 計算で作る特徴量の名前と式を変える(位置は変わらない)。誤りは error に理由を入れ、設定は変えない。 */
export function updateDerived(s: PluginSettings, oldName: string, name: string, formula: string): { settings: PluginSettings; error: string | null } {
  const n = name.trim();
  const f = formula.trim();
  const fail = (error: string) => ({ settings: s, error });
  if (!s.derivedMetrics.some((d) => d.name === oldName)) return fail(`「${oldName}」という特徴量がありません`);
  if (n === "") return fail("名前を入力してください");
  if (allMetrics([]).some((m) => m.id === n) || s.customMetrics.includes(n) || s.derivedMetrics.some((d) => d.name === n && d.name !== oldName)) return fail(`「${n}」はすでにある特徴量の名前です`);
  const parsed = parseFormula(f, formulaNames(s.customMetrics));
  if (!parsed.ok) return fail(parsed.error);
  return { settings: { ...s, derivedMetrics: s.derivedMetrics.map((d) => (d.name === oldName ? { name: n, formula: f } : d)) }, error: null };
}
/** 手入力の特徴量の名前を変える(位置は変わらない)。計算式で使われていて式が読めなくなるときは変えない。 */
export function renameCustom(s: PluginSettings, oldName: string, name: string): { settings: PluginSettings; error: string | null } {
  const n = name.trim();
  const fail = (error: string) => ({ settings: s, error });
  if (!s.customMetrics.includes(oldName)) return fail(`「${oldName}」という特徴量がありません`);
  if (n === "") return fail("名前を入力してください");
  if (n === oldName) return { settings: s, error: null };
  if (allMetrics([]).some((m) => m.id === n) || s.customMetrics.includes(n) || s.derivedMetrics.some((d) => d.name === n)) return fail(`「${n}」はすでにある特徴量の名前です`);
  const customMetrics = s.customMetrics.map((c) => (c === oldName ? n : c));
  for (const d of s.derivedMetrics) {
    if (!parseFormula(d.formula, formulaNames(customMetrics)).ok) return fail(`「${oldName}」は計算式「${d.name}」で使われているため変えられません。先に式を直してください`);
  }
  return { settings: { ...s, customMetrics }, error: null };
}
/** 計算で作る特徴量を消す(元は変更しない)。 */
export function removeDerived(s: PluginSettings, name: string): PluginSettings {
  return { ...s, derivedMetrics: s.derivedMetrics.filter((d) => d.name !== name) };
}
