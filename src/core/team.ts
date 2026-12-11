/** 他のメンバー(味方)のスコアボード(REQ-115)。詳細設計: docs/design/detail/dashboard-v09.md */
import { normalizeDecimal } from "./scoreboard";
import type { UnreadableLine } from "./types";

export interface TeamMember {
  name?: string;
  agent?: string;
  ps?: number;
  k?: number;
  d?: number;
  a?: number;
  trade?: number;
  fb?: number;
  plants?: number;
  defuses?: number;
  /** `キー: ?` と書かれた(データを持っていない)キー。kda が不明なら k・d・a。 */
  unknown?: string[];
  /** 知らないキーの `キー: 値`(書き戻しで消さない)。 */
  extra?: string[];
}
/** 入力欄の文字列(キーは name・agent・ps・k・d・a・trade・fb・plants・defuses)。 */
export type TeamMemberInput = Record<string, string | undefined>;

/** メンバーの最大人数(自分を除く味方)。 */
export const TEAM_MAX = 4;
/** 敵チームの最大人数(T-0343)。 */
export const ENEMY_MAX = 5;
const UNKNOWN = "?";
interface NumRule { key: "ps" | "k" | "d" | "a" | "trade" | "fb" | "plants" | "defuses"; label: string; max: number }
const NUM_RULES: NumRule[] = [
  { key: "ps", label: "PS", max: 500 }, { key: "k", label: "キル", max: 99 }, { key: "d", label: "デス", max: 99 }, { key: "a", label: "アシスト", max: 99 },
  { key: "trade", label: "トレード", max: 99 }, { key: "fb", label: "ファーストブラッド", max: 30 }, { key: "plants", label: "スパイク設置", max: 30 }, { key: "defuses", label: "スパイク解除", max: 30 },
];
const NUM_KEYS = ["ps", "trade", "fb", "plants", "defuses"] as const;

/** ```team ブロックの本文の行をメンバーにする。読めない行は unreadable(1始まりの行番号)に分け、知らないキーは extra に残す。 */
export function parseTeam(body: string): { members: TeamMember[]; unreadable: UnreadableLine[] } {
  const members: TeamMember[] = [];
  const unreadable: UnreadableLine[] = [];
  body.split(/\r?\n/).forEach((raw, i) => {
    if (raw.trim() === "") return;
    const m: TeamMember = {};
    const unknown: string[] = [];
    const extra: string[] = [];
    let ok = true;
    for (const part of raw.trim().replace(/^[-*]\s+/, "").split("|")) {
      const idx = part.indexOf(":");
      if (idx <= 0) { ok = false; break; }
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      const v = m as Record<string, unknown>;
      if (key === "name") m.name = val;
      else if (key === "agent") { if (val === UNKNOWN) unknown.push("agent"); else m.agent = val; }
      else if ((NUM_KEYS as readonly string[]).includes(key)) {
        if (val === UNKNOWN) unknown.push(key);
        else if (/^\d+(\.\d+)?$/.test(val)) v[key] = Number(val);
        else { ok = false; break; }
      } else if (key === "kda") {
        const t = /^(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)$/.exec(val);
        if (val === UNKNOWN) unknown.push("k", "d", "a");
        else if (t) { m.k = Number(t[1]); m.d = Number(t[2]); m.a = Number(t[3]); } else { ok = false; break; }
      } else extra.push(`${key}: ${val}`);
    }
    if (!ok) { unreadable.push({ line: i + 1, text: raw }); return; }
    if (unknown.length > 0) m.unknown = unknown;
    if (extra.length > 0) m.extra = extra;
    members.push(m);
  });
  return { members, unreadable };
}

