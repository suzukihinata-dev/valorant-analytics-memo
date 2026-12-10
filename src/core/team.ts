/** 他のメンバー(味方)のスコアボード(REQ-115)。詳細設計: docs/design/detail/dashboard-v09.md。T-0267 で実装する。 */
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
  /** `キー: ?` と書かれた(データを持っていない)キー。 */
  unknown?: string[];
}
/** 入力欄の文字列(キーは name・agent・ps・k・d・a・trade・fb・plants・defuses)。 */
export type TeamMemberInput = Record<string, string>;

const todo = (): never => { throw new Error("not implemented (T-0267)"); };
export function parseTeam(_body: string): { members: TeamMember[]; unreadable: UnreadableLine[] } { return todo(); }
export function serializeTeam(_members: TeamMember[]): string { return todo(); }
export function findTeamBlock(_lines: string[]): { start: number; end: number } | null { return todo(); }
export function validateTeamInput(_team: TeamMemberInput[]): { field: string; message: string }[] { return todo(); }
export function toTeamMembers(_team: TeamMemberInput[]): TeamMember[] { return todo(); }
export function teamToInput(_members: TeamMember[]): TeamMemberInput[] { return todo(); }
