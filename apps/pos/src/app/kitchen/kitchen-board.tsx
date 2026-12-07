"use client";

import { useActionState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { useLanguage } from "@nalara/i18n";
import { advanceKitchenLineStatusAction, type PosFormState } from "../pos-actions";

type KitchenLine = { id: number; description: string; quantity: number; kitchenStatus: "Sent" | "Preparing" | "Ready"; sentAt: string | null };
type KitchenTicket = { orderId: number; orderNumber: string; label: string; lines: KitchenLine[] };

const NEXT_STATUS: Record<KitchenLine["kitchenStatus"], "Preparing" | "Ready"> = { Sent: "Preparing", Preparing: "Ready", Ready: "Ready" };
const STATUS_BADGE: Record<KitchenLine["kitchenStatus"], string> = {
  Sent: "bg-sky-100 text-sky-800",
  Preparing: "bg-amber-100 text-amber-800",
  Ready: "bg-emerald-100 text-emerald-800",
};

const POLL_INTERVAL_MS = 12_000;

function AdvanceButton({ line }: { line: KitchenLine }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(advanceKitchenLineStatusAction, undefined);
  if (line.kitchenStatus === "Ready") {
    return <Badge className={STATUS_BADGE.Ready}>{t("pos.kitchen.status.Ready")}</Badge>;
  }
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <input type="hidden" name="lineId" value={line.id} />
      <input type="hidden" name="toStatus" value={NEXT_STATUS[line.kitchenStatus]} />
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "…" : t(`pos.kitchen.advanceTo.${NEXT_STATUS[line.kitchenStatus]}`)}
      </Button>
      {state?.error && <span className="text-xs text-destructive">{state.error}</span>}
    </form>
  );
}

/**
 * Polls by calling router.refresh() every POLL_INTERVAL_MS, this is a
 * Server Component board re-rendered with fresh data rather than a
 * client-fetched/websocket one — simple and good enough for a single
 * kitchen screen, per this pass's scope.
 */
export function KitchenBoard({ tickets }: { tickets: KitchenTicket[] }) {
  const { t } = useLanguage();
  const router = useRouter();

  useEffect(() => {
    const interval = setInterval(() => router.refresh(), POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [router]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="font-heading text-xl font-bold">{t("pos.kitchen.title")}</h1>
        <Link href="/" className="text-sm text-brand underline-offset-4 hover:underline">
          {t("pos.kitchen.backToPos")}
        </Link>
      </div>
      {tickets.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t("pos.kitchen.empty")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tickets.map((ticket) => (
            <div key={ticket.orderId} className="flex flex-col gap-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between border-b border-border pb-2">
                <span className="font-heading font-semibold">{ticket.label}</span>
                <span className="text-xs text-muted-foreground">{ticket.orderNumber}</span>
              </div>
              <div className="flex flex-col gap-2">
                {ticket.lines.map((line) => (
                  <div key={line.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>
                      {line.quantity} × {line.description}
                    </span>
                    <AdvanceButton line={line} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
