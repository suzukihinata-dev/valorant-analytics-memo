// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { renderDayForm } from "../../src/shell/dom";
import { defaultTemplates } from "../../src/wizard/flow";
import type { DayReference } from "../../src/wizard/flow";
import type { WizardState } from "../../src/wizard/types";

const T = defaultTemplates();
const REFS: DayReference[] = [{ title: "前のDayの分析", text: "1行目\n2行目" }, { title: "前のDayの各試合の振り返り", text: "1戦目\nx" }];
function mount(kind: "briefing" | "analysis", fields: WizardState["fields"] = {}, refs: DayReference[] = REFS, templates = T) {
  const changes: WizardState["fields"][] = [];
  let saved = 0;
  const el = document.createElement("div");
  renderDayForm(el, kind, templates, fields, refs, { onChange: (f) => changes.push(f), onSave: () => saved++ });
  return { el, changes, saved: () => saved };
}
const q = <E extends Element>(el: Element, sel: string) => el.querySelector(sel) as E;

describe("renderDayForm(T-0228)", () => {
  it.fails("参考の欄に references の見出しと本文を出し、本文の改行を保つ [T-0228]", () => {
    const { el } = mount("briefing");
    const items = el.querySelectorAll(".mm-day-reference .mm-day-ref-item");
    expect(items).toHaveLength(2);
    expect(items[0].querySelector(".mm-label")?.textContent).toBe("前のDayの分析");
    expect(items[0].querySelector(".mm-day-ref-text")?.textContent).toBe("1行目\n2行目");
  });
  it.fails("参考が1件もなければ「参考にできる記録はまだありません」を出す [T-0228]", () => {
    const { el } = mount("briefing", {}, []);
    expect(q(el, ".mm-day-reference .mm-day-ref-empty").textContent).toBe("参考にできる記録はまだありません");
    expect(el.querySelectorAll(".mm-day-ref-item")).toHaveLength(0);
  });
  it.fails("kind のステップの欄を複数行のテキスト欄で出し、初期値を表示する [T-0228]", () => {
    const b = mount("briefing", { focus: ["詰める", "引く"] }).el;
    expect(Array.from(b.querySelectorAll(".mm-day-fields .mm-label")).map((e) => e.textContent)).toEqual(["前回までの反省", "このDayで意識すること"]);
    expect(q<HTMLTextAreaElement>(b, '[data-field="focus"] textarea').value).toBe("詰める\n引く");
    expect(Number(q<HTMLTextAreaElement>(b, '[data-field="focus"] textarea').rows)).toBeGreaterThanOrEqual(5);
    const a = mount("analysis").el;
    expect(Array.from(a.querySelectorAll(".mm-day-fields .mm-label")).map((e) => e.textContent)).toEqual(["良かった点", "課題", "次のDayで試すこと"]);
  });
  it.fails("入力で onChange が新しい fields で呼ばれる(list は空行を捨て、行頭の「- 」を取る) [T-0228]", () => {
    const m = mount("briefing", { reflection: ["既存"] });
    const ta = q<HTMLTextAreaElement>(m.el, '[data-field="focus"] textarea');
    ta.value = "- 詰める\n\n引く";
    ta.dispatchEvent(new Event("input"));
    expect(m.changes.at(-1)).toEqual({ reflection: ["既存"], focus: ["詰める", "引く"] });
  });
  it.fails("「保存」ボタンで onSave が呼ばれる [T-0228]", () => {
    const m = mount("analysis");
    q<HTMLButtonElement>(m.el, "button.mm-save").click();
    expect(m.saved()).toBe(1);
  });
  it.fails("テンプレートに欄を足す・減らすと、画面の欄もそれに従う [T-0228]", () => {
    const custom = T.map((t) => (t.step === "analysis" ? { ...t, fields: [...t.fields.slice(0, 1), { id: "mine", label: "自分の欄", kind: "text" as const }] } : t));
    const labels = Array.from(mount("analysis", {}, REFS, custom).el.querySelectorAll(".mm-day-fields .mm-label")).map((e) => e.textContent);
    expect(labels).toEqual(["良かった点", "自分の欄"]);
  });
});
