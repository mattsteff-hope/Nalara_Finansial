"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, CircleAlert, CircleCheck, LifeBuoy, Search } from "lucide-react";
import { useLanguage } from "@nalara/i18n";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { Textarea } from "@nalara/ui/components/ui/textarea";
import { createSupportTicketAction } from "./actions";

export type SupportTicketListItem = {
  id: number;
  subject: string;
  description: string;
  impact: string;
  priority: string;
  status: string;
  responseDueAt: string;
  firstResponseAt: string | null;
  createdAt: string;
};

const FAQ_ITEMS = [
  "invoice",
  "payment",
  "journal",
  "draft",
  "billing",
  "validation",
  "access",
  "ticketProcess",
] as const;

const IMPACT_OPTIONS = [
  { value: "question", labelKey: "support.ticket.impact.question", detailKey: "support.ticket.impactDetail.question" },
  { value: "blocked", labelKey: "support.ticket.impact.blocked", detailKey: "support.ticket.impactDetail.blocked" },
  { value: "critical", labelKey: "support.ticket.impact.critical", detailKey: "support.ticket.impactDetail.critical" },
] as const;

function formatSupportDate(iso: string, lang: "id" | "en") {
  return new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(iso));
}

function priorityBadgeClass(priority: string) {
  if (priority === "P1") return "border-status-critical-fg/25 bg-status-critical-bg text-status-critical-fg";
  if (priority === "P2") return "border-status-warning-fg/25 bg-status-warning-bg text-status-warning-fg";
  return "border-border/70 bg-muted/50 text-muted-foreground";
}

function statusBadgeClass(status: string) {
  if (status === "resolved") return "border-status-positive-fg/25 bg-status-positive-bg text-status-positive-fg";
  if (status === "in_progress") return "border-primary/25 bg-primary/10 text-primary";
  return "border-border/70 bg-background/50 text-muted-foreground";
}

