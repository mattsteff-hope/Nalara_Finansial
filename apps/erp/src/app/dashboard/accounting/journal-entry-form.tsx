"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useActionState } from "react";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleAlert,
  Eye,
  HandCoins,
  House,
  Package,
  PiggyBank,
  Plus,
  ReceiptText,
  Save,
  Sparkles,
  Trash2,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Label } from "@nalara/ui/components/ui/label";
import { accountDisplayName, useLanguage } from "@nalara/i18n";
import { formatCents, parseAmountToCents } from "@nalara/accounting-core";
import { SideDrawer } from "@/components/side-drawer";
import { createJournalEntryAction, type AccountingFormState } from "./actions";
import { JournalAccountPicker } from "./journal-account-picker";
import {
  clearJournalDraft,
  journalDraftSignature,
  readJournalDraft,
  writeJournalDraft,
  type JournalDraftData,
} from "@/lib/local-drafts";
import { useDraftLeaveGuard } from "@/lib/use-draft-leave-guard";

export type AccountOption = {
  id: number;
  code: string;
  nameEn: string;
  nameId: string;
  accountType: "Asset" | "Liability" | "Equity" | "Revenue" | "Expense";
};

export type RecentJournalPair = {
  debitAccountId: number;
  creditAccountId: number;
  count: number;
  memo: string;
};

type Row = { key: number; accountId: string; direction: "debit" | "credit"; amount: string; memo: string };
type JournalFieldError = { key: string; fieldId: string; message: string };
type SimplePreset = {
  id: string;
  kind: "in" | "out";
  labelKey: string;
  memoKey: string;
  icon: LucideIcon;
  debitAccount: AccountOption;
  creditAccount: AccountOption;
};
type SimpleRecentPair = RecentJournalPair & {
  key: string;
  debitAccount: AccountOption;
  creditAccount: AccountOption;
};

