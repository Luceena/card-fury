import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/server/test/**/*.test.ts"],
    // O servidor de testes do Colyseus usa sempre a mesma porta.
    fileParallelism: false,
  },
});
