/** DOM の描画(REQ-010, 031, 034, 044, 045, 053〜058, 080)。純粋な層のモデルを HTMLElement に描く。 */
import { resultClass, type CardModel, type MatchCompare } from "../view/card";
import type { FieldError, StepTemplate, WizardState } from "../wizard/types";
import { buildMatchMarkdown, membersOf, type DayReference } from "../wizard/flow";
import { isRequiredNumField } from "../wizard/validation";
import { attachFastTooltip, hideTooltip } from "./tooltip";
import { HOW_FULL, HOW_LABEL, allowedHows, defaultSides, howBreakdown, parseRounds, serializeRounds, summarizeRounds, type How, type HowCounts, type RoundRecord } from "../core/rounds";
import { ENEMY_MAX, TEAM_MAX, type TeamMember, type TeamMemberInput } from "../core/team";
import { UNKNOWN_MARK } from "../wizard/types";
import { MODES, modeSpec } from "../core/modes";
import { RANKS } from "../core/ranks";
import { LEVEL_METRIC, levelPoints, type LevelEntry, allMetrics, applyFilter, categoryMetrics, metricLabel, metricValue, sortPoints, WIN_METRIC, type SortKey } from "../graph/aggregate";
import { buildChartModel, buildOverlayModel, formatTick, renderChartSvg, renderOverlaySvg } from "../graph/chart";
import { applyDerived, formulaNames } from "../graph/formula";
import { CONFIDENCE_LEVELS, LOWER_IS_BETTER, applyDashboardFilter, applyTableFilter, isUnderperform, isSignificant, pairKey, relatedOpacity, classifyCell, correlationMatrix, metricStats, type CellClass } from "../graph/stats";
import { buildRadarModel, defaultRadar, renderRadarSvg } from "../graph/radar";
import { computeSummary } from "../graph/summary";
import { addDerived, defaultSettings, removeDerived, renameCustom, updateDerived, addField, addOption, optionsWithCurrent, moveField, moveOption, removeField, removeOption, renameField, resetOptions, resetTemplates, type OptionKey, type PluginSettings } from "../settings/settings";
import type { Condition, DashboardState, MissingFilter, DashboardView, NamedView, DerivedDef, Filter, GraphViewState, MatchPoint } from "../graph/types";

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

export function renderCard(el: HTMLElement, card: CardModel, onEdit: () => void, compare?: MatchCompare): void {
  attachFastTooltip(el);
  el.replaceChildren();
  const root = node("div", `mm-card ${resultClass(card.header.result)}`);
  const h = card.header;
  const U = new Set(card.unknown ?? []);
  const orUnknown = (value: string | undefined, key: string) => value ?? (U.has(key) ? "不明" : undefined);
  const resultText = orUnknown(h.result, "result");
  const headParts = [resultText, orUnknown(h.score, "score"), orUnknown(h.agent, "agent"), orUnknown(h.map, "map"), orUnknown(h.mode, "mode"), orUnknown(h.rank, "rank")].filter((x): x is string => x !== undefined);
  const perf = compare?.performance;
  if (headParts.length > 0 || perf !== undefined) {
    const header = node("div", "mm-card-header");
    if (resultText) header.append(node("span", "mm-result", resultText));
    for (const t of [orUnknown(h.score, "score"), orUnknown(h.mode, "mode"), orUnknown(h.agent, "agent"), orUnknown(h.map, "map"), orUnknown(h.rank, "rank")]) if (t !== undefined) header.append(node("span", "mm-header-item", t));
    // この試合の成績(その試合より前の全試合との比較。アウトパフォーム/アンダーパフォーム/平均的/判定対象外。REQ-124・T-0469)
    if (perf !== undefined) {
      const badge = node("span", `mm-perf-badge mm-perf-${perf}`, perf === "out" ? "▲ アウトパフォーム" : perf === "under" ? "▼ アンダーパフォーム" : perf === "even" ? "－ 平均的" : "判定対象外");
      const score = compare?.performanceScore;
      badge.title = perf === "unavailable"
        ? "判定対象外: 最初の20試合、または判定に使える指標(PS・K/D・ダメージ/R・アビリティ/R・トレード/R・アシスト/R)がない試合です"
        : `その試合より前の全試合の平均と比べた成績(PS・K/D・ダメージ/R・アビリティ/R・トレード/R・アシスト/R)。各指標の「平均との差を標準偏差で数えた値」の合計${score === undefined ? "" : ` ${score >= 0 ? "+" : "-"}${Math.abs(score).toFixed(1)}`}(+1 を超えればアウト、-1 を下回ればアンダー)`;
      header.append(badge);
    }
    root.append(header);
  }
  const m = card.main;
  const mainItems: [string, string][] = [];
  const ps = orUnknown(m.ps === undefined ? undefined : String(m.ps), "ps");
  const kda = orUnknown(m.kda, "kda");
  if (ps !== undefined) mainItems.push(["PS", ps]);
  if (kda !== undefined) mainItems.push(["K/D/A", kda]);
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
  if (card.rounds && card.rounds.length > 0) {
    // ラウンドごとの経過(勝ち=緑・負け=赤、攻撃/守りの文字つき)と、攻撃・防衛の勝ち負け(T-0341)
    const box = node("div", "mm-card-rounds");
    const strip = node("div", "mm-rounds-strip");
    card.rounds.forEach((r, i) => {
      const cell = node("span", `mm-round-cell ${r.win === true ? "mm-round-win" : r.win === false ? "mm-round-loss" : "mm-round-unknown"}`, r.side === "A" ? "攻" : "守");
      cell.title = `${i + 1}ラウンド目 ${r.side === "A" ? "攻撃" : "防衛"} ${r.win === true ? "勝ち" : r.win === false ? "負け" : "不明"}${r.how ? `(${HOW_FULL[r.how]})` : ""}`;
      strip.append(cell);
    });
    box.append(strip, node("div", "mm-rounds-summary", roundsSummaryText(card.rounds)));
    root.append(box);
  }
  if (card.unreadableNotice !== null) root.append(node("div", "mm-notice", card.unreadableNotice));
  const edit = node("button", "mm-edit", "編集");
  edit.addEventListener("click", () => onEdit());
  root.append(edit);
  el.append(root);
  if (compare) el.append(renderCompare(compare));
}

/** この試合と直近10試合の平均の比較(比較表とレーダー。REQ-048)。 */
function renderCompare(compare: MatchCompare): HTMLElement {
  const box = node("div", "mm-compare");
  const title = node("div", "mm-chart-title", "この試合と直近10試合の平均");
  box.append(title);
  const table = node("table", "mm-compare-table");
  const head = document.createElement("thead");
  const hr = document.createElement("tr");
  for (const h of ["指標", "この試合", "直近10試合の平均", "差"]) hr.append(node("th", "", h));
  head.append(hr);
  const body = document.createElement("tbody");
  const num = (v: number | null, fallback: string) => (v === null ? fallback : formatTick(v));
  for (const r of compare.rows) {
    const tr = document.createElement("tr");
    const diff = r.diff === null ? "−" : `${r.diff >= 0 ? "+" : "-"}${formatTick(Math.abs(r.diff))}`;
    const mark = r.strong ? (r.tone === "good" ? "▲ " : "▼ ") : "";
    const valueTd = node("td", "", num(r.value, r.unknown ? "不明" : "−"));
    const diffTd = node("td", "", `${mark}${diff}`);
    for (const td of [valueTd, diffTd]) {
      if (r.tone === "good") td.classList.add("mm-good");
      if (r.tone === "bad") td.classList.add("mm-bad");
    }
    if (r.strong) diffTd.classList.add(r.tone === "good" ? "mm-strong" : "mm-bad-strong");
    tr.append(node("th", "", r.label), valueTd, node("td", "", num(r.dayAvg, "−")), diffTd);
    body.append(tr);
  }
  table.append(head, body);
  box.append(table);
  box.append(legend([["green", "緑 = 直近10試合の平均より良い"], ["red", "赤 = 直近10試合の平均より悪い"], ["strong", "▲ / ▼ = 標準偏差1つ分以上の差"], ["none", "試合の印: 各指標の「平均との差(標準偏差で数えた値)」を足し引きした合計が、+1 を超えれば ▲ アウトパフォーム、-1 を下回れば ▼ アンダーパフォーム、それ以外は平均的。デスは少ないほうが良い"]]));
  const radar = node("div", "mm-compare-radar");
  radar.innerHTML = renderRadarSvg(compare.radar);
  const radarLegend = node("div", "mm-radar-legend");
  for (const s of compare.radar.series) radarLegend.append(node("span", `mm-radar-legend-item mm-radar-${s.key}`, s.label));
  radar.append(radarLegend);
  box.append(radar);
  return box;
}
const NUM_FIELDS: [string, string][] = [
  ["score_ally", "味方スコア"], ["score_enemy", "敵スコア"], ["ps", "PS"], ["k", "キル"], ["d", "デス"], ["a", "アシスト"],
  ["trade", "トレード"], ["fb", "ファーストブラッド"], ["plants", "スパイク設置"], ["defuses", "スパイク解除"],
  ["dmg_r", "ダメージ/R"], ["kill_r", "調整済みキル/R"], ["death_r", "調整済みデス/R"], ["trade_r", "トレード/R"], ["assist_r", "アシスト/R"],
  ["ability_r", "補助系使用量/R"], ["plant_r", "スパイク設置/R"], ["defuse_r", "スパイク解除/R"],
];

/** スパイク(目的)のあるスタイルだけで入力する欄(T-0401)。 */
const OBJECTIVE_FIELDS = ["plants", "defuses", "plant_r", "defuse_r", "fb"];

/** textarea を内容の高さに合わせて伸ばす(scrollHeight が取れない環境では何もしない)。 */
function autoGrow(ta: HTMLTextAreaElement): void {
  if (ta.scrollHeight > 0) {
    ta.style.height = "auto";
    ta.style.height = `${ta.scrollHeight}px`;
  }
}

/** テンプレートの欄を複数行のテキスト欄で並べる。入力は自由なマークダウンで、そのままページに書く(Obsidian がレンダリングする)。ウィザードと Day の画面で共通。 */
function renderFieldBoxes(container: HTMLElement, tpl: StepTemplate | undefined, fields: WizardState["fields"], onFields: (next: WizardState["fields"]) => void): void {
  let cur = fields;
  for (const f of tpl?.fields ?? []) {
    const box = node("div", "mm-field");
    box.append(node("div", "mm-label", f.label));
    const ta = document.createElement("textarea");
    ta.className = "mm-editor";
    ta.rows = 5;
    ta.dataset.field = f.id;
    const v = cur[f.id];
    ta.value = Array.isArray(v) ? v.join("\n") : typeof v === "string" ? v : ""; // 昔の下書き(配列)は改行でつなぐ
    ta.addEventListener("input", () => {
      autoGrow(ta);
      cur = { ...cur, [f.id]: ta.value };
      onFields(cur);
    });
    box.append(ta);
    autoGrow(ta);
    container.append(box);
  }
}

/** ウィザードの現在の画面を描く(errors があれば該当欄を赤枠にして理由を欄の下に出す)。 */
/** ウィザードの選択式の欄(エージェント・マップ)の選択肢(T-0165)。 */
export interface ChoiceOptions { agents: string[]; maps: string[]; /** 選んだマップの画像のパス(確認画面のプレビューに埋め込みを出す。T-0354 で追加) */ mapImagePath?: (map: string | undefined) => string | undefined; /** 試合の最初の画面で、選んだマップ・エージェントのベストプラクティスを箱に描く(T-0345 で追加) */ bestPractice?: (box: HTMLElement, map: string | undefined, agent: string | undefined) => void; /** 手入力の特徴量の名前(入力表に custom.<名前> の行を出す。T-0243) */ customMetrics?: string[] }

