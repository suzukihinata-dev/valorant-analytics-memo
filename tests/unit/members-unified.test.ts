// @vitest-environment happy-dom
// 敵と味方のスコアボードの入力を1つの表に統合(一列目の「敵」のチェックで判別。T-0426)
import { describe, expect, it } from "vitest";
import { mergeMembers, splitMembers, validateMembers } from "../../src/core/team";
import { renderWizardStep } from "../../src/shell/dom";
import { buildMatchMarkdown, createInitialState, defaultTemplates, goNext } from "../../src/wizard/flow";
import { INPUT } from "../acceptance/helpers";
import type { WizardState } from "../../src/wizard/types";

describe("splitMembers / mergeMembers", () => {
  it("enemy が 1 の行を敵、それ以外を味方に分ける(順序は保つ。enemy のキーは外す)", () => {
    const rows = [{ ps: "80" }, { ps: "90", enemy: "1" }, { ps: "70", enemy: "" }, { ps: "100", enemy: "1", agent: "ジェット" }];
    expect(splitMembers(rows)).toEqual({ team: [{ ps: "80" }, { ps: "70" }], enemy: [{ ps: "90" }, { ps: "100", agent: "ジェット" }] });
  });
  it("味方・敵の一覧を1つにまとめる(敵の行に enemy: 1)。往復できる", () => {
    const merged = mergeMembers([{ ps: "80" }], [{ ps: "90" }, { ps: "100" }]);
    expect(merged).toEqual([{ ps: "80" }, { ps: "90", enemy: "1" }, { ps: "100", enemy: "1" }]);
    expect(splitMembers(merged)).toEqual({ team: [{ ps: "80" }], enemy: [{ ps: "90" }, { ps: "100" }] });
  });
});
describe("validateMembers", () => {
  it("味方は4人まで、敵は5人まで(空の行は数えない)", () => {
    const ally = (n: number) => Array.from({ length: n }, () => ({ ps: "1" }));
    const enemy = (n: number) => Array.from({ length: n }, () => ({ ps: "1", enemy: "1" }));
    expect(validateMembers([...ally(4), ...enemy(5)])).toEqual([]);
    expect(validateMembers([...ally(5)]).map((e) => e.field)).toEqual(["member"]);
    expect(validateMembers([...enemy(6)]).map((e) => e.field)).toEqual(["member"]);
    expect(validateMembers([{ enemy: "1" }, { enemy: "1" }, ...enemy(5)])).toEqual([]); // 敵のチェックだけで空の行は数えない
  });
  it("誤りの欄は、表全体の行番号の member.<行>.<キー>(敵の行も同じ項目を検査する)", () => {
    const errs = validateMembers([{ ps: "80" }, { ps: "abc", enemy: "1" }, { trade: "x" }, { agent: "あ".repeat(31), enemy: "1" }]);
    expect(errs.map((e) => e.field)).toEqual(expect.arrayContaining(["member.1.ps", "member.2.trade", "member.3.agent"]));
    expect(errs.find((e) => e.field === "member.1.ps")?.message).toContain("敵");
  });
});
describe("保存", () => {
  const st = (members: Record<string, string>[]): WizardState => ({ ...createInitialState([], 1), step: "confirm", scoreboard: INPUT, members });
  it("味方の行は team ブロック、敵の行は enemy ブロックに、すべての項目(エージェント・PS・K/D/A・トレード・FK・設置・解除)を書く", () => {
    const md = buildMatchMarkdown(st([
      { agent: "ジェット", ps: "80", k: "20", d: "10", a: "5", trade: "2", fb: "1", plants: "0", defuses: "0" },
      { agent: "ソーヴァ", ps: "90", k: "15", d: "12", a: "3", trade: "1", fb: "2", plants: "1", defuses: "0", enemy: "1" },
    ]), defaultTemplates());
    expect(md).toContain("```team\n- agent: ジェット | ps: 80 | kda: 20/10/5 | trade: 2 | fb: 1 | plants: 0 | defuses: 0\n```");
    expect(md).toContain("```enemy\n- agent: ソーヴァ | ps: 90 | kda: 15/12/3 | trade: 1 | fb: 2 | plants: 1 | defuses: 0\n```");
  });
  it("昔の下書き(team・enemy のまま)も同じように保存できる", () => {
    const md = buildMatchMarkdown({ ...createInitialState([], 1), step: "confirm", scoreboard: INPUT, team: [{ ps: "80" }], enemy: [{ ps: "90" }] }, defaultTemplates());
    expect(md).toContain("```team\n- ps: 80\n```");
    expect(md).toContain("```enemy\n- ps: 90\n```");
  });
  it("対戦結果で誤りを止める。エラーの欄は member.<行>.<キー>", () => {
    const r = goNext({ ...st([{ ps: "abc" }]), step: "result" });
    expect(r.errors.map((e) => e.field)).toEqual(["member.0.ps"]);
  });
});

