"use client";

import { useActionState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { formatCents } from "@nalara/accounting-core";
import { decideEmergencyBudgetAction } from "./actions";

export type EmergencyRequestRow = {
  id: number;
  fiscalYear: string;
  amountCents: number;
  reason: string;
  status: string;
  requestedByName: string;
};

// Nalara Brand Book Vol. 02 — semantic status tokens that adapt to the
// current light/dark surface.
const STATUS_STYLES: Record<string, { bg: string; fg: string }> = {
  Pending: { bg: "var(--status-neutral-bg)", fg: "var(--status-neutral-fg)" },
  Approved: { bg: "var(--status-positive-bg)", fg: "var(--status-positive-fg)" },
  Rejected: { bg: "var(--status-critical-bg)", fg: "var(--status-critical-fg)" },
};

export function EmergencyRequestsList({
  requests,
  canDecide,
}: {
  requests: EmergencyRequestRow[];
  canDecide: boolean;
}) {
  if (requests.length === 0) {
    return <p className="text-sm text-muted-foreground">No emergency budget requests yet.</p>;
  }

  return (
    <ul className="flex flex-col gap-2">
      {requests.map((request) => (
        <RequestRow key={request.id} request={request} canDecide={canDecide} />
      ))}
    </ul>
  );
}

function RequestRow({ request, canDecide }: { request: EmergencyRequestRow; canDecide: boolean }) {
  const [, formAction, pending] = useActionState(decideEmergencyBudgetAction, undefined);
  const style = STATUS_STYLES[request.status] ?? STATUS_STYLES.Pending;

  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">
          FY{request.fiscalYear} · {formatCents(request.amountCents)}
        </span>
        <span className="text-xs text-muted-foreground">
          {request.reason} — requested by {request.requestedByName}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Badge style={{ backgroundColor: style.bg, color: style.fg }}>{request.status}</Badge>
        {canDecide && request.status === "Pending" && (
          <>
            <form action={formAction}>
              <input type="hidden" name="requestId" value={request.id} />
              <input type="hidden" name="decision" value="Approved" />
              <Button type="submit" size="sm" disabled={pending}>
                Approve
              </Button>
            </form>
            <form action={formAction}>
              <input type="hidden" name="requestId" value={request.id} />
              <input type="hidden" name="decision" value="Rejected" />
              <Button type="submit" size="sm" variant="outline" disabled={pending}>
                Reject
              </Button>
            </form>
          </>
        )}
      </div>
    </li>
  );
}
