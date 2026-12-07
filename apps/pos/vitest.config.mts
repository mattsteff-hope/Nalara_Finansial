import { defineConfig } from "vitest/config";

/**
 * Vitest config for apps/pos — mirrors apps/erp/vitest.config.mts.
 * Currently just src/lib/pos.test.ts (the discount-distribution and
 * order-number pure math).
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname,
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