describe("入力画面: 1つの表", () => {
  const mount = (members?: Record<string, string>[]) => {
    const changes: WizardState[] = [];
    const el = document.createElement("div");
    renderWizardStep(el, { step: "result", matchNumber: 1, fields: {}, scoreboard: {}, ...(members ? { members } : {}) }, defaultTemplates(), [], { onChange: (s) => changes.push(s), onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: ["セージ", "ジェット"], maps: [] });
    return { el, changes, last: () => changes.at(-1)?.members };
  };
  const q = <E extends Element>(el: Element, sel: string) => el.querySelector(sel) as E;
  it("表は1つだけ。一列目が「敵」のチェックボックスで、そのあとにエージェント・PS・K・D・A・トレード・FK・設置・解除", () => {
    const { el } = mount([{}]);
    expect(el.querySelectorAll(".mm-team-editor")).toHaveLength(1);
    expect(Array.from(el.querySelectorAll(".mm-team-table tr:first-child th")).map((t) => t.textContent)).toEqual(["敵", "エージェント", "PS", "K", "D", "A", "トレード", "FK", "設置", "解除", ""]);
    const row = q(el, "tr.mm-team-row");
    expect(row.querySelector("td:first-child input[type=checkbox].mm-member-enemy")).not.toBeNull();
    for (const k of ["ps", "k", "d", "a", "trade", "fb", "plants", "defuses"]) expect(row.querySelector(`[data-field="member.0.${k}"]`)).not.toBeNull();
    expect(row.querySelector('select[data-field="member.0.agent"]')).not.toBeNull();
    expect(row.querySelector('[data-field="member.0.name"]')).toBeNull(); // 名前は入力しない
  });
  it("チェックを入れた行が敵になる(行に mm-enemy-row)。外すと味方に戻る", () => {
    const m = mount([{ ps: "80" }]);
    const box = q<HTMLInputElement>(m.el, "input.mm-member-enemy");
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    expect(m.last()).toEqual([{ ps: "80", enemy: "1" }]);
    expect(q(m.el, "tr.mm-team-row").classList.contains("mm-enemy-row")).toBe(true);
    const box2 = q<HTMLInputElement>(m.el, "input.mm-member-enemy");
    expect(box2.checked).toBe(true);
    box2.checked = false;
    box2.dispatchEvent(new Event("change"));
    expect(m.last()).toEqual([{ ps: "80" }]);
  });
  it("「メンバーを追加」で行が増え、味方が4人になったあとの行は最初から敵にする。9人で追加できなくなる", () => {
    const m = mount([]);
    q<HTMLButtonElement>(m.el, "button.mm-team-add").click();
    expect(m.last()).toEqual([{}]);
    const four = mount([{}, {}, {}, {}]);
    q<HTMLButtonElement>(four.el, "button.mm-team-add").click();
    expect(four.last()).toEqual([{}, {}, {}, {}, { enemy: "1" }]);
    expect(q<HTMLButtonElement>(mount(Array.from({ length: 9 }, (_, i): Record<string, string> => (i < 4 ? {} : { enemy: "1" }))).el, "button.mm-team-add").disabled).toBe(true);
  });
  it("入力は members に入り、削除ボタンで行が消える。敵の行も同じ項目を入力できる", () => {
    const m = mount([{ ps: "80" }, { enemy: "1" }]);
    const f = q<HTMLInputElement>(m.el, '[data-field="member.1.trade"]');
    f.value = "3";
    f.dispatchEvent(new Event("input"));
    expect(m.last()).toEqual([{ ps: "80" }, { enemy: "1", trade: "3" }]);
    (m.el.querySelectorAll("button.mm-team-remove")[0] as HTMLButtonElement).click();
    expect(m.last()).toEqual([{ enemy: "1", trade: "3" }]);
  });
  it("昔の下書き(team・enemy)を表に読み込む(味方の行のあとに敵の行)", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { step: "result", matchNumber: 1, fields: {}, scoreboard: {}, team: [{ ps: "80" }], enemy: [{ ps: "90" }] }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: [], maps: [] });
    const rows = Array.from(el.querySelectorAll("tr.mm-team-row"));
    expect(rows.map((r) => r.classList.contains("mm-enemy-row"))).toEqual([false, true]);
    expect((rows[1].querySelector('[data-field="member.1.ps"]') as HTMLInputElement).value).toBe("90");
  });
});