export function renderWizardStep(el: HTMLElement, state: WizardState, templates: StepTemplate[], errors: FieldError[], handlers: WizardHandlers, options: ChoiceOptions = { agents: [], maps: [] }): void {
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

  const choiceSelect = (key: "agent" | "map" | "mode" | "rank", label: string): HTMLElement => {
    const wrap = node("label", "mm-field");
    wrap.append(node("span", "mm-label", label));
    const current = (cur.scoreboard[key] as string | undefined) ?? "";
    const sel = document.createElement("select");
    sel.dataset.field = key;
    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = key === "agent" ? "選択してください" : key === "rank" ? "ランク戦ではない・未入力" : "未選択";
    sel.append(empty);
    const unknownOpt = document.createElement("option");
    unknownOpt.value = UNKNOWN_MARK;
    unknownOpt.textContent = "不明";
    sel.append(unknownOpt);
    for (const name of optionsWithCurrent(key === "agent" ? options.agents : key === "rank" ? [...RANKS] : key === "mode" ? MODES.map((m) => m.name) : options.maps, current === UNKNOWN_MARK ? "" : current)) {
      const o = document.createElement("option");
      o.value = name;
      o.textContent = name;
      sel.append(o);
    }
    sel.value = current;
    sel.addEventListener("change", () => { setScore(key, sel.value); if (key === "agent" || key === "map") fillBestPractice(); });
    const err = errorOf(key);
    if (err) sel.classList.add("mm-invalid");
    wrap.append(sel);
    if (err) wrap.append(node("div", "mm-error", err.message));
    return wrap;
  };
  // 試合の最初の画面に、選んだマップ・エージェントのベストプラクティス(共通 + ステージ + ピック)を出す
  let bestPracticeBox: HTMLElement | null = null;
  const fillBestPractice = () => {
    if (!bestPracticeBox || !options.bestPractice) return;
    const known = (v: string | undefined) => (v === undefined || v === "" || v === UNKNOWN_MARK ? undefined : v);
    options.bestPractice(bestPracticeBox, known(cur.scoreboard.map as string | undefined), known(cur.scoreboard.agent as string | undefined));
  };
  const numRow = (key: string, label: string): HTMLElement => {
    const row = node("tr", "");
    row.append(node("th", "mm-num-label", isRequiredNumField(key) ? `${label} *` : label));
    const cell = node("td", "");
    const input = document.createElement("input");
    input.dataset.field = key;
    const isUnknown = (cur.scoreboard[key] as string | undefined) === UNKNOWN_MARK;
    input.value = isUnknown ? "" : (cur.scoreboard[key] as string | undefined) ?? "";
    input.disabled = isUnknown;
    input.addEventListener("input", () => setScore(key, input.value));
    cell.append(input);
    const err = errorOf(key);
    if (err) {
      input.classList.add("mm-invalid");
      cell.append(node("div", "mm-error", err.message));
    }
    // 「不明」(データを持っていない欄): チェックで入力欄を無効にして値を "?" にする
    const unknownLabel = node("label", "mm-unknown");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "mm-unknown-box";
    box.dataset.unknown = key;
    box.checked = isUnknown;
    box.addEventListener("change", () => {
      input.disabled = box.checked;
      if (box.checked) input.value = "";
      setScore(key, box.checked ? UNKNOWN_MARK : "");
    });
    unknownLabel.append(box, node("span", "", "不明"));
    cell.append(unknownLabel);
    row.append(cell);
    return row;
  };

  // 手入力の特徴量(custom.<名前>)の行: 任意の項目で、「不明」のチェックはない(REQ-104)
  const customRow = (name: string): HTMLElement => {
    const key = `custom.${name}`;
    const row = node("tr", "");
    row.append(node("th", "mm-num-label", name));
    const cell = node("td", "");
    const input = document.createElement("input");
    input.dataset.field = key;
    input.value = (cur.scoreboard.custom as Record<string, string> | undefined)?.[name] ?? "";
    input.addEventListener("input", () => update({ ...cur, scoreboard: { ...cur.scoreboard, custom: { ...(cur.scoreboard.custom as Record<string, string> | undefined), [name]: input.value } } }));
    cell.append(input);
    const err = errorOf(key);
    if (err) {
      input.classList.add("mm-invalid");
      cell.append(node("div", "mm-error", err.message));
    }
    row.append(cell);
    return row;
  };

  // 他のメンバー(味方)のスコアボードの入力表(REQ-115)。行の追加・削除は表を描き直す
  const redraw = () => renderWizardStep(el, cur, templates, errors, handlers, options);
  // 味方・敵のスコアボードを1つの表で入力する。一列目の「敵」のチェックで、敵か味方かを決める(T-0426)
  const membersEditor = (): HTMLElement => {
    const box = node("div", "mm-team-editor");
    box.append(node("div", "mm-team-title", "味方・敵のスコアボード"));
    box.append(node("div", "mm-team-hint", "自分以外のメンバーを1人1行で入力します。一列目の「敵」にチェックを入れた行が敵チームです(味方は最大4人、敵は最大5人)。データがない欄は ? と入力すると「不明」になります。"));
    const latest = (): TeamMemberInput[] => membersOf(cur); // 入力のたびに cur が変わるので、押した時点の最新を使う
    const put = (next: TeamMemberInput[]) => update({ ...cur, members: next, team: undefined, enemy: undefined });
    const list = latest();
    const setCell = (i: number, key: string, value: string) => put(latest().map((r, j) => (j === i ? { ...r, [key]: value } : r)));
    const cellInput = (i: number, key: string): HTMLElement => {
      const input = document.createElement("input");
      input.dataset.field = `member.${i}.${key}`;
      input.className = "mm-team-num";
      input.value = list[i][key] ?? "";
      input.addEventListener("input", () => setCell(i, key, input.value));
      if (errorOf(`member.${i}.${key}`)) input.classList.add("mm-invalid");
      return input;
    };
    if (list.length > 0) {
      const table = node("table", "mm-team-table");
      const head = document.createElement("tr");
      for (const h of ["敵", "エージェント", "PS", "K", "D", "A", "トレード", "FK", "設置", "解除", ""]) head.append(node("th", "", h));
      table.append(head);
      list.forEach((row, i) => {
        const isEnemy = row.enemy === "1";
        const tr = node("tr", `mm-team-row${isEnemy ? " mm-enemy-row" : ""}`);
        const cell = (child: HTMLElement) => { const td = document.createElement("td"); td.append(child); tr.append(td); };
        // 一列目: 敵のチェックボックス
        const chk = document.createElement("input");
        chk.type = "checkbox";
        chk.className = "mm-member-enemy";
        chk.checked = isEnemy;
        chk.setAttribute("aria-label", "敵チーム");
        chk.addEventListener("change", () => {
          put(latest().map((r, j) => {
            if (j !== i) return r;
            const { enemy: _drop, ...rest } = r;
            return chk.checked ? { ...rest, enemy: "1" } : rest;
          }));
          redraw();
        });
        cell(chk);
        const sel = document.createElement("select");
        sel.dataset.field = `member.${i}.agent`;
        for (const [v, label] of [["", "選択"], [UNKNOWN_MARK, "不明"], ...optionsWithCurrent(options.agents, row.agent === UNKNOWN_MARK ? "" : row.agent ?? "").map((a) => [a, a])]) {
          const o = document.createElement("option");
          o.value = v;
          o.textContent = label;
          sel.append(o);
        }
        sel.value = row.agent ?? "";
        sel.addEventListener("change", () => setCell(i, "agent", sel.value));
        if (errorOf(`member.${i}.agent`)) sel.classList.add("mm-invalid");
        cell(sel);
        for (const key of ["ps", "k", "d", "a", "trade", "fb", "plants", "defuses"]) cell(cellInput(i, key));
        const rm = node("button", "mm-team-remove", "×");
        rm.setAttribute("aria-label", "この行を消す");
        rm.addEventListener("click", () => { put(latest().filter((_, j) => j !== i)); redraw(); });
        cell(rm);
        table.append(tr);
      });
      box.append(table);
    }
    for (const e of errors.filter((x) => x.field === "member" || x.field.startsWith("member."))) box.append(node("div", "mm-error", e.message));
    const add = node("button", "mm-team-add", "＋メンバーを追加") as HTMLButtonElement;
    add.disabled = list.length >= TEAM_MAX + ENEMY_MAX;
    add.addEventListener("click", () => {
      const cur2 = latest();
      const allies = cur2.filter((r) => r.enemy !== "1").length;
      put([...cur2, allies >= TEAM_MAX ? { enemy: "1" } : {}]); // 味方が4人そろったあとの行は、最初から敵にする
      redraw();
    });
    box.append(add);
    return box;
  };

  // ラウンドごとの勝敗(攻撃/防衛)を、横長の表のボタンで記録する(T-0341)
  const roundsEditor = (): HTMLElement => {
    const box = node("div", "mm-rounds");
    const draw = () => {
      box.replaceChildren();
      const start = cur.scoreboard.start_side === "attack" || cur.scoreboard.start_side === "defense" ? (cur.scoreboard.start_side as "attack" | "defense") : null;
      const tokens = parseRounds((cur.scoreboard.rounds as string | undefined) ?? "") ?? [];
      const count = tokens.length >= 24 ? Math.min(tokens.length + 1, 50) : 24;
      const sides = defaultSides(start ?? "attack", count);
      const commit = (next: RoundRecord[], startSide: "attack" | "defense" | null = start) => {
        const kept = [...next];
        while (kept.length > 0 && kept[kept.length - 1].win === null && kept[kept.length - 1].side === defaultSides(startSide ?? "attack", kept.length)[kept.length - 1]) kept.pop(); // 末尾の「不明」は落とす
        update({ ...cur, scoreboard: { ...cur.scoreboard, ...(startSide ? { start_side: startSide } : {}), rounds: serializeRounds(kept) } });
        draw();
      };
      /** サイド・勝敗を変えたとき、今の終わり方が使えなくなったら消す。 */
      const fixHow = (r: RoundRecord): RoundRecord => {
        if (r.how && !allowedHows(r.side, r.win).includes(r.how)) { const { how: _drop, ...rest } = r; return rest; }
        return r;
      };
      const at = (i: number): RoundRecord => tokens[i] ?? { side: sides[i], win: null };
      const filled = (i: number): RoundRecord[] => {
        const next = [...tokens];
        while (next.length <= i) next.push({ side: sides[next.length], win: null });
        return next;
      };
      box.append(node("div", "mm-rounds-title", "ラウンドの記録"));
      const startRow = node("div", "mm-rounds-start");
      startRow.append(node("span", "mm-filter-label", "開始サイド"));
      for (const [v, label] of [["attack", "攻撃スタート"], ["defense", "防衛スタート"]] as const) {
        const b = node("button", `mm-start-side${start === v ? " mm-on" : ""}`, label);
        b.dataset.side = v;
        b.addEventListener("click", () => commit(tokens.map((t, i) => ({ ...t, side: defaultSides(v, Math.max(tokens.length, 1))[i] })), v));
        startRow.append(b);
      }
      const clear = node("button", "mm-rounds-clear", "クリア");
      clear.addEventListener("click", () => commit([]));
      startRow.append(clear);
      if (start === null) startRow.append(node("span", "mm-filter-note", "先に開始サイドを選んでください"));
      box.append(startRow);
      const scroll = node("div", "mm-rounds-scroll");
      const table = node("table", "mm-rounds-table");
      const head = document.createElement("tr");
      head.append(node("th", "", "ラウンド"));
      for (let i = 0; i < count; i++) head.append(node("th", i === 11 || i === 23 ? "mm-half-end" : "", String(i + 1)));
      const thead = document.createElement("thead");
      thead.append(head);
      const rowOf = (label: string, cell: (i: number) => HTMLElement) => {
        const tr = document.createElement("tr");
        tr.append(node("th", "", label));
        for (let i = 0; i < count; i++) {
          const td = document.createElement("td");
          if (i === 11 || i === 23) td.className = "mm-half-end";
          td.append(cell(i));
          tr.append(td);
        }
        return tr;
      };
      const tbody = document.createElement("tbody");
      tbody.append(
        rowOf("サイド", (i) => {
          const b = node("button", `mm-round-side mm-side-${at(i).side === "A" ? "atk" : "def"}`, start === null ? "−" : at(i).side === "A" ? "攻" : "守") as HTMLButtonElement;
          b.dataset.round = String(i + 1);
          b.disabled = start === null;
          b.addEventListener("click", () => { const next = filled(i); next[i] = fixHow({ ...next[i], side: next[i].side === "A" ? "D" : "A" }); commit(next); });
          return b;
        }),
        rowOf("勝ち", (i) => {
          const b = node("button", `mm-round-win${at(i).win === true ? " mm-on" : ""}`, "勝") as HTMLButtonElement;
          b.dataset.round = String(i + 1);
          b.disabled = start === null;
          b.addEventListener("click", () => { const next = filled(i); next[i] = fixHow({ ...next[i], win: next[i].win === true ? null : true }); commit(next); });
          return b;
        }),
        rowOf("負け", (i) => {
          const b = node("button", `mm-round-loss${at(i).win === false ? " mm-on" : ""}`, "負") as HTMLButtonElement;
          b.dataset.round = String(i + 1);
          b.disabled = start === null;
          b.addEventListener("click", () => { const next = filled(i); next[i] = fixHow({ ...next[i], win: next[i].win === false ? null : false }); commit(next); });
          return b;
        }),
        rowOf("理由", (i) => {
          // 押すたびに、そのラウンドで選べる終わり方(全滅・爆発・解除・時間切れ)を順に切り替える
          const r = at(i);
          const b = node("button", `mm-round-how${r.how ? " mm-on" : ""}`, r.how ? HOW_LABEL[r.how] : "−") as HTMLButtonElement;
          b.dataset.round = String(i + 1);
          b.disabled = start === null || r.win === null;
          if (r.how) b.title = HOW_FULL[r.how];
          b.addEventListener("click", () => {
            const next = filled(i);
            const opts = allowedHows(next[i].side, next[i].win);
            const idx = next[i].how ? opts.indexOf(next[i].how as How) : -1;
            const { how: _drop, ...rest } = next[i];
            next[i] = idx + 1 < opts.length ? { ...rest, how: opts[idx + 1] } : rest;
            commit(next);
          });
          return b;
        }),
      );
      table.append(thead, tbody);
      scroll.append(table);
      box.append(scroll);
      box.append(node("div", "mm-rounds-summary", roundsSummaryText(tokens)));
      const err = errorOf("rounds");
      if (err) box.append(node("div", "mm-error", err.message));
    };
    draw();
    return box;
  };

  el.replaceChildren();
  const root = node("div", "mm-wizard");
  root.dataset.step = state.step;

  if (state.step === "info") {
    root.append(node("div", "mm-match-number", `${state.matchNumber}戦目`), choiceSelect("mode", "マッチのスタイル"), choiceSelect("agent", "エージェント"), choiceSelect("map", "マップ"));
    if (options.bestPractice) {
      bestPracticeBox = node("div", "mm-best-practice");
      root.append(bestPracticeBox);
      fillBestPractice();
    }
  } else if (state.step === "result") {
    const paste = document.createElement("textarea");
    paste.className = "mm-paste";
    paste.placeholder = "試合後のスコアボードを貼り付け";
    paste.addEventListener("input", () => handlers.onPaste(paste.value));
    root.append(paste);
    const buttons = node("div", "mm-result-buttons");
    for (const v of ["VICTORY", "DEFEAT", "DRAW", UNKNOWN_MARK]) {
      const b = node("button", `mm-result-btn${cur.scoreboard.result === v ? " mm-selected" : ""}`, v === UNKNOWN_MARK ? "不明" : v);
      b.dataset.value = v;
      b.setAttribute("aria-pressed", String(cur.scoreboard.result === v));
      b.addEventListener("click", () => {
        // 再描画しないので、押した結果を見た目にもすぐ反映する
        for (const other of Array.from(buttons.children)) {
          const on = other === b;
          other.classList.toggle("mm-selected", on);
          other.setAttribute("aria-pressed", String(on));
        }
        setScore("result", v);
      });
      buttons.append(b);
    }
    root.append(buttons);
    const rerr = errorOf("result");
    if (rerr) root.append(node("div", "mm-error", rerr.message));
    root.append(choiceSelect("agent", "エージェント"), choiceSelect("map", "マップ"));
    const spec = modeSpec(cur.scoreboard.mode as string | undefined);
    if (spec.rounds) root.append(roundsEditor());
    // ランクマッチのランクと RR(任意。ランク戦でなければ空のまま)
    const rankSection = node("div", "mm-rank-section");
    rankSection.append(choiceSelect("rank", "ランク(ランクマッチ)"));
    const rankTable = node("table", "mm-rank-table");
    const rankBody = node("tbody", "");
    rankBody.append(numRow("rr", "RR"));
    rankTable.append(rankBody);
    rankSection.append(rankTable);
    if (spec.rank) root.append(rankSection);
    // AFK(いた人数)。有利・不利の判定に使う、実装側が管理する項目(味方・敵)
    const afkSection = node("div", "mm-afk-section");
    afkSection.append(node("div", "mm-afk-title", "AFK(いた人数)"));
    const afkTable = node("table", "mm-afk-table");
    const afkBody = node("tbody", "");
    afkBody.append(numRow("afk_ally", "味方のAFK"), numRow("afk_enemy", "敵のAFK"));
    afkTable.append(afkBody);
    afkSection.append(afkTable);
    root.append(afkSection);
    // 追加した特徴量(手入力。AFK など)は、長い数値表の下に埋もれないよう、見出しをつけて数値表の上に出す
    if ((options.customMetrics ?? []).length > 0) {
      const section = node("div", "mm-custom-section");
      section.append(node("div", "mm-custom-title", "追加の指標"));
      const ctable = node("table", "mm-num-table mm-custom-table");
      const cbody = node("tbody", "");
      for (const name of options.customMetrics ?? []) cbody.append(customRow(name));
      ctable.append(cbody);
      section.append(ctable);
      root.append(section);
    }
    const table = node("table", "mm-num-table");
    const tbody = node("tbody", "");
    for (const [k, label] of NUM_FIELDS) if (spec.objective || !OBJECTIVE_FIELDS.includes(k)) tbody.append(numRow(k, label));
    table.append(tbody);
    root.append(table);
    root.append(membersEditor());
  } else if (state.step === "confirm") {
    root.append(node("pre", "mm-preview", buildMatchMarkdown(cur, templates, options.mapImagePath?.(cur.scoreboard.map as string | undefined))));
    const save = node("button", "mm-save", "保存");
    save.addEventListener("click", () => handlers.onSave());
    root.append(save);
  } else {
    renderFieldBoxes(root, templates.find((t) => t.step === state.step), cur.fields, (fields) => update({ ...cur, fields }));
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
  attachArrowNavigation(root);
  el.append(root);
}

/** 文字を入力する欄(チェックボックス・無効の欄を除く)。 */
const TEXT_INPUTS = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not(:disabled)';
/** Enter で移れる欄(文字を入力する欄と、選択欄)。 */
const CONTROLS = `${TEXT_INPUTS}, select:not(:disabled)`;
/**
 * 入力ボックスで ↓ を押すと下の入力ボックスへ、↑ で上へ移る(T-0371)。Enter は ↓、Shift+Enter は ↑ と同じ。
 * 行の中に欄が複数ある表(メンバー・敵チーム)では、↓/↑ は同じ列の次/前の行へ、Enter は次の欄(右隣。行末では次の行の先頭)、Shift+Enter は前の欄へ移る(T-0378)。
 * 無効の欄は飛ばす。複数行のテキスト欄は、矢印キー・Enter を奪わない。選択欄は、表の中の Enter だけで移れる。
 */
function attachArrowNavigation(root: HTMLElement): void {
  const adjacent = (r: Element, dir: number) => (dir > 0 ? r.nextElementSibling : r.previousElementSibling) as HTMLElement | null;
  root.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter") return;
    if (e.isComposing || (e as KeyboardEvent & { keyCode?: number }).keyCode === 229) return; // 日本語入力の変換の確定の Enter では移らない
    const t = e.target;
    const isInput = t instanceof HTMLInputElement && t.matches(TEXT_INPUTS);
    const isSelect = t instanceof HTMLSelectElement && !t.disabled && e.key === "Enter";
    if (!isInput && !isSelect) return;
    const dir = e.key === "ArrowUp" || (e.key === "Enter" && e.shiftKey) ? -1 : 1;
    const row = (t as HTMLElement).closest("tr");
    const controls = row ? Array.from(row.querySelectorAll<HTMLElement>(CONTROLS)) : [];
    const multi = row !== null && controls.length > 1;
    let next: HTMLElement | null = null;
    if (multi && e.key === "Enter") {
      // 次の欄(右隣)。行末なら、次(前)の行の先頭(末尾)の欄
      next = controls[controls.indexOf(t as HTMLElement) + dir] ?? null;
      for (let r = adjacent(row, dir); next === null && r; r = adjacent(r, dir)) {
        const c = Array.from(r.querySelectorAll<HTMLElement>(CONTROLS));
        if (c.length > 0) next = dir > 0 ? c[0] : c[c.length - 1];
      }
    } else if (multi && isInput) {
      // ↓/↑: 同じ列の次(前)の行
      const rowInputs = Array.from(row.querySelectorAll<HTMLInputElement>(TEXT_INPUTS));
      const col = rowInputs.indexOf(t as HTMLInputElement);
      for (let r = adjacent(row, dir); r; r = adjacent(r, dir)) {
        const cands = Array.from(r.querySelectorAll<HTMLInputElement>(TEXT_INPUTS));
        if (cands.length > col) { next = cands[col]; break; }
      }
    } else if (isInput) {
      // 1行に1つの入力欄(数値表・追加の指標): 見た目の並び(DOM の順)で、1行に複数の入力欄がある表は除く
      const all = Array.from(root.querySelectorAll<HTMLInputElement>(TEXT_INPUTS)).filter((i) => (i.closest("tr")?.querySelectorAll(TEXT_INPUTS).length ?? 1) <= 1);
      next = all[all.indexOf(t as HTMLInputElement) + dir] ?? null;
    }
    if (next === null) return;
    e.preventDefault();
    next.focus();
    if (next instanceof HTMLInputElement) next.select();
  });
}

