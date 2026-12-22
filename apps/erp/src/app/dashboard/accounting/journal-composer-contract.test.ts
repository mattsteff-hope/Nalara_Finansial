import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const form = readFileSync(resolve(here, "journal-entry-form.tsx"), "utf8");
const picker = readFileSync(resolve(here, "journal-account-picker.tsx"), "utf8");
const table = readFileSync(resolve(here, "journal-entries-table.tsx"), "utf8");

describe("Signature journal composer submission contract", () => {
  it("still submits every server-required parallel field", () => {
    expect(form).toContain('name="entryDate"');
    expect(form).toContain('name="memo"');
    expect(form).toContain('name="lineDirection"');
    expect(form).toContain('name="lineAmount"');
    expect(form).toContain('name="lineMemo"');
    expect(form).toContain('inputName="lineAccountId"');
    expect(picker).toContain("name={inputName}");
  });

  it("keeps the review sheet submit button associated with the composer form", () => {
    expect(form).toContain("id={formId}");
    expect(form).toContain("type=\"submit\"");
    expect(form).toContain("form={formId}");
  });

  it("keeps saved journal views local to the browser", () => {
    expect(table).toContain("window.localStorage.getItem(SAVED_VIEWS_KEY)");
    expect(table).toContain("window.localStorage.setItem(SAVED_VIEWS_KEY");
  });
});
