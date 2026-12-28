import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // The obsidian package contains only types, so tests need a stand-in.
    alias: { obsidian: fileURLToPath(new URL("./tests/obsidian-mock.ts", import.meta.url)) },
  },
  test: { environment: "jsdom", setupFiles: ["tests/setup.ts"], include: ["tests/**/*.test.ts"] },
});
