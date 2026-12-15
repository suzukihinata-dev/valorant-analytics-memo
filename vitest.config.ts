import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { obsidian: fileURLToPath(new URL("./tests/mocks/obsidian.ts", import.meta.url)) } },
  // 描画速度の受入テストが他のテストの CPU 負荷に左右されにくいようにする。
  test: { include: ["tests/**/*.test.ts"], maxWorkers: 2 },
});