export interface GraphHandlers {
  onState(next: GraphViewState): void;
  onOpenMatch(path: string, matchNumber: number): void;
  onRecord(): void;
}
/** 値がないセルの表示: 不明と明示されていれば「不明」、そうでなければ「−」。 */
const missing = (p: MatchPoint, keys: string[]): string => (keys.some((k) => p.values.unknown?.includes(k)) ? "不明" : "−");
/** 得失点差(味方スコア − 敵スコア)。スコアがなければ null。 */
const scoreDiffOf = (p: MatchPoint): number | null => (p.values.score_ally !== undefined && p.values.score_enemy !== undefined ? p.values.score_ally - p.values.score_enemy : null);
const formatDiff = (d: number): string => (d > 0 ? `+${d}` : String(d));
/** 得失点差のセルの色(プラスは緑、マイナスは赤)。 */
function styleDiffCell(td: HTMLElement, d: number | null): void {
  td.classList.add("mm-score-diff");
  if (d !== null && d > 0) td.classList.add("mm-diff-pos");
  if (d !== null && d < 0) td.classList.add("mm-diff-neg");
}
/** 平均との差の色分け(good=緑、bad=赤、strong=太字)。 */
function styleToneCell(td: HTMLElement, c: CellClass): void {
  if (c.tone === "good") td.classList.add("mm-good");
  if (c.tone === "bad") td.classList.add("mm-bad");
  if (c.strong) td.classList.add("mm-strong");
}
/** 今の Valorant は試合後に ACS を表示しないので、データの有無にかかわらず、特徴量の選択肢・表の列・まとめ・カードには出さない(ノートの値は消さない)。 */
const HIDDEN_METRICS = ["acs", "econ"]; // 今の Valorant は ACS・エコレーティングを試合後に表示しない
const visibleMetrics = (_points: MatchPoint[], custom: string[]) => allMetrics(custom).filter((m) => !HIDDEN_METRICS.includes(m.id));
/** 保存した設定に ACS・エコレーティングが残っていても、画面には出さない(ノートの値は消さない)。 */
const withoutAcs = (ids: string[]): string[] => ids.filter((id) => !HIDDEN_METRICS.includes(id));
const TABLE_COLUMNS: { key: SortKey; label: string; metric?: string; cell: (p: MatchPoint) => string }[] = [
  { key: "match", label: "Dayと試合", cell: (p) => p.label },
  { key: "result", label: "結果", cell: (p) => p.values.result ?? missing(p, ["result"]) },
  { key: "score", label: "スコア", cell: (p) => (p.values.score_ally !== undefined && p.values.score_enemy !== undefined ? `${p.values.score_ally}-${p.values.score_enemy}` : missing(p, ["score_ally", "score_enemy"])) },
  { key: "diff", label: "得失点差", cell: (p) => { const d = scoreDiffOf(p); return d === null ? "−" : formatDiff(d); } },
  { key: "agent", label: "エージェント", cell: (p) => p.values.agent ?? missing(p, ["agent"]) },
  { key: "ps", label: "PS", metric: "ps", cell: (p) => (p.values.ps === undefined ? missing(p, ["ps"]) : String(p.values.ps)) },
  { key: "acs", label: "ACS", metric: "acs", cell: (p) => (p.values.acs === undefined ? missing(p, ["acs"]) : String(p.values.acs)) },
  { key: "kda", label: "K/D/A", cell: (p) => (p.values.k !== undefined && p.values.d !== undefined && p.values.a !== undefined ? `${p.values.k}/${p.values.d}/${p.values.a}` : missing(p, ["k", "d", "a"])) },
  { key: "dmg_r", label: "ダメージ/R", metric: "dmg_r", cell: (p) => (p.values.dmg_r === undefined ? missing(p, ["dmg_r"]) : String(p.values.dmg_r)) },
  { key: "ability_r", label: "アビリティ/R", metric: "ability_r", cell: (p) => (p.values.ability_r === undefined ? missing(p, ["ability_r"]) : String(p.values.ability_r)) },
];

/** まとめの数字を大きなタイルで出す(勝率・試合数・平均PS・平均ACS・平均K/D。直近5試合との差は緑・赤の矢印つき。REQ-114)。 */
function summaryBox(filtered: MatchPoint[], cls: string): HTMLElement {
  const sum = computeSummary(filtered);
  const summary = node("div", cls);
  const tile = (label: string, value: string, sub = "", diff: number | null | undefined = null) => {
    const d = node("div", "mm-stat mm-stat-tile");
    d.append(node("span", "mm-stat-label", label), node("span", "mm-stat-value", value));
    if (sub) d.append(node("span", "mm-stat-sub", sub));
    if (diff !== null && diff !== undefined) {
      const r = Math.round(diff * 10) / 10;
      const tone = r > 0 ? "mm-diff-pos" : r < 0 ? "mm-diff-neg" : "mm-diff-zero";
      d.append(node("span", `mm-stat-diff ${tone}`, `${r > 0 ? "▲ +" : r < 0 ? "▼ " : "－ "}${r.toFixed(1)} (直近5試合 - 全体)`));
    }
    return d;
  };
  const avg = (v: number | null) => (v === null ? "−" : formatTick(v));
  summary.append(
    tile("勝率", sum.winRate === null ? "−" : `${sum.winRate}%`),
    tile("試合数", String(sum.count), `${sum.wins}勝 ${sum.losses}敗 ${sum.draws}分`),
    tile("平均PS", avg(sum.avgPs), "", sum.recentDiff?.ps),
  );
  summary.append(tile("平均K/D", avg(sum.avgKd), "", sum.recentDiff?.kd));
  summary.style.setProperty("--mm-tiles", String(summary.querySelectorAll(".mm-stat-tile").length)); // タイルの数で横幅いっぱいに等分する
  return summary;
}

