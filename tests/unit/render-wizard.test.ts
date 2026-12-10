// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { renderSettings, renderWizardStep } from "../../src/shell/dom";
import { defaultSettings } from "../../src/settings/settings";
import { defaultTemplates } from "../../src/wizard/flow";
import type { FieldError, StepId, WizardState } from "../../src/wizard/types";

const T = defaultTemplates();
const base = (step: StepId, over: Partial<WizardState> = {}): WizardState => ({ step, matchNumber: 3, fields: {}, scoreboard: {}, ...over });
function mount(state: WizardState, errors: FieldError[] = []) {
  const calls: string[] = [];
  const changes: WizardState[] = [];
  const pastes: string[] = [];
  const el = document.createElement("div");
  renderWizardStep(el, state, T, errors, {
    onChange: (s) => changes.push(s), onNext: () => calls.push("next"), onBack: () => calls.push("back"), onSave: () => calls.push("save"), onPaste: (t) => pastes.push(t),
  });
  return { el, calls, changes, pastes };
}
const noop = { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} };
const q = <E extends Element>(el: Element, sel: string) => el.querySelector(sel) as E;

describe("renderWizardStep", () => {
  it("info の画面は何戦目、エージェント、マップの欄を出す", () => {
    const { el } = mount(base("info", { scoreboard: { agent: "セージ" } }));
    expect(el.textContent).toContain("3戦目");
    expect(q<HTMLInputElement>(el, '[data-field="agent"]').value).toBe("セージ");
    expect(q(el, '[data-field="map"]')).not.toBeNull();
  });
  it("briefing・analysis・freeform はテンプレートの欄を出す(どれも複数行の textarea で、追加ボタンはない)", () => {
    const b = mount(base("briefing", { fields: { focus: "詰める" } })).el;
    expect(b.textContent).toContain("このDayで意識すること");
    expect(q<HTMLTextAreaElement>(b, 'textarea[data-field="focus"]').value).toBe("詰める");
    expect(b.querySelectorAll("textarea.mm-editor").length).toBe(2);
    expect(q(mount(base("reflection")).el, 'textarea[data-field="review"]')).not.toBeNull();
  });
  it("result の画面は数値欄を table.mm-num-table の行で出し、各入力欄に data-field を付ける", () => {
    const { el } = mount(base("result"));
    expect(q(el, "table.mm-num-table")).not.toBeNull();
    expect(q(el, ".mm-grid")).toBeNull();
    for (const k of ["score_ally", "score_enemy", "ps", "k", "d", "a", "dmg_r"]) {
      const row = q(el, `table.mm-num-table [data-field="${k}"]`)?.closest("tr");
      expect(row?.querySelectorAll("th")).toHaveLength(1);
      expect(row?.querySelectorAll("td input[data-field]")).toHaveLength(1);
    }
    expect(el.querySelectorAll("button.mm-result-btn")).toHaveLength(4); // VICTORY・DEFEAT・DRAW・不明
  });
  it("必須の数値欄の項目名に「*」を付け、任意の項目には付けない", () => {
    const { el } = mount(base("result"));
    const th = (k: string) => q(el, `table.mm-num-table [data-field="${k}"]`).closest("tr")!.querySelector("th")!.textContent;
    for (const k of ["score_ally", "score_enemy", "ps", "k", "d", "a"]) expect(th(k)).toContain("*");
    for (const k of ["trade", "dmg_r", "defuse_r"]) expect(th(k)).not.toContain("*");
  });
  it("エラーの欄に mm-invalid を付け、理由を同じ行の入力欄の下に出す", () => {
    const { el } = mount(base("result"), [{ field: "dmg_r", message: "ダメージ/Rを入力してください" }]);
    expect(q(el, '[data-field="dmg_r"].mm-invalid')).not.toBeNull();
    expect(q(el, '[data-field="dmg_r"]').closest("tr")!.querySelector("td .mm-error")?.textContent).toBe("ダメージ/Rを入力してください");
    expect(el.querySelectorAll(".mm-invalid")).toHaveLength(1);
  });
  it("結果ボタンを押すと、押したボタンだけに mm-selected と aria-pressed が付き、onChange に result が渡る", () => {
    const m = mount(base("result"));
    const btn = (v: string) => q<HTMLButtonElement>(m.el, `button.mm-result-btn[data-value="${v}"]`);
    btn("DEFEAT").click();
    expect(btn("DEFEAT").classList.contains("mm-selected")).toBe(true);
    expect(btn("DEFEAT").getAttribute("aria-pressed")).toBe("true");
    expect(btn("VICTORY").classList.contains("mm-selected")).toBe(false);
    expect(m.changes.at(-1)?.scoreboard.result).toBe("DEFEAT");
    btn("DRAW").click();
    expect(m.el.querySelectorAll("button.mm-selected")).toHaveLength(1);
    expect(btn("DRAW").classList.contains("mm-selected")).toBe(true);
    expect(btn("DEFEAT").getAttribute("aria-pressed")).toBe("false");
  });
  it("箇条書き(list)・テキスト(text)の欄は rows が 5 以上の textarea で、button.mm-add と .mm-list がない", () => {
    const b = mount(base("briefing", { fields: { focus: "詰める" } })).el;
    expect(b.querySelector("button.mm-add")).toBeNull();
    expect(b.querySelector(".mm-list")).toBeNull();
    expect(Number(q<HTMLTextAreaElement>(b, 'textarea[data-field="focus"]').rows)).toBeGreaterThanOrEqual(5);
    expect(Number(q<HTMLTextAreaElement>(mount(base("reflection")).el, '[data-field="review"] textarea, textarea[data-field="review"]').rows)).toBeGreaterThanOrEqual(5);
  });
  it("入力は自由なマークダウンで、箇条書きに変換せず文字列のまま onChange に渡る。昔の下書き(配列)は改行でつないで表示する", () => {
    const m = mount(base("briefing", { fields: { focus: ["詰める", "引く"] } }));
    const ta = q<HTMLTextAreaElement>(m.el, 'textarea[data-field="focus"]');
    expect(ta.value).toBe("詰める\n引く");
    ta.value = "  - 詰める  \n\n* 引く\n";
    ta.dispatchEvent(new Event("input"));
    expect(m.changes.at(-1)?.fields.focus).toBe("  - 詰める  \n\n* 引く\n");
  });
  it("text の textarea の入力は文字列のまま onChange に渡る", () => {
    const m = mount(base("reflection"));
    const ta = q<HTMLTextAreaElement>(m.el, '[data-field="review"] textarea, textarea[data-field="review"]');
    ta.value = "振り返り\n本文";
    ta.dispatchEvent(new Event("input"));
    expect(m.changes.at(-1)?.fields.review).toBe("振り返り\n本文");
  });
  it("エージェントの select は先頭が空の選択肢で、一覧と一覧にない保存済みの値が選択肢になり、保存済みの値が選ばれる", () => {
    const el = document.createElement("div");
    renderWizardStep(el, base("info", { scoreboard: { agent: "旧" } }), T, [], noop, { agents: ["ジェット", "セージ"], maps: [] });
    const sel = q<HTMLSelectElement>(el, 'select[data-field="agent"]');
    expect(Array.from(sel.options).map((o) => o.value)).toEqual(["", "?", "ジェット", "セージ", "旧"]);
    expect(sel.value).toBe("旧");
  });
  it("マップの select の先頭は「未選択」の空の選択肢で、change で scoreboard.map が更新される", () => {
    const el = document.createElement("div");
    const changes: WizardState[] = [];
    renderWizardStep(el, base("info"), T, [], { ...noop, onChange: (s) => changes.push(s) }, { agents: [], maps: ["アセント", "バインド"] });
    const sel = q<HTMLSelectElement>(el, 'select[data-field="map"]');
    expect(sel.options[0].value).toBe("");
    expect(sel.options[0].textContent).toBe("未選択");
    sel.value = "バインド";
    sel.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.scoreboard.map).toBe("バインド");
  });
  it("options を省略しても select は描かれる(選択肢は空の選択肢と現在の値だけ)", () => {
    const { el } = mount(base("info", { scoreboard: { agent: "セージ" } }));
    expect(Array.from(q<HTMLSelectElement>(el, 'select[data-field="agent"]').options).map((o) => o.value)).toEqual(["", "?", "セージ"]);
    expect(Array.from(q<HTMLSelectElement>(el, 'select[data-field="map"]').options).map((o) => o.value)).toEqual(["", "?"]);
  });
  it("select のエラー欄に mm-invalid が付き、理由が select の次の要素に出る", () => {
    const { el } = mount(base("info"), [{ field: "agent", message: "エージェントを選んでください" }]);
    const sel = q<HTMLSelectElement>(el, 'select[data-field="agent"]');
    expect(sel.classList.contains("mm-invalid")).toBe(true);
    expect(sel.nextElementSibling?.textContent).toBe("エージェントを選んでください");
  });
  it("result の画面の数値欄の順が PS、キル、…、トレード、ファースト・キル、設置、解除の順で、ACS と econ の欄がない(今の Valorant は試合後に ACS を表示しない)", () => {
    const { el } = mount(base("result"));
    const keys = Array.from(el.querySelectorAll("table.mm-num-table input[data-field]")).map((i) => (i as HTMLElement).dataset.field);
    expect(keys.slice(0, 10)).toEqual(["score_ally", "score_enemy", "ps", "k", "d", "a", "trade", "fb", "plants", "defuses"]);
    expect(keys).not.toContain("acs");
    expect(keys).not.toContain("econ");
  });
  it("必須の印(「*」)は PS にあり、トレードにはない", () => {
    const { el } = mount(base("result"));
    const th = (k: string) => q(el, `table.mm-num-table [data-field="${k}"]`).closest("tr")!.querySelector("th")!.textContent;
    expect(th("ps")).toContain("*");
    expect(th("trade")).not.toContain("*");
  });
  it("欄の入力で onChange を新しい state で呼ぶ", () => {
    const m = mount(base("result"));
    const input = q<HTMLInputElement>(m.el, '[data-field="dmg_r"]');
    input.value = "57";
    input.dispatchEvent(new Event("input"));
    expect(m.changes.at(-1)?.scoreboard.dmg_r).toBe("57");
    q<HTMLButtonElement>(m.el, "button.mm-result-btn[data-value=DEFEAT]").click();
    expect(m.changes.at(-1)?.scoreboard.result).toBe("DEFEAT");
  });
  it("「次へ」「戻る」ボタンで onNext・onBack を呼ぶ(info では「戻る」を出さない)", () => {
    const m = mount(base("analysis"));
    q<HTMLButtonElement>(m.el, "button.mm-next").click();
    q<HTMLButtonElement>(m.el, "button.mm-back").click();
    expect(m.calls).toEqual(["next", "back"]);
    expect(mount(base("info")).el.querySelector("button.mm-back")).toBeNull();
  });
  it("confirm の画面はプレビューと「保存」ボタンを出す", () => {
    const m = mount(base("confirm", { scoreboard: { dmg_r: "57" } }));
    expect(q(m.el, ".mm-preview").textContent).toContain("## 3戦目");
    expect(q(m.el, ".mm-preview").textContent).toContain("dmg_r: 57");
    q<HTMLButtonElement>(m.el, "button.mm-save").click();
    expect(m.calls).toEqual(["save"]);
  });
  it("貼り付け欄の入力で onPaste を呼ぶ", () => {
    const m = mount(base("result"));
    const ta = q<HTMLTextAreaElement>(m.el, "textarea.mm-paste");
    ta.value = "VICTORY 13 : 2";
    ta.dispatchEvent(new Event("input"));
    expect(m.pastes).toEqual(["VICTORY 13 : 2"]);
  });

});