export function SupportCenter({
  tickets,
  defaultName,
  defaultEmail,
}: {
  tickets: SupportTicketListItem[];
  defaultName: string;
  defaultEmail: string;
}) {
  const { t, lang } = useLanguage();
  const pathname = usePathname();
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [state, formAction, pending] = useActionState(createSupportTicketAction, undefined);
  const successRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state?.success) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFormOpen(false);
    window.setTimeout(() => successRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 0);
  }, [state?.success]);

  const filteredFaq = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [...FAQ_ITEMS];
    return FAQ_ITEMS.filter((id) => {
      const question = t(`support.faq.${id}.q`).toLowerCase();
      const answer = t(`support.faq.${id}.a`).toLowerCase();
      return question.includes(needle) || answer.includes(needle);
    });
  }, [query, t]);

  return (
    <div className="flex flex-col gap-6">
      {state?.success && (
        <div
          ref={successRef}
          role="status"
          className="rounded-2xl border border-status-positive-fg/20 bg-status-positive-bg px-4 py-3.5 text-status-positive-fg"
        >
          <div className="flex items-start gap-2">
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            <div>
              <p className="text-sm font-medium">{t("support.ticket.successTitle")}</p>
              <p className="mt-1 text-xs leading-relaxed">
                {t("support.ticket.successBody", {
                  id: state.success.id,
                  priority: state.success.priority,
                  due: formatSupportDate(state.success.responseDueAt, lang),
                })}
              </p>
              <Link
                href={`/dashboard/support/${state.success.id}`}
                className="mt-2 inline-block text-xs font-medium underline underline-offset-4"
              >
                {t("support.ticket.view")}
              </Link>
            </div>
          </div>
        </div>
      )}

      <section className="desk-card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
            <LifeBuoy className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">{t("support.faq.heading")}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("support.page.description")}</p>
          </div>
        </div>

        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("support.faq.searchPlaceholder")}
            aria-label={t("support.faq.searchLabel")}
            className="h-10 rounded-xl bg-background/55 pl-9"
          />
        </div>

        {filteredFaq.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-border/80 px-4 py-6 text-center text-sm text-muted-foreground">
            {t("support.faq.noResults")}
          </p>
        ) : (
          <div className="mt-4 flex flex-col gap-2">
            {filteredFaq.map((id) => (
              <details key={id} className="group rounded-xl border border-border/70 bg-background/45 px-4 py-3 open:bg-background">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-3 text-sm font-medium leading-snug marker:hidden [&::-webkit-details-marker]:hidden">
                  <span>{t(`support.faq.${id}.q`)}</span>
                  <ChevronDown
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                    aria-hidden
                  />
                </summary>
                <p className="mt-2 pr-4 text-xs leading-relaxed text-muted-foreground">{t(`support.faq.${id}.a`)}</p>
              </details>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-[1.25rem] border border-primary/20 bg-primary/5 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">{t("support.ticket.ctaHeading")}</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("support.ticket.ctaBody")}</p>
          </div>
          {!formOpen && (
            <Button type="button" onClick={() => setFormOpen(true)} className="h-9 rounded-xl">
              {t("support.ticket.createButton")}
            </Button>
          )}
        </div>

        {formOpen && (
          <>
            <div className="mt-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">{t("support.ticket.formTitle")}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("support.ticket.formDescription")}</p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                {t("support.ticket.closeButton")}
              </button>
            </div>

            <form id="support-ticket-form" action={formAction} className="mt-4 flex flex-col gap-4">
              <input type="hidden" name="pageUrl" value={pathname ?? "/dashboard/support"} />
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="support-name">{t("support.ticket.nameLabel")}</Label>
                  <Input
                    id="support-name"
                    name="name"
                    defaultValue={defaultName}
                    required
                    minLength={2}
                    maxLength={120}
                    autoComplete="name"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="support-email">{t("support.ticket.emailLabel")}</Label>
                  <Input
                    id="support-email"
                    name="email"
                    type="email"
                    defaultValue={defaultEmail}
                    required
                    maxLength={254}
                    autoComplete="email"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="support-subject">{t("support.ticket.subjectLabel")}</Label>
                <Input
                  id="support-subject"
                  name="subject"
                  required
                  minLength={3}
                  maxLength={140}
                  placeholder={t("support.ticket.subjectPlaceholder")}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="support-description">{t("support.ticket.descriptionLabel")}</Label>
                <Textarea
                  id="support-description"
                  name="description"
                  required
                  minLength={10}
                  maxLength={4000}
                  rows={5}
                  placeholder={t("support.ticket.descriptionPlaceholder")}
                />
              </div>
              <fieldset>
                <legend className="text-sm font-medium">{t("support.ticket.impactLabel")}</legend>
                <p className="mt-0.5 text-xs text-muted-foreground">{t("support.ticket.impactHint")}</p>
                <div className="mt-2 grid gap-2">
                  {IMPACT_OPTIONS.map((option) => (
                    <label
                      key={option.value}
                      className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border/70 bg-background/55 p-3 text-sm transition-colors has-[:checked]:border-primary/50 has-[:checked]:bg-primary/5"
                    >
                      <input
                        type="radio"
                        name="impact"
                        value={option.value}
                        required
                        className="mt-0.5 accent-primary"
                      />
                      <span>
                        <span className="block font-medium">{t(option.labelKey)}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {t(option.detailKey)}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {state?.error && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-status-critical-fg/20 bg-status-critical-bg px-3 py-2.5 text-xs text-status-critical-fg"
                >
                  <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {state.error}
                </p>
              )}

              <div className="flex justify-end">
                <Button type="submit" disabled={pending} className="h-10 rounded-xl">
                  {pending ? t("support.ticket.sending") : t("support.ticket.submit")}
                </Button>
              </div>
            </form>
          </>
        )}
      </section>

      <section className="desk-card p-4 sm:p-5">
        <h2 className="font-heading text-lg font-semibold tracking-[-0.02em]">{t("support.ticket.ticketsTitle")}</h2>
        {tickets.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("support.ticket.noTickets")}</p>
        ) : (
          <div className="mt-4 flex flex-col gap-2">
            {tickets.map((ticket) => (
              <Link
                key={ticket.id}
                href={`/dashboard/support/${ticket.id}`}
                className="flex flex-col gap-2 rounded-xl border border-border/70 bg-background/45 p-3 transition-colors hover:border-primary/30 hover:bg-muted/35 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium">
                    <span className="tabular-nums text-muted-foreground">#{ticket.id}</span> {ticket.subject}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {t("support.ticket.listOpened", { date: formatSupportDate(ticket.createdAt, lang) })} ·{" "}
                    {ticket.firstResponseAt
                      ? t("support.ticket.listResponded", { date: formatSupportDate(ticket.firstResponseAt, lang) })
                      : t("support.ticket.listDue", { date: formatSupportDate(ticket.responseDueAt, lang) })}
                  </p>
                </div>
                <span className="flex shrink-0 items-center gap-1.5">
                  <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${priorityBadgeClass(ticket.priority)}`}>
                    {t(`support.priority.${ticket.priority}`)}
                  </span>
                  <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusBadgeClass(ticket.status)}`}>
                    {t(`support.ticket.status.${ticket.status}`)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