const RESULT_CHOICES: [MatchResultValue, string][] = [["VICTORY", "勝ち"], ["DEFEAT", "負け"], ["DRAW", "引き分け"]];
type MatchResultValue = "VICTORY" | "DEFEAT" | "DRAW";
/** 特徴量の条件の編集(行の追加・変更・削除)。どの特徴量でも選べる(REQ-120)。 */
function conditionEditor(conds: Condition[], defs: { id: string; label: string }[], onChange: (next: Condition[]) => void): HTMLElement {
  const box = node("div", "mm-cond-editor");
  conds.forEach((c, i) => {
    const row = node("div", "mm-cond-row");
    const set = (patch: Partial<Condition>) => onChange(conds.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    const metric = document.createElement("select");
    metric.className = "mm-cond-metric";
    for (const m of defs.some((d) => d.id === c.metric) ? defs : [...defs, { id: c.metric, label: metricLabel(c.metric) }]) {
      const o = document.createElement("option");
      o.value = m.id;
      o.textContent = m.label;
      metric.append(o);
    }
    metric.value = c.metric;
    metric.addEventListener("change", () => set({ metric: metric.value }));
    const op = document.createElement("select");
    op.className = "mm-cond-op";
    for (const v of [">=", "<=", "=", "!="] as const) {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = v === ">=" ? "≥" : v === "<=" ? "≤" : v === "=" ? "＝" : "≠";
      op.append(o);
    }
    op.value = c.op;
    op.addEventListener("change", () => set({ op: op.value as Condition["op"] }));
    const value = document.createElement("input");
    value.type = "number";
    value.step = "any";
    value.className = "mm-cond-value";
    value.value = String(c.value);
    value.addEventListener("change", () => { const n = Number(value.value); set({ value: Number.isFinite(n) ? n : 0 }); });
    const rm = node("button", "mm-cond-remove", "×");
    rm.setAttribute("aria-label", "この条件を消す");
    rm.addEventListener("click", () => onChange(conds.filter((_, j) => j !== i)));
    row.append(metric, op, value, rm);
    box.append(row);
  });
  const add = node("button", "mm-cond-add", "＋条件を追加");
  add.addEventListener("click", () => onChange([...conds, { metric: defs[0]?.id ?? "ps", op: ">=", value: 0 }]));
  box.append(add);
  return box;
}

/** 名前を付けて保存・呼び出し・削除するバー(ビューのテンプレートと分析設定。REQ-121, 122)。 */
function templateBar(kind: string, title: string, names: string[], on: { apply(name: string): void; remove(name: string): void; save(name: string): void }): HTMLElement {
  const bar = node("div", "mm-template-bar");
  bar.dataset.kind = kind;
  bar.append(node("span", "mm-filter-label", title));
  const sel = document.createElement("select");
  sel.className = "mm-template-select";
  for (const [v, label] of [["", "保存済みを選ぶ"], ...names.map((n) => [n, n])]) {
    const o = document.createElement("option");
    o.value = v;
    o.textContent = label;
    sel.append(o);
  }
  const apply = node("button", "mm-template-apply", "呼び出す");
  apply.addEventListener("click", () => { if (sel.value !== "") on.apply(sel.value); });
  const del = node("button", "mm-template-delete", "削除");
  del.addEventListener("click", () => { if (sel.value !== "") on.remove(sel.value); });
  const name = document.createElement("input");
  name.className = "mm-template-name";
  name.placeholder = "名前を付けて保存";
  const save = node("button", "mm-template-save", "保存");
  save.addEventListener("click", () => { if (name.value.trim() !== "") on.save(name.value.trim()); });
  bar.append(sel, apply, del, name, save);
  return bar;
}
const cloneJson = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
/** 同じ名前があれば置き換え、なければ末尾に足す。 */
const upsertNamed = <T,>(list: NamedView<T>[] | undefined, name: string, value: T): NamedView<T>[] => {
  const item = { name, value: cloneJson(value) };
  return (list ?? []).some((x) => x.name === name) ? (list ?? []).map((x) => (x.name === name ? item : x)) : [...(list ?? []), item];
};

/** 欠損値の絞り込み(すべて/欠損あり/欠損なし と、対象の特徴量)。 */
function missingEditor(cur: MissingFilter | undefined, defs: { id: string; label: string }[], onChange: (next: MissingFilter | undefined) => void): HTMLElement {
  const box = node("div", "mm-missing-editor");
  box.append(node("div", "mm-filter-note", "すべて = 欠損を許容 / 欠損なし = 選んだ特徴量の欠損を許さない / 欠損あり = 欠損のある試合だけ"));
  const modes = node("div", "mm-filter-chips");
  for (const [v, label] of [["all", "すべて"], ["with", "欠損あり"], ["without", "欠損なし"]] as const) {
    const b = node("button", `mm-chip${(cur?.mode ?? "all") === v ? " mm-on" : ""}`, label);
    b.dataset.missing = v;
    b.addEventListener("click", () => onChange(v === "all" ? undefined : { mode: v, metrics: cur?.metrics ?? [] }));
    modes.append(b);
  }
  box.append(modes);
  if (cur) {
    box.append(node("div", "mm-filter-note", cur.mode === "with"
      ? "選んだ特徴量のどれかが欠損(未入力・不明)の試合だけを残します"
      : "選んだ特徴量は欠損を許さず、欠損のある試合を除きます。選ばなかった特徴量の欠損は許容します(特徴量を選んでください)"));
    // まとめて選ぶ・解除する
    const bulk = node("div", "mm-filter-chips");
    const all = node("button", "mm-bulk mm-missing-all", "すべて選択");
    all.addEventListener("click", () => onChange({ mode: cur.mode, metrics: defs.map((d) => d.id) }));
    const none = node("button", "mm-bulk mm-missing-none", "すべて解除");
    none.addEventListener("click", () => onChange({ mode: cur.mode, metrics: [] }));
    bulk.append(all, none);
    box.append(bulk);
    const chips = node("div", "mm-filter-chips");
    for (const m of defs) {
      const on = cur.metrics.includes(m.id);
      const b = node("button", `mm-chip mm-missing-metric${on ? " mm-on" : ""}`, m.label);
      b.dataset.metric = m.id;
      b.addEventListener("click", () => onChange({ mode: cur.mode, metrics: on ? cur.metrics.filter((x) => x !== m.id) : [...cur.metrics, m.id] }));
      chips.append(b);
    }
    box.append(chips);
  }
  return box;
}

/** セクションの見出し(大きなタイトルと、一言の説明)。 */
function sectionTitle(title: string, sub: string): HTMLElement {
  const h = node("div", "mm-section-title");
  h.append(node("span", "mm-section-name", title), node("span", "mm-section-sub", sub));
  return h;
}

type LegendItem = [swatch: "green" | "red" | "gray" | "strong" | "dot" | "tri" | "none", text: string];
/** 推移グラフの凡例。棒は直近 n 試合の集計(勝敗色・試合の強調なし)、折れ線は試合ごと(T-0467)。 */
function trendLegendItems(overlay: boolean, kind: "bar" | "line", windowSize: number, smooth = false): LegendItem[] {
  // 均した折れ線(T-0480)
  if (kind === "line" && smooth) return overlay
    ? [["none", `線 = 直近${windowSize}試合の平均(その試合を終わりとする期間)。薄い帯 = 期間内の最小〜最大、横の印 = 中央値`], ["none", "色は特徴量ごと。高さは特徴量ごとに表示期間の最小〜最大を0〜100%にそろえています(小さいほど良い指標は上下反転)。試合ごとの印は付けません"]]
    : [["none", `線 = 直近${windowSize}試合の平均(その試合を終わりとする期間)。薄い帯 = 期間内の最小〜最大、横の印 = 中央値`], ["none", "点にカーソルを載せると実際の値を表示し、押すと期間の最後の試合を開きます。試合ごとの印は付けません。デスなど小さいほど良い指標は、小さい値ほど上に表示します"]];
  if (overlay) return kind === "bar"
    ? [["none", `棒 = 直近${windowSize}試合の平均(その試合を終わりとする期間)。縦線 = 期間内の最小〜最大、横の印 = 中央値`], ["none", "色は特徴量ごと。高さは特徴量ごとに表示期間の最小〜最大を0〜100%にそろえています(小さいほど良い指標は上下反転)。カーソルを載せると実際の値を表示します"]]
    : [["dot", "大きい点・枠線の棒 = アウトパフォーム(その特徴量が平均より標準偏差1つ分以上良い試合)"], ["tri", "逆三角 = アンダーパフォーム(折れ線で、標準偏差1つ分以上悪い試合)"], ["none", "色は特徴量ごと。高さは期間内の最大値を100%にそろえています"]];
  return kind === "bar"
    ? [["gray", `灰の棒 = 直近${windowSize}試合の平均(その試合を終わりとする期間)`], ["none", "縦線 = 期間内の最小〜最大、横の印 = 中央値。カーソルを載せると実際の値を表示します"], ["none", "デスなど小さいほど良い指標は、小さい値ほど上に表示します"]]
    : [["green", "緑 = 勝ち"], ["red", "赤 = 負け"], ["gray", "灰 = 引き分け・結果なし"], ["dot", "大きい点・枠線の棒 = アウトパフォーム(平均より標準偏差1つ分以上良い試合。デス数は少ないほど良い)"], ["tri", "逆三角 = アンダーパフォーム(折れ線で、標準偏差1つ分以上悪い試合)"]];
}

/** 色の凡例(色見本と意味を並べる)。緑・赤の意味を画面に書く。 */
function legend(items: LegendItem[]): HTMLElement {
  const box = node("div", "mm-legend");
  for (const [sw, text] of items) {
    const item = node("span", "mm-legend-item");
    if (sw !== "none") item.append(node("span", `mm-legend-swatch mm-sw-${sw}`, sw === "strong" ? "太" : ""));
    item.append(document.createTextNode(text));
    box.append(item);
  }
  return box;
}

/** 「攻撃 7勝5敗(勝ち 全滅3・爆発4 / 負け 解除2) / 防衛 6勝4敗 / 計 13-9」の形の集計の文章。終わり方の記録があるときだけ内訳を付ける。 */
function roundsSummaryText(rounds: RoundRecord[]): string {
  const s = summarizeRounds(rounds);
  const b = howBreakdown(rounds);
  const list = (c: HowCounts) => (Object.keys(HOW_LABEL) as How[]).filter((h) => (c[h] ?? 0) > 0).map((h) => `${HOW_LABEL[h]}${c[h]}`).join("・");
  const detail = (x: { win: HowCounts; loss: HowCounts }) => {
    const parts = [list(x.win) !== "" ? `勝ち ${list(x.win)}` : "", list(x.loss) !== "" ? `負け ${list(x.loss)}` : ""].filter((p) => p !== "");
    return parts.length > 0 ? `(${parts.join(" / ")})` : "";
  };
  return `攻撃 ${s.atk.w}勝${s.atk.l}敗${detail(b.atk)} / 防衛 ${s.def.w}勝${s.def.l}敗${detail(b.def)} / 計 ${s.total.w}-${s.total.l}`;
}

/** 他のメンバーのスコアボードの表(閲覧モード。メンバーがいなければ何も描かない。REQ-115)。 */
export function renderTeamTable(el: HTMLElement, members: TeamMember[], kind: "team" | "enemy" = "team"): void {
  if (members.length === 0) return;
  const table = node("table", `mm-team${kind === "enemy" ? " mm-enemy" : ""}`);
  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  for (const h of [kind === "enemy" ? "敵" : "メンバー", "エージェント", "PS", "K/D/A", "トレード", "FK", "設置", "解除"]) hr.append(node("th", "", h));
  thead.append(hr);
  const tbody = document.createElement("tbody");
  members.forEach((m, mi) => {
    const unk = new Set(m.unknown ?? []);
    const num = (v: number | undefined, key: string) => (v !== undefined ? String(v) : unk.has(key) ? "不明" : "−");
    const kda = m.k !== undefined && m.d !== undefined && m.a !== undefined ? `${m.k}/${m.d}/${m.a}` : unk.has("k") || unk.has("d") || unk.has("a") ? "不明" : "−";
    const tr = document.createElement("tr");
    const cells = [m.name ?? `${kind === "enemy" ? "敵" : "メンバー"}${mi + 1}`, m.agent ?? (unk.has("agent") ? "不明" : "−"), num(m.ps, "ps"), kda, num(m.trade, "trade"), num(m.fb, "fb"), num(m.plants, "plants"), num(m.defuses, "defuses")];
    for (const t of cells) tr.append(node("td", "", t));
    tbody.append(tr);
  });
  table.append(thead, tbody);
  el.append(table);
}

/** 描き直しの前後でスクロール位置を保つ(中身を消すとブラウザが先頭へ戻すため。REQ-110)。 */
export function keepScroll(el: HTMLElement, draw: () => void): void {
  const top = el.scrollTop;
  const left = el.scrollLeft;
  try {
    draw();
  } finally {
    if (top !== 0) el.scrollTop = top;
    if (left !== 0) el.scrollLeft = left;
  }
}

/** グラフ画面(絞り込み、指標チップ、まとめ、グラフ、一覧表)を描く。 */
export function renderGraphView(el: HTMLElement, points: MatchPoint[], state: GraphViewState, customMetrics: string[], handlers: GraphHandlers): void {
  keepScroll(el, () => drawGraphView(el, points, state, customMetrics, handlers));
}
function drawGraphView(el: HTMLElement, points: MatchPoint[], stateIn: GraphViewState, customMetrics: string[], handlers: GraphHandlers): void {
  const state: GraphViewState = { ...stateIn, metrics: withoutAcs(stateIn.metrics), ...(stateIn.radar ? { radar: { ...stateIn.radar, metrics: withoutAcs(stateIn.radar.metrics) } } : {}) };
  hideTooltip();
  attachFastTooltip(el);
  el.replaceChildren();
  const w = el.clientWidth;
  const wide = w >= 600;
  const root = node("div", `mm-graph ${wide ? "mm-cols-2" : "mm-cols-1"}`);
  el.append(root);
  if (points.length === 0) {
    root.append(node("p", "mm-empty", "まだスコアボードのある試合がありません"));
    const rec = node("button", "mm-record", "試合を記録");
    rec.addEventListener("click", () => handlers.onRecord());
    root.append(rec);
    return;
  }
  // 絞り込みの行
  const filterRow = node("div", "mm-filter");
  const range = document.createElement("select");
  range.className = "mm-range";
  for (const [v, label] of [["all", "すべて"], ["recent", "直近N試合"], ["day", "Dayを指定"]]) {
    const o = document.createElement("option");
    o.value = v;
    o.textContent = label;
    range.append(o);
  }
  range.value = state.filter.range.kind;
  const rangeValue = document.createElement("input");
  rangeValue.type = "number";
  rangeValue.className = "mm-range-value";
  rangeValue.value = String(state.filter.range.kind === "recent" ? state.filter.range.count : state.filter.range.kind === "day" ? state.filter.range.day : 5);
  const emitFilter = () => {
    const n = Number(rangeValue.value) || 1;
    const rangeNext = range.value === "recent" ? { kind: "recent" as const, count: n } : range.value === "day" ? { kind: "day" as const, day: n } : { kind: "all" as const };
    const checked = (cls: string) => Array.from(root.querySelectorAll<HTMLInputElement>(`input.${cls}`)).filter((i) => i.checked).map((i) => i.value);
    handlers.onState({ ...state, filter: { range: rangeNext, agents: checked("mm-agent"), maps: checked("mm-map") } });
  };
  range.addEventListener("change", emitFilter);
  rangeValue.addEventListener("change", emitFilter);
  filterRow.append(range, rangeValue);
  const options = (cls: string, values: string[], selected: string[]) => {
    const box = node("span", `mm-filter-group ${cls}-group`);
    for (const v of values) {
      const label = node("label", "mm-check");
      const input = document.createElement("input");
      input.type = "checkbox";
      input.className = cls;
      input.value = v;
      input.checked = selected.includes(v);
      input.addEventListener("change", emitFilter);
      label.append(input, document.createTextNode(v));
      box.append(label);
    }
    return box;
  };
  const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => x !== undefined && x !== ""))];
  filterRow.append(options("mm-agent", uniq(points.map((p) => p.values.agent)), state.filter.agents), options("mm-map", uniq(points.map((p) => p.values.map)), state.filter.maps));
  root.append(filterRow);
  // 指標のチップ
  const metricDefs = visibleMetrics(points, customMetrics);
  const chips = node("div", "mm-chips");
  for (const m of metricDefs) {
    const on = state.metrics.includes(m.id);
    const chip = node("button", `mm-chip${on ? " mm-on" : ""}`, m.label);
    chip.dataset.metric = m.id;
    chip.addEventListener("click", () => handlers.onState({ ...state, metrics: on ? state.metrics.filter((x) => x !== m.id) : [...state.metrics, m.id] }));
    chips.append(chip);
  }
  root.append(chips);
  const filtered = applyFilter(points, state.filter);
  // まとめの数字
  root.append(summaryBox(filtered, "mm-summary"));
  // グラフ
  const charts = node("div", "mm-charts");
  const chartWidth = w === 0 ? 600 : Math.max(300, wide ? Math.floor(w / 2) - 16 : w - 16);
  for (const id of state.metrics) {
    const label = allMetrics(customMetrics).find((m) => m.id === id)?.label ?? id;
    const kind = state.chartKinds?.[id] ?? "line";
    const card = node("div", "mm-chart-card");
    const head = node("div", "mm-chart-head");
    head.append(node("div", "mm-chart-title", label));
    // 折れ線 ⇄ 棒(REQ-061)
    const toggle = node("button", "mm-kind", kind === "bar" ? "折れ線" : "棒");
    toggle.dataset.metric = id;
    toggle.dataset.kind = kind;
    toggle.addEventListener("click", () => handlers.onState({ ...state, chartKinds: { ...state.chartKinds, [id]: kind === "bar" ? "line" : "bar" } }));
    head.append(toggle);
    card.append(head);
    const holder = node("div", "mm-chart");
    holder.innerHTML = renderChartSvg(buildChartModel(filtered, id, { width: chartWidth, movingAverage: state.movingAverage, kind }));
    card.append(holder);
    charts.append(card);
  }
  charts.addEventListener("click", (e) => {
    const c = (e.target as Element).closest?.("circle[data-path], rect.mm-bar[data-path]") as SVGElement | null;
    if (c) handlers.onOpenMatch(c.getAttribute("data-path") ?? "", Number(c.getAttribute("data-match")));
  });
  root.append(charts);
  // レーダーチャート(REQ-062)
  const radar = state.radar ?? defaultRadar();
  const radarBox = node("div", "mm-radar");
  radarBox.append(node("div", "mm-chart-title", "レーダーチャート"));
  const controls = node("div", "mm-radar-controls");
  const emitRadar = (next: typeof radar) => handlers.onState({ ...state, radar: next });
  for (const m of metricDefs) {
    const label = node("label", "mm-check");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.className = "mm-radar-axis";
    box.value = m.id;
    box.checked = radar.metrics.includes(m.id);
    box.addEventListener("change", () => {
      const next = box.checked ? metricDefs.map((x) => x.id).filter((id) => id === m.id || radar.metrics.includes(id)) : radar.metrics.filter((id) => id !== m.id);
      if (next.length < 3) { box.checked = true; return; } // 軸は3つ以上
      emitRadar({ ...radar, metrics: next });
    });
    label.append(box, document.createTextNode(m.label));
    controls.append(label);
  }
  const recentLabel = node("label", "mm-radar-recent-label");
  recentLabel.append(document.createTextNode("直近"));
  const recent = document.createElement("input");
  recent.type = "number";
  recent.min = "1";
  recent.className = "mm-radar-recent";
  recent.value = String(radar.recent);
  recent.addEventListener("change", () => emitRadar({ ...radar, recent: Math.max(1, Math.floor(Number(recent.value)) || 1) }));
  recentLabel.append(recent, document.createTextNode("試合"));
  const matchLabel = node("label", "mm-radar-match-label");
  matchLabel.append(document.createTextNode("選んだ試合"));
  const matchSel = document.createElement("select");
  matchSel.className = "mm-radar-match";
  for (const [value, text] of [["", "選ばない"], ...filtered.map((p): [string, string] => [`${p.path}#${p.matchNumber}`, p.label])]) {
    const o = document.createElement("option");
    o.value = value;
    o.textContent = text;
    matchSel.append(o);
  }
  matchSel.value = radar.match ?? "";
  matchSel.addEventListener("change", () => emitRadar({ ...radar, match: matchSel.value === "" ? null : matchSel.value }));
  matchLabel.append(matchSel);
  controls.append(recentLabel, matchLabel);
  radarBox.append(controls);
  const radarModel = buildRadarModel(filtered, radar, customMetrics);
  const radarChart = node("div", "mm-radar-chart");
  radarChart.innerHTML = renderRadarSvg(radarModel);
  radarBox.append(radarChart);
  const legend = node("div", "mm-radar-legend");
  for (const s of radarModel.series) legend.append(node("span", `mm-radar-legend-item mm-radar-${s.key}`, s.label));
  radarBox.append(legend);
  root.append(radarBox);
  // 一覧表
  let sortKey: SortKey = "match";
  let asc = false;
  const table = node("table", "mm-table");
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  const tbody = document.createElement("tbody");
  const columns = TABLE_COLUMNS.filter((c) => c.key !== "acs");
  const stats = Object.fromEntries(columns.flatMap((c) => (c.metric ? [[c.metric, metricStats(filtered, c.metric)]] : [])));
  const fill = () => {
    tbody.replaceChildren();
    for (const p of sortPoints(filtered, sortKey, asc)) {
      const tr = document.createElement("tr");
      tr.addEventListener("click", () => handlers.onOpenMatch(p.path, p.matchNumber));
      for (const c of columns) {
        const td = node("td", "", c.cell(p));
        if (c.key === "diff") styleDiffCell(td, scoreDiffOf(p));
        if (c.metric) {
          td.dataset.metric = c.metric;
          styleToneCell(td, classifyCell(metricValue(p, c.metric), stats[c.metric], LOWER_IS_BETTER.includes(c.metric)));
          if (isUnderperform(metricValue(p, c.metric), stats[c.metric], LOWER_IS_BETTER.includes(c.metric))) td.classList.add("mm-cell-under");
        }
        tr.append(td);
      }
      tbody.append(tr);
    }
  };
  for (const c of columns) {
    const th = node("th", "", c.label);
    th.dataset.sort = c.key;
    th.addEventListener("click", () => {
      asc = sortKey === c.key ? !asc : true;
      sortKey = c.key;
      fill();
    });
    headRow.append(th);
  }
  thead.append(headRow);
  table.append(thead, tbody);
  fill();
  root.append(table);
}