describe("renderWizardStep の不明(T-0202)", () => {
  const sc = (over: Record<string, string>) => base("result", { scoreboard: over });
  it("結果に4つ目のボタン「不明」があり、押すと scoreboard.result が \"?\" で、選択表示になる", () => {
    const m = mount(sc({}));
    const b = q<HTMLButtonElement>(m.el, 'button.mm-result-btn[data-value="?"]');
    expect(b.textContent).toBe("不明");
    b.click();
    expect(m.changes.at(-1)?.scoreboard.result).toBe("?");
    expect(b.classList.contains("mm-selected")).toBe(true);
    expect(m.el.querySelectorAll("button.mm-result-btn")).toHaveLength(4);
  });
  it("数値欄の「不明」のチェックを入れると入力欄が無効になり値が \"?\" に、外すと有効になり \"\" に戻る", () => {
    const m = mount(sc({ ps: "57" }));
    const box = q<HTMLInputElement>(m.el, 'input[type="checkbox"][data-unknown="ps"]');
    const input = q<HTMLInputElement>(m.el, 'input[data-field="ps"]');
    box.checked = true;
    box.dispatchEvent(new Event("change"));
    expect(m.changes.at(-1)?.scoreboard.ps).toBe("?");
    expect(input.disabled).toBe(true);
    box.checked = false;
    box.dispatchEvent(new Event("change"));
    expect(m.changes.at(-1)?.scoreboard.ps).toBe("");
    expect(input.disabled).toBe(false);
  });
  it("値が \"?\" の欄は、チェック済み・無効で描かれる", () => {
    const m = mount(sc({ ps: "?", k: "3" }));
    expect(q<HTMLInputElement>(m.el, 'input[data-unknown="ps"]').checked).toBe(true);
    expect(q<HTMLInputElement>(m.el, 'input[data-field="ps"]').disabled).toBe(true);
    expect(q<HTMLInputElement>(m.el, 'input[data-unknown="k"]').checked).toBe(false);
  });

  it("エージェントの select に「不明」(value=\"?\")があり、選ぶと scoreboard.agent が \"?\" で、一覧にない値として足されない", () => {
    const el = document.createElement("div");
    const changes: WizardState[] = [];
    renderWizardStep(el, base("info", { scoreboard: { agent: "?" } }), T, [], { ...noop, onChange: (s) => changes.push(s) }, { agents: ["セージ"], maps: [] });
    const sel = q<HTMLSelectElement>(el, 'select[data-field="agent"]');
    expect(Array.from(sel.options).map((o) => o.value)).toEqual(["", "?", "セージ"]);
    expect(sel.value).toBe("?");
    sel.value = "セージ";
    sel.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.scoreboard.agent).toBe("セージ");
  });
});

