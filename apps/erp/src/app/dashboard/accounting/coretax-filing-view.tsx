"use client";

import { useMemo, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Input } from "@nalara/ui/components/ui/input";
import { Select } from "@nalara/ui/components/ui/select";
import { useLanguage } from "@nalara/i18n";
import { formatCents } from "@nalara/accounting-core";

export type CoretaxFilingRow = {
  id: number;
  invoiceNumber: string;
  customerName: string;
  status: string;
  transactionCode: string;
  fakturNumber: string | null;
  dppCents: number;
  ppnCents: number;
  filedAt: string | null;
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

/**
 * Coretax Filing (Phase 20) — a company-wide, read-only roll-up of every
 * e-Faktur document across all invoices (generation/filing itself
 * happens per-invoice via EfakturPanel on the Invoices tab). Lets an
 * accountant see filing status and total PPN at a glance without opening
 * every invoice — same "read-only reporting window" role Audit Trail
 * plays for the audit log.
 */
export function CoretaxFilingView({ rows }: { rows: CoretaxFilingRow[] }) {
  const { t, lang } = useLanguage();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (!q) return true;
      return r.invoiceNumber.toLowerCase().includes(q) || r.customerName.toLowerCase().includes(q) || (r.fakturNumber ?? "").toLowerCase().includes(q);
    });
  }, [rows, query, status]);

  const totalPpnFiled = filtered.filter((r) => r.status === "Filed").reduce((sum, r) => sum + r.ppnCents, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-heading font-semibold">{t("acctSales.coretax.title")}</h3>
          <p className="text-xs text-muted-foreground">
            {t("acctSales.coretax.subtitle")}
          </p>
        </div>
        <div className="flex gap-2">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 w-40">
            <option value="all">{t("acctSales.coretax.allStatuses")}</option>
            <option value="Draft">{t(STATUS_KEYS.Draft)}</option>
            <option value="ReadyToFile">{t(STATUS_KEYS.ReadyToFile)}</option>
            <option value="Filed">{t(STATUS_KEYS.Filed)}</option>
            <option value="Replaced">{t(STATUS_KEYS.Replaced)}</option>
            <option value="Cancelled">{t(STATUS_KEYS.Cancelled)}</option>
          </Select>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("acctSales.coretax.searchPlaceholder")} className="h-8 w-64" />
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
          {t("acctSales.coretax.empty")}
        </p>
      ) : filtered.length === 0 ? (
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">{t("acctSales.coretax.noMatches")}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2">{t("acctSales.coretax.col.invoice")}</th>
                <th className="px-3 py-2">{t("acctSales.coretax.col.customer")}</th>
                <th className="px-3 py-2">{t("acctSales.coretax.col.nsfp")}</th>
                <th className="px-3 py-2">{t("acctSales.coretax.col.status")}</th>
                <th className="px-3 py-2 text-right">{t("acctSales.coretax.col.dpp")}</th>
                <th className="px-3 py-2 text-right">{t("acctSales.coretax.col.ppn")}</th>
                <th className="px-3 py-2">{t("acctSales.coretax.col.filed")}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-b border-border align-top last:border-none">
                  <td className="whitespace-nowrap px-3 py-2 font-medium">{r.invoiceNumber}</td>
                  <td className="px-3 py-2 text-muted-foreground">{r.customerName}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{r.fakturNumber ?? "—"}</td>
                  <td className="px-3 py-2">
                    <Badge className={STATUS_STYLE[r.status] ?? ""}>
                      {STATUS_KEYS[r.status] ? t(STATUS_KEYS[r.status]) : r.status}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{formatCents(r.dppCents)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{formatCents(r.ppnCents)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                    {r.filedAt
                      ? new Date(r.filedAt).toLocaleDateString(lang === "id" ? "id-ID" : "en-US", { dateStyle: "medium" })
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.some((r) => r.status === "Filed") && (
        <p className="text-xs text-muted-foreground">
          {t("acctSales.coretax.totalPpn", { amount: formatCents(totalPpnFiled) })}
        </p>
      )}
    </div>
  );
}