const oneLine = (t: string): string => t.replace(/[\r\n]+/g, " ").replace(/\|/g, "/").trim();
/** メンバーを ```team ブロックの本文(1人1行)にする。書く項目がない人は出さない。 */
export function serializeTeam(members: TeamMember[]): string {
  const lines: string[] = [];
  for (const m of members) {
    const unk = new Set(m.unknown ?? []);
    const parts: string[] = [];
    if (m.name !== undefined && m.name !== "") parts.push(`name: ${oneLine(m.name)}`);
    if (m.agent !== undefined && m.agent !== "") parts.push(`agent: ${oneLine(m.agent)}`);
    else if (unk.has("agent")) parts.push("agent: ?");
    const num = (key: (typeof NUM_KEYS)[number]) => {
      if (m[key] !== undefined) parts.push(`${key}: ${m[key]}`);
      else if (unk.has(key)) parts.push(`${key}: ?`);
    };
    num("ps");
    if (m.k !== undefined && m.d !== undefined && m.a !== undefined) parts.push(`kda: ${m.k}/${m.d}/${m.a}`);
    else if (unk.has("k") || unk.has("d") || unk.has("a")) parts.push("kda: ?");
    num("trade"); num("fb"); num("plants"); num("defuses");
    parts.push(...(m.extra ?? []));
    if (parts.length > 0) lines.push(`- ${parts.join(" | ")}`);
  }
  return lines.join("\n");
}

