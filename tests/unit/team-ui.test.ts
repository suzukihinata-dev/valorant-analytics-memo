// @vitest-environment happy-dom
// REQ-115 他のメンバーのスコアボードの画面(入力表と閲覧表。T-0267)
import { describe, expect, it } from "vitest";
import { renderTeamTable, renderWizardStep } from "../../src/shell/dom";
import { defaultTemplates } from "../../src/wizard/flow";
import { INPUT } from "../acceptance/helpers";
import type { FieldError, WizardState } from "../../src/wizard/types";

const base = (team?: Record<string, string>[]): WizardState => ({ step: "result", matchNumber: 1, fields: {}, scoreboard: { ...INPUT }, ...(team ? { team } : {}) });
function mount(state: WizardState, errors: FieldError[] = []) {
  const el = document.createElement("div");
  const changes: WizardState[] = [];
  const draw = (s: WizardState) => renderWizardStep(el, s, defaultTemplates(), errors, { onChange: (n) => changes.push(n), onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: ["セージ", "ジェット"], maps: [] });
  draw(state);
  return { el, changes };
}
const rows = (el: Element) => Array.from(el.querySelectorAll("tr.mm-team-row"));
const field = (el: Element, f: string) => el.querySelector(`[data-field="${f}"]`) as HTMLInputElement;

describe("renderTeamTable(閲覧モード)", () => {
  it("メンバーごとの行。不明は「不明」、値がない項目は「−」", () => {
    const el = document.createElement("div");
    renderTeamTable(el, [
      { name: "Ann", agent: "ジェット", ps: 80, k: 20, d: 10, a: 5, trade: 2, fb: 1, plants: 0, defuses: 0 },
      { name: "Bob", unknown: ["ps", "k", "d", "a"] },
    ]);
    expect(Array.from(el.querySelectorAll("table.mm-team thead th")).map((t) => t.textContent)).toEqual(["メンバー", "エージェント", "PS", "K/D/A", "トレード", "FK", "設置", "解除"]);
    const cells = (i: number) => Array.from(el.querySelectorAll("table.mm-team tbody tr")[i].children).map((c) => c.textContent);
    expect(cells(0)).toEqual(["Ann", "ジェット", "80", "20/10/5", "2", "1", "0", "0"]);
    expect(cells(1)).toEqual(["Bob", "−", "不明", "不明", "−", "−", "−", "−"]);
  });
  it("メンバーがいなければ何も描かない", () => {
    const el = document.createElement("div");
    renderTeamTable(el, []);
    expect(el.children).toHaveLength(0);
  });
});
describe("入力画面のメンバーの表", () => {
  it("対戦結果のステップにだけ出る。初期は行なしで「メンバーを追加」がある", () => {
    const { el } = mount(base());
    expect(el.querySelector(".mm-team-editor .mm-team-title")?.textContent).toBe("味方・敵のスコアボード");
    expect(rows(el)).toHaveLength(0);
    expect(el.querySelector("button.mm-team-add")?.textContent).toBe("＋メンバーを追加");
    expect(mount({ ...base(), step: "info" }).el.querySelector(".mm-team-editor")).toBeNull();
  });
  it("追加すると空の行が増え(onChange に members が渡る)、味方4人と敵5人の9行で追加ボタンが無効になる", () => {
    const { el, changes } = mount(base());
    (el.querySelector("button.mm-team-add") as HTMLButtonElement).click();
    expect(changes.at(-1)?.members).toEqual([{}]);
    expect(rows(el)).toHaveLength(1);
    const full = mount(base(Array.from({ length: 9 }, (_, i): Record<string, string> => (i < 4 ? {} : { enemy: "1" }))));
    expect((full.el.querySelector("button.mm-team-add") as HTMLButtonElement).disabled).toBe(true);
  });
  it("行の入力が state.members に入り、削除ボタンで行が消える", () => {
    const { el, changes } = mount(base([{ name: "Ann" }, { name: "Bob" }]));
    const ps = field(el, "member.1.ps");
    ps.value = "55";
    ps.dispatchEvent(new Event("input"));
    expect(changes.at(-1)?.members).toEqual([{ name: "Ann" }, { name: "Bob", ps: "55" }]);
    (el.querySelectorAll("button.mm-team-remove")[0] as HTMLButtonElement).click();
    expect(changes.at(-1)?.members).toEqual([{ name: "Bob", ps: "55" }]);
    expect(rows(el)).toHaveLength(1);
    expect(field(el, "member.0.ps").value).toBe("55");
  });
  it("エージェントは選択式(設定の一覧 + 不明)。値は state.members に入る", () => {
    const { el, changes } = mount(base([{ agent: "セージ" }]));
    const sel = el.querySelector('select[data-field="member.0.agent"]') as HTMLSelectElement;
    expect(Array.from(sel.options).map((o) => o.value)).toEqual(["", "?", "セージ", "ジェット"]);
    expect(sel.value).toBe("セージ");
    sel.value = "ジェット";
    sel.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.members).toEqual([{ agent: "ジェット" }]);
  });
  it("入力チェックのエラーを欄の下に出し、赤枠にする", () => {
    const { el } = mount(base([{ name: "Ann", ps: "abc" }]), [{ field: "member.0.ps", message: "メンバー1のPSは数字で入力してください" }]);
    expect(field(el, "member.0.ps").classList.contains("mm-invalid")).toBe(true);
    expect(el.querySelector(".mm-team-editor .mm-error")?.textContent).toContain("メンバー1のPS");
  });
  it("「?」と入力すると不明として扱えることを案内する", () => {
    expect(mount(base()).el.querySelector(".mm-team-editor .mm-team-hint")?.textContent).toContain("?");
  });
});
