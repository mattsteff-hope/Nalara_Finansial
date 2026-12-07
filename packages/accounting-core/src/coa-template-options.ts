/**
 * Chart of Accounts template metadata (task #130) — kept dependency-free
 * (no db/schema, no server-only imports) so Client Components can import
 * it directly, same reasoning as roles.ts: src/lib/coa.ts pulls in the
 * Postgres driver transitively (via db/schema.ts), which must never end
 * up in a client bundle just to render a <select> of template names.
 * src/lib/coa.ts imports CoaTemplateKey and this list to build the real
 * account arrays, so the two never drift.
 */
export type CoaTemplateKey = "umum" | "jasa" | "dagang" | "manufaktur" | "koperasi";

export type CoaTemplateOption = {
  key: CoaTemplateKey;
  labelEn: string;
  labelId: string;
  descriptionEn: string;
};

export const COA_TEMPLATE_OPTIONS: CoaTemplateOption[] = [
  {
    key: "umum",
    labelEn: "General",
    labelId: "Umum",
    descriptionEn: "A balanced starting point for any business — the default template.",
  },
  {
    key: "jasa",
    labelEn: "Services",
    labelId: "Jasa",
    descriptionEn: "Consultancies, agencies, studios — no inventory, billed by engagement or retainer.",
  },
  {
    key: "dagang",
    labelEn: "Trading / Retail",
    labelId: "Dagang",
    descriptionEn: "Buy-and-resell businesses — toko, distributors — with purchase/sales return accounts.",
  },
  {
    key: "manufaktur",
    labelEn: "Manufacturing",
    labelId: "Manufaktur",
    descriptionEn: "Raw materials -> work-in-process -> finished goods, with factory overhead tracked separately.",
  },
  {
    key: "koperasi",
    labelEn: "Cooperative",
    labelId: "Koperasi",
    descriptionEn: "Member capital (Simpanan Pokok/Wajib) and SHU in place of shareholder equity, per UU No. 25/1992.",
  },
];
