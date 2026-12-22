export const INVOICE_DRAFT_KEY = "nalara.invoice-draft.v1";
export const JOURNAL_DRAFT_KEY = "nalara.journal-draft.v1";

export type InvoiceDraftRow = {
  description: string;
  quantity: string;
  unitPrice: string;
  revenueAccountId: string;
  sellsInventory: boolean;
  itemId: string;
  warehouseId: string;
};

export type InvoiceDraftData = {
  rows: InvoiceDraftRow[];
  customerId: string;
  issueDate: string;
  dueDate: string;
  paymentTermDays: number | null;
  currency: string;
  rateDate: string;
  memo: string;
  includePpn: boolean;
  ppnRatePercent: string;
  customerName: string;
  totalCents: number;
};

export type InvoiceDraft = InvoiceDraftData & { version: 1; savedAt: string };

export type JournalDraftRow = {
  accountId: string;
  direction: "debit" | "credit";
  amount: string;
  memo: string;
};

export type JournalDraftData = {
  rows: JournalDraftRow[];
  entryDate: string;
  memo: string;
  mode: "simple" | "accountant";
  selectedTemplateId: string | null;
  totalCents: number;
};

export type JournalDraft = JournalDraftData & { version: 1; savedAt: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readStoredRecord(key: string): Record<string, unknown> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1 || typeof parsed.savedAt !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function readInvoiceDraft(): InvoiceDraft | null {
  const draft = readStoredRecord(INVOICE_DRAFT_KEY);
  if (!draft || !Array.isArray(draft.rows) || draft.rows.length === 0) return null;
  if (
    typeof draft.customerId !== "string" ||
    typeof draft.issueDate !== "string" ||
    typeof draft.dueDate !== "string" ||
    typeof draft.currency !== "string" ||
    typeof draft.rateDate !== "string" ||
    typeof draft.memo !== "string" ||
    typeof draft.includePpn !== "boolean" ||
    typeof draft.ppnRatePercent !== "string"
  ) {
    return null;
  }
  const rows: InvoiceDraftRow[] = [];
  for (const row of draft.rows) {
    if (!isRecord(row)) continue;
    rows.push({
      description: String(row.description ?? ""),
      quantity: String(row.quantity ?? "1"),
      unitPrice: String(row.unitPrice ?? ""),
      revenueAccountId: String(row.revenueAccountId ?? ""),
      sellsInventory: row.sellsInventory === true,
      itemId: String(row.itemId ?? ""),
      warehouseId: String(row.warehouseId ?? ""),
    });
  }
  if (rows.length === 0) return null;
  return {
    version: 1,
    savedAt: draft.savedAt as string,
    rows,
    customerId: draft.customerId,
    issueDate: draft.issueDate,
    dueDate: draft.dueDate,
    paymentTermDays: typeof draft.paymentTermDays === "number" ? draft.paymentTermDays : null,
    currency: draft.currency,
    rateDate: draft.rateDate,
    memo: draft.memo,
    includePpn: draft.includePpn,
    ppnRatePercent: draft.ppnRatePercent,
    customerName: typeof draft.customerName === "string" ? draft.customerName : "",
    totalCents: typeof draft.totalCents === "number" ? draft.totalCents : 0,
  };
}

export function writeInvoiceDraft(data: InvoiceDraftData) {
  try {
    window.localStorage.setItem(
      INVOICE_DRAFT_KEY,
      JSON.stringify({ ...data, version: 1, savedAt: new Date().toISOString() }),
    );
  } catch {
    // Storage is optional.
  }
}

export function clearInvoiceDraft() {
  try {
    window.localStorage.removeItem(INVOICE_DRAFT_KEY);
  } catch {
    // Storage is optional.
  }
}

export function readJournalDraft(): JournalDraft | null {
  const draft = readStoredRecord(JOURNAL_DRAFT_KEY);
  if (!draft || !Array.isArray(draft.rows) || draft.rows.length < 2) return null;
  if (typeof draft.entryDate !== "string" || typeof draft.memo !== "string") return null;
  if (draft.mode !== "simple" && draft.mode !== "accountant") return null;
  const rows: JournalDraftRow[] = [];
  for (const row of draft.rows) {
    if (!isRecord(row)) continue;
    if (row.direction !== "debit" && row.direction !== "credit") continue;
    rows.push({
      accountId: String(row.accountId ?? ""),
      direction: row.direction,
      amount: String(row.amount ?? ""),
      memo: String(row.memo ?? ""),
    });
  }
  if (rows.length < 2) return null;
  return {
    version: 1,
    savedAt: draft.savedAt as string,
    rows,
    entryDate: draft.entryDate,
    memo: draft.memo,
    mode: draft.mode,
    selectedTemplateId: typeof draft.selectedTemplateId === "string" ? draft.selectedTemplateId : null,
    totalCents: typeof draft.totalCents === "number" ? draft.totalCents : 0,
  };
}

export function writeJournalDraft(data: JournalDraftData) {
  try {
    window.localStorage.setItem(
      JOURNAL_DRAFT_KEY,
      JSON.stringify({ ...data, version: 1, savedAt: new Date().toISOString() }),
    );
  } catch {
    // Storage is optional.
  }
}

export function clearJournalDraft() {
  try {
    window.localStorage.removeItem(JOURNAL_DRAFT_KEY);
  } catch {
    // Storage is optional.
  }
}

export function invoiceDraftSignature(data: InvoiceDraftData) {
  return JSON.stringify({
    rows: data.rows,
    customerId: data.customerId,
    issueDate: data.issueDate,
    dueDate: data.dueDate,
    paymentTermDays: data.paymentTermDays,
    currency: data.currency,
    rateDate: data.rateDate,
    memo: data.memo,
    includePpn: data.includePpn,
    ppnRatePercent: data.ppnRatePercent,
  });
}

export function journalDraftSignature(data: JournalDraftData) {
  return JSON.stringify({
    rows: data.rows,
    entryDate: data.entryDate,
    memo: data.memo,
    mode: data.mode,
    selectedTemplateId: data.selectedTemplateId,
  });
}
