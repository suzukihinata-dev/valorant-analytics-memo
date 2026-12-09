/** DOM の描画(REQ-010, 031, 034, 044, 045, 053〜058, 080)。純粋な層のモデルを HTMLElement に描く。 */
import type { CardModel } from "../view/card";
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
export function renderCard(el: HTMLElement, card: CardModel, onEdit: () => void): void {
  throw new Error("未実装: renderCard");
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
