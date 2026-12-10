import { readFileSync } from "node:fs";
import { join } from "node:path";
/** styles.css の本文(テスト用)。 */
export function styles(): string {
  return readFileSync(join(__dirname, "..", "..", "styles.css"), "utf-8");
}