let rowKeySeq = 0;
function newRow(direction: "debit" | "credit" = "debit"): Row {
  rowKeySeq += 1;
  return { key: rowKeySeq, accountId: "", direction, amount: "", memo: "" };
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function pickPresetAccount(
  accounts: AccountOption[],
  accountType: AccountOption["accountType"],
  namePattern: RegExp,
  preferredCodes: string[],
): AccountOption | undefined {
  const ofType = accounts.filter((account) => account.accountType === accountType);
  const named = ofType.find((account) => namePattern.test(`${account.nameEn} ${account.nameId}`));
  if (named) return named;
  for (const code of preferredCodes) {
    const byCode = ofType.find((account) => account.code === code);
    if (byCode) return byCode;
  }
  return undefined;
}

function buildSimplePresets(accounts: AccountOption[]): SimplePreset[] {
  const bank = pickPresetAccount(accounts, "Asset", /bank|rekening/i, ["1102"]);
  const cash = pickPresetAccount(accounts, "Asset", /kas|cash|tunai/i, ["1101"]);
  const cashBank = bank ?? cash;
  const receivable = pickPresetAccount(accounts, "Asset", /receivable|piutang/i, ["1103"]);
  const revenue = pickPresetAccount(accounts, "Revenue", /revenue|pendapatan|income|penghasilan/i, ["4101", "4102"]);
  const capital = pickPresetAccount(accounts, "Equity", /paid.?in capital|modal disetor|capital|modal|setoran/i, ["3101"]);
  const rent = pickPresetAccount(accounts, "Expense", /rent|sewa/i, ["6103"]);
  const utilities = pickPresetAccount(accounts, "Expense", /utilities|listrik|electric|water|telepon|phone/i, ["6104"]);
  const supplies = pickPresetAccount(accounts, "Expense", /office supplies|perlengkapan|supplies/i, ["6105"]);
  const presets: SimplePreset[] = [];

  function add(
    id: string,
    kind: SimplePreset["kind"],
    labelKey: string,
    memoKey: string,
    icon: LucideIcon,
    debitAccount: AccountOption | undefined,
    creditAccount: AccountOption | undefined,
  ) {
    if (!debitAccount || !creditAccount) return;
    presets.push({ id, kind, labelKey, memoKey, icon, debitAccount, creditAccount });
  }

  add("collection", "in", "journalSimple.preset.collection", "journalSimple.memo.collection", HandCoins, cashBank, receivable);
  add("income", "in", "journalSimple.preset.income", "journalSimple.memo.income", ReceiptText, cashBank, revenue);
  add("capital", "in", "journalSimple.preset.capital", "journalSimple.memo.capital", PiggyBank, cashBank, capital);
  add("rent", "out", "journalSimple.preset.rent", "journalSimple.memo.rent", House, rent, cashBank);
  add("utilities", "out", "journalSimple.preset.utilities", "journalSimple.memo.utilities", Zap, utilities, cashBank);
  add("supplies", "out", "journalSimple.preset.supplies", "journalSimple.memo.supplies", Package, supplies, cashBank);
  return presets;
}

function cleanJournalDraftData(date = todayIso()): JournalDraftData {
  return {
    rows: [
      { accountId: "", direction: "debit", amount: "", memo: "" },
      { accountId: "", direction: "credit", amount: "", memo: "" },
    ],
    entryDate: date,
    memo: "",
    mode: "simple",
    selectedTemplateId: null,
    totalCents: 0,
  };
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
export function JournalEntryForm({
  accounts,
  recentPairs = [],
}: {
  accounts: AccountOption[];
  recentPairs?: RecentJournalPair[];
}) {
  const { lang, t } = useLanguage();
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const validationSummaryRef = useRef<HTMLDivElement>(null);
  const [state, formAction, pending] = useActionState<AccountingFormState, FormData>(
    createJournalEntryAction,
    undefined,
  );
  const [rows, setRows] = useState<Row[]>([newRow("debit"), newRow("credit")]);
  const [entryDate, setEntryDate] = useState(todayIso);
  const [memo, setMemo] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  const [mode, setMode] = useState<"simple" | "accountant">("simple");
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [showSimpleAccounts, setShowSimpleAccounts] = useState(false);
  const [simpleModeNotice, setSimpleModeNotice] = useState(false);
  const [draftBootstrapped, setDraftBootstrapped] = useState(false);
  const [draftRestored, setDraftRestored] = useState(false);
  const [journalDraftBaseline, setJournalDraftBaseline] = useState<string | null>(null);
  const simplePresets = useMemo(() => buildSimplePresets(accounts), [accounts]);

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
  const resolvedRecentPairs = useMemo(() => {
    const accountsById = new Map(accounts.map((account) => [account.id, account]));
    const presetPairs = new Set(
      simplePresets.map((preset) => `${preset.debitAccount.id}:${preset.creditAccount.id}`),
    );
    return recentPairs
      .flatMap((pair) => {
        const debitAccount = accountsById.get(pair.debitAccountId);
        const creditAccount = accountsById.get(pair.creditAccountId);
        if (!debitAccount || !creditAccount) return [];
        const key = `${pair.debitAccountId}:${pair.creditAccountId}`;
        if (presetPairs.has(key)) return [];
        return [{ ...pair, key, debitAccount, creditAccount }];
      })
      .slice(0, 3);
  }, [accounts, recentPairs, simplePresets]);

  // React 19 resets a <form action> to its uncontrolled defaults after a
  // successful action. Explicitly mirror that reset for the controlled
  // composer so rows, date and memo never desync from the submitted action.
  const lastHandledState = useRef<AccountingFormState>(undefined);
  useEffect(() => {
    if (state?.success && state !== lastHandledState.current) {
      lastHandledState.current = state;
      const today = todayIso();
      setRows([newRow("debit"), newRow("credit")]);
      setEntryDate(today);
      setMemo("");
      setReviewOpen(false);
      setShowValidation(false);
      setMode("simple");
      setSelectedTemplateId(null);
      setShowSimpleAccounts(false);
      setSimpleModeNotice(false);
      setDraftRestored(false);
      clearJournalDraft();
      setJournalDraftBaseline(journalDraftSignature(cleanJournalDraftData(today)));
    }
  }, [state]);

  function updateRow(key: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
    setSelectedTemplateId(null);
    setSimpleModeNotice(false);
  }

  function addRow() {
    // Add a line on the lighter side so the next amount naturally closes the gap.
    const direction = totals.debit < totals.credit ? "debit" : totals.credit < totals.debit ? "credit" : "debit";
    setRows((prev) => [...prev, newRow(direction)]);
    setSelectedTemplateId(null);
    setSimpleModeNotice(false);
  }

  function removeRow(key: number) {
    setRows((prev) => (prev.length <= 2 ? prev : prev.filter((row) => row.key !== key)));
    setSelectedTemplateId(null);
    setSimpleModeNotice(false);
  }

  function applySimplePair(debitAccountId: number, creditAccountId: number) {
    setRows((prev) => {
      const first = prev[0] ?? newRow("debit");
      const second = prev[1] ?? newRow("credit");
      return [
        { ...first, direction: "debit", accountId: String(debitAccountId) },
        { ...second, direction: "credit", accountId: String(creditAccountId) },
      ];
    });
    setSimpleModeNotice(false);
  }

  function applyPreset(preset: SimplePreset) {
    const previousPreset = simplePresets.find((item) => item.id === selectedTemplateId);
    const previousRecent = resolvedRecentPairs.find((pair) => `recent-${pair.key}` === selectedTemplateId);
    const previousMemo = previousPreset ? t(previousPreset.memoKey) : (previousRecent?.memo ?? "");
    applySimplePair(preset.debitAccount.id, preset.creditAccount.id);
    setSelectedTemplateId(preset.id);
    setMemo((prev) => (prev.trim() === "" || prev === previousMemo ? t(preset.memoKey) : prev));
    setShowSimpleAccounts(false);
  }

  function applyRecentPair(pair: SimpleRecentPair) {
    const previousPreset = simplePresets.find((item) => item.id === selectedTemplateId);
    const previousRecent = resolvedRecentPairs.find((item) => `recent-${item.key}` === selectedTemplateId);
    const previousMemo = previousPreset ? t(previousPreset.memoKey) : (previousRecent?.memo ?? "");
    applySimplePair(pair.debitAccountId, pair.creditAccountId);
    setSelectedTemplateId(`recent-${pair.key}`);
    setMemo((prev) => (prev.trim() === "" || prev === previousMemo ? pair.memo : prev));
    setShowSimpleAccounts(false);
  }

  function updateSimpleAmount(value: string) {
    setRows((prev) => prev.map((row) => ({ ...row, amount: value })));
  }

  function discardJournalDraft() {
    if (!window.confirm(t("draft.discardConfirm"))) return;
    const today = todayIso();
    clearJournalDraft();
    setJournalDraftBaseline(journalDraftSignature(cleanJournalDraftData(today)));
    setRows([newRow("debit"), newRow("credit")]);
    setEntryDate(today);
    setMemo("");
    setMode("simple");
    setSelectedTemplateId(null);
    setShowSimpleAccounts(false);
    setSimpleModeNotice(false);
    setShowValidation(false);
    setReviewOpen(false);
    setDraftRestored(false);
  }

  function switchToSimpleMode() {
    setSimpleModeNotice(false);
    const debitRow = rows.find((row) => row.direction === "debit");
    const creditRow = rows.find((row) => row.direction === "credit");
    const debitCents = parseAmountToCents(debitRow?.amount || "0") ?? 0;
    const creditCents = parseAmountToCents(creditRow?.amount || "0") ?? 0;
    if (rows.length !== 2 || !debitRow || !creditRow || debitCents !== creditCents) {
      setSimpleModeNotice(true);
      return;
    }
    setRows([debitRow, creditRow]);
    setMode("simple");
    setShowSimpleAccounts(false);
  }

  function switchToAccountantMode() {
    setSimpleModeNotice(false);
    setMode("accountant");
    setShowSimpleAccounts(false);
  }

  function openReview() {
    if (journalFieldErrors.length > 0) {
      setShowValidation(true);
      window.setTimeout(() => {
        validationSummaryRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 0);
      return;
    }
    setShowValidation(false);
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
  const selectedPreset = simplePresets.find((preset) => preset.id === selectedTemplateId);
  const simpleDebitRow = rows[0];
  const simpleCreditRow = rows[1];
  const simpleDebitAccount = simpleDebitRow ? selectedAccountForRow(simpleDebitRow) : undefined;
  const simpleCreditAccount = simpleCreditRow ? selectedAccountForRow(simpleCreditRow) : undefined;
  const defaultCashBankId =
    simplePresets.find((preset) => preset.kind === "in")?.debitAccount.id ??
    simplePresets.find((preset) => preset.kind === "out")?.creditAccount.id;
  const simpleKind: "in" | "out" | undefined =
    selectedPreset?.kind ??
    (Number(simpleDebitRow?.accountId) === defaultCashBankId && simpleDebitRow?.direction === "debit"
      ? "in"
      : Number(simpleCreditRow?.accountId) === defaultCashBankId && simpleCreditRow?.direction === "credit"
        ? "out"
        : undefined);
  const simpleDebitLabel =
    simpleKind === "in"
      ? t("journalSimple.debitIn")
      : simpleKind === "out"
        ? t("journalSimple.debitOut")
        : t("journalSimple.debitOther");
  const simpleCreditLabel =
    simpleKind === "in"
      ? t("journalSimple.creditIn")
      : simpleKind === "out"
        ? t("journalSimple.creditOut")
        : t("journalSimple.creditOther");
  const simpleAmount = simpleDebitRow?.amount ?? "";
  const journalFieldErrors: JournalFieldError[] = [];
  if (!entryDate) {
    journalFieldErrors.push({ key: "entryDate", fieldId: "entryDate", message: t("journalValidation.entryDate") });
  }
  if (memo.trim().length === 0) {
    journalFieldErrors.push({ key: "memo", fieldId: "memo", message: t("journalValidation.memo") });
  }
  if (mode === "simple") {
    if (parsedRows.some((row) => row.cents <= 0)) {
      journalFieldErrors.push({
        key: "simpleAmount",
        fieldId: "journal-simple-amount",
        message: t("journalValidation.amount"),
      });
    }
    parsedRows.forEach((row, index) => {
      if (row.accountId) return;
      journalFieldErrors.push({
        key: `simpleAccount-${row.key}`,
        fieldId: `journal-account-${row.key}`,
        message: t("journalValidation.accountNamed", {
          label: index === 0 ? simpleDebitLabel : simpleCreditLabel,
        }),
      });
    });
  } else {
    parsedRows.forEach((row, index) => {
      const line = index + 1;
      if (!row.accountId) {
        journalFieldErrors.push({
          key: `account-${row.key}`,
          fieldId: `journal-account-${row.key}`,
          message: t("journalValidation.account", { line }),
        });
      }
      if (row.cents <= 0) {
        journalFieldErrors.push({
          key: `amount-${row.key}`,
          fieldId: `journal-amount-${row.key}`,
          message: t("journalValidation.amountLine", { line }),
        });
      }
    });
  }
  if (journalFieldErrors.length === 0 && !balanced) {
    const firstAmountRow = parsedRows.find((row) => row.cents > 0) ?? parsedRows[0];
    journalFieldErrors.push({
      key: "unbalanced",
      fieldId: mode === "simple" ? "journal-simple-amount" : `journal-amount-${firstAmountRow?.key ?? ""}`,
      message: t("journalValidation.unbalanced", {
        debit: formatCents(totals.debit),
        credit: formatCents(totals.credit),
        difference: formatCents(difference),
      }),
    });
  }
  const journalErrorFieldIds = new Set(journalFieldErrors.map((error) => error.fieldId));
  function journalFieldInvalid(fieldId: string) {
    return journalErrorFieldIds.has(fieldId);
  }
  function journalFieldErrorClass(fieldId: string) {
    return journalFieldInvalid(fieldId) ? "border-destructive/70 ring-1 ring-destructive/20" : "";
  }
  function focusJournalErrorField(fieldId: string) {
    const focus = () => {
      const field = document.getElementById(fieldId);
      if (!field) return;
      field.scrollIntoView({ behavior: "smooth", block: "center" });
      field.focus({ preventScroll: true });
    };
    if (fieldId.startsWith("journal-account-") && mode === "simple" && !showSimpleAccounts) {
      setShowSimpleAccounts(true);
      window.setTimeout(focus, 100);
    } else {
      focus();
    }
  }
  const journalDraftData = useMemo<JournalDraftData>(
    () => ({
      rows: rows.map((row) => ({
        accountId: row.accountId,
        direction: row.direction,
        amount: row.amount,
        memo: row.memo,
      })),
      entryDate,
      memo,
      mode,
      selectedTemplateId,
      totalCents: Math.max(totals.debit, totals.credit),
    }),
    [rows, entryDate, memo, mode, selectedTemplateId, totals],
  );
  const journalDraftStateSignature = journalDraftSignature(journalDraftData);
  const journalDraftDirty =
    draftBootstrapped &&
    journalDraftBaseline !== null &&
    journalDraftStateSignature !== journalDraftBaseline;

  useDraftLeaveGuard(journalDraftDirty, t("draft.leaveConfirm"));

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (draftBootstrapped) return;
    setJournalDraftBaseline(journalDraftSignature(cleanJournalDraftData()));
    const draft = readJournalDraft();
    if (draft) {
      const restoredRows = draft.rows.map((row) => ({
        ...row,
        key: ++rowKeySeq,
        accountId: row.accountId && accounts.some((account) => String(account.id) === row.accountId) ? row.accountId : "",
      }));
      const simpleCompatible =
        restoredRows.length === 2 &&
        restoredRows[0]?.direction === "debit" &&
        restoredRows[1]?.direction === "credit";
      setRows(restoredRows);
      setEntryDate(draft.entryDate || todayIso());
      setMemo(draft.memo);
      setMode(draft.mode === "simple" && !simpleCompatible ? "accountant" : draft.mode);
      setSelectedTemplateId(draft.selectedTemplateId);
      setDraftRestored(true);
    }
    setDraftBootstrapped(true);
  }, [draftBootstrapped, accounts]);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!draftBootstrapped) return;
    const timer = window.setTimeout(() => {
      if (journalDraftDirty) writeJournalDraft(journalDraftData);
      else clearJournalDraft();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [draftBootstrapped, journalDraftDirty, journalDraftData]);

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

        {(draftRestored || journalDraftDirty) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-background/35 px-4 py-2.5 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Save className="size-3.5 text-primary" aria-hidden />
              {draftRestored ? t("draft.restored") : t("draft.autosaved")}
            </span>
            <button
              type="button"
              onClick={discardJournalDraft}
              className="font-medium text-primary underline-offset-4 transition-colors hover:underline"
            >
              {t("draft.discard")}
            </button>
          </div>
        )}

        {showValidation && journalFieldErrors.length > 0 && (
          <div
            ref={validationSummaryRef}
            role="alert"
            className="rounded-2xl border border-status-critical-fg/20 bg-status-critical-bg px-4 py-3 text-status-critical-fg"
          >
            <div className="flex items-start gap-2">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div className="min-w-0">
                <p className="text-sm font-medium">{t("journalValidation.title")}</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[12.5px] leading-relaxed">
                  {journalFieldErrors.map((error) => (
                    <li key={error.key}>
                      <a
                        href={`#${error.fieldId}`}
                        onClick={(event) => {
                          event.preventDefault();
                          focusJournalErrorField(error.fieldId);
                        }}
                        className="underline decoration-current/30 underline-offset-2 transition-colors hover:decoration-current"
                      >
                        {error.message}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 bg-background/35 p-1.5">
            <div
              role="group"
              aria-label={t("journalSimple.modeLabel")}
              className="inline-flex h-8 items-center rounded-xl border border-border/70 bg-background/55 p-0.5"
            >
              <button
                type="button"
                aria-pressed={mode === "simple"}
                onClick={switchToSimpleMode}
                className={`h-7 rounded-[0.55rem] px-3 text-xs font-medium transition-colors ${
                  mode === "simple" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("journalSimple.simple")}
              </button>
              <button
                type="button"
                aria-pressed={mode === "accountant"}
                onClick={switchToAccountantMode}
                className={`h-7 rounded-[0.55rem] px-3 text-xs font-medium transition-colors ${
                  mode === "accountant" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("journalSimple.accountant")}
              </button>
            </div>
            <p className="px-2 text-[11px] leading-snug text-muted-foreground">
              {mode === "simple" ? t("journalSimple.simpleHint") : t("journalSimple.accountantHint")}
            </p>
          </div>
          {simpleModeNotice && (
            <p
              role="status"
              className="flex items-start gap-2 rounded-2xl border border-status-warning-fg/20 bg-status-warning-bg px-4 py-3 text-xs leading-relaxed text-status-warning-fg"
            >
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {t("journalSimple.simpleUnavailable")}
            </p>
          )}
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
                    }}
                    required
                    aria-invalid={journalFieldInvalid("entryDate") || undefined}
                    className={`h-10 rounded-xl bg-background/55 ${journalFieldErrorClass("entryDate")}`}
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
                    }}
                    required
                    aria-invalid={journalFieldInvalid("memo") || undefined}
                    className={`h-10 rounded-xl bg-background/55 ${journalFieldErrorClass("memo")}`}
                  />
                </div>
              </div>
            </section>

            {mode === "simple" ? (
              <section className="rounded-[1.25rem] border border-border/70 bg-background/35 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold tabular-nums text-muted-foreground">
                    02
                  </span>
                  <div>
                    <h4 className="text-sm font-semibold">{t("journalSimple.chooseTransaction")}</h4>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {t("journalSimple.chooseTransactionHint")}
                    </p>
                  </div>
                </div>

                {simplePresets.length > 0 && (
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {simplePresets.map((preset) => {
                      const Icon = preset.icon;
                      const selected = selectedTemplateId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => applyPreset(preset)}
                          className={`flex items-start gap-2.5 rounded-2xl border p-3 text-left transition-[border-color,background-color] duration-200 ${
                            selected
                              ? "border-primary/40 bg-primary/10"
                              : "border-border/70 bg-background/45 hover:bg-muted"
                          }`}
                        >
                          <span
                            className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${
                              preset.kind === "in"
                                ? "bg-status-positive-bg text-status-positive-fg"
                                : "bg-primary/10 text-primary"
                            }`}
                          >
                            <Icon className="size-3.5" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[12.5px] font-medium leading-snug">{t(preset.labelKey)}</span>
                            <span className="mt-0.5 block truncate text-[10.5px] leading-snug text-muted-foreground">
                              {accountDisplayName(preset.debitAccount, lang)}
                              {" \u2192 "}
                              {accountDisplayName(preset.creditAccount, lang)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {resolvedRecentPairs.length > 0 && (
                  <div className="mt-4">
                    <p className="text-[11px] font-medium text-muted-foreground">{t("journalSimple.recent")}</p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {resolvedRecentPairs.map((pair) => {
                        const templateId = `recent-${pair.key}`;
                        const selected = selectedTemplateId === templateId;
                        return (
                          <button
                            key={pair.key}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => applyRecentPair(pair)}
                            aria-label={t("journalSimple.recentAria", {
                              debit: accountDisplayName(pair.debitAccount, lang),
                              credit: accountDisplayName(pair.creditAccount, lang),
                              count: pair.count,
                            })}
                            className={`inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] transition-colors ${
                              selected ? "border-primary/40 bg-primary/10" : "border-border/70 bg-background/45 hover:bg-muted"
                            }`}
                          >
                            <span className="max-w-[12rem] truncate font-medium">
                              {accountDisplayName(pair.debitAccount, lang)}
                            </span>
                            <ArrowRight className="size-3 shrink-0 text-muted-foreground" aria-hidden />
                            <span className="max-w-[12rem] truncate font-medium">
                              {accountDisplayName(pair.creditAccount, lang)}
                            </span>
                            <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[9px] tabular-nums text-muted-foreground">
                              {t("journalSimple.recentCount", { count: pair.count })}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="mt-5 grid gap-4 sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
                  <div>
                    <Label htmlFor="journal-simple-amount">{t("journalSimple.amount")}</Label>
                    <div className="relative mt-1.5">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                        Rp
                      </span>
                      <Input
                        id="journal-simple-amount"
                        value={simpleAmount}
                        onChange={(event) => updateSimpleAmount(event.target.value)}
                        inputMode="decimal"
                        placeholder="0"
                        aria-label={t("journalSimple.amount")}
                        aria-invalid={journalFieldInvalid("journal-simple-amount") || undefined}
                        className={`h-12 rounded-xl bg-background/55 pl-9 text-lg font-medium tabular-nums ${journalFieldErrorClass("journal-simple-amount")}`}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                      {t("journalSimple.amountHint")}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-border/70 bg-background/45 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-medium text-muted-foreground">{t("journalSimple.accounts")}</p>
                      <button
                        type="button"
                        onClick={() => setShowSimpleAccounts((value) => !value)}
                        aria-expanded={showSimpleAccounts}
                        className="text-xs font-medium text-primary underline-offset-4 transition-colors hover:underline"
                      >
                        {showSimpleAccounts ? t("journalSimple.hideAccounts") : t("journalSimple.chooseAccounts")}
                      </button>
                    </div>
                    {!showSimpleAccounts && (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div
                          className={`min-w-0 rounded-xl border bg-background/45 px-3 py-2 ${
                            journalFieldInvalid(`journal-account-${simpleDebitRow?.key}`)
                              ? "border-destructive/70 ring-1 ring-destructive/20"
                              : "border-border/60"
                          }`}
                        >
                          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                            {simpleDebitLabel}
                          </p>
                          <p className="mt-0.5 truncate text-sm font-medium">
                            {simpleDebitAccount
                              ? accountDisplayName(simpleDebitAccount, lang)
                              : t("journalSimple.noAccount")}
                          </p>
                        </div>
                        <div
                          className={`min-w-0 rounded-xl border bg-background/45 px-3 py-2 ${
                            journalFieldInvalid(`journal-account-${simpleCreditRow?.key}`)
                              ? "border-destructive/70 ring-1 ring-destructive/20"
                              : "border-border/60"
                          }`}
                        >
                          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                            {simpleCreditLabel}
                          </p>
                          <p className="mt-0.5 truncate text-sm font-medium">
                            {simpleCreditAccount
                              ? accountDisplayName(simpleCreditAccount, lang)
                              : t("journalSimple.noAccount")}
                          </p>
                        </div>
                      </div>
                    )}
                    <div className={showSimpleAccounts ? "mt-3 flex flex-col gap-3" : "hidden"}>
                      {rows.map((row, index) => (
                        <div key={row.key} className="flex flex-col gap-1.5">
                          <p className="text-[11px] font-medium text-foreground">
                            {index === 0 ? simpleDebitLabel : simpleCreditLabel}
                          </p>
                          <JournalAccountPicker
                            id={`journal-account-${row.key}`}
                            accounts={accounts}
                            value={row.accountId}
                            onChange={(accountId) => updateRow(row.key, { accountId })}
                            inputName="lineAccountId"
                            ariaLabel={index === 0 ? simpleDebitLabel : simpleCreditLabel}
                            invalid={journalFieldInvalid(`journal-account-${row.key}`)}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {rows.map((row) => (
                  <input key={`simple-amount-${row.key}`} type="hidden" name="lineAmount" value={row.amount} />
                ))}
                {rows.map((row) => (
                  <input key={`simple-memo-${row.key}`} type="hidden" name="lineMemo" value={row.memo} />
                ))}
                {rows.map((row) => (
                  <input key={`simple-direction-${row.key}`} type="hidden" name="lineDirection" value={row.direction} />
                ))}
              </section>
            ) : (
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
                          id={`journal-account-${row.key}`}
                          accounts={accounts}
                          value={row.accountId}
                          onChange={(accountId) => updateRow(row.key, { accountId })}
                          inputName="lineAccountId"
                          ariaLabel={t("je.account")}
                          invalid={journalFieldInvalid(`journal-account-${row.key}`)}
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
                          id={`journal-amount-${row.key}`}
                          name="lineAmount"
                          value={row.amount}
                          onChange={(event) => updateRow(row.key, { amount: event.target.value })}
                          inputMode="decimal"
                          placeholder="0"
                          aria-label={t("je.amount")}
                          aria-invalid={journalFieldInvalid(`journal-amount-${row.key}`) || undefined}
                          className={`h-10 rounded-xl bg-background/55 pl-9 text-right tabular-nums ${journalFieldErrorClass(`journal-amount-${row.key}`)}`}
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
