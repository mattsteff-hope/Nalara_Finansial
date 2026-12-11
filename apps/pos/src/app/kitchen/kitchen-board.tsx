"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLanguage } from "@nalara/i18n";
import { ThemeToggle } from "../theme-toggle";
import { OfflineBanner } from "../offline-support";
import { OfflineSync } from "../offline-sync";
import { advanceKitchenLineStatusAction, markTicketReadyAction, type PosFormState } from "../pos-actions";
import { pushOfflineOp } from "@/lib/offline-outbox";

type KitchenLine = { id: number; description: string; quantity: number; kitchenStatus: "Sent" | "Preparing" | "Ready"; sentAt: string | null; station: string; course: string };
type KitchenTicket = { orderId: number; orderNumber: string; label: string; covers: number | null; openedAt: string; lines: KitchenLine[] };

const NEXT_STATUS: Record<KitchenLine["kitchenStatus"], "Preparing" | "Ready"> = { Sent: "Preparing", Preparing: "Ready", Ready: "Ready" };
const COURSE_ORDER = ["Starter", "Main", "Dessert"];
const POLL_INTERVAL_MS = 12_000;

const STATUS_STYLE: Record<KitchenLine["kitchenStatus"], string> = {
  Sent: "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300",
  Preparing: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  Ready: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
};
const STATUS_LABEL: Record<KitchenLine["kitchenStatus"], string> = { Sent: "DIKIRIM", Preparing: "DIPROSES", Ready: "SIAP" };

function minutesSince(iso: string | null, now: number) {
  if (!iso) return 0;
  return Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
}

function ageLabel(minutes: number) {
  if (minutes < 60) return `${minutes} mnt`;
  return `${Math.floor(minutes / 60)} j ${minutes % 60} mnt`;
}

function AdvanceButton({ line }: { line: KitchenLine }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(advanceKitchenLineStatusAction, undefined);
  if (line.kitchenStatus === "Ready") {
    // The row already renders the SIAP badge; no extra action for ready lines.
    return null;
  }
  return (
    <form
      action={formAction}
      className="shrink-0"
      onSubmit={(event) => {
        if (navigator.onLine) return;
        event.preventDefault();
        pushOfflineOp({ type: "advanceLine", lineId: line.id, toStatus: NEXT_STATUS[line.kitchenStatus] });
      }}
    >
      <input type="hidden" name="lineId" value={line.id} />
      <input type="hidden" name="toStatus" value={NEXT_STATUS[line.kitchenStatus]} />
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-border bg-card px-2 py-1 text-[10px] font-bold text-foreground transition-colors hover:bg-accent disabled:opacity-60"
      >
        {pending ? "…" : line.kitchenStatus === "Sent" ? "MULAI" : "SIAP"}
      </button>
      {state?.error && <span className="text-[9px] text-destructive">{state.error}</span>}
    </form>
  );
}

function AllReadyButton({ ticket }: { ticket: KitchenTicket }) {
  const [state, formAction, pending] = useActionState<PosFormState, FormData>(markTicketReadyAction, undefined);
  const pendingLines = ticket.lines.filter((line) => line.kitchenStatus !== "Ready").length;
  if (pendingLines === 0) return null;
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (navigator.onLine) return;
        event.preventDefault();
        pushOfflineOp({ type: "ticketReady", orderId: ticket.orderId });
      }}
    >
      <input type="hidden" name="orderId" value={ticket.orderId} />
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-brand px-3 py-2 text-[11px] font-extrabold tracking-wide text-brand-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {pending ? "…" : `✓ Semua siap (${pendingLines})`}
      </button>
      {state?.error && <p className="mt-1 text-[9px] text-destructive">{state.error}</p>}
    </form>
  );
}

