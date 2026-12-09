/** DOM の描画(REQ-010, 031, 034, 044, 045, 053〜058, 080)。純粋な層のモデルを HTMLElement に描く。 */
import { resultClass, type CardModel } from "../view/card";
import type { FieldError, StepTemplate, WizardState } from "../wizard/types";
import { buildMatchMarkdown } from "../wizard/flow";
import type { PluginSettings } from "../settings/settings";
import type { GraphViewState, MatchPoint } from "../graph/types";

export interface WizardHandlers {
  onChange(state: WizardState): void;
  onNext(): void;
  onBack(): void;
  onSave(): void;
  onPaste(text: string): void;
}
/** card を描く。`mm-result-*` のクラスを付け、「編集」ボタンは onEdit を呼ぶ。 */
function node(tag: string, cls: string, text?: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function renderCard(el: HTMLElement, card: CardModel, onEdit: () => void): void {
  el.replaceChildren();
  const root = node("div", `mm-card ${resultClass(card.header.result)}`);
  const h = card.header;
  const headParts = [h.result, h.score, h.agent, h.map].filter((x): x is string => x !== undefined);
  if (headParts.length > 0) {
    const header = node("div", "mm-card-header");
    if (h.result) header.append(node("span", "mm-result", h.result));
    for (const t of [h.score, h.agent, h.map]) if (t !== undefined) header.append(node("span", "mm-header-item", t));
    root.append(header);
  }
  const m = card.main;
  const mainItems: [string, string][] = [];
  if (m.acs !== undefined) mainItems.push(["ACS", String(m.acs)]);
  if (m.kda !== undefined) mainItems.push(["K/D/A", m.kda]);
  if (m.kd !== undefined) mainItems.push(["K/D", String(m.kd)]);
  if (mainItems.length > 0) {
    const main = node("div", "mm-card-main");
    for (const [label, value] of mainItems) {
      const stat = node("div", "mm-stat");
      stat.append(node("span", "mm-stat-label", label), node("span", "mm-stat-value", value));
      main.append(stat);
    }
    root.append(main);
  }
  if (card.grid.length > 0) {
    const grid = node("div", "mm-card-grid");
    for (const g of card.grid) {
      const cell = node("div", "mm-cell");
      cell.append(node("span", "mm-cell-label", g.label), node("span", "mm-cell-value", String(g.value)));
      grid.append(cell);
    }
    root.append(grid);
  }
  if (card.unreadableNotice !== null) root.append(node("div", "mm-notice", card.unreadableNotice));
  const edit = node("button", "mm-edit", "編集");
  edit.addEventListener("click", () => onEdit());
  root.append(edit);
  el.append(root);
}
const NUM_FIELDS: [string, string][] = [
  ["score_ally", "味方スコア"], ["score_enemy", "敵スコア"], ["acs", "ACS"], ["k", "キル"], ["d", "デス"], ["a", "アシスト"],
  ["econ", "エコレーティング"], ["fb", "ファーストブラッド"], ["plants", "スパイク設置"], ["defuses", "スパイク解除"], ["ps", "パフォーマンススコア"],
  ["dmg_r", "ダメージ/R"], ["kill_r", "調整済みキル/R"], ["death_r", "調整済みデス/R"], ["trade_r", "トレード/R"], ["assist_r", "アシスト/R"],
  ["ability_r", "補助系使用量/R"], ["plant_r", "スパイク設置/R"], ["defuse_r", "スパイク解除/R"],
];

/** ウィザードの現在の画面を描く(errors があれば該当欄を赤枠にして理由を欄の下に出す)。 */
export function renderWizardStep(el: HTMLElement, state: WizardState, templates: StepTemplate[], errors: FieldError[], handlers: WizardHandlers): void {
  let cur = state;
  const update = (next: WizardState) => {
    cur = next;
    handlers.onChange(cur);
  };
  const setScore = (key: string, value: string) => update({ ...cur, scoreboard: { ...cur.scoreboard, [key]: value } });
  const errorOf = (key: string) => errors.find((e) => e.field === key);
  const scoreInput = (key: string, label: string): HTMLElement => {
    const wrap = node("label", "mm-field");
    wrap.append(node("span", "mm-label", label));
    const input = document.createElement("input");
    input.dataset.field = key;
    input.value = (cur.scoreboard[key] as string | undefined) ?? "";
    input.addEventListener("input", () => setScore(key, input.value));
    const err = errorOf(key);
    if (err) input.classList.add("mm-invalid");
    wrap.append(input);
    if (err) wrap.append(node("div", "mm-error", err.message));
    return wrap;
  };

  el.replaceChildren();
  const root = node("div", "mm-wizard");
  root.dataset.step = state.step;

  if (state.step === "info") {
    root.append(node("div", "mm-match-number", `${state.matchNumber}戦目`), scoreInput("agent", "エージェント"), scoreInput("map", "マップ"));
  } else if (state.step === "result") {
    const paste = document.createElement("textarea");
    paste.className = "mm-paste";
    paste.placeholder = "試合後のスコアボードを貼り付け";
    paste.addEventListener("input", () => handlers.onPaste(paste.value));
    root.append(paste);
    const buttons = node("div", "mm-result-buttons");
    for (const v of ["VICTORY", "DEFEAT", "DRAW"]) {
      const b = node("button", `mm-result-btn${cur.scoreboard.result === v ? " mm-selected" : ""}`, v);
      b.dataset.value = v;
      b.addEventListener("click", () => setScore("result", v));
      buttons.append(b);
    }
    root.append(buttons);
    const rerr = errorOf("result");
    if (rerr) root.append(node("div", "mm-error", rerr.message));
    root.append(scoreInput("agent", "エージェント"), scoreInput("map", "マップ"));
    const grid = node("div", "mm-grid");
    for (const [k, label] of NUM_FIELDS) grid.append(scoreInput(k, label));
    root.append(grid);
  } else if (state.step === "confirm") {
    root.append(node("pre", "mm-preview", buildMatchMarkdown(cur, templates)));
    const save = node("button", "mm-save", "保存");
    save.addEventListener("click", () => handlers.onSave());
    root.append(save);
  } else {
    const tpl = templates.find((t) => t.step === state.step);
    for (const f of tpl?.fields ?? []) {
      const box = node("div", "mm-field");
      box.dataset.field = f.id;
      box.append(node("div", "mm-label", f.label));
      if (f.kind === "text") {
        const ta = document.createElement("textarea");
        ta.dataset.field = f.id;
        ta.value = typeof cur.fields[f.id] === "string" ? (cur.fields[f.id] as string) : "";
        ta.addEventListener("input", () => update({ ...cur, fields: { ...cur.fields, [f.id]: ta.value } }));
        box.replaceChildren(box.firstChild as Node, ta);
        box.removeAttribute("data-field");
      } else {
        const items = Array.isArray(cur.fields[f.id]) ? [...(cur.fields[f.id] as string[])] : [""];
        const list = node("div", "mm-list");
        const addRow = (value: string, index: number) => {
          const input = document.createElement("input");
          input.value = value;
          input.addEventListener("input", () => {
            const arr = [...((cur.fields[f.id] as string[] | undefined) ?? items)];
            arr[index] = input.value;
            update({ ...cur, fields: { ...cur.fields, [f.id]: arr } });
          });
          list.append(input);
        };
        items.forEach((v, i) => addRow(v, i));
        const add = node("button", "mm-add", "＋項目を追加");
        add.addEventListener("click", () => {
          const arr = [...((cur.fields[f.id] as string[] | undefined) ?? items), ""];
          addRow("", arr.length - 1);
          update({ ...cur, fields: { ...cur.fields, [f.id]: arr } });
        });
        box.append(list, add);
      }
      root.append(box);
    }
  }
  const nav = node("div", "mm-nav");
  if (state.step !== "info") {
    const back = node("button", "mm-back", "戻る");
    back.addEventListener("click", () => handlers.onBack());
    nav.append(back);
  }
  if (state.step !== "confirm") {
    const next = node("button", "mm-next", "次へ");
    next.addEventListener("click", () => handlers.onNext());
    nav.append(next);
  }
  root.append(nav);
  el.append(root);
}

export interface GraphHandlers {
  onState(next: GraphViewState): void;
  onOpenMatch(path: string, matchNumber: number): void;
  onRecord(): void;
}
/** グラフ画面(絞り込み、指標チップ、まとめ、グラフ、一覧表)を描く。 */
export function renderGraphView(el: HTMLElement, points: MatchPoint[], state: GraphViewState, customMetrics: string[], handlers: GraphHandlers): void {
  throw new Error("未実装: renderGraphView");
}
/** 設定画面を描く。変更のたびに onChange を呼ぶ。 */
export function renderSettings(el: HTMLElement, settings: PluginSettings, onChange: (next: PluginSettings) => void): void {
  throw new Error("未実装: renderSettings");
}