describe("renderWizardStep の手入力の特徴量(T-0247)", () => {
  const OPTS = { agents: [], maps: [], customMetrics: ["ヘッドショット", "HS2"] };
  const render = (scoreboard: WizardState["scoreboard"], errors: FieldError[] = []) => {
    const changes: WizardState[] = [];
    const el = document.createElement("div");
    renderWizardStep(el, base("result", { scoreboard }), T, errors, { ...noop, onChange: (s) => changes.push(s) }, OPTS);
    return { el, changes };
  };
  it("options.customMetrics の名前ごとに、「追加の指標」の表に行を足す(必須の印なし、「不明」のチェックなし)", () => {
    const { el } = render({});
    const rows = Array.from(el.querySelectorAll("table.mm-custom-table tbody tr"));
    const keys = rows.map((r) => r.querySelector("input[data-field]")?.getAttribute("data-field"));
    expect(keys).toEqual(["custom.ヘッドショット", "custom.HS2"]);
    const row = rows[0];
    expect(row.querySelector("th")?.textContent).toBe("ヘッドショット");
    expect(row.querySelector('input[type="checkbox"]')).toBeNull();
  });
  it("値の表示・入力で scoreboard.custom を更新する", () => {
    const { el, changes } = render({ custom: { ヘッドショット: "2" } });
    const input = q<HTMLInputElement>(el, 'input[data-field="custom.ヘッドショット"]');
    expect(input.value).toBe("2");
    input.value = "5";
    input.dispatchEvent(new Event("input"));
    expect(changes.at(-1)?.scoreboard.custom).toEqual({ ヘッドショット: "5" });
    const other = q<HTMLInputElement>(el, 'input[data-field="custom.HS2"]');
    other.value = "1";
    other.dispatchEvent(new Event("input"));
    expect(changes.at(-1)?.scoreboard.custom).toEqual({ ヘッドショット: "5", HS2: "1" });
  });
  it("エラー(custom.<名前>)を行内に出す", () => {
    const { el } = render({ custom: { ヘッドショット: "x" } }, [{ field: "custom.ヘッドショット", message: "ヘッドショットは数字で入力してください" }]);
    const input = q<HTMLInputElement>(el, 'input[data-field="custom.ヘッドショット"]');
    expect(input.classList.contains("mm-invalid")).toBe(true);
    expect(input.closest("tr")?.querySelector(".mm-error")?.textContent).toBe("ヘッドショットは数字で入力してください");
  });
  it("customMetrics がなければ今までどおり(特徴量の行なし)", () => {
    expect(mount(base("result")).el.querySelectorAll('input[data-field^="custom."]')).toHaveLength(0);
  });
});

