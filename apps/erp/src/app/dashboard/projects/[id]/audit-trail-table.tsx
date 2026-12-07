export type AuditRow = {
  id: number;
  userName: string;
  action: string;
  detail: string | null;
  createdAt: Date;
};

/** Read-only, newest-first. No update/delete action exists anywhere in the
 * app for audit_log rows — this table is the only view onto them. */
export function AuditTrailTable({ rows }: { rows: AuditRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
        No activity recorded yet for this project.
      </p>
    );
  }

  return (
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
          {rows.map((row) => (
            <tr key={row.id} className="border-b border-border last:border-none align-top">
              <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">
                {row.createdAt.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
              </td>
              <td className="whitespace-nowrap px-3 py-2 font-medium">{row.userName}</td>
              <td className="whitespace-nowrap px-3 py-2">{row.action}</td>
              <td className="px-3 py-2 text-muted-foreground">{row.detail ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
