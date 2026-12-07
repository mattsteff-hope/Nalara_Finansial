import { defineConfig } from "vitest/config";

/**
 * Vitest config for apps/erp — mirrors the pre-split root config
 * (task #133, "The Table Stakes"). Scoped to src/lib/**\/*.test.ts, the
 * pure calculation modules that stayed local to this app after the
 * ERP/POS split (money/coa/ppn moved to packages/accounting-core and
 * have their own tests there now).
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
