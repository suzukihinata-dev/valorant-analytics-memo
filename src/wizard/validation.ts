/** 対戦結果の入力チェック(REQ-030, 034, 035, 036)。 */
import { parseRounds, serializeRounds, summarizeRounds } from "../core/rounds";
import { modeSpec } from "../core/modes";
import { normalizeDecimal } from "../core/scoreboard";
import type { ScoreboardValues } from "../core/types";
import { UNKNOWN_MARK, type FieldError, type ScoreboardInput, type Warning } from "./types";

/** 入力(文字列)を検査し、必須欠け・範囲外・数字でない値を欄ごとのエラーにする。 */
interface NumRule { key: string; label: string; min: number; max: number; integer: boolean; required: boolean }
const NUM_RULES: NumRule[] = [
  { key: "score_ally", label: "味方スコア", min: 0, max: 30, integer: true, required: true },
  { key: "score_enemy", label: "敵スコア", min: 0, max: 30, integer: true, required: true },
  { key: "ps", label: "PS", min: 0, max: 500, integer: true, required: true },
  { key: "k", label: "キル", min: 0, max: 99, integer: true, required: true },
  { key: "d", label: "デス", min: 0, max: 99, integer: true, required: true },
  { key: "a", label: "アシスト", min: 0, max: 99, integer: true, required: true },
  { key: "acs", label: "ACS", min: 0, max: 999, integer: true, required: false },
  { key: "trade", label: "トレード", min: 0, max: 99, integer: true, required: false },
  { key: "econ", label: "エコレーティング", min: 0, max: 999, integer: true, required: false },
  { key: "fb", label: "ファーストブラッド", min: 0, max: 30, integer: true, required: false },
  { key: "plants", label: "スパイク設置", min: 0, max: 30, integer: true, required: false },
  { key: "defuses", label: "スパイク解除", min: 0, max: 30, integer: true, required: false },
  { key: "rr", label: "RR", min: 0, max: 999, integer: true, required: false },
  { key: "afk_ally", label: "味方のAFK", min: 0, max: 5, integer: true, required: false },
  { key: "afk_enemy", label: "敵のAFK", min: 0, max: 5, integer: true, required: false },
  { key: "dmg_r", label: "ダメージ/R", min: 0, max: 999.9, integer: false, required: false },
  { key: "kill_r", label: "調整済みキル/R", min: 0, max: 9.99, integer: false, required: false },
  { key: "death_r", label: "調整済みデス/R", min: 0, max: 9.99, integer: false, required: false },
  { key: "trade_r", label: "トレード/R", min: 0, max: 9.99, integer: false, required: false },
  { key: "assist_r", label: "アシスト/R", min: 0, max: 9.99, integer: false, required: false },
  { key: "ability_r", label: "補助系使用量/R", min: 0, max: 9.99, integer: false, required: false },
  { key: "plant_r", label: "スパイク設置/R", min: 0, max: 9.99, integer: false, required: false },
  { key: "defuse_r", label: "スパイク解除/R", min: 0, max: 9.99, integer: false, required: false },
];
const RESULT_VALUES = ["VICTORY", "DEFEAT", "DRAW"];

export function validateScoreboardInput(input: ScoreboardInput): FieldError[] {
  const raw = input as Record<string, string | undefined>;
  const errors: FieldError[] = [];
  const text = (key: string) => (raw[key] ?? "").trim();
  const unknown = (key: string) => text(key) === UNKNOWN_MARK; // 不明(欠損値)の欄は検査しない

  if (unknown("result")) { /* 不明 */ }
  else if (text("result") === "") errors.push({ field: "result", message: "結果を選んでください" });
  else if (!RESULT_VALUES.includes(text("result"))) errors.push({ field: "result", message: "結果は VICTORY / DEFEAT / DRAW のいずれかです" });

  if (unknown("agent")) { /* 不明 */ }
  else if (text("agent") === "") errors.push({ field: "agent", message: "エージェントを入力してください" });
  else if ([...text("agent")].length > 30) errors.push({ field: "agent", message: "エージェントは30文字までです" });
  if (!unknown("map") && [...text("map")].length > 30) errors.push({ field: "map", message: "マップは30文字までです" });

  if (!unknown("mode") && [...text("mode")].length > 30) errors.push({ field: "mode", message: "スタイルは30文字までです" });
  const scoreMax = modeSpec(unknown("mode") ? undefined : text("mode")).scoreMax;
  for (const base of NUM_RULES) {
    const r = base.key === "score_ally" || base.key === "score_enemy" ? { ...base, max: scoreMax } : base; // スコアの上限はスタイルで変わる
    const t = text(r.key);
    if (t === UNKNOWN_MARK) continue;
    if (t === "") {
      if (r.required) errors.push({ field: r.key, message: `${r.label}を入力してください` });
      continue;
    }
    const n = normalizeDecimal(t);
    if (n === null) errors.push({ field: r.key, message: `${r.label}は数字で入力してください` });
    else if (r.integer && !Number.isInteger(n)) errors.push({ field: r.key, message: `${r.label}は整数で入力してください` });
    else if (n < r.min || n > r.max) errors.push({ field: r.key, message: `${r.label}は${r.min}〜${r.max}の範囲で入力してください` });
  }
  if (text("rounds") !== "" && !unknown("rounds") && parseRounds(text("rounds")) === null) errors.push({ field: "rounds", message: "ラウンドの記録を読み取れません(例: A+ A- D+)" });
  if (text("start_side") !== "" && !unknown("start_side") && !["attack", "defense"].includes(text("start_side"))) errors.push({ field: "start_side", message: "開始サイドは 攻撃 / 防衛 のいずれかです" });
  const custom = (input as { custom?: Record<string, string> }).custom ?? {};
  for (const [name, v] of Object.entries(custom)) {
    if (v.trim() !== "" && normalizeDecimal(v) === null) errors.push({ field: `custom.${name}`, message: `${name}は数字で入力してください` });
  }
  return errors;
}

