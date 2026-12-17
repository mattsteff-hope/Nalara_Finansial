"use client";

import { useMemo, useState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Input } from "@nalara/ui/components/ui/input";
import { Select } from "@nalara/ui/components/ui/select";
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

/**
 * Coretax Filing (Phase 20) — a company-wide, read-only roll-up of every
 * e-Faktur document across all invoices (generation/filing itself
 * happens per-invoice via EfakturPanel on the Invoices tab). Lets an
 * accountant see filing status and total PPN at a glance without opening
 * every invoice — same "read-only reporting window" role Audit Trail
 * plays for the audit log.
 */
export function CoretaxFilingView({ rows }: { rows: CoretaxFilingRow[] }) {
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
          <h3 className="font-heading font-semibold">Coretax Filing</h3>
          <p className="text-xs text-muted-foreground">
            Every generated e-Faktur across all invoices. Generate and file from the invoice itself, on the Invoices tab.
          </p>
        </div>
        <div className="flex gap-2">
          <Select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 w-40">
            <option value="all">All statuses</option>
            <option value="Draft">Draft</option>
            <option value="ReadyToFile">Ready to file</option>
            <option value="Filed">Filed</option>
            <option value="Replaced">Replaced</option>
            <option value="Cancelled">Cancelled</option>
          </Select>
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search invoice, customer, NSFP…" className="h-8 w-64" />
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
          No e-Faktur documents generated yet — generate one from an invoice on the Invoices tab.
        </p>
      ) : filtered.length === 0 ? (
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">No documents match this filter.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2">Invoice</th>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">NSFP</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">DPP</th>
                <th className="px-3 py-2 text-right">PPN</th>
                <th className="px-3 py-2">Filed</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-b border-border align-top last:border-none">
                  <td className="whitespace-nowrap px-3 py-2 font-medium">{r.invoiceNumber}</td>
                  <td className="px-3 py-2 text-muted-foreground">{r.customerName}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{r.fakturNumber ?? "—"}</td>
                  <td className="px-3 py-2">
                    <Badge className={STATUS_STYLE[r.status] ?? ""}>{r.status}</Badge>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{formatCents(r.dppCents)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{formatCents(r.ppnCents)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                    {r.filedAt ? new Date(r.filedAt).toLocaleDateString("id-ID", { dateStyle: "medium" }) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.some((r) => r.status === "Filed") && (
        <p className="text-xs text-muted-foreground">Total PPN Output on Filed documents: {formatCents(totalPpnFiled)}.</p>
      )}
    </div>
  );
}
