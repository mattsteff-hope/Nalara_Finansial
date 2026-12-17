"use client";

import { useActionState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { useLanguage } from "@nalara/i18n";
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
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<QrisFormState, FormData>(createQrisPaymentAction, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="invoiceId" value={invoiceId} />
      <Button type="submit" size="sm" variant="outline" disabled={pending} className="w-fit">
        {pending ? "…" : t("acctSales.qris.pay")}
      </Button>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

function SimulateButton({ requestId }: { requestId: number }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<QrisFormState, FormData>(simulatePaymentReceivedAction, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-1">
      <input type="hidden" name="requestId" value={requestId} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : t("acctSales.qris.simulate")}
      </Button>
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}

function CancelButton({ requestId }: { requestId: number }) {
  const { t } = useLanguage();
  const [, formAction, pending] = useActionState<QrisFormState, FormData>(cancelQrisPaymentAction, undefined);
  return (
    <form action={formAction}>
      <input type="hidden" name="requestId" value={requestId} />
      <Button type="submit" size="sm" variant="ghost" disabled={pending} className="text-destructive hover:text-destructive">
        {pending ? "…" : t("acctSales.qris.cancel")}
      </Button>
    </form>
  );
}

const STATUS_KEYS: Record<string, string> = {
  Pending: "acctSales.qris.status.Pending",
  Paid: "acctSales.qris.status.Paid",
  Expired: "acctSales.qris.status.Expired",
  Cancelled: "acctSales.qris.status.Cancelled",
};

/** Per-invoice QRIS payment panel — sits in the invoice card's payment area. */
export function QrisPanel({ invoiceId, requests }: { invoiceId: number; requests: PaymentRequestRow[] }) {
  const { t } = useLanguage();
  const pending = requests.find((r) => r.status === "Pending");

  if (!pending) {
    return <CreateButton invoiceId={invoiceId} />;
  }

  const expired = new Date(pending.expiresAt) < new Date();
  const statusLabel = STATUS_KEYS[pending.status] ? t(STATUS_KEYS[pending.status]) : pending.status;

  return (
    <div className="flex flex-col items-start gap-2 rounded-md border border-border/60 bg-muted/10 p-3">
      <p className="text-xs font-medium text-muted-foreground">
        QRIS · {formatCents(pending.amountCents)} · {expired ? t(STATUS_KEYS.Expired) : statusLabel}
        {pending.provider === "mock" && ` · ${t("acctSales.qris.sandbox")}`}
      </p>
      {pending.qrImageDataUrl && !expired && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={pending.qrImageDataUrl} alt={t("acctSales.qris.qrAlt")} className="h-40 w-40 rounded-md border border-border/60 bg-white p-1" />
      )}
      <div className="flex flex-wrap gap-2">
        {!expired && <SimulateButton requestId={pending.id} />}
        <CancelButton requestId={pending.id} />
      </div>
    </div>
  );
}