/** 設定画面を描く。変更のたびに onChange を呼ぶ。 */
export interface SettingsHooks {
  /** 特徴量の名前を変えたとき(保存済みの設定やノートの値を新しい名前に移すため。T-0323 で追加)。 */
  onRenameMetric?(kind: "custom" | "derived", from: string, to: string): void;
}
export function renderSettings(el: HTMLElement, settings: PluginSettings, onChange: (next: PluginSettings) => void, hooks: SettingsHooks = {}, editing: { kind: "custom" | "derived"; name: string } | null = null): void {
  let cur = settings;
  const apply = (next: PluginSettings, rerender = false) => {
    cur = next;
    onChange(cur);
    if (rerender) renderSettings(el, cur, onChange, hooks);
  };
  const edit = (kind: "custom" | "derived", name: string | null) => renderSettings(el, cur, onChange, hooks, name === null ? null : { kind, name });
  el.replaceChildren();
  const root = node("div", "mm-settings");
  const row = (label: string, control: HTMLElement) => {
    const r = node("label", "mm-setting");
    r.append(node("span", "mm-setting-label", label), control);
    return r;
  };
  const folder = document.createElement("input");
  folder.name = "folder";
  folder.value = cur.folder;
  folder.addEventListener("change", () => apply({ ...cur, folder: folder.value }));
  root.append(row("保存先フォルダ", folder));
  // ステージのキャンバス・ベストプラクティス(T-0345)
  const textSetting = (name: string, label: string, key: "canvasFolder" | "bestPracticeFolder", note: string) => {
    const input = document.createElement("input");
    input.name = name;
    input.value = cur[key];
    input.addEventListener("change", () => apply({ ...cur, [key]: input.value.trim() === "" ? defaultSettings()[key] : input.value.trim() }));
    const r = row(label, input);
    r.append(node("span", "mm-derived-hint", note));
    root.append(r);
  };
  // お気に入りのエージェント: 試合の記録で最初から選択される(T-0387)
  const favSel = document.createElement("select");
  favSel.name = "favoriteAgent";
  for (const name of ["", ...optionsWithCurrent(cur.agents, cur.favoriteAgent)]) {
    const o = document.createElement("option");
    o.value = name;
    o.textContent = name === "" ? "なし(前の試合のエージェント)" : name;
    favSel.append(o);
  }
  favSel.value = cur.favoriteAgent;
  favSel.addEventListener("change", () => apply({ ...cur, favoriteAgent: favSel.value }));
  const favRow = row("お気に入りのエージェント", favSel);
  favRow.append(node("span", "mm-derived-hint", "試合の記録で、エージェントを最初から選択します(一覧は下の「エージェント」で編集)"));
  root.append(favRow);
  const formatSel = document.createElement("select");
  formatSel.name = "stageFormat";
  for (const [v, label] of [["excalidraw", "Excalidraw(マップの上に描ける。Excalidraw プラグインが必要)"], ["canvas", "Canvas(Obsidian 標準)"]]) {
    const o = document.createElement("option");
    o.value = v;
    o.textContent = label;
    formatSel.append(o);
  }
  formatSel.value = cur.stageFormat;
  formatSel.addEventListener("change", () => apply({ ...cur, stageFormat: formatSel.value === "canvas" ? "canvas" : "excalidraw" }));
  root.append(row("ステージのページの形式", formatSel));
  textSetting("canvasFolder", "ステージのキャンバスのフォルダ", "canvasFolder", "マップごとのキャンバス・画像・定点と基本戦術のメモを置きます");
  textSetting("bestPracticeFolder", "ベストプラクティスのフォルダ", "bestPracticeFolder", "共通とピック(エージェント)のメモを置きます");

  const metrics = node("div", "mm-setting-metrics");
  cur.customMetrics.forEach((name, i) => {
    const line = node("div", "mm-metric-row");
    if (editing?.kind === "custom" && editing.name === name) {
      // 名前の編集(ノートに書いてある値も新しい名前に移す)
      const input = document.createElement("input");
      input.className = "mm-metric-edit-name";
      input.value = name;
      const err = node("div", "mm-metric-edit-error mm-error", "");
      const save = node("button", "mm-metric-save", "保存");
      save.addEventListener("click", () => {
        const r = renameCustom(cur, name, input.value);
        if (r.error !== null) { err.textContent = r.error; return; }
        const to = input.value.trim();
        apply(r.settings);
        if (to !== name) hooks.onRenameMetric?.("custom", name, to);
        edit("custom", null);
      });
      const cancel = node("button", "mm-metric-cancel", "キャンセル");
      cancel.addEventListener("click", () => edit("custom", null));
      line.append(input, save, cancel, node("div", "mm-metric-edit-note mm-derived-hint", "名前を変えると、ノートの scoreboard に書いてあるこの特徴量の値と、ダッシュボード・グラフの保存設定も新しい名前に書き換えます。"), err);
      metrics.append(line);
      return;
    }
    const editBtn = node("button", "mm-metric-edit", "編集");
    editBtn.addEventListener("click", () => edit("custom", name));
    const del = node("button", "mm-remove-metric", "削除");
    del.addEventListener("click", () => apply({ ...cur, customMetrics: cur.customMetrics.filter((_, j) => j !== i) }, true));
    line.append(node("span", "mm-metric-name", name), editBtn, del);
    metrics.append(line);
  });
  const newMetric = document.createElement("input");
  newMetric.className = "mm-new-metric";
  newMetric.placeholder = "追加の指標の名前";
  const addMetric = node("button", "mm-add-metric", "追加");
  addMetric.addEventListener("click", () => {
    const name = newMetric.value.trim();
    if (name !== "" && !cur.customMetrics.includes(name)) apply({ ...cur, customMetrics: [...cur.customMetrics, name] }, true);
  });
  metrics.append(newMetric, addMetric);
  root.append(row("追加の指標", metrics));

  // 計算で作る特徴量(REQ-105): 名前と式を定義する。式が書けていなければ理由を出して追加しない
  const derived = node("div", "mm-setting mm-derived");
  derived.dataset.derived = "";
  derived.append(node("span", "mm-setting-label", "計算で作る特徴量"));
  for (const d of cur.derivedMetrics) {
    const line = node("div", "mm-derived-row");
    if (editing?.kind === "derived" && editing.name === d.name) {
      // 名前と式の編集
      const eName = document.createElement("input");
      eName.className = "mm-derived-edit-name";
      eName.value = d.name;
      const eFormula = document.createElement("input");
      eFormula.className = "mm-derived-edit-formula";
      eFormula.value = d.formula;
      const eErr = node("div", "mm-derived-error mm-error", "");
      const save = node("button", "mm-derived-save", "保存");
      save.addEventListener("click", () => {
        const r = updateDerived(cur, d.name, eName.value, eFormula.value);
        if (r.error !== null) { eErr.textContent = r.error; return; }
        const to = eName.value.trim();
        apply(r.settings);
        if (to !== d.name) hooks.onRenameMetric?.("derived", d.name, to);
        edit("derived", null);
      });
      const cancel = node("button", "mm-derived-cancel", "キャンセル");
      cancel.addEventListener("click", () => edit("derived", null));
      line.append(eName, eFormula, save, cancel, eErr);
      derived.append(line);
      continue;
    }
    const editBtn = node("button", "mm-derived-edit", "編集");
    editBtn.addEventListener("click", () => edit("derived", d.name));
    const del = node("button", "mm-derived-remove", "削除");
    del.addEventListener("click", () => apply(removeDerived(cur, d.name), true));
    line.append(node("span", "mm-derived-name-text", d.name), node("span", "mm-derived-formula-text", d.formula), editBtn, del);
    derived.append(line);
  }
  const dName = document.createElement("input");
  dName.className = "mm-derived-name";
  dName.placeholder = "名前(例: KA/D)";
  const dFormula = document.createElement("input");
  dFormula.className = "mm-derived-formula";
  dFormula.placeholder = "式(例: (k+a)/d)";
  const dError = node("div", "mm-derived-error mm-error", "");
  const dAdd = node("button", "mm-derived-add", "追加");
  dAdd.addEventListener("click", () => {
    const r = addDerived(cur, dName.value, dFormula.value);
    if (r.error !== null) {
      dError.textContent = r.error;
      return;
    }
    apply(r.settings, true);
  });
  derived.append(dName, dFormula, dAdd, dError);
  derived.append(node("div", "mm-derived-hint", `式で使える名前: ${formulaNames(cur.customMetrics).join("、")}。四則演算(+ - * /)とかっこが使えます。`));
  root.append(derived);

  const ma = document.createElement("input");
  ma.type = "checkbox";
  ma.name = "movingAverage";
  ma.checked = cur.movingAverage;
  ma.addEventListener("change", () => apply({ ...cur, movingAverage: ma.checked }));
  root.append(row("グラフに移動平均(直近5試合)を重ねる", ma));

  const instruction = document.createElement("textarea");
  instruction.name = "instruction";
  instruction.value = cur.instruction;
  instruction.addEventListener("change", () => apply({ ...cur, instruction: instruction.value }));
  root.append(row("AI への依頼文", instruction));

  const optionSection = (key: OptionKey, title: string) => {
    const sec = node("div", "mm-setting-options");
    sec.dataset.options = key;
    sec.append(node("div", "mm-setting-step-title", title));
    cur[key].forEach((name, i) => {
      const line = node("div", "mm-option-row");
      const up = node("button", "mm-option-up", "↑");
      up.addEventListener("click", () => apply(moveOption(cur, key, name, i - 1), true));
      const down = node("button", "mm-option-down", "↓");
      down.addEventListener("click", () => apply(moveOption(cur, key, name, i + 1), true));
      const del = node("button", "mm-option-remove", "削除");
      del.addEventListener("click", () => apply(removeOption(cur, key, name), true));
      line.append(node("span", "mm-option-name", name), up, down, del);
      sec.append(line);
    });
    const input = document.createElement("input");
    input.className = "mm-option-new";
    input.placeholder = "追加する名前";
    const add = node("button", "mm-option-add", "追加");
    add.addEventListener("click", () => {
      const next = addOption(cur, key, input.value);
      if (next[key].length !== cur[key].length) apply(next, true);
    });
    const reset = node("button", "mm-option-reset", "初期値に戻す");
    reset.addEventListener("click", () => apply(resetOptions(cur, key), true));
    sec.append(input, add, reset);
    root.append(sec);
  };
  optionSection("agents", "エージェントの一覧");
  optionSection("maps", "マップの一覧");

  for (const t of cur.templates) {
    const sec = node("div", "mm-setting-step");
    sec.dataset.step = t.step;
    sec.append(node("div", "mm-setting-step-title", t.heading));
    for (const f of t.fields) {
      const line = node("div", "mm-field-row");
      const name = document.createElement("input");
      name.className = "mm-field-name";
      name.value = f.label;
      name.addEventListener("change", () => apply(renameField(cur, t.step, f.id, name.value)));
      const idx = t.fields.findIndex((x) => x.id === f.id);
      const up = node("button", "mm-up", "↑");
      up.addEventListener("click", () => apply(moveField(cur, t.step, f.id, idx - 1), true));
      const down = node("button", "mm-down", "↓");
      down.addEventListener("click", () => apply(moveField(cur, t.step, f.id, idx + 1), true));
      const del = node("button", "mm-del", "削除");
      del.addEventListener("click", () => apply(removeField(cur, t.step, f.id), true));
      line.append(name, up, down, del);
      sec.append(line);
    }
    const add = node("button", "mm-add-field", "＋欄を追加");
    add.addEventListener("click", () => apply(addField(cur, t.step, "新しい欄", "text"), true));
    sec.append(add);
    root.append(sec);
  }
  const reset = node("button", "mm-reset", "入力欄を初期値に戻す");
  reset.addEventListener("click", () => apply(resetTemplates(cur), true));
  root.append(reset);
  el.append(root);
}

