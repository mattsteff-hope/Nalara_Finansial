"use client";

import { useActionState, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";
import { SELLER_NPWP_FALLBACK, TRANSACTION_CODE_LABELS } from "@/lib/efaktur";
import {
  cancelEfakturAction,
  createReplacementEfakturAction,
  fileEfakturAction,
  generateEfakturAction,
  type EfakturFormState,
} from "./efaktur-actions";

export type EfakturRow = {
  id: number;
  status: string;
  transactionCode: string;
  fakturNumber: string | null;
  buyerNpwp: string | null;
  buyerNik: string | null;
  dppCents: number;
  ppnCents: number;
  payloadJson: string | null;
  filedAt: string | null;
  replacesEfakturId: number | null;
};

const STATUS_STYLE: Record<string, string> = {
  Draft: "bg-muted text-muted-foreground",
  ReadyToFile: "bg-status-warning-bg text-status-warning-fg",
  Filed: "bg-status-positive-bg text-status-positive-fg",
  Replaced: "bg-muted text-muted-foreground",
  Cancelled: "bg-destructive/10 text-destructive",
};

const STATUS_KEYS: Record<string, string> = {
  Draft: "acctSales.efaktur.status.Draft",
  ReadyToFile: "acctSales.efaktur.status.ReadyToFile",
  Filed: "acctSales.efaktur.status.Filed",
  Replaced: "acctSales.efaktur.status.Replaced",
  Cancelled: "acctSales.efaktur.status.Cancelled",
};

const TRANSACTION_CODE_KEYS: Record<string, string> = {
  "01": "acctSales.efaktur.code.01",
  "02": "acctSales.efaktur.code.02",
  "03": "acctSales.efaktur.code.03",
  "04": "acctSales.efaktur.code.04",
  "06": "acctSales.efaktur.code.06",
  "07": "acctSales.efaktur.code.07",
  "08": "acctSales.efaktur.code.08",
  "09": "acctSales.efaktur.code.09",
};

function GenerateForm({ invoiceId }: { invoiceId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<EfakturFormState, FormData>(generateEfakturAction, undefined);
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <Select name="transactionCode" defaultValue="01" className="h-8 w-64 text-xs">
        {Object.entries(TRANSACTION_CODE_LABELS).map(([code, label]) => {
          const labelKey = TRANSACTION_CODE_KEYS[code];
          return (
            <option key={code} value={code}>
              {labelKey ? t(labelKey) : label}
            </option>
          );
        })}
      </Select>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "…" : t("acctSales.efaktur.generate")}
      </Button>
      {state?.error && <p className="w-full text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="w-full text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function FileButton({ efakturId }: { efakturId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<EfakturFormState, FormData>(fileEfakturAction, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="efakturId" value={efakturId} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : t("acctSales.efaktur.file")}
      </Button>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function CancelButton({ efakturId }: { efakturId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<EfakturFormState, FormData>(cancelEfakturAction, undefined);
  return (
    <form action={formAction}>
      <input type="hidden" name="efakturId" value={efakturId} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} className="text-destructive hover:text-destructive">
        {pending ? "…" : t("acctSales.efaktur.cancel")}
      </Button>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function ReplaceButton({ efakturId }: { efakturId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<EfakturFormState, FormData>(createReplacementEfakturAction, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="efakturId" value={efakturId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "…" : t("acctSales.efaktur.replace")}
      </Button>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function localizePayloadJson(payloadJson: string, t: (key: string) => string): string {
  try {
    const parsed: unknown = JSON.parse(payloadJson);
    if (!parsed || typeof parsed !== "object") return payloadJson;
    const payload = parsed as Record<string, unknown>;
    payload._note = t("acctSales.efaktur.payload.note");
    const seller = payload.penjual;
    if (seller && typeof seller === "object") {
      const sellerFields = seller as Record<string, unknown>;
      if (
        sellerFields.npwp === SELLER_NPWP_FALLBACK ||
        sellerFields.npwp === null ||
        sellerFields.npwp === ""
      ) {
        sellerFields.npwp = t("acctSales.efaktur.payload.npwpMissing");
      }
    }
    return JSON.stringify(payload, null, 2);
  } catch {
    return payloadJson;
  }
}

function PayloadViewer({ payloadJson }: { payloadJson: string | null }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  if (!payloadJson) return null;
  const shownPayload = open ? localizePayloadJson(payloadJson, t) : null;
  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setOpen((o) => !o);
          }
        }}
        className="w-fit cursor-pointer text-xs text-muted-foreground underline transition-colors hover:text-foreground active:opacity-60"
      >
        {open ? t("acctSales.efaktur.payload.hide") : t("acctSales.efaktur.payload.show")}
      </div>
      {open && (
        <pre className="mt-1 max-h-64 overflow-auto rounded-md border border-border/60 bg-muted/20 p-2 text-[10px] leading-relaxed">
          {shownPayload}
        </pre>
      )}
    </div>
  );
}

/** Per-invoice e-Faktur generation/filing panel — sits alongside AttachmentsPanel on the invoice card. */
export function EfakturPanel({ invoiceId, documents }: { invoiceId: number; documents: EfakturRow[] }) {
  const { t } = useLanguage();
  // The document chain (Filed → Replaced → new Filed → …) sorted newest
  // first — the "current" document is whichever isn't Replaced.
  const sorted = [...documents].sort((a, b) => b.id - a.id);
  const active = sorted.find((d) => d.status !== "Replaced" && d.status !== "Cancelled");

  return (
    <div className="rounded-md border border-border/60 p-2">
      <p className="mb-2 text-xs font-medium text-muted-foreground">{t("acctSales.efaktur.title")}</p>
      {sorted.length === 0 ? (
        <GenerateForm invoiceId={invoiceId} />
      ) : (
        <div className="flex flex-col gap-2">
          {sorted.map((doc) => (
            <div key={doc.id} className="flex flex-col gap-1.5 rounded-md border border-border/40 p-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge className={STATUS_STYLE[doc.status] ?? ""}>
                  {STATUS_KEYS[doc.status] ? t(STATUS_KEYS[doc.status]) : doc.status}
                </Badge>
                {doc.fakturNumber && <span className="font-mono">{doc.fakturNumber}</span>}
                <span className="text-muted-foreground">
                  DPP {formatCents(doc.dppCents)} · PPN {formatCents(doc.ppnCents)}
                </span>
                {doc.replacesEfakturId && <span className="text-muted-foreground italic">(Faktur Pengganti)</span>}
              </div>
              {!doc.buyerNpwp && !doc.buyerNik && doc.status !== "Filed" && (
                <p className="text-xs text-status-warning-fg">{t("acctSales.efaktur.buyerNoTaxId")}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                {(doc.status === "Draft" || doc.status === "ReadyToFile") && <FileButton efakturId={doc.id} />}
                {(doc.status === "Draft" || doc.status === "ReadyToFile") && <CancelButton efakturId={doc.id} />}
                {doc.status === "Filed" && doc === active && <ReplaceButton efakturId={doc.id} />}
              </div>
              <PayloadViewer payloadJson={doc.payloadJson} />
            </div>
          ))}
          {!active && <GenerateForm invoiceId={invoiceId} />}
        </div>
      )}
    </div>
  );
}
