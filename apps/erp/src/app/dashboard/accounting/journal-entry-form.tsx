"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useActionState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, CircleAlert, Eye, Plus, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { SideDrawer } from "@/components/side-drawer";
import { createJournalEntryAction, type AccountingFormState } from "./actions";
import { JournalAccountPicker } from "./journal-account-picker";

export type AccountOption = {
  id: number;
  code: string;
  nameEn: string;
  nameId: string;
  accountType: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
};

type Row = { key: number; accountId: string; direction: "debit" | "credit"; amount: string; memo: string };

let rowKeySeq = 0;
function newRow(direction: "debit" | "credit" = "debit"): Row {
  rowKeySeq += 1;
  return { key: rowKeySeq, accountId: "", direction, amount: "", memo: "" };
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Guided Journal Entry composer (Signature Nalara pilot).
 *
 * The accounting contract is unchanged: this still submits the same
 * lineAccountId / lineDirection / lineAmount / lineMemo arrays to
 * createJournalEntryAction, with postJournalEntry() remaining the
 * authoritative balance check on the server. What changes is the path:
 * provenance is collected first, lines are searchable account comboboxes
 * with a large balance-first summary, and the journal is reviewed in a
 * contextual sheet before posting.
 */
export function JournalEntryForm({ accounts }: { accounts: AccountOption[] }) {
  const { lang, t } = useLanguage();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState<AccountingFormState, FormData>(
    createJournalEntryAction,
    undefined,
  );
  const [rows, setRows] = useState<Row[]>([newRow("debit"), newRow("credit")]);
  const [entryDate, setEntryDate] = useState(todayIso);
  const [memo, setMemo] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [clientError, setClientError] = useState<"incomplete" | "unbalanced" | null>(null);

  const parsedRows = useMemo(
    () => rows.map((row) => ({ ...row, cents: parseAmountToCents(row.amount || "0") ?? 0 })),
    [rows],
  );
  const totals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    for (const row of parsedRows) {
      if (row.cents <= 0) continue;
      if (row.direction === "debit") debit += row.cents;
      else credit += row.cents;
    }
    return { debit, credit };
  }, [parsedRows]);
  const balanced = totals.debit > 0 && totals.debit === totals.credit;
  const difference = Math.abs(totals.debit - totals.credit);
  const incomplete = !entryDate || memo.trim().length === 0 || parsedRows.some((row) => !row.accountId || row.cents <= 0);

  const clientErrorMessage =
    clientError === "incomplete"
      ? t("journalFlow.error.incomplete")
      : clientError === "unbalanced"
        ? t("journalFlow.error.unbalanced")
        : null;

  // React 19 resets a <form action> to its uncontrolled defaults after a
  // successful action. Explicitly mirror that reset for the controlled
  // composer so rows, date and memo never desync from the submitted action.
  const lastHandledState = useRef<AccountingFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      setRows([newRow("debit"), newRow("credit")]);
      setEntryDate(todayIso());
      setMemo("");
      setReviewOpen(false);
      setClientError(null);
    }
  }, [state]);

  function updateRow(key: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    setClientError(null);
  }

  function addRow() {
    // Add a line on the lighter side so the next amount naturally closes the gap.
    const direction = totals.debit < totals.credit ? "debit" : totals.credit < totals.debit ? "credit" : "debit";
    setRows((prev) => [...prev, newRow(direction)]);
    setClientError(null);
  }

  function removeRow(key: number) {
    setRows((prev) => (prev.length <= 2 ? prev : prev.filter((row) => row.key !== key)));
    setClientError(null);
  }

  function openReview() {
    if (incomplete) {
      setClientError("incomplete");
      return;
    }
    if (!balanced) {
      setClientError("unbalanced");
      return;
    }
    setClientError(null);
    setReviewOpen(true);
  }

  function onFormKeyDown(event: ReactKeyboardEvent<HTMLFormElement>) {
    if (event.key !== "Enter" || event.defaultPrevented) return;
    const target = event.target as HTMLElement;
    if (target.tagName === "INPUT") {
      const type = (target as HTMLInputElement).type;
      if (["text", "date", "number", "search", "tel", "email"].includes(type)) {
        event.preventDefault();
        openReview();
      }
    }
  }

  const selectedAccountForRow = (row: Row) => accounts.find((account) => String(account.id) === row.accountId);

  return (
    <>
      <form
        id={formId}
        ref={formRef}
        action={formAction}
        onKeyDown={onFormKeyDown}
        className="desk-reveal flex flex-col gap-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <BookOpen className="size-4" aria-hidden />
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">{t("journalFlow.eyebrow")}</p>
              <h3 className="mt-0.5 font-heading text-xl font-semibold tracking-[-0.02em]">{t("je.newEntry")}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border/80 bg-background/40 px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <Sparkles className="size-3.5 text-primary" aria-hidden />
            {t("journalFlow.guideButton")}
          </button>
        </div>

        <div className="grid items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_312px]">
          <div className="flex min-w-0 flex-col gap-4">
            <section className="rounded-[1.25rem] border border-border/70 bg-background/35 p-4 sm:p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold tabular-nums text-muted-foreground">
                  01
                </span>
                <div>
                  <h4 className="text-sm font-semibold">{t("journalFlow.stepDetails")}</h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t("journalFlow.helperDetails")}</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[170px_minmax(0,1fr)]">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="entryDate">{t("je.date")}</Label>
                  <Input
                    id="entryDate"
                    name="entryDate"
                    type="date"
                    value={entryDate}
                    onChange={(event) => {
                      setEntryDate(event.target.value);
                      setClientError(null);
                    }}
                    required
                    className="h-10 rounded-xl bg-background/55"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="memo">{t("je.memo")}</Label>
                  <Input
                    id="memo"
                    name="memo"
                    placeholder={t("je.memoPlaceholder")}
                    value={memo}
                    onChange={(event) => {
                      setMemo(event.target.value);
                      setClientError(null);
                    }}
                    required
                    className="h-10 rounded-xl bg-background/55"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-[1.25rem] border border-border/70 bg-background/35 p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold tabular-nums text-muted-foreground">
                    02
                  </span>
                  <div>
                    <h4 className="text-sm font-semibold">{t("journalFlow.stepLines")}</h4>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t("journalFlow.helperLines")}</p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col gap-2.5">
                {rows.map((row, index) => (
                  <div
                    key={row.key}
                    className="rounded-2xl border border-border/70 bg-background/55 p-3 transition-[border-color,background-color] duration-200 focus-within:border-primary/30 focus-within:bg-background"
                  >
                    <div className="mb-2 flex items-center justify-between md:hidden">
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {t("journalFlow.lineLabel", { number: index + 1 })}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeRow(row.key)}
                        disabled={rows.length <= 2}
                        aria-label={t("je.removeLine")}
                        className="inline-flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                    <div className="grid items-center gap-2 md:grid-cols-[132px_minmax(0,1fr)_minmax(0,1fr)_32px]">
                      <input type="hidden" name="lineDirection" value={row.direction} />
                      <div className="min-w-0 md:col-span-4">
                        <JournalAccountPicker
                          accounts={accounts}
                          value={row.accountId}
                          onChange={(accountId) => updateRow(row.key, { accountId })}
                          inputName="lineAccountId"
                          ariaLabel={t("je.account")}
                        />
                      </div>
                      <div
                        role="group"
                        aria-label={t("je.drCr")}
                        className="flex h-10 w-full items-center rounded-xl border border-border/80 bg-background/60 p-0.5"
                      >
                        <button
                          type="button"
                          aria-pressed={row.direction === "debit"}
                          onClick={() => updateRow(row.key, { direction: "debit" })}
                          className={`h-8 flex-1 rounded-[0.6rem] px-2 text-xs font-medium transition-colors ${
                            row.direction === "debit"
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {t("je.debit")}
                        </button>
                        <button
                          type="button"
                          aria-pressed={row.direction === "credit"}
                          onClick={() => updateRow(row.key, { direction: "credit" })}
                          className={`h-8 flex-1 rounded-[0.6rem] px-2 text-xs font-medium transition-colors ${
                            row.direction === "credit"
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {t("je.credit")}
                        </button>
                      </div>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                          Rp
                        </span>
                        <Input
                          name="lineAmount"
                          value={row.amount}
                          onChange={(event) => updateRow(row.key, { amount: event.target.value })}
                          inputMode="decimal"
                          placeholder="0"
                          aria-label={t("je.amount")}
                          className="h-10 rounded-xl bg-background/55 pl-9 text-right tabular-nums"
                        />
                      </div>
                      <Input
                        name="lineMemo"
                        value={row.memo}
                        onChange={(event) => updateRow(row.key, { memo: event.target.value })}
                        placeholder={t("je.lineMemoPlaceholder")}
                        aria-label={t("je.lineMemo")}
                        className="h-10 rounded-xl bg-background/55"
                      />
                      <button
                        type="button"
                        onClick={() => removeRow(row.key)}
                        disabled={rows.length <= 2}
                        aria-label={t("je.removeLine")}
                        className="hidden size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-30 md:inline-flex"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addRow}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full border border-border/80 bg-background/35 px-3 text-xs font-medium text-primary transition-colors hover:bg-muted"
              >
                <Plus className="size-3.5" aria-hidden />
                {t("je.addLine")}
              </button>
            </section>

            {clientErrorMessage && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-status-critical-fg/20 bg-status-critical-bg px-4 py-3 text-sm text-status-critical-fg"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {clientErrorMessage}
              </p>
            )}
            {state?.error && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-status-critical-fg/20 bg-status-critical-bg px-4 py-3 text-sm text-status-critical-fg"
              >
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                {state.error}
              </p>
            )}
            {state?.success && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-2xl border border-status-positive-fg/20 bg-status-positive-bg px-4 py-3 text-sm text-status-positive-fg"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
                {state.success}
              </p>
            )}
          </div>

          <aside className="desk-card self-start p-4 sm:p-5 2xl:sticky 2xl:top-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-primary">03</p>
            <h4 className="mt-1 font-heading text-lg font-semibold tracking-[-0.02em]">{t("journalFlow.summaryTitle")}</h4>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t("journalFlow.summaryHelp")}</p>

            <div className="mt-4 flex flex-col gap-2 border-t border-border/60 pt-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{t("je.debits")}</span>
                <strong className="font-medium tabular-nums">{formatCents(totals.debit)}</strong>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{t("je.credits")}</span>
                <strong className="font-medium tabular-nums">{formatCents(totals.credit)}</strong>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{t("journalFlow.difference")}</span>
                <strong className="font-medium tabular-nums">{formatCents(difference)}</strong>
              </div>
            </div>

            <div
              aria-live="polite"
              className={`mt-4 flex items-start gap-2.5 rounded-2xl border px-3 py-2.5 ${
                balanced
                  ? "border-status-positive-fg/20 bg-status-positive-bg text-status-positive-fg"
                  : "border-status-warning-fg/20 bg-status-warning-bg text-status-warning-fg"
              }`}
            >
              {balanced ? (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              ) : (
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              )}
              <div>
                <p className="text-xs font-semibold">{balanced ? t("je.balanced") : t("je.notBalanced")}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed opacity-80">
                  {balanced
                    ? t("journalFlow.balanceReady")
                    : totals.debit + totals.credit === 0
                      ? t("journalFlow.balanceEmpty")
                      : t("journalFlow.balanceGap", { amount: formatCents(difference) })}
                </p>
              </div>
            </div>

            <Button
              type="button"
              onClick={openReview}
              disabled={pending}
              className="mt-4 h-10 w-full rounded-xl"
            >
              <Eye className="size-4" aria-hidden />
              {t("journalFlow.reviewButton")}
            </Button>
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <Sparkles className="size-3.5 text-primary" aria-hidden />
              {t("journalFlow.guideButton")}
            </button>
          </aside>
        </div>
      </form>

      <SideDrawer
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        eyebrow={t("journalFlow.reviewEyebrow")}
        title={t("journalFlow.reviewTitle")}
        description={t("journalFlow.reviewDescription")}
        closeLabel={t("journalList.close")}
        footer={
          <div className="flex items-center gap-2.5">
            <Button type="button" variant="outline" className="h-10 flex-1 rounded-xl" onClick={() => setReviewOpen(false)}>
              {t("journalFlow.back")}
            </Button>
            <button
              type="submit"
              form={formId}
              disabled={pending}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? t("journalFlow.posting") : t("journalFlow.confirmPost")}
              {!pending && <ArrowRight className="size-4" aria-hidden />}
            </button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-border/70 bg-background/40 p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{t("je.date")}</p>
            <p className="mt-1 text-sm font-medium">
              {new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-US", { dateStyle: "long" }).format(
                new Date(`${entryDate}T00:00:00`),
              )}
            </p>
            <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{t("je.memo")}</p>
            <p className="mt-1 text-sm font-medium">{memo}</p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border/70">
            <div className="grid grid-cols-[minmax(0,1fr)_92px_92px] gap-2 bg-muted/50 px-3 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              <span>{t("je.account")}</span>
              <span className="text-right">{t("je.debit")}</span>
              <span className="text-right">{t("je.credit")}</span>
            </div>
            {parsedRows.map((row, index) => {
              const account = selectedAccountForRow(row);
              const displayAmount = formatCents(row.cents);
              return (
                <div
                  key={row.key}
                  className="grid grid-cols-[minmax(0,1fr)_92px_92px] gap-2 border-t border-border/50 px-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      {account ? (
                        <>
                          <span className="mr-1.5 text-[11px] tabular-nums text-muted-foreground">{account.code}</span>
                          {accountDisplayName(account, lang)}
                        </>
                      ) : (
                        t("je.chooseAccount")
                      )}
                    </p>
                    {row.memo && <p className="mt-0.5 truncate text-[11px] italic text-muted-foreground">{row.memo}</p>}
                    <p className="mt-0.5 text-[10px] text-muted-foreground md:hidden">
                      {t("journalFlow.lineLabel", { number: index + 1 })} · {t(row.direction === "debit" ? "je.debit" : "je.credit")}
                    </p>
                  </div>
                  <span className="text-right tabular-nums">{row.direction === "debit" ? displayAmount : "—"}</span>
                  <span className="text-right tabular-nums">{row.direction === "credit" ? displayAmount : "—"}</span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl bg-muted/50 px-4 py-3 text-sm">
            <span className="text-muted-foreground">{t("journalFlow.balanceReady")}</span>
            <strong className="tabular-nums">{formatCents(totals.debit)}</strong>
          </div>
          {state?.error && (
            <p className="flex items-start gap-2 rounded-2xl border border-status-critical-fg/20 bg-status-critical-bg px-4 py-3 text-sm text-status-critical-fg">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {state.error}
            </p>
          )}
        </div>
      </SideDrawer>

      <SideDrawer
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        eyebrow={t("journalFlow.guideEyebrow")}
        title={t("journalFlow.guideTitle")}
        description={t("journalFlow.guideIntro")}
        closeLabel={t("journalList.close")}
      >
        <ol className="flex flex-col gap-4">
          {[1, 2, 3].map((step) => (
            <li key={step} className="flex gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
                {step}
              </span>
              <div>
                <h3 className="text-sm font-semibold">{t(`journalFlow.guideStep${step}Title`)}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t(`journalFlow.guideStep${step}`)}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-5 rounded-2xl border border-primary/15 bg-primary/5 p-4 text-xs leading-relaxed text-muted-foreground">
          {t("journalFlow.guideTip")}
        </div>
      </SideDrawer>
    </>
  );
}
