"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { formatCents } from "@nalara/accounting-core";
import { cancelQrisPaymentAction, createQrisPaymentAction, simulatePaymentReceivedAction, type QrisFormState } from "./qris-actions";

export type PaymentRequestRow = {
  id: number;
  provider: string;
  amountCents: number;
  status: string;
  qrImageDataUrl: string | null;
  expiresAt: string; // ISO
};

function CreateButton({ invoiceId }: { invoiceId: number }) {
  const [state, formAction, pending] = useActionState<QrisFormState, FormData>(createQrisPaymentAction, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending} className="w-fit">
        {pending ? "…" : "Pay via QRIS"}
      </Button>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function SimulateButton({ requestId }: { requestId: number }) {
  const [state, formAction, pending] = useActionState<QrisFormState, FormData>(simulatePaymentReceivedAction, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="requestId" value={requestId} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : "Simulate payment received"}
      </Button>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function CancelButton({ requestId }: { requestId: number }) {
  const [, formAction, pending] = useActionState<QrisFormState, FormData>(cancelQrisPaymentAction, undefined);
  return (
    <form action={formAction}>
      <input type="hidden" name="requestId" value={requestId} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} className="text-destructive hover:text-destructive">
        {pending ? "…" : "Cancel"}
      </Button>
    </form>
  );
}

const STATUS_LABEL: Record<string, string> = {
  Pending: "Awaiting payment",
  Paid: "Paid",
  Expired: "Expired",
  Cancelled: "Cancelled",
};

/** Per-invoice QRIS payment panel — sits in the invoice card's payment area. */
export function QrisPanel({ invoiceId, requests }: { invoiceId: number; requests: PaymentRequestRow[] }) {
  const pending = requests.find((r) => r.status === "Pending");

  if (!pending) {
    return <CreateButton invoiceId={invoiceId} />;
  }

  const expired = new Date(pending.expiresAt) < new Date();

  return (
    <div className="flex flex-col items-start gap-2 rounded-md border border-border/60 bg-muted/10 p-3">
      <p className="text-xs font-medium text-muted-foreground">
        QRIS · {formatCents(pending.amountCents)} · {expired ? "Expired" : STATUS_LABEL[pending.status]}
        {pending.provider === "mock" && " · sandbox — not a real payment gateway"}
      </p>
      {pending.qrImageDataUrl && !expired && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={pending.qrImageDataUrl} alt="QRIS payment QR code" className="h-40 w-40 rounded-md border border-border/60 bg-white p-1" />
      )}
      <div className="flex flex-wrap gap-2">
        {!expired && <SimulateButton requestId={pending.id} />}
        <CancelButton requestId={pending.id} />
      </div>
    </div>
  );
}