export interface DayFormHandlers {
  onChange(fields: WizardState["fields"]): void;
  onSave(): void;
  /** 参考の本文をマークダウンとして描く(Obsidian の MarkdownRenderer。なければテキストのまま。T-0305 で追加)。 */
  renderMarkdown?(el: HTMLElement, text: string): void;
  /** プレーヤーレベル(Day の終わりに記入。分析の画面だけ。level はいまの値、onLevel は入力した文字。T-0391 で追加) */
  level?: number | null;
  onLevel?(raw: string): void;
}
/** Day のブリーフィング・分析の入力画面(隣に参考の欄)。 */
export function renderDayForm(el: HTMLElement, kind: "briefing" | "analysis", templates: StepTemplate[], fields: WizardState["fields"], references: DayReference[], handlers: DayFormHandlers): void {
  el.replaceChildren();
  const root = node("div", "mm-day-form mm-wizard");
  const ref = node("div", "mm-day-reference");
  if (references.length === 0) ref.append(node("p", "mm-day-ref-empty", "参考にできる記録はまだありません"));
  for (const r of references) {
    const item = node("div", "mm-day-ref-item");
    const text = node("div", "mm-day-ref-text", handlers.renderMarkdown ? "" : r.text);
    if (handlers.renderMarkdown) {
      text.classList.add("mm-day-ref-rendered");
      handlers.renderMarkdown(text, r.text);
    }
    item.append(node("div", "mm-label", r.title), text);
    ref.append(item);
  }
  const body = node("div", "mm-day-fields");
  const tpl = templates.find((t) => t.step === kind);
  body.append(node("h3", "mm-day-title", tpl?.heading ?? (kind === "briefing" ? "ブリーフィング" : "分析")));
  if (kind === "analysis") {
    const box = node("div", "mm-level-box");
    box.append(node("div", "mm-level-label", "プレーヤーレベル(Day の終わりの時点)"));
    const input = document.createElement("input");
    input.name = "level";
    input.type = "text";
    input.inputMode = "numeric";
    input.placeholder = "例: 45";
    input.value = handlers.level == null ? "" : String(handlers.level);
    input.addEventListener("input", () => handlers.onLevel?.(input.value));
    box.append(input, node("div", "mm-level-note", "ダッシュボードの「レベルの推移」に出ます。空のままなら記録しません"));
    body.append(box);
  }
  renderFieldBoxes(body, tpl, fields, (next) => handlers.onChange(next));
  const save = node("button", "mm-save", "保存");
  save.addEventListener("click", () => handlers.onSave());
  body.append(save);
  root.append(ref, body);
  el.append(root);
}

