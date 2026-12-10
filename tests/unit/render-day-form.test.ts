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
  it("参考の欄に references の見出しと本文を出し、本文の改行を保つ", () => {
    const { el } = mount("briefing");
    const items = el.querySelectorAll(".mm-day-reference .mm-day-ref-item");
    expect(items).toHaveLength(2);
    expect(items[0].querySelector(".mm-label")?.textContent).toBe("前のDayの分析");
    expect(items[0].querySelector(".mm-day-ref-text")?.textContent).toBe("1行目\n2行目");
  });
  it("参考が1件もなければ「参考にできる記録はまだありません」を出す", () => {
    const { el } = mount("briefing", {}, []);
    expect(q(el, ".mm-day-reference .mm-day-ref-empty").textContent).toBe("参考にできる記録はまだありません");
    expect(el.querySelectorAll(".mm-day-ref-item")).toHaveLength(0);
  });
  it("kind のステップの欄を複数行のテキスト欄で出し、初期値を表示する", () => {
    const b = mount("briefing", { focus: "詰める\n引く" }).el;
    expect(Array.from(b.querySelectorAll(".mm-day-fields .mm-label")).map((e) => e.textContent)).toEqual(["前回までの反省", "このDayで意識すること"]);
    expect(q<HTMLTextAreaElement>(b, 'textarea[data-field="focus"]').value).toBe("詰める\n引く");
    expect(Number(q<HTMLTextAreaElement>(b, 'textarea[data-field="focus"]').rows)).toBeGreaterThanOrEqual(5);
    const a = mount("analysis").el;
    expect(Array.from(a.querySelectorAll(".mm-day-fields .mm-label")).map((e) => e.textContent)).toEqual(["良かった点", "課題", "次のDayで試すこと"]);
  });
  it("入力で onChange が新しい fields で呼ばれる(入力した文章をそのまま渡す。箇条書きに変換しない)", () => {
    const m = mount("briefing", { reflection: "既存" });
    const ta = q<HTMLTextAreaElement>(m.el, 'textarea[data-field="focus"]');
    ta.value = "- 詰める\n\n引く\n## 見出し";
    ta.dispatchEvent(new Event("input"));
    expect(m.changes.at(-1)).toEqual({ reflection: "既存", focus: "- 詰める\n\n引く\n## 見出し" });
  });
  it("「保存」ボタンで onSave が呼ばれる", () => {
    const m = mount("analysis");
    q<HTMLButtonElement>(m.el, "button.mm-save").click();
    expect(m.saved()).toBe(1);
  });
  it("テンプレートに欄を足す・減らすと、画面の欄もそれに従う", () => {
    const custom = T.map((t) => (t.step === "analysis" ? { ...t, fields: [...t.fields.slice(0, 1), { id: "mine", label: "自分の欄", kind: "text" as const }] } : t));
    const labels = Array.from(mount("analysis", {}, REFS, custom).el.querySelectorAll(".mm-day-fields .mm-label")).map((e) => e.textContent);
    expect(labels).toEqual(["良かった点", "自分の欄"]);
  });
});

describe("前回の分析などをレンダリングしたマークダウンで見る(T-0305)", () => {
  it("renderMarkdown があれば、参考の本文をそれで描く(本文は渡した文章そのまま)", () => {
    const calls: string[] = [];
    const el = document.createElement("div");
    renderDayForm(el, "briefing", T, {}, REFS, {
      onChange() {}, onSave() {},
      renderMarkdown: (target, text) => { calls.push(text); target.innerHTML = "<h2>見出し</h2>"; },
    });
    expect(calls).toEqual(["1行目\n2行目", "1戦目\nx"]);
    const body = el.querySelector(".mm-day-ref-text") as HTMLElement;
    expect(body.querySelector("h2")?.textContent).toBe("見出し");
    expect(body.classList.contains("mm-day-ref-rendered")).toBe(true);
  });
  it("renderMarkdown がなければ今までどおり本文のテキストで出す", () => {
    const { el } = mount("briefing");
    expect(el.querySelector(".mm-day-ref-text")?.classList.contains("mm-day-ref-rendered")).toBe(false);
  });
});
