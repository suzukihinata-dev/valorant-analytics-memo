/** 対戦結果の入力チェック(REQ-030, 034, 035, 036)。 */
import { normalizeDecimal } from "../core/scoreboard";
import type { ScoreboardValues } from "../core/types";
import type { FieldError, ScoreboardInput, Warning } from "./types";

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

  if (text("result") === "") errors.push({ field: "result", message: "結果を選んでください" });
  else if (!RESULT_VALUES.includes(text("result"))) errors.push({ field: "result", message: "結果は VICTORY / DEFEAT / DRAW のいずれかです" });

  if (text("agent") === "") errors.push({ field: "agent", message: "エージェントを入力してください" });
  else if ([...text("agent")].length > 30) errors.push({ field: "agent", message: "エージェントは30文字までです" });
  if ([...text("map")].length > 30) errors.push({ field: "map", message: "マップは30文字までです" });

  for (const r of NUM_RULES) {
    const t = text(r.key);
    if (t === "") {
      if (r.required) errors.push({ field: r.key, message: `${r.label}を入力してください` });
      continue;
    }
    const n = normalizeDecimal(t);
    if (n === null) errors.push({ field: r.key, message: `${r.label}は数字で入力してください` });
    else if (r.integer && !Number.isInteger(n)) errors.push({ field: r.key, message: `${r.label}は整数で入力してください` });
    else if (n < r.min || n > r.max) errors.push({ field: r.key, message: `${r.label}は${r.min}〜${r.max}の範囲で入力してください` });
  }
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
  if (RESULT_VALUES.includes(text("result"))) values.result = text("result") as ScoreboardValues["result"];
  for (const key of ["agent", "map"]) if (text(key) !== "") v[key] = text(key);
  for (const r of NUM_RULES) {
    if (text(r.key) === "") continue;
    const n = normalizeDecimal(text(r.key));
    if (n !== null) v[r.key] = n;
  }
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
  if (result === undefined || a === undefined || e === undefined) return [];
  if (result === "VICTORY" && a <= e) return [{ message: `結果は VICTORY ですが、味方スコア(${a})が敵スコア(${e})以下です` }];
  if (result === "DEFEAT" && a >= e) return [{ message: `結果は DEFEAT ですが、味方スコア(${a})が敵スコア(${e})以上です` }];
  if (result === "DRAW" && a !== e) return [{ message: `結果は DRAW ですが、味方スコア(${a})と敵スコア(${e})が等しくありません` }];
  return [];
}

/** 数値欄のキーが必須かどうか。未知のキーは false。 */
export function isRequiredNumField(key: string): boolean {
  return NUM_RULES.find((r) => r.key === key)?.required ?? false;
}

/** 読み込んだ値(ブロック)を入力欄の文字列に直す。不明のキーは `"?"` にする(T-0200 のスタブ)。 */
export function scoreboardToInput(_values: ScoreboardValues): ScoreboardInput {
  throw new Error("not implemented");
}
