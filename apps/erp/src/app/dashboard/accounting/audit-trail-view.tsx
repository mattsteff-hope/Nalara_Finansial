"use client";

import { useMemo, useState } from "react";
import { Input } from "@nalara/ui/components/ui/input";

export type AuditLogRow = {
  id: number;
  userName: string;
  action: string;
  detail: string | null;
  createdAt: string; // ISO
};

/**
 * Audit Trail viewer (Phase 19 — "operational gaps"). Read-only,
 * newest-first window onto the company's whole `audit_log` table — every
 * feature in the app already calls logAudit() on every write (invoices,
 * bills, journal entries, payroll runs, role changes, attachments, and
 * so on), so this view needed no new data collection, only a UI. The
 * server passes the most recent 500 rows for the company; this component
 * does client-side text filtering over that window.
 */
export function AuditTrailView({ rows }: { rows: AuditLogRow[] }) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.userName.toLowerCase().includes(q) ||
        r.action.toLowerCase().includes(q) ||
        (r.detail ?? "").toLowerCase().includes(q),
    );
  }, [rows, query]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-heading font-semibold">Audit trail</h3>
          <p className="text-xs text-muted-foreground">
            Every change made in Accounting — who, what, and when. Read-only; nothing here can be edited or deleted.
          </p>
        </div>
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by person, action, or detail…"
          className="h-8 w-full sm:w-72"
        />
      </div>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">No activity recorded yet.</p>
      ) : filtered.length === 0 ? (
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">No activity matches &ldquo;{query}&rdquo;.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2">When</th>
                <th className="px-3 py-2">Who</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Detail</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.id} className="border-b border-border align-top last:border-none">
                  <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                    {new Date(row.createdAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-medium">{row.userName}</td>
                  <td className="whitespace-nowrap px-3 py-2">{row.action}</td>
                  <td className="px-3 py-2 text-muted-foreground">{row.detail ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {rows.length >= 500 && (
        <p className="text-xs text-muted-foreground">Showing the 500 most recent entries.</p>
      )}
    </div>
  );
}
