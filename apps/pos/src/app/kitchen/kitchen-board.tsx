"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@nalara/ui/components/ui/badge";
import { Button } from "@nalara/ui/components/ui/button";
import { useLanguage } from "@nalara/i18n";
import { ThemeToggle } from "../theme-toggle";
import { advanceKitchenLineStatusAction, type PosFormState } from "../pos-actions";

type KitchenLine = { id: number; description: string; quantity: number; kitchenStatus: "Sent" | "Preparing" | "Ready"; sentAt: string | null; station: string; course: string };
type KitchenTicket = { orderId: number; orderNumber: string; label: string; lines: KitchenLine[] };

const NEXT_STATUS: Record<KitchenLine["kitchenStatus"], "Preparing" | "Ready"> = { Sent: "Preparing", Preparing: "Ready", Ready: "Ready" };
const STATUS_BADGE: Record<KitchenLine["kitchenStatus"], string> = {
  Sent: "bg-sky-100 text-sky-800",
  Preparing: "bg-amber-100 text-amber-800",
  Ready: "bg-emerald-100 text-emerald-800",
};
const COURSE_ORDER = ["Starter", "Main", "Dessert"];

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
 * Polls by calling router.refresh() every POLL_INTERVAL_MS. Phase 35 (P4) adds
 * station filter tabs (categories carry a free-text station) and groups each
 * ticket's lines by course (Starter / Main / Dessert) so the pass can fire in
 * order; the course is a snapshot on the order line, taken when it was added.
 */
export function KitchenBoard({ tickets }: { tickets: KitchenTicket[] }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [activeStation, setActiveStation] = useState<string>("All");

  useEffect(() => {
    const interval = setInterval(() => router.refresh(), POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [router]);

  const stations = useMemo(() => {
    const set = new Set<string>();
    for (const ticket of tickets) for (const line of ticket.lines) set.add(line.station || "Kitchen");
    return [...set].sort();
  }, [tickets]);

  const station = stations.includes(activeStation) ? activeStation : "All";
  const visibleTickets = useMemo(
    () =>
      tickets
        .map((ticket) => ({ ...ticket, lines: ticket.lines.filter((line) => station === "All" || (line.station || "Kitchen") === station) }))
        .filter((ticket) => ticket.lines.length > 0),
    [tickets, station],
  );

  function courseLabel(course: string) {
    const key = course.toLowerCase();
    if (course === "Starter" || course === "Main" || course === "Dessert") return t(`pos.kitchen.course.${key}`);
    return course;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-heading text-xl font-bold">{t("pos.kitchen.title")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {stations.length > 1 || (stations.length === 1 && stations[0] !== "Kitchen") ? (
            <>
              <button
                type="button"
                onClick={() => setActiveStation("All")}
                className={`rounded-md border px-3 py-1.5 text-sm ${station === "All" ? "border-brand bg-brand/10 font-semibold text-brand" : "border-border text-muted-foreground hover:bg-accent/50"}`}
              >
                {t("pos.kitchen.stationAll")}
              </button>
              {stations.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => setActiveStation(name)}
                  className={`rounded-md border px-3 py-1.5 text-sm ${station === name ? "border-brand bg-brand/10 font-semibold text-brand" : "border-border text-muted-foreground hover:bg-accent/50"}`}
                >
                  {name}
                </button>
              ))}
            </>
          ) : null}
          <ThemeToggle />
          <Link href="/" className="text-sm text-brand underline-offset-4 hover:underline">
            {t("pos.kitchen.backToPos")}
          </Link>
        </div>
      </div>

      {visibleTickets.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{t("pos.kitchen.empty")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTickets.map((ticket) => {
            const courses = [...new Set(ticket.lines.map((line) => line.course || "Main"))].sort(
              (a, b) => (COURSE_ORDER.indexOf(a) === -1 ? 99 : COURSE_ORDER.indexOf(a)) - (COURSE_ORDER.indexOf(b) === -1 ? 99 : COURSE_ORDER.indexOf(b)),
            );
            return (
              <div key={ticket.orderId} className="flex flex-col gap-2 rounded-lg border border-border p-3">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span className="font-heading font-semibold">{ticket.label}</span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    {ticket.orderNumber}
                    <a
                      href={`/print/${ticket.orderId}?type=kitchen`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand underline-offset-4 hover:underline print:hidden"
                    >
                      Print
                    </a>
                  </span>
                </div>
                {courses.map((course) => (
                  <div key={course} className="flex flex-col gap-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{courseLabel(course)}</p>
                    {ticket.lines
                      .filter((line) => (line.course || "Main") === course)
                      .map((line) => (
                        <div key={line.id} className="flex items-center justify-between gap-2 text-sm">
                          <span>
                            {line.quantity} × {line.description}
                            <span className="ml-1.5 text-xs text-muted-foreground">{line.station}</span>
                          </span>
                          <AdvanceButton line={line} />
                        </div>
                      ))}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
