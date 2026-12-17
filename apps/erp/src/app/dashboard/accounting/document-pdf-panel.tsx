"use client";

import { useActionState, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { Input } from "@nalara/ui/components/ui/input";
import { Textarea } from "@nalara/ui/components/ui/textarea";
import { useLanguage } from "@nalara/i18n";
import { emailDocumentPdfAction, type DocumentPdfEmailState } from "./document-pdf-actions";

type DocumentKind = "invoice" | "bill" | "expense-claim";

const LABEL_KEYS: Record<DocumentKind, string> = {
  invoice: "acctSales.document.invoice",
  bill: "acctSales.document.bill",
  "expense-claim": "acctSales.document.expenseClaim",
};

/**
 * "Download PDF" + "Email to customer/vendor/employee" — sits alongside
 * AttachmentsPanel/EfakturPanel in an invoice/bill/expense-claim card's
 * expanded body (task #128). The PDF itself is generated server-side on
 * request (document-pdf.ts via the /api/documents/... route and
 * document-pdf-actions.ts), nothing is pre-rendered or cached here.
 *
 * Download is a plain read (the route only requires an authenticated
 * company member, see route.ts) so it's rendered as a real `<a>` styled
 * as a button (Button's asChild, not a <button> nested inside the <a> —
 * that's invalid HTML) rather than wired through the write-only
 * fieldset. Email genuinely writes (sends mail, writes an audit row) so
 * it's gated at requireAccountingWrite server-side and, like every
 * other write control in this sidebar, relies on the ancestor
 * <fieldset disabled={!canWrite}> in accounting-sidebar-nav.tsx to gray
 * it out for a Viewer — no separate client-side role check needed here.
 */
export function DocumentPdfPanel({
  kind,
  id,
  defaultRecipientEmail,
  recipientLabel,
}: {
  kind: DocumentKind;
  id: number;
  defaultRecipientEmail: string | null;
  /** e.g. the customer/vendor/employee's name, for the "Email to X" prompt. */
  recipientLabel: string;
}) {
  const { t } = useLanguage();
  const [emailOpen, setEmailOpen] = useState(false);
  const label = t(LABEL_KEYS[kind]);
  const downloadHref = `/api/documents/${kind}/${id}/pdf`;

  return (
    <div className="flex flex-wrap items-start gap-2 rounded-md border border-border/60 bg-muted/10 p-2">
      <Button asChild type="button" size="sm" variant="outline">
        <a href={downloadHref} target="_blank" rel="noopener noreferrer">
          {t("acctSales.document.downloadPdf")}
        </a>
      </Button>
      {!emailOpen && (
        <Button type="button" size="sm" variant="outline" onClick={() => setEmailOpen(true)}>
          {t("acctSales.document.emailTo", { name: recipientLabel })}
        </Button>
      )}
      {emailOpen && (
        <EmailForm kind={kind} id={id} defaultRecipientEmail={defaultRecipientEmail} label={label} onClose={() => setEmailOpen(false)} />
      )}
    </div>
  );
}

function EmailForm({
  kind,
  id,
  defaultRecipientEmail,
  label,
  onClose,
}: {
  kind: DocumentKind;
  id: number;
  defaultRecipientEmail: string | null;
  label: string;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<DocumentPdfEmailState, FormData>(emailDocumentPdfAction, undefined);

  return (
    <form action={formAction} className="flex w-full flex-col gap-2 sm:w-auto">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-end gap-2">
        <Input
          name="to"
          type="email"
          required
          defaultValue={defaultRecipientEmail ?? ""}
          placeholder={t("acctSales.placeholder.recipientEmail")}
          className="h-8 w-56"
        />
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? t("acctSales.document.sending") : t("acctSales.document.send", { document: label })}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          {t("coa.cancel")}
        </Button>
      </div>
      <Textarea name="message" placeholder={t("acctSales.placeholder.emailNote")} rows={2} className="w-full text-xs sm:w-80" />
      {state?.error && <p className="text-xs text-destructive">{state.error}</p>}
      {state?.success && <p className="text-xs text-status-positive-fg">{state.success}</p>}
    </form>
  );
}
