import { describe, it, expect } from "vitest";
import { DEFAULT_CHART_OF_ACCOUNTS, COA_TEMPLATES, COA_TEMPLATE_OPTIONS, type CoaTemplateKey } from "./coa";

// Account-code first digit -> account type, the convention every
// template (task #130's industry variants included) is built on:
// 1xxx Asset, 2xxx Liability, 3xxx Equity, 4xxx Revenue, 5-8xxx Expense.
const TYPE_FOR_PREFIX: Record<string, string> = {
  "1": "Asset",
  "2": "Liability",
  "3": "Equity",
  "4": "Revenue",
  "5": "Expense",
  "6": "Expense",
  "7": "Expense",
  "8": "Expense",
};

describe("DEFAULT_CHART_OF_ACCOUNTS", () => {
  it("has no duplicate account codes", () => {
    const codes = DEFAULT_CHART_OF_ACCOUNTS.map((a) => a.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it("every account's code prefix matches its accountType", () => {
    for (const account of DEFAULT_CHART_OF_ACCOUNTS) {
      const prefix = account.code[0];
      expect(TYPE_FOR_PREFIX[prefix], `account ${account.code} (${account.nameEn})`).toBe(account.accountType);
    }
  });

  it("every account has a non-empty English and Indonesian name", () => {
    for (const account of DEFAULT_CHART_OF_ACCOUNTS) {
      expect(account.nameEn.trim().length).toBeGreaterThan(0);
      expect(account.nameId.trim().length).toBeGreaterThan(0);
    }
  });

  it("represents all five PSAK statement elements", () => {
    const types = new Set(DEFAULT_CHART_OF_ACCOUNTS.map((a) => a.accountType));
    expect(types).toEqual(new Set(["Asset", "Liability", "Equity", "Revenue", "Expense"]));
  });
});

describe("COA_TEMPLATE_OPTIONS / COA_TEMPLATES (task #130 industry variants)", () => {
  it("COA_TEMPLATES has exactly one entry per COA_TEMPLATE_OPTIONS key", () => {
    const optionKeys = COA_TEMPLATE_OPTIONS.map((o) => o.key).sort();
    const templateKeys = Object.keys(COA_TEMPLATES).sort();
    expect(templateKeys).toEqual(optionKeys);
  });

  it("includes the 'umum' (general) template", () => {
    expect(COA_TEMPLATE_OPTIONS.some((o) => o.key === "umum")).toBe(true);
  });

  it.each(COA_TEMPLATE_OPTIONS.map((o) => o.key))("template '%s' has no duplicate account codes", (key: CoaTemplateKey) => {
    const codes = COA_TEMPLATES[key].accounts.map((a) => a.code);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it.each(COA_TEMPLATE_OPTIONS.map((o) => o.key))("template '%s' — every account's code prefix matches its accountType", (key: CoaTemplateKey) => {
    for (const account of COA_TEMPLATES[key].accounts) {
      const prefix = account.code[0];
      expect(TYPE_FOR_PREFIX[prefix], `[${key}] account ${account.code} (${account.nameEn})`).toBe(account.accountType);
    }
  });

  it.each(COA_TEMPLATE_OPTIONS.map((o) => o.key))("template '%s' is non-empty and balances the five statement elements", (key: CoaTemplateKey) => {
    const accounts = COA_TEMPLATES[key].accounts;
    expect(accounts.length).toBeGreaterThan(0);
    const types = new Set(accounts.map((a) => a.accountType));
    expect(types).toEqual(new Set(["Asset", "Liability", "Equity", "Revenue", "Expense"]));
  });

  it("every template's labelEn/labelId/descriptionEn are non-empty", () => {
    for (const opt of COA_TEMPLATE_OPTIONS) {
      expect(opt.labelEn.trim().length).toBeGreaterThan(0);
      expect(opt.labelId.trim().length).toBeGreaterThan(0);
      expect(opt.descriptionEn.trim().length).toBeGreaterThan(0);
    }
  });
});