function TicketCard({ ticket, now, compact }: { ticket: KitchenTicket; now: number; compact: boolean }) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const oldestSent = ticket.lines.reduce<string | null>((oldest, line) => {
    if (!line.sentAt) return oldest;
    if (!oldest) return line.sentAt;
    return new Date(line.sentAt) < new Date(oldest) ? line.sentAt : oldest;
  }, ticket.openedAt);
  const age = minutesSince(oldestSent, now);
  const urgent = age >= 20;
  const warn = age >= 10 && !urgent;
  const stations = [...new Set(ticket.lines.map((line) => line.station || "Kitchen"))];
  const courses = [...new Set(ticket.lines.map((line) => line.course || "Main"))].sort(
    (a, b) => (COURSE_ORDER.indexOf(a) === -1 ? 99 : COURSE_ORDER.indexOf(a)) - (COURSE_ORDER.indexOf(b) === -1 ? 99 : COURSE_ORDER.indexOf(b)),
  );

  function courseLabel(course: string) {
    const key = course.toLowerCase();
    if (course === "Starter" || course === "Main" || course === "Dessert") return t(`pos.kitchen.course.${key}`);
    return course;
  }

  return (
    <div className={`flex flex-col gap-2 rounded-xl border bg-card text-card-foreground ${compact ? "p-2.5" : "p-3.5"} ${urgent ? "border-destructive/60 shadow-[0_0_0_1px_rgba(163,42,42,0.25)]" : "border-border"}`}>
      <div className="flex items-start justify-between gap-2 border-b border-border pb-2">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold text-muted-foreground">#{ticket.orderNumber.replace(/\D/g, "") || ticket.orderNumber}</p>
          <p className={`truncate font-heading font-extrabold leading-tight ${compact ? "text-base" : "text-lg"}`}>{ticket.label}</p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
            urgent ? "border-destructive/50 bg-destructive/10 text-destructive" : warn ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300" : "border-border bg-muted text-muted-foreground"
          }`}
        >
          ⏱ {ageLabel(age)}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1 text-[9.5px] text-muted-foreground">
        <span className="rounded-full border border-border px-1.5 py-0.5">{ticket.covers ? `Dine-in · ${ticket.covers} tamu` : "Bawa pulang"}</span>
        {stations.map((station) => (
          <span key={station} className="rounded-full border border-border px-1.5 py-0.5">{station}</span>
        ))}
        <a
          href={`/print/${ticket.orderId}?type=kitchen`}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto text-brand underline-offset-4 hover:underline print:hidden"
        >
          Cetak
        </a>
      </div>

      {courses.map((course) => (
        <div key={course} className="flex flex-col gap-1">
          <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-muted-foreground">{courseLabel(course)}</p>
          {ticket.lines
            .filter((line) => (line.course || "Main") === course)
            .map((line) => (
              <div key={line.id} className={`flex items-center justify-between gap-2 rounded-lg bg-muted/60 dark:bg-black/20 ${compact ? "px-2 py-1.5" : "px-2.5 py-2"}`}>
                <div className="flex min-w-0 items-baseline gap-1.5">
                  <span className="text-[13px] font-extrabold text-brand">{line.quantity}×</span>
                  <span className={`min-w-0 truncate font-semibold ${compact ? "text-[12px]" : "text-[13px]"}`}>{line.description}</span>
                  {line.station && <span className="hidden text-[9px] text-muted-foreground sm:inline">{line.station}</span>}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <span className={`rounded px-1.5 py-0.5 text-[8.5px] font-extrabold tracking-wide ${STATUS_STYLE[line.kitchenStatus]}`}>
                    {line.kitchenStatus === "Ready" ? "SIAP" : line.kitchenStatus === "Preparing" ? "DIPROSES" : "DIKIRIM"}
                  </span>
                  <AdvanceButton line={line} />
                </div>
              </div>
            ))}
        </div>
      ))}

      <AllReadyButton ticket={ticket} />
    </div>
  );
}

export function KitchenBoard({ tickets }: { tickets: KitchenTicket[] }) {
  const { t } = useLanguage();
  const router = useRouter();
  const [activeStation, setActiveStation] = useState<string>("All");
  const [compact, setCompact] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [lastRefresh, setLastRefresh] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      router.refresh();
      setLastRefresh(Date.now());
    }, POLL_INTERVAL_MS);
    const clock = setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      clearInterval(interval);
      clearInterval(clock);
    };
  }, [router]);

  const stations = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ticket of tickets) for (const line of ticket.lines) {
      const key = line.station || "Kitchen";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [tickets]);

  const station = stations.some(([name]) => name === activeStation) ? activeStation : "All";
  const visibleTickets = useMemo(
    () =>
      tickets
        .map((ticket) => ({ ...ticket, lines: ticket.lines.filter((line) => station === "All" || (line.station || "Kitchen") === station) }))
        .filter((ticket) => ticket.lines.length > 0),
    [tickets, station],
  );

  const totalLines = visibleTickets.reduce((sum, ticket) => sum + ticket.lines.length, 0);
  const maxAge = visibleTickets.reduce((max, ticket) => {
    const oldest = ticket.lines.reduce<string | null>((acc, line) => (line.sentAt && (!acc || new Date(line.sentAt) < new Date(acc)) ? line.sentAt : acc), ticket.openedAt);
    return Math.max(max, minutesSince(oldest, now));
  }, 0);

  const summary = useMemo(() => {
    const map = new Map<string, Map<string, number>>();
    for (const ticket of visibleTickets) {
      for (const line of ticket.lines) {
        if (line.kitchenStatus === "Ready") continue;
        const stationName = line.station || "Kitchen";
        const byItem = map.get(stationName) ?? new Map<string, number>();
        byItem.set(line.description, (byItem.get(line.description) ?? 0) + line.quantity);
        map.set(stationName, byItem);
      }
    }
    return [...map.entries()];
  }, [visibleTickets]);

  async function toggleTabletMode() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // fullscreen may be blocked; non-fatal
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <OfflineBanner />
      <OfflineSync />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="font-heading text-2xl font-extrabold tracking-tight">DAPUR</h1>
        <span className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-[10.5px] font-semibold text-muted-foreground">
          <span className="size-2 animate-pulse rounded-full bg-emerald-500" />
          Langsung · {Math.max(0, Math.round((now - lastRefresh) / 1000))} dtk lalu
        </span>
        <span className="rounded-full border border-border bg-card px-2.5 py-1 text-[10.5px] font-semibold text-muted-foreground">TIKET <b className="text-foreground">{visibleTickets.length}</b></span>
        <span className="rounded-full border border-border bg-card px-2.5 py-1 text-[10.5px] font-semibold text-muted-foreground">USIA TIKET <b className="text-brand">{ageLabel(maxAge)}</b></span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <div className="flex overflow-hidden rounded-lg border border-border text-[10.5px] font-semibold">
            <button type="button" onClick={() => setCompact(false)} className={`px-2.5 py-1.5 ${!compact ? "bg-foreground text-background" : "bg-card text-muted-foreground"}`}>Nyaman</button>
            <button type="button" onClick={() => setCompact(true)} className={`px-2.5 py-1.5 ${compact ? "bg-foreground text-background" : "bg-card text-muted-foreground"}`}>Padat</button>
          </div>
          <button type="button" onClick={toggleTabletMode} className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-[10.5px] font-semibold text-foreground hover:bg-accent">
            ⛶ Mode tablet
          </button>
          <ThemeToggle />
          <Link href="/" className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-[10.5px] font-semibold text-brand hover:bg-accent">
            {t("pos.kitchen.backToPos")}
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setActiveStation("All")}
          className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors ${station === "All" ? "border-brand bg-brand/15 text-brand" : "border-border bg-card text-muted-foreground hover:bg-accent"}`}
        >
          Semua stasiun <span className="ml-1 opacity-70">{totalLines}</span>
        </button>
        {stations.map(([name, count]) => (
          <button
            key={name}
            type="button"
            onClick={() => setActiveStation(name)}
            className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors ${station === name ? "border-brand bg-brand/15 text-brand" : "border-border bg-card text-muted-foreground hover:bg-accent"}`}
          >
            {name} <span className="ml-1 opacity-70">{count}</span>
          </button>
        ))}
      </div>

      {visibleTickets.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">{t("pos.kitchen.empty")}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_220px]">
          <div className="grid grid-cols-1 content-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visibleTickets.map((ticket) => (
              <TicketCard key={ticket.orderId} ticket={ticket} now={now} compact={compact} />
            ))}
          </div>
          <aside className="flex flex-col gap-2 self-start rounded-xl border border-border bg-card p-3">
            <p className="text-[11px] font-extrabold">▦ Sisa per stasiun</p>
            <p className="text-[9.5px] text-muted-foreground">{totalLines} item · {visibleTickets.length} tiket</p>
            {summary.length === 0 && <p className="text-[10px] text-muted-foreground">Semua item sudah siap.</p>}
            {summary.map(([stationName, byItem]) => (
              <div key={stationName} className="flex flex-col gap-0.5">
                <p className="mt-1 text-[8.5px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{stationName}</p>
                {[...byItem.entries()].map(([item, qty]) => (
                  <div key={item} className="flex justify-between gap-2 text-[10.5px] text-muted-foreground">
                    <span className="min-w-0 truncate">{item}</span>
                    <b className="text-foreground">{qty}</b>
                  </div>
                ))}
              </div>
            ))}
          </aside>
        </div>
      )}
    </div>
  );
}
