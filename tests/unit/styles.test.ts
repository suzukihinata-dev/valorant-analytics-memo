import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(__dirname, "..", "..", "styles.css"), "utf-8");

describe("styles.css", () => {
  it("mm-result-win・loss・draw・none のクラスを定義する", () => {
    for (const c of ["mm-result-win", "mm-result-loss", "mm-result-draw", "mm-result-none", "mm-invalid", "mm-cols-2"]) expect(css).toContain(`.${c}`);
  });
  it(".mm-num-table を定義し、数値欄の .mm-grid を使わず、横スクロールを付けない", () => {
    expect(css).toMatch(/\.mm-num-table\s*\{/);
    expect(css).not.toMatch(/\.mm-grid\s*\{/);
    expect(css).not.toMatch(/\.mm-num-table[^}]*overflow-x/);
  });
  it(".mm-wizard の入力欄は枠線なしで、focus の表示と .mm-invalid の指定がある", () => {
    expect(css).toMatch(/\.mm-wizard textarea[^}]*border:\s*none/);
    expect(css).toMatch(/\.mm-wizard textarea:focus/);
    expect(css).toMatch(/\.mm-wizard \.mm-invalid/);
  });
  it("選択中の結果ボタンの色は、Obsidian 標準のボタンのスタイル(button:not(.clickable-icon)、:hover)に負けない詳細度で指定する", () => {
    // 詳細度: .mm-selected 単体(0,1,0)では標準の button スタイル(0,1,1 以上)に負けて効かない
    expect(css).toMatch(/\.mm-result-buttons button\.mm-result-btn\.mm-selected[^{]*\{[^}]*background-color:\s*var\(--interactive-accent\)/);
    expect(css).toMatch(/\.mm-result-buttons button\.mm-result-btn\.mm-selected:hover/);
    expect(css).toMatch(/\.mm-result-buttons button\.mm-result-btn\.mm-selected[^{]*\{[^}]*font-weight:\s*(?:600|bold)/);
  });
  it("入力欄用のスタイルはチェックボックスに当てない(input:not([type=checkbox])に限定する)", () => {
    // `.mm-wizard input` のような素の input 指定は、「不明」のチェックボックスにも当たって崩れる
    expect(css).not.toMatch(/\.mm-wizard input(?!:not)/);
    expect(css).toMatch(/\.mm-wizard input:not\(\[type="checkbox"\]\)/);
    expect(css).toMatch(/\.mm-wizard input:not\(\[type="checkbox"\]\):focus/);
  });
  it("指標リスト: hidden の候補とメニューは表示の指定に負けず隠れ、リストは高さを抑えてスクロールし、入力エラーは CSS 変数の色(T-0467)", () => {
    expect(css).toMatch(/\.mm-trend-metric-menu\[hidden\][^{]*\{[^}]*display:\s*none\s*!important/);
    expect(css).toMatch(/\.mm-trend-metric-list button\[hidden\][^{]*\{[^}]*display:\s*none\s*!important/);
    expect(css).toMatch(/\.mm-trend-metric-list\s*\{[^}]*max-height:[^}]*overflow-y:\s*auto/);
    expect(css).toMatch(/\.mm-trend-metric-search\s*\{[^}]*width:\s*100%/);
    expect(css).toMatch(/\.mm-trend-window-error\s*\{[^}]*color:\s*var\(--text-error\)/);
    expect(css).toMatch(/\.mm-trend-controls\s*\{[^}]*display:\s*flex[^}]*flex-wrap:\s*wrap/);
  });
  it("均すボタンの押下状態は、標準のボタンのスタイルに負けない詳細度でアクセントの色にする(T-0480)", () => {
    expect(css).toMatch(/\.mm-trend-tools button\.mm-smooth-toggle\.mm-on[^{]*\{[^}]*background(?:-color)?:\s*var\(--interactive-accent\)/);
  });
  it("styles.css に .mm-radar・.mm-kind があり、棒グラフ用の指定で固定の色を書かない", () => {
    expect(css).toMatch(/\.mm-radar\s*\{/);
    expect(css).toMatch(/\.mm-kind\s*\{/);
  });
  it(".mm-day-form・.mm-day-reference・.mm-compare があり、狭い画面では1列になる", () => {
    for (const c of ["mm-day-form", "mm-day-reference", "mm-compare"]) expect(css).toContain(`.${c}`);
    expect(css).toMatch(/@media \(max-width: 600px\)[^@]*\.mm-day-form[^}]*grid-template-columns:\s*1fr\s*;/);
  });
  it("ダッシュボードのクラスがあり、色分けとヒートマップは CSS 変数だけで書く", () => {
    for (const c of ["mm-dashboard", "mm-dash-trend", "mm-heatmap", "mm-heat-pos", "mm-heat-neg", "mm-good", "mm-bad", "mm-strong", "mm-diff-pos", "mm-diff-neg", "mm-overlay"]) expect(css).toContain(`.${c}`);
    expect(css).toMatch(/\.mm-strong\s*\{[^}]*font-weight:\s*(?:700|bold)/);
    expect(css).toMatch(/\.mm-good\s*\{[^}]*var\(--color-green\)/);
    expect(css).toMatch(/\.mm-bad\s*\{[^}]*var\(--color-red\)/);
    expect(css).toMatch(/\.mm-heat-pos[^{]*\{[^}]*--mm-heat/);
  });
  it("色は Obsidian の CSS 変数(var(--...))だけで、固定の色を書かない", () => {
    expect(css).toContain("var(--");
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(?:rgb|rgba|hsl|hsla)\(/);
    expect(css).not.toMatch(/:\s*(?:red|green|blue|gray|grey|black|white|orange|yellow)\b/);
  });
  it("記入ウィンドウ(mm-modal-wide)と試合ウィンドウ(mm-modal-wizard)を広げる", () => {
    expect(css).toMatch(/\.modal\.mm-modal-wide\s*\{[^}]*width:\s*min\(1[0-9]{3}px,\s*9\dvw\)/);
    expect(css).toMatch(/\.modal\.mm-modal-wide\s*\{[^}]*height:\s*\d+vh/);
    expect(css).toMatch(/\.modal\.mm-modal-wizard\s*\{[^}]*width:\s*min\(\d+px,\s*9\dvw\)/);
    expect(css).toMatch(/\.mm-day-ref-rendered/);
  });
  it("試合ウィンドウは Obsidian 標準の幅指定に負けず、内容が見切れないようスクロールできる", () => {
    expect(css).toMatch(/\.modal-container \.modal\.mm-modal-wizard\s*\{[^}]*width:\s*min\(1100px,\s*96vw\)[^}]*max-width:\s*96vw/);
    expect(css).toMatch(/\.modal-container \.modal\.mm-modal-wizard \.modal-content\s*\{[^}]*overflow:\s*auto/);
    expect(css).toMatch(/\.mm-modal-wizard \.mm-wizard\s*\{[^}]*min-width:\s*0/);
    expect(css).toMatch(/\.mm-modal-wizard \.mm-team-table select\s*\{[^}]*width:\s*auto/); // メンバーの表のエージェント欄が幅いっぱいに広がらない
  });
  it("ベストプラクティスの表示は、項目をカードにし、専用ウィンドウでは残りの高さいっぱいにスクロールさせる", () => {
    expect(css).toMatch(/\.mm-bp-item\s*\{[^}]*border-left:\s*4px solid/);
    expect(css).toMatch(/\.mm-bp-body\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(css).toMatch(/\.mm-bp-bar\s*\{[^}]*flex-wrap:\s*wrap/);
    expect(css).toMatch(/\.mm-bp-modal\s*\{[^}]*flex-direction:\s*column[^}]*height:\s*100%/);
    expect(css).toMatch(/\.mm-bp-modal \.mm-best-practice\s*\{[^}]*max-height:\s*none/);
    expect(css).toMatch(/\.mm-best-practice\s*\{[^}]*overflow-y:\s*auto/);
  });
  it("ランクと RR の入力(.mm-rank-table)も、AFK の表と同じ並び(ラベル・入力欄・「不明」)にする", () => {
    expect(css).toMatch(/\.mm-afk-table, \.mm-rank-table\s*\{[^}]*width:\s*100%/);
    expect(css).toMatch(/\.mm-rank-table td\s*\{[^}]*display:\s*flex/);
    expect(css).toMatch(/\.mm-rank-table td input\[data-field\]\s*\{[^}]*flex:\s*1 1 6em/);
    expect(css).toMatch(/\.mm-rank-table td \.mm-unknown\s*\{[^}]*order:\s*2/);
  });
});
