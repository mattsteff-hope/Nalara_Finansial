"use client";

import { useActionState } from "react";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { formatCents } from "@nalara/accounting-core";
import { isBeaMeteraiRequired, BEA_METERAI_DUTY_CENTS, BEA_METERAI_THRESHOLD_CENTS } from "@/lib/bea-meterai";
import { markStampDutyStampedAction, type StampDutyActionState } from "./stamp-duty-actions";

type StampDutyDocKind = "invoice" | "bill";

/**
 * Bea Meterai (Indonesian stamp duty) awareness flag (task #132). A
 * small badge for the collapsed row header — visible at a glance, no
 * click needed — plus a fuller panel with a "Mark as stamped" control
 * for the expanded body, right alongside DocumentPdfPanel. Renders
 * nothing for a document below the Rp 5,000,000 threshold, so it never
 * clutters the common case.
 */
export function StampDutyBadge({ totalCents, stamped }: { totalCents: number; stamped: boolean }) {
  if (!isBeaMeteraiRequired(totalCents)) return null;
  return stamped ? (
    <Badge className="bg-emerald-500/15 text-emerald-600">Meterai ✓</Badge>
  ) : (
    <Badge className="bg-amber-500/15 text-amber-600">Meterai diperlukan</Badge>
  );
}

export function StampDutyPanel({
  kind,
  id,
  totalCents,
  stamped,
  stampedAt,
}: {
  kind: StampDutyDocKind;
  id: number;
  totalCents: number;
  stamped: boolean;
  stampedAt: string | null;
}) {
  if (!isBeaMeteraiRequired(totalCents)) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-2 text-xs">
      <span className="text-amber-700">
        This document&apos;s value ({formatCents(totalCents)}) is above the {formatCents(BEA_METERAI_THRESHOLD_CENTS)} Bea Meterai
        threshold — a {formatCents(BEA_METERAI_DUTY_CENTS)} stamp duty applies (UU No. 10/2020). Affix an e-meterai (via Peruri) or a
        physical stamp, then mark it here.
      </span>
      {stamped ? (
        <span className="font-medium text-emerald-600">
          Stamped{stampedAt ? ` on ${new Date(stampedAt).toLocaleDateString("id-ID", { day: "2-digit", month: "long", year: "numeric" })}` : ""} ✓
        </span>
      ) : (
        <MarkStampedForm kind={kind} id={id} />
      )}
    </div>
  );
}

function MarkStampedForm({ kind, id }: { kind: StampDutyDocKind; id: number }) {
  const [state, formAction, pending] = useActionState<StampDutyActionState, FormData>(markStampDutyStampedAction, undefined);
  return (
    <form action={formAction} className="flex items-center gap-2">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "…" : "Mark as stamped"}
      </Button>
      {state?.error && <span className="text-destructive">{state.error}</span>}
      {state?.success && <span className="text-emerald-600">{state.success}</span>}
    </form>
  );
}