describe("追加の指標の入力欄(T-0327)", () => {
  it("手入力の特徴量(AFK など)は「追加の指標」の見出しで、標準の数値表より上に出る", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { step: "result", matchNumber: 1, fields: {}, scoreboard: {} }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: [], maps: [], customMetrics: ["AFK"] });
    const section = el.querySelector(".mm-custom-section") as HTMLElement;
    expect(section.querySelector(".mm-custom-title")?.textContent).toBe("追加の指標");
    expect(section.querySelector('input[data-field="custom.AFK"]')).not.toBeNull();
    const main = el.querySelector("table.mm-num-table:not(.mm-custom-table)") as HTMLElement;
    expect(section.compareDocumentPosition(main) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it("追加の指標がなければ見出しも出さない", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { step: "result", matchNumber: 1, fields: {}, scoreboard: {} }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} });
    expect(el.querySelector(".mm-custom-section")).toBeNull();
  });
});

describe("試合の最初の画面のベストプラクティス(T-0345)", () => {
  const mountInfo = (scoreboard: Record<string, string>, calls: [string | undefined, string | undefined][]) => {
    const el = document.createElement("div");
    renderWizardStep(el, { step: "info", matchNumber: 1, fields: {}, scoreboard }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, {
      agents: ["セージ", "ジェット"], maps: ["アセント", "ヘイヴン"], bestPractice: (box, map, agent) => { box.textContent = `${map}/${agent}`; calls.push([map, agent]); },
    });
    return el;
  };
  it("選んだマップ・エージェントで、箱に描く(最初と、選び直すたび)。未選択・不明は渡さない", () => {
    const calls: [string | undefined, string | undefined][] = [];
    const el = mountInfo({ agent: "セージ", map: "アセント" }, calls);
    expect(el.querySelector(".mm-best-practice")?.textContent).toBe("アセント/セージ");
    const sel = el.querySelector('select[data-field="map"]') as HTMLSelectElement;
    sel.value = "ヘイヴン";
    sel.dispatchEvent(new Event("change"));
    expect(calls.at(-1)).toEqual(["ヘイヴン", "セージ"]);
    const agent = el.querySelector('select[data-field="agent"]') as HTMLSelectElement;
    agent.value = "?";
    agent.dispatchEvent(new Event("change"));
    expect(calls.at(-1)).toEqual(["ヘイヴン", undefined]);
    expect(mountInfo({}, []).querySelector(".mm-best-practice")?.textContent).toBe("undefined/undefined");
  });
  it("hook がなければ箱を出さない", () => {
    const el = document.createElement("div");
    renderWizardStep(el, { step: "info", matchNumber: 1, fields: {}, scoreboard: {} }, defaultTemplates(), [], { onChange() {}, onNext() {}, onBack() {}, onSave() {}, onPaste() {} }, { agents: [], maps: [] });
    expect(el.querySelector(".mm-best-practice")).toBeNull();
  });
});
describe("ステージ・ベストプラクティスの設定欄", () => {
  it("キャンバスのフォルダ・ベストプラクティスのフォルダ・AFK の特徴量の名前を変えられる。空にすると初期値に戻る", () => {
    const changes: { canvasFolder: string; bestPracticeFolder: string; afkMetric: string }[] = [];
    const el = document.createElement("div");
    renderSettings(el, defaultSettings(), (s) => changes.push(s));
    const set = (name: string, v: string) => { const i = el.querySelector(`input[name="${name}"]`) as HTMLInputElement; i.value = v; i.dispatchEvent(new Event("change")); };
    set("canvasFolder", "マップ/");
    expect(changes.at(-1)?.canvasFolder).toBe("マップ/");
    set("afkMetric", "放置");
    expect(changes.at(-1)?.afkMetric).toBe("放置");
    set("bestPracticeFolder", "  ");
    expect(changes.at(-1)?.bestPracticeFolder).toBe("ベストプラクティス/");
  });
});

describe("ステージのページの形式の設定(T-0365)", () => {
  it("Excalidraw / Canvas を選べる。既定は Excalidraw", () => {
    const changes: { stageFormat: string }[] = [];
    const el = document.createElement("div");
    renderSettings(el, defaultSettings(), (s) => changes.push(s));
    const sel = el.querySelector('select[name="stageFormat"]') as HTMLSelectElement;
    expect(sel.value).toBe("excalidraw");
    sel.value = "canvas";
    sel.dispatchEvent(new Event("change"));
    expect(changes.at(-1)?.stageFormat).toBe("canvas");
  });
});