/** 入力を数値に直した ScoreboardValues にする(空欄は undefined。全角・「,」区切りの小数を正規化)。 */
export function toScoreboardValues(input: ScoreboardInput): ScoreboardValues {
  const raw = input as Record<string, string | undefined>;
  const values: ScoreboardValues = { custom: {} };
  const v = values as unknown as Record<string, unknown>;
  const text = (key: string) => (raw[key] ?? "").trim();
  const unknown: string[] = [];
  if (text("result") === UNKNOWN_MARK) unknown.push("result");
  else if (RESULT_VALUES.includes(text("result"))) values.result = text("result") as ScoreboardValues["result"];
  for (const key of ["agent", "map", "mode", "rank"]) {
    if (text(key) === UNKNOWN_MARK) unknown.push(key);
    else if (text(key) !== "") v[key] = text(key);
  }
  for (const r of NUM_RULES) {
    if (text(r.key) === UNKNOWN_MARK) { unknown.push(r.key); continue; }
    if (text(r.key) === "") continue;
    const n = normalizeDecimal(text(r.key));
    if (n !== null) v[r.key] = n;
  }
  if (text("start_side") === UNKNOWN_MARK) unknown.push("start_side");
  else if (text("start_side") === "attack" || text("start_side") === "defense") values.start_side = text("start_side") as "attack" | "defense";
  if (text("rounds") === UNKNOWN_MARK) unknown.push("rounds");
  else {
    const r = parseRounds(text("rounds"));
    if (r !== null && r.length > 0) values.rounds = r;
  }
  if (unknown.length > 0) values.unknown = unknown;
  const custom = (input as { custom?: Record<string, string> }).custom ?? {};
  for (const [name, t] of Object.entries(custom)) {
    const n = t.trim() === "" ? null : normalizeDecimal(t);
    if (n !== null) values.custom[name] = n;
  }
  return values;
}

/** 勝敗とスコアの矛盾の警告(保存はできる)。 */
export function checkConsistency(values: ScoreboardValues): Warning[] {
  const { result, score_ally: a, score_enemy: e } = values;
  const warnings: Warning[] = [];
  if (values.rounds && values.rounds.length > 0 && a !== undefined && e !== undefined && values.rounds.every((r) => r.win !== null)) {
    const t = summarizeRounds(values.rounds).total;
    if (t.w !== a || t.l !== e) warnings.push({ message: `ラウンドの記録(${t.w}-${t.l})がスコア(${a}-${e})と合っていません` });
  }
  if (result === undefined || a === undefined || e === undefined) return warnings;
  if (result === "VICTORY" && a <= e) warnings.push({ message: `結果は VICTORY ですが、味方スコア(${a})が敵スコア(${e})以下です` });
  if (result === "DEFEAT" && a >= e) warnings.push({ message: `結果は DEFEAT ですが、味方スコア(${a})が敵スコア(${e})以上です` });
  if (result === "DRAW" && a !== e) warnings.push({ message: `結果は DRAW ですが、味方スコア(${a})と敵スコア(${e})が等しくありません` });
  return warnings;
}

/** 数値欄のキーが必須かどうか。未知のキーは false。 */
export function isRequiredNumField(key: string): boolean {
  return NUM_RULES.find((r) => r.key === key)?.required ?? false;
}

/** 読み込んだ値(ブロック)を入力欄の文字列に直す。不明のキーは `"?"` にする(カードの「編集」で開くとき)。 */
export function scoreboardToInput(values: ScoreboardValues): ScoreboardInput {
  const input: ScoreboardInput = {};
  const v = values as unknown as Record<string, unknown>;
  for (const key of ["result", "agent", "map", "mode", "rank", ...NUM_RULES.map((r) => r.key)]) {
    if (typeof v[key] === "string" || typeof v[key] === "number") input[key] = String(v[key]);
  }
  if (values.start_side) input.start_side = values.start_side;
  if (values.rounds && values.rounds.length > 0) input.rounds = serializeRounds(values.rounds);
  for (const key of values.unknown ?? []) if (input[key] === undefined) input[key] = UNKNOWN_MARK;
  for (const [name, n] of Object.entries(values.custom)) (input.custom ??= {})[name] = String(n);
  return input;
}
