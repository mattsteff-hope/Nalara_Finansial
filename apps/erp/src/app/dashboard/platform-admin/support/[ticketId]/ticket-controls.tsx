"use client";

import { useActionState, useEffect, useState } from "react";
import { useLanguage } from "@nalara/i18n";
import { Button } from "@nalara/ui/components/ui/button";
import { Label } from "@nalara/ui/components/ui/label";
import { Select } from "@nalara/ui/components/ui/select";
import { Textarea } from "@nalara/ui/components/ui/textarea";
import { SUPPORT_STATUSES, isSupportStatus } from "@/lib/support/sla";
import { replySupportTicketAction, updateSupportTicketStatusAction } from "../actions";

export function SupportReplyForm({ ticketId }: { ticketId: number }) {
  const { t } = useLanguage();
  const [state, action, pending] = useActionState(replySupportTicketAction, undefined);
  return (
    <form action={action} className="mt-3 flex flex-col gap-3">
      <input type="hidden" name="ticketId" value={ticketId} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`support-reply-${ticketId}`}>{t("support.admin.detail.replyFieldLabel")}</Label>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("support.admin.detail.replyDescription")}
        </p>
        <Textarea
          id={`support-reply-${ticketId}`}
          name="body"
          required
          maxLength={6000}
          rows={5}
          placeholder={t("support.admin.detail.replyPlaceholder")}
        />
      </div>
      {state?.error && (
        <p role="alert" className="text-xs text-status-critical-fg">
          {state.error}
        </p>
      )}
      {state?.success && (
        <p role="status" className="text-xs text-status-positive-fg">
          {state.success}
        </p>
      )}
      {state?.emailFailed && (
        <p role="status" className="text-xs text-status-warning-fg">
          {state.emailFailed}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={pending} className="h-9 rounded-xl">
          {pending ? t("support.admin.detail.replying") : t("support.admin.detail.replySubmit")}
        </Button>
      </div>
    </form>
  );
}

export function SupportStatusForm({ ticketId, status }: { ticketId: number; status: string }) {
  const { t } = useLanguage();
  const [selected, setSelected] = useState(isSupportStatus(status) ? status : "open");
  const [state, action, pending] = useActionState(updateSupportTicketStatusAction, undefined);
  useEffect(() => {
    if (isSupportStatus(status)) {
      // Keep the selector honest after the server revalidates the ticket.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelected(status);
    }
  }, [status]);
  return (
    <form action={action} className="mt-3 flex flex-col gap-3">
      <input type="hidden" name="ticketId" value={ticketId} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`support-status-${ticketId}`}>{t("support.admin.detail.statusFieldLabel")}</Label>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t("support.admin.detail.statusDescription")}
        </p>
        <Select
          id={`support-status-${ticketId}`}
          name="status"
          value={selected}
          onChange={(event) => {
            if (isSupportStatus(event.target.value)) setSelected(event.target.value);
          }}
          className="h-10 w-full rounded-xl bg-background/55 sm:w-56"
        >
          {SUPPORT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`support.ticket.status.${value}`)}
            </option>
          ))}
        </Select>
      </div>
      {state?.error && (
        <p role="alert" className="text-xs text-status-critical-fg">
          {state.error}
        </p>
      )}
      {state?.success && (
        <p role="status" className="text-xs text-status-positive-fg">
          {state.success}
        </p>
      )}
      <div className="flex justify-start">
        <Button type="submit" disabled={pending} variant="outline" className="h-9 rounded-xl">
          {pending ? t("support.admin.detail.statusSaving") : t("support.admin.detail.statusSubmit")}
        </Button>
      </div>
    </form>
  );
}