/** セクションの行から、最初の team ブロックの範囲(開始行と終了行、フェンスを含む)。閉じていなければ null。 */
export function findTeamBlock(lines: string[]): { start: number; end: number } | null {
  return findMemberBlock(lines, "team");
}
/** セクションの行から、最初の enemy ブロック(敵チームのスコアボード)の範囲。 */
export function findEnemyBlock(lines: string[]): { start: number; end: number } | null {
  return findMemberBlock(lines, "enemy");
}
export function findMemberBlock(lines: string[], lang: "team" | "enemy"): { start: number; end: number } | null {
  const start = lines.findIndex((l) => new RegExp(`^\`\`\`${lang}\\s*$`).test(l));
  if (start < 0) return null;
  for (let i = start + 1; i < lines.length; i++) if (/^```\s*$/.test(lines[i])) return { start, end: i };
  return null;
}

const isBlankRow = (row: TeamMemberInput): boolean => Object.values(row).every((v) => (v ?? "").trim() === "");
/** 入力を検査する(空の行は対象外)。エラーの欄は `team.<行>.<キー>`、人数超過は `team`。 */
export function validateTeamInput(team: TeamMemberInput[], kind: "team" | "enemy" = "team"): { field: string; message: string }[] {
  const errors: { field: string; message: string }[] = [];
  const max = kind === "enemy" ? ENEMY_MAX : TEAM_MAX;
  if (team.length > max) errors.push({ field: kind, message: kind === "enemy" ? `敵は${max}人までです` : `他のメンバーは${max}人までです` });
  if (team.length > max) return errors;
  team.forEach((row, i) => {
    if (isBlankRow(row)) return;
    const text = (k: string) => (row[k] ?? "").trim();
    const who = kind === "enemy" ? `敵${i + 1}` : `メンバー${i + 1}`;
    for (const [key, label] of [["name", "名前"], ["agent", "エージェント"]] as const) {
      if (text(key) !== UNKNOWN && [...text(key)].length > 30) errors.push({ field: `${kind}.${i}.${key}`, message: `${who}の${label}は30文字までです` });
    }
    const kdaUnknown = ["k", "d", "a"].some((k) => text(k) === UNKNOWN);
    const kdaGiven = ["k", "d", "a"].some((k) => text(k) !== "");
    for (const r of NUM_RULES) {
      const t = text(r.key);
      if (t === UNKNOWN) continue;
      if (t === "") {
        if (kdaGiven && !kdaUnknown && (r.key === "k" || r.key === "d" || r.key === "a")) errors.push({ field: `${kind}.${i}.${r.key}`, message: `${who}の${r.label}を入力してください(キル・デス・アシストは3つそろえます)` });
        continue;
      }
      const n = normalizeDecimal(t);
      if (n === null) errors.push({ field: `${kind}.${i}.${r.key}`, message: `${who}の${r.label}は数字で入力してください` });
      else if (!Number.isInteger(n)) errors.push({ field: `${kind}.${i}.${r.key}`, message: `${who}の${r.label}は整数で入力してください` });
      else if (n > r.max) errors.push({ field: `${kind}.${i}.${r.key}`, message: `${who}の${r.label}は0〜${r.max}の範囲で入力してください` });
    }
  });
  return errors;
}

/** 入力(文字列)をメンバーにする。空の行は捨てる。`?` は不明(キル・デス・アシストのどれかが `?` なら kda 全体が不明)。 */
export function toTeamMembers(team: TeamMemberInput[]): TeamMember[] {
  const out: TeamMember[] = [];
  for (const row of team) {
    if (isBlankRow(row)) continue;
    const text = (k: string) => (row[k] ?? "").trim();
    const m: TeamMember = {};
    const unknown: string[] = [];
    if (text("name") !== "") m.name = text("name");
    if (text("agent") === UNKNOWN) unknown.push("agent");
    else if (text("agent") !== "") m.agent = text("agent");
    const num = (key: string) => {
      const t = text(key);
      if (t === UNKNOWN) { unknown.push(key); return; }
      const n = t === "" ? null : normalizeDecimal(t);
      if (n !== null) (m as Record<string, unknown>)[key] = n;
    };
    for (const key of ["ps"]) num(key);
    if (["k", "d", "a"].some((k) => text(k) === UNKNOWN)) unknown.push("k", "d", "a");
    else for (const key of ["k", "d", "a"]) num(key);
    for (const key of ["trade", "fb", "plants", "defuses"]) num(key);
    if (unknown.length > 0) m.unknown = unknown;
    out.push(m);
  }
  return out;
}

/** メンバーを入力欄の文字列にする(不明は `?`)。 */
export function teamToInput(members: TeamMember[]): TeamMemberInput[] {
  return members.map((m) => {
    const row: TeamMemberInput = {};
    const unk = new Set(m.unknown ?? []);
    if (m.name !== undefined) row.name = m.name;
    if (m.agent !== undefined) row.agent = m.agent;
    else if (unk.has("agent")) row.agent = UNKNOWN;
    for (const key of ["ps", "k", "d", "a", "trade", "fb", "plants", "defuses"] as const) {
      if (m[key] !== undefined) row[key] = String(m[key]);
      else if (unk.has(key)) row[key] = UNKNOWN;
    }
    return row;
  });
}

/** 敵と味方を1つの表で入力する(T-0426): 行の enemy が "1" なら敵、それ以外は味方。 */
export function splitMembers(rows: TeamMemberInput[]): { team: TeamMemberInput[]; enemy: TeamMemberInput[] } {
  const team: TeamMemberInput[] = [];
  const enemy: TeamMemberInput[] = [];
  for (const r of rows) {
    const { enemy: flag, ...rest } = r;
    (flag === "1" ? enemy : team).push(rest);
  }
  return { team, enemy };
}
/** 味方・敵の一覧を1つの表の行にまとめる(敵の行に enemy: "1")。 */
export function mergeMembers(team: TeamMemberInput[], enemy: TeamMemberInput[]): TeamMemberInput[] {
  return [...team, ...enemy.map((r) => ({ ...r, enemy: "1" }))];
}
/** 1つの表の入力を検査する。味方は4人まで・敵は5人まで(空の行は数えない)。エラーの欄は表全体の行番号の `member.<行>.<キー>`、人数超過は `member`。 */
export function validateMembers(rows: TeamMemberInput[]): { field: string; message: string }[] {
  const out: { field: string; message: string }[] = [];
  const idx = { team: [] as number[], enemy: [] as number[] };
  const subset = { team: [] as TeamMemberInput[], enemy: [] as TeamMemberInput[] };
  rows.forEach((r, i) => {
    const kind = r.enemy === "1" ? "enemy" : "team";
    const { enemy: _flag, ...rest } = r;
    if (Object.values(rest).every((v) => (v ?? "").trim() === "")) return; // 空の行(敵のチェックだけ)は数えない・検査しない
    idx[kind].push(i);
    subset[kind].push(rest);
  });
  for (const kind of ["team", "enemy"] as const) {
    for (const e of validateTeamInput(subset[kind], kind)) {
      const m = /^(?:team|enemy)\.(\d+)\.(.+)$/.exec(e.field);
      out.push(m ? { field: `member.${idx[kind][Number(m[1])]}.${m[2]}`, message: e.message } : { field: "member", message: e.message });
    }
  }
  return out;
}
