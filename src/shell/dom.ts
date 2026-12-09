/** DOM の描画(REQ-010, 031, 034, 044, 045, 053〜058, 080)。純粋な層のモデルを HTMLElement に描く。 */
import { resultClass, type CardModel } from "../view/card";
import type { FieldError, StepTemplate, WizardState } from "../wizard/types";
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
/** ウィザードの現在の画面を描く(errors があれば該当欄を赤枠にして理由を欄の下に出す)。 */
export function renderWizardStep(el: HTMLElement, state: WizardState, templates: StepTemplate[], errors: FieldError[], handlers: WizardHandlers): void {
  throw new Error("未実装: renderWizardStep");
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
