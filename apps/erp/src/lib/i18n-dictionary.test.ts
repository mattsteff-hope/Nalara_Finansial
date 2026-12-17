import { describe, expect, it } from "vitest";
import { DICT } from "@nalara/i18n/messages";

/**
 * Guards the two-language contract from Brand Book Vol. 02. A missing
 * translation currently falls back to the raw dictionary key, which is
 * easy to miss in code review and very obvious to an operator. This test
 * also checks that `{placeholder}` sets match across languages so server
 * actions and formatted messages cannot silently drop a value.
 */
describe("ERP localization dictionary", () => {
  it("provides non-empty English and Bahasa Indonesia text for every key", () => {
    const missing = Object.entries(DICT)
      .filter(([, value]) => !value.en.trim() || !value.id.trim())
      .map(([key]) => key);

    expect(missing).toEqual([]);
  });

  it("keeps the same interpolation placeholders in both languages", () => {
    const mismatched = Object.entries(DICT)
      .map(([key, value]) => {
        const placeholders = (template: string) =>
          [...template.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((match) => match[1]).sort();
        const en = placeholders(value.en);
        const id = placeholders(value.id);
        return en.length === id.length && en.every((name, index) => name === id[index])
          ? null
          : { key, en, id };
      })
      .filter((entry) => entry !== null);

    expect(mismatched).toEqual([]);
  });
});
