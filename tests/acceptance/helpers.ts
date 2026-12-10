import type { NoteStore } from "../../src/core/types";

export function memoryStore(files: Record<string, string>, log: string[] = []): NoteStore {
  return {
    listNotes: async (folder) => Object.keys(files).filter((p) => p.startsWith(folder)),
    read: async (p) => files[p],
    create: async (p, c) => { log.push(`create ${p}`); files[p] = c; },
    process: async (p, fn) => { log.push(`process ${p}`); files[p] = fn(files[p]); },
  };
}

/** 試合セクション(`## N戦目`)を作る。 */
export const section = (n: number, scoreboard: string, extra = "") => `## ${n}戦目\n${extra}\`\`\`scoreboard\n${scoreboard}\n\`\`\`\n`;
export const FULL = "result: VICTORY\nscore: 13-2\nagent: セージ\nmap: アセント\nacs: 57\nkda: 1/8/7\ndmg_r: 38.9";
export const INPUT = { result: "VICTORY", score_ally: "13", score_enemy: "2", agent: "セージ", ps: "57", acs: "57", k: "1", d: "8", a: "7" };
export const NOW = new Date(2026, 11, 10, 9, 30);
