import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const stylesheets = {
  erp: readFileSync(resolve(here, "globals.css"), "utf8"),
  pos: readFileSync(resolve(here, "../../../pos/src/app/globals.css"), "utf8"),
};

describe("native select option contrast", () => {
  for (const [app, css] of Object.entries(stylesheets)) {
    it(`${app}: declares matching light and dark color schemes`, () => {
      expect(css).toMatch(/color-scheme:\s*light/);
      expect(css).toMatch(/\.dark\s*\{[\s\S]*?color-scheme:\s*dark/);
    });

    it(`${app}: styles option and optgroup lists with popover tokens`, () => {
      expect(css).toMatch(
        /select option,\s*select optgroup\s*\{[^}]*background-color:\s*var\(--popover\)[^}]*color:\s*var\(--popover-foreground\)/,
      );
      expect(css).toMatch(/select option:disabled\s*\{[^}]*color:\s*var\(--muted-foreground\)/);
    });
  }
});