export interface DashboardContext { customMetrics: string[]; derived: DerivedDef[]; /** Day ごとのプレーヤーレベル(T-0391 で追加) */ levels?: LevelEntry[] }
export interface DashboardHandlers {
  onState(next: DashboardState): void;
  onOpenMatch(path: string, matchNumber: number): void;
  onRecord(): void;
}
/** ダッシュボード画面(絞り込み・まとめ・棒グラフ・ヒートマップ・色分けの表)を描く。 */
/** 成績の絞り込みの選択肢(ダッシュボードと一覧表。除くは T-0469 で追加)。 */
const PERFORMANCE_CHOICES = [["all", "すべて"], ["out", "アウトパフォームのみ"], ["under", "アンダーパフォームのみ"], ["exclude-out", "アウトパフォームを除く"], ["exclude-under", "アンダーパフォームを除く"]] as const;
/** 指標リストの開閉・検索語・最後に操作した指標。選ぶたびに描き直しても複数選択を続けられるよう、描画先ごとに保つ(T-0467)。 */
const metricMenuUi = new WeakMap<HTMLElement, { open: boolean; query: string; focus?: string }>();
export function renderDashboard(el: HTMLElement, points: MatchPoint[], state: DashboardState, ctx: DashboardContext, handlers: DashboardHandlers): void {
  keepScroll(el, () => drawDashboard(el, points, state, ctx, handlers));
}
function drawDashboard(el: HTMLElement, points: MatchPoint[], stateIn: DashboardState, ctx: DashboardContext, handlers: DashboardHandlers): void {
  const state: DashboardState = { ...stateIn, trend: { ...stateIn.trend, metrics: withoutAcs(stateIn.trend.metrics) }, heatmap: { ...stateIn.heatmap, metrics: withoutAcs(stateIn.heatmap.metrics) }, table: { ...stateIn.table, metrics: withoutAcs(stateIn.table.metrics) } };
  hideTooltip();
  attachFastTooltip(el);
  el.replaceChildren();
  const root = node("div", "mm-dashboard");
  el.append(root);
  if (points.length === 0) {
    root.append(node("p", "mm-empty", "まだスコアボードのある試合がありません"));
    const rec = node("button", "mm-record", "試合を記録");
    rec.addEventListener("click", () => handlers.onRecord());
    root.append(rec);
    return;
  }
  const custom = [...new Set([...ctx.customMetrics, ...ctx.derived.map((d) => d.name)])];
  const all = applyDerived(points, ctx.derived, ctx.customMetrics);
  const filtered = applyDashboardFilter(all, state.filter, state.trend.metrics);
  const defs = visibleMetrics(points, custom);
  const emit = (next: Partial<DashboardState>) => handlers.onState({ ...state, ...next });
  const w = el.clientWidth;
  // テンプレート(推移・ヒートマップ)と分析設定(ページ全体)。空になったらキーごと消す
  const setTemplates = (kind: "trend" | "heatmap", list: NamedView<never>[]) => {
    const next = { ...(state.templates ?? {}), [kind]: list.length > 0 ? list : undefined };
    if (list.length === 0) delete (next as Record<string, unknown>)[kind];
    emit({ templates: Object.keys(next).length > 0 ? (next as DashboardState["templates"]) : undefined } as Partial<DashboardState>);
  };
  const setPresets = (list: NamedView<DashboardView>[]) => emit({ presets: list.length > 0 ? list : undefined });

  // 絞り込み(期間・ピック・ステージ・成績)。ラベル付きの行に、押して切り替えるチップを並べる(REQ-113)
  const filterBox = node("div", "mm-filter mm-filter-panel");
  const f = state.filter;
  const performance = f.performance ?? "all";
  const emitFilter = (next: Partial<Filter>) => emit({ filter: { ...f, performance, ...next } });
  const days = all.map((p) => p.day);
  const dayMin = days.length === 0 ? 1 : Math.min(...days);
  const dayMax = days.length === 0 ? 1 : Math.max(...days);
  filterBox.append(templateBar("preset", "分析設定", (state.presets ?? []).map((p) => p.name), {
    apply: (name) => { const p = state.presets?.find((x) => x.name === name); if (p) emit(cloneJson(p.value)); },
    remove: (name) => setPresets((state.presets ?? []).filter((x) => x.name !== name)),
    save: (name) => setPresets(upsertNamed(state.presets, name, { filter: state.filter, trend: state.trend, heatmap: state.heatmap, table: state.table })),
  }));
  const head = node("div", "mm-filter-head");
  head.append(node("span", "mm-filter-count", `${filtered.length} / 全${all.length}試合`));
  const reset = node("button", "mm-filter-reset", "条件をリセット");
  reset.addEventListener("click", () => emit({ filter: { range: { kind: "all" }, agents: [], maps: [], performance: "all" } }));
  head.append(reset);
  filterBox.append(head);
  const filterRow = (key: string, title: string) => {
    const row = node("div", "mm-filter-row");
    row.dataset.row = key;
    row.append(node("span", "mm-filter-label", title));
    const body = node("div", "mm-filter-chips");
    row.append(body);
    filterBox.append(row);
    return body;
  };
  const filterChip = (body: HTMLElement, label: string, on: boolean, attr: [string, string], onClick: () => void) => {
    const chip = node("button", `mm-chip${on ? " mm-on" : ""}`, label);
    chip.dataset[attr[0]] = attr[1];
    chip.addEventListener("click", onClick);
    body.append(chip);
    return chip;
  };
  const numInput = (cls: string, value: number, onChange: (n: number) => void) => {
    const i = document.createElement("input");
    i.type = "number";
    i.className = cls;
    i.min = "1";
    i.value = String(value);
    i.addEventListener("change", () => onChange(Math.max(1, Math.floor(Number(i.value)) || 1)));
    return i;
  };
  // 期間
  const period = filterRow("period", "期間");
  const r = f.range;
  const kind = r.kind === "day" ? "days" : r.kind;
  filterChip(period, "すべて", kind === "all", ["range", "all"], () => emitFilter({ range: { kind: "all" } }));
  filterChip(period, "直近N試合", kind === "recent", ["range", "recent"], () => emitFilter({ range: { kind: "recent", count: 5 } }));
  filterChip(period, "Dayの範囲", kind === "days", ["range", "days"], () => emitFilter({ range: { kind: "days", from: dayMin, to: dayMax } }));
  if (r.kind === "recent") {
    period.append(numInput("mm-range-value", r.count, (n) => emitFilter({ range: { kind: "recent", count: n } })), document.createTextNode("試合"));
  }
  if (r.kind === "days") {
    period.append(
      numInput("mm-days-from", r.from, (n) => emitFilter({ range: { kind: "days", from: n, to: r.to } })),
      document.createTextNode("〜"),
      numInput("mm-days-to", r.to, (n) => emitFilter({ range: { kind: "days", from: r.from, to: n } })),
    );
  }
  // ピック(エージェント)・ステージ(マップ)。押すごとに選択を入れ替える(複数可)
  const uniq = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => x !== undefined && x !== ""))];
  const toggleIn = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const pick = filterRow("pick", "ピック");
  for (const a of uniq(all.map((p) => p.values.agent))) filterChip(pick, a, f.agents.includes(a), ["value", a], () => emitFilter({ agents: toggleIn(f.agents, a) }));
  const modeRow = filterRow("mode", "スタイル");
  for (const m of uniq(all.map((p) => p.values.mode))) filterChip(modeRow, m, (f.modes ?? []).includes(m), ["value", m], () => emitFilter({ modes: toggleIn(f.modes ?? [], m) }));
  const stage = filterRow("stage", "ステージ");
  for (const m of uniq(all.map((p) => p.values.map))) filterChip(stage, m, f.maps.includes(m), ["value", m], () => emitFilter({ maps: toggleIn(f.maps, m) }));
  // 結果(勝ち・負け・引き分け。複数選択)
  const resultRow = filterRow("result", "結果");
  for (const [v, label] of RESULT_CHOICES) {
    const cur = f.results ?? [];
    filterChip(resultRow, label, cur.includes(v), ["result", v], () => {
      const next = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
      const { results: _drop, ...rest } = f;
      emit({ filter: { ...rest, performance, ...(next.length > 0 ? { results: next } : {}) } });
    });
  }
  // 条件(どの特徴量でも。例: 手入力の特徴量 AFK ≠ 1 で、AFK のあった試合を外れ値として除外)
  const condDefs = [...defs, { id: WIN_METRIC, label: metricLabel(WIN_METRIC) }, ...categoryMetrics(all)];
  const condRow = filterRow("cond", "条件");
  condRow.append(conditionEditor(f.conditions ?? [], condDefs, (next) => {
    const { conditions: _drop, ...rest } = f;
    emit({ filter: { ...rest, performance, ...(next.length > 0 ? { conditions: next } : {}) } });
  }));
  // 欠損値(選んだ特徴量が欠損の試合だけ/そろっている試合だけ)
  filterRow("missing", "欠損値").append(missingEditor(f.missing, condDefs, (next) => {
    const { missing: _drop, ...rest } = f;
    emit({ filter: { ...rest, performance, ...(next ? { missing: next } : {}) } });
  }));
  // 成績(選んでいる推移の特徴量で、その試合より前の全試合を基準に判定する。T-0469)
  const perf = filterRow("perf", "成績");
  for (const [v, label] of PERFORMANCE_CHOICES) {
    filterChip(perf, label, performance === v, ["perf", v], () => emitFilter({ performance: v }));
  }
  const basis = state.trend.metrics.map((id) => metricLabel(id, custom)).join("・");
  perf.append(node("span", "mm-filter-note", basis === "" ? "判定する特徴量を推移で選んでください" : `判定: ${basis}(その試合より前の全試合の平均との差を標準偏差で数えて足し引きし、合計が +1 を超えればアウト、-1 を下回ればアンダー。最初の20試合は判定対象外で、「除く」では残ります)`));
  filterBox.prepend(sectionTitle("絞り込み", "分析する試合を選びます。まとめ・推移・ヒートマップに効きます"));

  // まとめ
  const summaryEl = summaryBox(filtered, "mm-dash-summary");
  summaryEl.prepend(sectionTitle("成績のまとめ", "絞り込んだ試合全体の平均です"));
  summaryEl.append(legend([["green", "緑の ▲ = 直近5試合の平均が全体の平均より上"], ["red", "赤の ▼ = 直近5試合の平均が全体の平均より下(6試合以上あるとき)"]]));
  root.append(summaryEl, filterBox); // まとめを上、絞り込みをその下に置く

  // プレーヤーレベルの推移(Day ごと。絞り込みの対象外。T-0391)
  const levelBox = node("div", "mm-dash-level");
  levelBox.append(sectionTitle("レベルの推移", "Day の終わりに記入したプレーヤーレベルの変化"));
  const levels = ctx.levels ?? [];
  if (levels.length === 0) {
    levelBox.append(node("p", "mm-level-empty", "まだ記録がありません。「Dayの分析を書く」の画面でレベルを記入すると、ここに推移が出ます"));
  } else {
    const holder = node("div", "mm-chart");
    holder.innerHTML = renderChartSvg(buildChartModel(levelPoints(levels), LEVEL_METRIC, { width: w === 0 ? 600 : Math.max(300, w - 16), movingAverage: false, kind: "line" }));
    levelBox.append(holder);
  }
  root.append(levelBox);

  // 特徴量ごとの棒グラフ(並べる・重ね合わせ)
  const trend = node("div", "mm-dash-trend");
  trend.append(sectionTitle("特徴量ごとの推移", (state.trend.kind ?? "bar") === "bar"
    ? `各試合までの直近${state.trend.windowSize ?? 5}試合の平均と、その期間の最小・最大・中央値`
    : state.trend.smooth === true
      ? `各試合までの直近${state.trend.windowSize ?? 5}試合の平均の線と、その期間の最小〜最大の帯・中央値`
      : "試合ごとの値の変化。平均より大きく良かった試合を強調します"));
  const windowInput = node("input", "mm-trend-window") as HTMLInputElement;
  windowInput.type = "number";
  windowInput.setAttribute("aria-label", "平均する試合数");
  windowInput.value = String(state.trend.windowSize ?? 5);
  windowInput.min = "1";
  windowInput.step = "1";
  const windowError = node("span", "mm-trend-window-error");
  windowError.setAttribute("role", "status");
  windowInput.addEventListener("change", () => {
    const value = Number(windowInput.value);
    if (Number.isInteger(value) && value > 0) { windowError.textContent = ""; emit({ trend: { ...state.trend, windowSize: value } }); }
    else windowError.textContent = "1以上の整数を入力してください";
  });
  const metricButton = node("button", "mm-trend-metric-button", "表示する指標");
  metricButton.setAttribute("aria-label", "表示する指標");
  metricButton.setAttribute("aria-expanded", "false");
  const windowLabel = node("label", "mm-trend-window-label", "平均する試合数");
  windowLabel.append(windowInput);
  const controls = node("div", "mm-trend-controls");
  controls.append(windowLabel, windowError, metricButton);
  trend.append(controls);
  const ui = metricMenuUi.get(el) ?? { open: false, query: "" };
  metricMenuUi.set(el, ui);
  const menu = node("div", "mm-trend-metric-menu");
  menu.hidden = !ui.open;
  metricButton.setAttribute("aria-expanded", String(ui.open));
  const search = node("input", "mm-trend-metric-search") as HTMLInputElement;
  search.type = "search";
  search.setAttribute("aria-label", "指標を検索");
  search.value = ui.query;
  const chips = node("div", "mm-chips mm-trend-metric-list");
  for (const m of defs) {
    const on = state.trend.metrics.includes(m.id);
    const chip = node("button", `mm-chip${on ? " mm-on" : ""}`, m.label);
    chip.dataset.metric = m.id;
    chip.setAttribute("aria-pressed", String(on));
    chip.addEventListener("click", () => { ui.focus = m.id; emit({ trend: { ...state.trend, metrics: on ? state.trend.metrics.filter((x) => x !== m.id) : [...state.trend.metrics, m.id] } }); });
    chips.append(chip);
  }
  const applySearch = () => {
    const query = search.value.trim().toLocaleLowerCase();
    chips.querySelectorAll<HTMLButtonElement>("button").forEach((chip) => { chip.hidden = !(chip.textContent ?? "").toLocaleLowerCase().includes(query); });
  };
  applySearch();
  search.addEventListener("input", () => { ui.query = search.value; applySearch(); });
  const setOpen = (open: boolean) => {
    ui.open = open;
    menu.hidden = !open;
    metricButton.setAttribute("aria-expanded", String(open));
  };
  metricButton.addEventListener("click", () => {
    setOpen(menu.hidden);
    if (!menu.hidden) search.focus();
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { setOpen(false); metricButton.focus(); }
  });
  if (ui.open) {
    // 描き直したあとも、最後に選んだ指標(なければ検索欄)にフォーカスを戻す
    const target = (ui.focus ? chips.querySelector<HTMLButtonElement>(`button[data-metric="${CSS.escape(ui.focus)}"]`) : null) ?? search;
    queueMicrotask(() => target.focus({ preventScroll: true }));
  }
  menu.append(search, chips);
  trend.append(menu);
  const toggle = node("button", "mm-overlay-toggle", state.trend.overlay ? "並べる" : "重ね合わせ");
  toggle.addEventListener("click", () => emit({ trend: { ...state.trend, overlay: !state.trend.overlay } }));
  const trendKind = state.trend.kind ?? "bar";
  const kindBox = node("span", "mm-kind-group");
  for (const [k, label] of [["bar", "棒グラフ"], ["line", "折れ線グラフ"]] as const) {
    const b = node("button", `mm-kind-toggle${trendKind === k ? " mm-on" : ""}`, label);
    b.dataset.kind = k;
    b.addEventListener("click", () => emit({ trend: { ...state.trend, kind: k } }));
    kindBox.append(b);
  }
  const trendTools = node("div", "mm-trend-tools");
  trendTools.append(kindBox, toggle);
  // 折れ線の均し(直近 n 試合の平均。T-0480)。折れ線のときだけ出す
  if (trendKind === "line") {
    const smooth = state.trend.smooth === true;
    const smoothBtn = node("button", `mm-smooth-toggle${smooth ? " mm-on" : ""}`, "均す");
    smoothBtn.setAttribute("aria-label", "均す");
    smoothBtn.setAttribute("aria-pressed", String(smooth));
    smoothBtn.title = "直近の試合数の平均で線を均します(最小〜最大の帯と中央値つき)";
    smoothBtn.addEventListener("click", () => emit({ trend: { ...state.trend, smooth: !smooth } }));
    trendTools.append(smoothBtn);
  }
  trend.append(trendTools);
  trend.append(templateBar("trend", "テンプレート", (state.templates?.trend ?? []).map((t) => t.name), {
    apply: (name) => { const t = state.templates?.trend?.find((x) => x.name === name); if (t) emit({ trend: cloneJson(t.value) }); },
    remove: (name) => setTemplates("trend", (state.templates?.trend ?? []).filter((x) => x.name !== name) as NamedView<never>[]),
    save: (name) => setTemplates("trend", upsertNamed(state.templates?.trend, name, state.trend) as NamedView<never>[]),
  }));
  trend.append(legend(trendLegendItems(state.trend.overlay, trendKind, state.trend.windowSize ?? 5, state.trend.smooth === true)));
  const chartWidth = w === 0 ? 600 : Math.max(300, w - 16);
  // 棒は常に、折れ線は均すときだけ、直近 n 試合で集計する(T-0480)
  const aggregated = trendKind === "bar" || state.trend.smooth === true;
  if (state.trend.metrics.length === 0) {
    trend.append(node("p", "mm-empty", "特徴量を選んでください"));
  } else if (state.trend.overlay) {
    const box = node("div", "mm-overlay");
    box.innerHTML = renderOverlaySvg(buildOverlayModel(filtered, state.trend.metrics, { width: chartWidth, kind: trendKind, highlight: true, history: all, ...(aggregated ? { windowSize: state.trend.windowSize ?? 5 } : {}) }, custom));
    trend.append(box);
  } else {
    const charts = node("div", "mm-charts");
    for (const id of state.trend.metrics) {
      const card = node("div", "mm-chart-card");
      card.dataset.metric = id;
      card.append(node("div", "mm-chart-title", defs.find((m) => m.id === id)?.label ?? id));
      const holder = node("div", "mm-chart");
      holder.innerHTML = renderChartSvg(buildChartModel(filtered, id, { width: chartWidth, movingAverage: false, kind: trendKind, highlight: true, history: all, ...(aggregated ? { windowSize: state.trend.windowSize ?? 5 } : {}) }));
      card.append(holder);
      charts.append(card);
    }
    trend.append(charts);
  }
  // 関連の強調: 線(重ね合わせ)かグラフ(並べる)にカーソルを載せると、ほかの特徴量を相関の絶対値に比例して薄くする(REQ-119)
  trend.append(node("div", "mm-filter-note", "線やグラフにカーソルを載せると、相関の強い特徴量ほど濃く、弱いほど薄く表示されます(最小12%)"));
  const related = correlationMatrix(filtered, state.trend.metrics, custom);
  const dim = (metric: string | null) => {
    const o = metric === null ? {} : relatedOpacity(related, metric);
    trend.querySelectorAll<HTMLElement>("[data-metric]").forEach((n) => {
      const v = o[n.dataset.metric ?? ""];
      if (n instanceof HTMLElement) n.style.opacity = v === undefined ? "" : String(v);
      else (n as unknown as SVGElement).style.opacity = v === undefined ? "" : String(v);
    });
  };
  const metricAt = (e: Event) => (e.target as Element).closest?.("[data-metric]")?.getAttribute("data-metric") ?? null;
  trend.addEventListener("mouseover", (e) => dim(metricAt(e)));
  trend.addEventListener("mouseout", (e) => { if (metricAt(e) !== null) dim(null); });
  trend.addEventListener("click", (e) => {
    const c = (e.target as Element).closest?.("rect.mm-bar[data-path], rect.mm-bar-hit[data-path], rect.mm-overlay-bar[data-path], rect.mm-overlay-hit[data-path], circle.mm-dot[data-path], polygon.mm-tri[data-path], polygon.mm-overlay-tri[data-path], circle.mm-dot-ring[data-path], circle.mm-overlay-dot[data-path], circle.mm-overlay-dot-ring[data-path]") as SVGElement | null;
    if (c) handlers.onOpenMatch(c.getAttribute("data-path") ?? "", Number(c.getAttribute("data-match")));
  });
  root.append(trend);

  // 相関のヒートマップ
  const heat = node("div", "mm-dash-heatmap");
  heat.append(sectionTitle("特徴量どうしの相関(ヒートマップ)", "どの特徴量が一緒に動くか(ピアソンの相関係数 r)"));
  // 選択肢: スコア(数値の特徴量)・勝敗・ピック・ステージ。ピックとステージは期間の絞り込み前の試合から自動で出す。
  const heatDefs = [
    ...defs.map((m) => ({ ...m, group: "score" })),
    { id: WIN_METRIC, label: metricLabel(WIN_METRIC), group: "result" },
    ...categoryMetrics(all).map((m) => ({ ...m, group: m.id.startsWith("agent:") ? "pick" : "stage" })),
  ];
  heat.append(templateBar("heatmap", "テンプレート", (state.templates?.heatmap ?? []).map((t) => t.name), {
    apply: (name) => { const t = state.templates?.heatmap?.find((x) => x.name === name); if (t) emit({ heatmap: cloneJson(t.value) }); },
    remove: (name) => setTemplates("heatmap", (state.templates?.heatmap ?? []).filter((x) => x.name !== name) as NamedView<never>[]),
    save: (name) => setTemplates("heatmap", upsertNamed(state.templates?.heatmap, name, state.heatmap) as NamedView<never>[]),
  }));
  const heatChecks = node("div", "mm-heat-groups");
  for (const [group, title] of [["score", "スコア"], ["result", "勝敗"], ["pick", "ピック"], ["stage", "ステージ"]]) {
    const members = heatDefs.filter((m) => m.group === group);
    if (members.length === 0) continue;
    const box = node("div", "mm-heat-group");
    box.dataset.group = group;
    box.append(node("span", "mm-heat-group-title", title));
    for (const m of members) {
      const on = state.heatmap.metrics.includes(m.id);
      const chip = node("button", `mm-chip mm-heat-metric${on ? " mm-on" : ""}`, m.label);
      chip.dataset.metric = m.id;
      chip.setAttribute("aria-pressed", String(on));
      chip.addEventListener("click", () => emit({ heatmap: { ...state.heatmap, metrics: heatDefs.map((x) => x.id).filter((id) => (id === m.id ? !on : state.heatmap.metrics.includes(id))) } }));
      box.append(chip);
    }
    heatChecks.append(box);
  }
  heat.append(heatChecks);
  // 信頼区間: 相関の n% 信頼区間が0をまたぐセルを薄くする(REQ-116)
  const confRow = node("div", "mm-heat-conf");
  confRow.append(node("span", "mm-filter-label", "信頼区間"));
  for (const level of [0, ...CONFIDENCE_LEVELS]) {
    const on = (state.heatmap.confidence ?? 0) === level;
    const chip = node("button", `mm-chip${on ? " mm-on" : ""}`, level === 0 ? "オフ" : `${level}%`);
    chip.dataset.conf = String(level);
    chip.addEventListener("click", () => {
      const { confidence: _drop, ...rest } = state.heatmap;
      emit({ heatmap: level === 0 ? rest : { ...rest, confidence: level } });
    });
    confRow.append(chip);
  }
  confRow.append(node("span", "mm-filter-note", "オンにすると、相関が0と区別できないセル(区間が0をまたぐ・4試合未満)を薄くします"));
  heat.append(confRow);
  const hiddenSet = new Set(state.heatmap.hidden ?? []);
  const setHidden = (list: string[]) => {
    const { hidden: _drop, ...rest } = state.heatmap;
    emit({ heatmap: list.length > 0 ? { ...rest, hidden: list } : rest });
  };
  heat.append(legend([["green", "緑 = 正の相関(一方が高いともう一方も高い)"], ["red", "赤 = 負の相関(一方が高いともう一方は低い)"], ["none", "色が濃いほど関係が強い。「−」= 同時にデータのある試合が3試合未満で計算できない"]]));
  if (state.heatmap.metrics.length < 2) {
    heat.append(node("p", "mm-empty", "特徴量を2つ以上選んでください"));
  } else {
    const cm = correlationMatrix(filtered, state.heatmap.metrics, custom);
    const table = node("table", "mm-heatmap");
    const head = document.createElement("tr");
    head.append(node("th", "", ""));
    for (const m of cm.metrics) head.append(node("th", "", m.label));
    table.append(head);
    cm.metrics.forEach((rowM, i) => {
      const tr = document.createElement("tr");
      tr.append(node("th", "", rowM.label));
      cm.metrics.forEach((colM, j) => {
        const v = cm.r[i][j];
        const key = pairKey(rowM.id, colM.id);
        const userHidden = i !== j && hiddenSet.has(key);
        const ciHidden = !userHidden && i !== j && state.heatmap.confidence !== undefined && !isSignificant(v, cm.n[i][j], state.heatmap.confidence);
        const td = userHidden ? node("td", "mm-heat-off", "×") : ciHidden ? node("td", "mm-heat-dim", "") : node("td", v === null ? "" : v > 0 ? "mm-heat-pos" : v < 0 ? "mm-heat-neg" : "", v === null ? "−" : v.toFixed(2));
        if (userHidden) td.dataset.hidden = "user";
        else if (ciHidden) td.dataset.hidden = "ci";
        if (i !== j) {
          td.classList.add("mm-cell-clickable");
          td.addEventListener("click", () => setHidden(hiddenSet.has(key) ? [...hiddenSet].filter((k) => k !== key) : [...hiddenSet, key]));
        }
        td.dataset.x = colM.id;
        td.dataset.y = rowM.id;
        td.dataset.r = v === null ? "" : String(Number(v.toFixed(4)));
        td.title = `${rowM.label} × ${colM.label}: r=${v === null ? "−" : v.toFixed(2)} (n=${cm.n[i][j]})`;
        if (v !== null && !userHidden && !ciHidden) td.style.setProperty("--mm-heat", String(Math.abs(Number(v.toFixed(4)))));
        tr.append(td);
      });
      table.append(tr);
    });
    heat.append(table);
    if (hiddenSet.size > 0) {
      const list = node("div", "mm-heat-hidden-list");
      list.append(node("span", "mm-filter-label", "非表示のセル"));
      for (const key of hiddenSet) {
        const order = state.heatmap.metrics;
        const [a, b] = key.split("\t").sort((x, y) => (order.indexOf(x) < 0 ? 1e9 : order.indexOf(x)) - (order.indexOf(y) < 0 ? 1e9 : order.indexOf(y))); // 選んでいる特徴量の並びに合わせる
        const btn = node("button", "mm-chip mm-hidden-pair", `${metricLabel(a, custom)} × ${metricLabel(b, custom)}`);
        btn.title = "押すと表示に戻します";
        btn.addEventListener("click", () => setHidden([...hiddenSet].filter((k) => k !== key)));
        list.append(btn);
      }
      const reset = node("button", "mm-hidden-reset", "すべて戻す");
      reset.addEventListener("click", () => setHidden([]));
      list.append(reset);
      heat.append(list);
    }
  }
  root.append(heat);

  // 色分けの表
  const tf = state.table.filter;
  const tableRows = applyTableFilter(filtered, tf, state.table.metrics, all);
  const tableBox = node("div", "mm-dash-table");
  tableBox.append(sectionTitle("試合の一覧", "平均との差で色分けします"));
  const tChecks = node("div", "mm-chips");
  for (const m of defs) {
    const on = state.table.metrics.includes(m.id);
    const chip = node("button", `mm-chip mm-table-metric${on ? " mm-on" : ""}`, m.label);
    chip.dataset.metric = m.id;
    chip.setAttribute("aria-pressed", String(on));
    chip.addEventListener("click", () => emit({ table: { ...state.table, metrics: defs.map((x) => x.id).filter((id) => (id === m.id ? !on : state.table.metrics.includes(id))) } }));
    tChecks.append(chip);
  }
  tableBox.append(tChecks);
  // 表だけのフィルター(結果・成績・条件)。まとめやグラフには効かない(REQ-120)
  const tfBox = node("div", "mm-table-filter mm-filter-panel");
  const setTf = (next: Partial<NonNullable<typeof tf>>) => {
    const merged = { ...(tf ?? {}), ...next };
    for (const k of Object.keys(merged) as (keyof typeof merged)[]) {
      const val = merged[k];
      if (val === undefined || (Array.isArray(val) && val.length === 0) || val === "all") delete merged[k];
    }
    const { filter: _drop, ...rest } = state.table;
    emit({ table: Object.keys(merged).length > 0 ? { ...rest, filter: merged } : rest });
  };
  const tfHead = node("div", "mm-filter-head");
  tfHead.append(node("span", "mm-table-count", `${tableRows.length} / ${filtered.length}試合`));
  const tfReset = node("button", "mm-table-filter-reset", "表の条件をリセット");
  tfReset.addEventListener("click", () => { const { filter: _drop, ...rest } = state.table; emit({ table: rest }); });
  tfHead.append(tfReset);
  tfBox.append(tfHead);
  const tfRow = (key: string, title: string) => {
    const r = node("div", "mm-filter-row");
    r.dataset.row = key;
    r.append(node("span", "mm-filter-label", title));
    const body = node("div", "mm-filter-chips");
    r.append(body);
    tfBox.append(r);
    return body;
  };
  const tfResult = tfRow("result", "結果");
  for (const [v, label] of RESULT_CHOICES) {
    const cur = tf?.results ?? [];
    const chip = node("button", `mm-chip${cur.includes(v) ? " mm-on" : ""}`, label);
    chip.dataset.result = v;
    chip.addEventListener("click", () => setTf({ results: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] }));
    tfResult.append(chip);
  }
  const tfPerf = tfRow("perf", "成績");
  for (const [v, label] of PERFORMANCE_CHOICES) {
    const chip = node("button", `mm-chip${(tf?.performance ?? "all") === v ? " mm-on" : ""}`, label);
    chip.dataset.perf = v;
    chip.addEventListener("click", () => setTf({ performance: v }));
    tfPerf.append(chip);
  }
  tfPerf.append(node("span", "mm-filter-note", "表の特徴量で、その試合より前の全試合を基準に判定(最初の20試合は判定対象外)"));
  tfRow("missing", "欠損値").append(missingEditor(tf?.missing, condDefs, (next) => setTf({ missing: next })));
  tfRow("cond", "条件").append(conditionEditor(tf?.conditions ?? [], condDefs, (next) => setTf({ conditions: next })));
  tableBox.append(tfBox);
  tableBox.append(legend([["green", "緑 = 期間内の平均より良い"], ["red", "赤 = 期間内の平均より悪い"], ["strong", "太字 = 平均より標準偏差1つ分以上良い(アウトパフォーム)"], ["none", "取り消し線 = アンダーパフォームの要素(平均より標準偏差1つ分以上悪い値。カーソルを載せると線が消えて読めます)"], ["none", "デスなどは少ないほうが良い。得失点差は緑 = プラス、赤 = マイナス"]]));
  const table = node("table", "mm-table");
  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  for (const h of ["Dayと試合", "結果", "スコア", "得失点差", ...state.table.metrics.map((id) => defs.find((m) => m.id === id)?.label ?? id)]) hr.append(node("th", "", h));
  thead.append(hr);
  const tbody = document.createElement("tbody");
  const stats = Object.fromEntries(state.table.metrics.map((id) => [id, metricStats(filtered, id)]));
  const fmt = (p: MatchPoint, id: string): string => {
    const v = metricValue(p, id);
    return v !== null ? formatTick(v) : p.values.unknown?.includes(id) ? "不明" : "−";
  };
  for (const p of tableRows) {
    const tr = document.createElement("tr");
    tr.addEventListener("click", () => handlers.onOpenMatch(p.path, p.matchNumber));
    tr.append(node("td", "", p.label), node("td", "", p.values.result ?? missing(p, ["result"])));
    tr.append(node("td", "", p.values.score_ally !== undefined && p.values.score_enemy !== undefined ? `${p.values.score_ally}-${p.values.score_enemy}` : missing(p, ["score_ally", "score_enemy"])));
    const diff = scoreDiffOf(p);
    const dtd = node("td", "", diff === null ? "−" : formatDiff(diff));
    styleDiffCell(dtd, diff);
    tr.append(dtd);
    for (const id of state.table.metrics) {
      const td = node("td", "", fmt(p, id));
      td.dataset.metric = id;
      styleToneCell(td, classifyCell(metricValue(p, id), stats[id], LOWER_IS_BETTER.includes(id)));
      if (isUnderperform(metricValue(p, id), stats[id], LOWER_IS_BETTER.includes(id))) td.classList.add("mm-cell-under"); // 平均より大きく悪い要素だけ取り消し線
      tr.append(td);
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);
  tableBox.append(table);
  root.append(tableBox);
}
