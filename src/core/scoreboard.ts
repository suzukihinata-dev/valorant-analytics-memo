/** scoreboard ブロックの解析・保存・自動計算(REQ-033, 040〜043)。 */
import { parseRounds, serializeRounds } from "./rounds";
import type { DerivedValues, ParsedScoreboard, ScoreboardValues, UnreadableLine } from "./types";

/** F4-1 の保存順のキー(custom.<名前> は最後)。 */
export const SCOREBOARD_KEY_ORDER: readonly string[] = [
  "result", "score", "agent", "map", "mode", "rank", "rr", "start_side", "rounds", "ps", "acs", "kda", "trade", "econ", "fb", "plants", "defuses", "afk_ally", "afk_enemy",
  "dmg_r", "kill_r", "death_r", "trade_r", "assist_r", "ability_r", "plant_r", "defuse_r",
];

/** ブロックの本文(```scoreboard の中身)を読み込む。知らないキーと読めない行は失わない。 */
const RESULTS = ["VICTORY", "DEFEAT", "DRAW"];
const NUMBER_KEYS = ["rr", "afk_ally", "afk_enemy", "acs", "k", "d", "a", "trade", "econ", "fb", "plants", "defuses", "ps", "dmg_r", "kill_r", "death_r", "trade_r", "assist_r", "ability_r", "plant_r", "defuse_r"];
const STRING_KEYS = ["agent", "map", "mode", "rank"];
/** Artifact 版の日本語キー → 保存名。 */
export const LEGACY_KEYS: Record<string, string> = {
  結果: "result", スコア: "score", エージェント: "agent", マップ: "map", ACS: "acs", KDA: "kda",
  K: "k", D: "d", A: "a", エコレーティング: "econ", エコ: "econ", FB: "fb", ファーストブラッド: "fb",
  設置: "plants", 解除: "defuses", PS: "ps", "ダメージ/R": "dmg_r", "キル/R": "kill_r", "デス/R": "death_r",
  "トレード/R": "trade_r", "アシスト/R": "assist_r", "アビリティ/R": "ability_r", "設置/R": "plant_r", "解除/R": "defuse_r",
};

export function parseScoreboard(body: string): ParsedScoreboard {
  const values: ScoreboardValues = { custom: {} };
  const unknownLines: string[] = [];
  const unreadable: UnreadableLine[] = [];
  const unknown = new Set<string>();
  let legacy = false;
  const lines = body.split(/\r?\n/);
  lines.forEach((line, i) => {
    if (line.trim() === "") return;
    const idx = line.indexOf(":");
    if (idx <= 0) {
      unreadable.push({ line: i + 1, text: line });
      return;
    }
    let key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim();
    if (Object.prototype.hasOwnProperty.call(LEGACY_KEYS, key)) {
      key = LEGACY_KEYS[key];
      legacy = true;
    }
    const bad = () => unreadable.push({ line: i + 1, text: line });
    const v = values as unknown as Record<string, unknown>;
    // `キー: ?` はデータを持っていない(不明)という明示。score は score_ally・score_enemy、kda は k・d・a を不明にする
    if (val === "?" && (key === "result" || key === "score" || key === "kda" || key === "rounds" || key === "start_side" || STRING_KEYS.includes(key) || NUMBER_KEYS.includes(key))) {
      for (const k of key === "score" ? ["score_ally", "score_enemy"] : key === "kda" ? ["k", "d", "a"] : [key]) unknown.add(k);
      return;
    }
    if (key === "result") {
      if (RESULTS.includes(val)) values.result = val as ScoreboardValues["result"];
      else bad();
    } else if (key === "score") {
      const m = /^(\d+)\s*-\s*(\d+)$/.exec(val);
      if (m) { values.score_ally = Number(m[1]); values.score_enemy = Number(m[2]); } else bad();
    } else if (key === "kda") {
      const m = /^(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)$/.exec(val);
      if (m) { values.k = Number(m[1]); values.d = Number(m[2]); values.a = Number(m[3]); } else bad();
    } else if (key === "start_side") {
      if (val === "attack" || val === "defense") values.start_side = val; else bad();
    } else if (key === "rounds") {
      const r = parseRounds(val);
      if (r !== null && r.length > 0) values.rounds = r; else bad();
    } else if (STRING_KEYS.includes(key)) {
      v[key] = val;
    } else if (NUMBER_KEYS.includes(key)) {
      const n = val === "" ? NaN : Number(val);
      if (Number.isFinite(n)) v[key] = n; else bad();
    } else if (key.startsWith("custom.") && key.length > "custom.".length) {
      const n = val === "" ? NaN : Number(val);
      if (Number.isFinite(n)) values.custom[key.slice("custom.".length)] = n; else bad();
    } else {
      unknownLines.push(line);
    }
  });
  // 値のある行があれば、同じキーの不明より値を優先する
  const missing = [...unknown].filter((k) => (values as unknown as Record<string, unknown>)[k] === undefined);
  if (missing.length > 0) values.unknown = missing;
  return { values, unknownLines, unreadable, legacy };
}

/** 値を F4-1 の順で `キー: 値` の本文にする。空欄は書かない。score は `味方-敵`、kda は `K/D/A`。unknownLines は末尾に残す。 */
export function serializeScoreboard(values: ScoreboardValues, unknownLines: string[] = []): string {
  const out: string[] = [];
  const v = values as unknown as Record<string, unknown>;
  const unk = new Set(values.unknown ?? []);
  for (const key of SCOREBOARD_KEY_ORDER) {
    if (key === "score") {
      if (values.score_ally !== undefined && values.score_enemy !== undefined) out.push(`score: ${values.score_ally}-${values.score_enemy}`);
      else if (unk.has("score_ally") || unk.has("score_enemy")) out.push("score: ?");
    } else if (key === "kda") {
      if (values.k !== undefined && values.d !== undefined && values.a !== undefined) out.push(`kda: ${values.k}/${values.d}/${values.a}`);
      else if (unk.has("k") || unk.has("d") || unk.has("a")) out.push("kda: ?");
    } else if (key === "rounds") {
      if (values.rounds && values.rounds.length > 0) out.push(`rounds: ${serializeRounds(values.rounds)}`);
      else if (unk.has("rounds")) out.push("rounds: ?");
    } else if (v[key] !== undefined) {
      out.push(`${key}: ${v[key]}`);
    } else if (unk.has(key)) {
      out.push(`${key}: ?`);
    }
  }
  for (const [name, n] of Object.entries(values.custom)) out.push(`custom.${name}: ${n}`);
  out.push(...unknownLines);
  return out.join("\n");
}

/** 小数の入力を正規化する(全角数字、「,」区切り → 半角の「.」)。数値にできなければ null。 */
export function normalizeDecimal(input: string): number | null {
  const half = input
    .trim()
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, ".")
    .replace(/[,，、]/g, ".");
  if (!/^[0-9]+(\.[0-9]+)?$|^\.[0-9]+$/.test(half)) return null;
  return Number(half);
}

/** 表示とグラフのたびに計算する値(保存しない)。 */
export function computeDerived(values: ScoreboardValues): DerivedValues {
  const { score_ally: a, score_enemy: e, k, d } = values;
  const total = a !== undefined && e !== undefined ? a + e : 0;
  const kd = k === undefined || d === undefined ? null : d === 0 ? k : Math.round((k / d) * 100) / 100;
  return { rounds: total > 0 ? total : null, kd };
}
