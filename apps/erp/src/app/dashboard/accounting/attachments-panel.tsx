"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import { useLanguage } from "@nalara/i18n";
import {
  deleteAttachmentAction,
  listAttachmentsAction,
  type AttachmentFormState,
  type AttachmentRow,
  type EntityType,
} from "./attachments-actions";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileIcon(mimeType: string): string {
  if (mimeType.startsWith("image/")) return "🖼️";
  if (mimeType === "application/pdf") return "📄";
  return "📎";
}

/**
 * Reusable receipt/document attachments panel — drop into the expanded
 * detail view of an Invoice, Bill, or Expense Claim card. Lazily lists
 * existing attachments for (entityType, entityId) on mount, offers a
 * file picker that reads the file into a base64 data URL client-side and
 * hands it to uploadAttachmentAction, and a per-file remove control.
 * Sits inside the same <fieldset disabled> the rest of the accounting UI
 * uses for Viewer read-only access — see accounting-sidebar-nav.tsx.
 */
export function AttachmentsPanel({ entityType, entityId }: { entityType: EntityType; entityId: number }) {
  const { t } = useLanguage();
  const [files, setFiles] = useState<AttachmentRow[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    try {
      const rows = await listAttachmentsAction(entityType, entityId);
      setFiles(rows);
      setListError(null);
    } catch {
      setListError(t("acctSales.attachments.error.load"));
    }
  }

  useEffect(() => {
    // Lazily loads this entity's attachments on mount and whenever the
    // entity changes. Inlined (rather than calling the `refresh` above,
    // which the remove/upload handlers also call) so this effect has no
    // outside function reference to track in its dependency array — a
    // genuine async fetch, since the setState calls below happen after
    // the `await`, not synchronously.
    let cancelled = false;
    (async () => {
      try {
        const rows = await listAttachmentsAction(entityType, entityId);
        if (cancelled) return;
        setFiles(rows);
        setListError(null);
      } catch {
        if (cancelled) return;
        setListError(t("acctSales.attachments.error.load"));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [entityType, entityId, t]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError(null);

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setUploadError(t("acctSales.attachments.error.tooLarge"));
      return;
    }

    setUploading(true);
    try {
      const mimeType = file.type || "application/octet-stream";
      const formData = new FormData();
      formData.set("file", file);
      formData.set("entityType", entityType);
      formData.set("entityId", String(entityId));
      formData.set("mimeType", mimeType);
      const response = await fetch("/api/attachments/upload", { method: "POST", body: formData });
      if (!response.ok) setUploadError(t("acctSales.attachments.error.upload"));
      else await refresh();
    } catch {
      setUploadError(t("acctSales.attachments.error.upload"));
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="rounded-md border border-border/60 p-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">{t("acctSales.attachments.title")}{files && files.length > 0 ? ` (${files.length})` : ""}</p>
        <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" disabled={uploading} onClick={() => inputRef.current?.click()}>
          {uploading ? "…" : t("acctSales.attachments.attachFile")}
        </Button>
        <input ref={inputRef} type="file" className="hidden" onChange={handleFileChange} accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx" />
      </div>

      {listError && <p className="text-xs text-destructive">{listError}</p>}
      {uploadError && <p className="text-xs text-destructive">{uploadError}</p>}

      {files === null ? (
        <p className="text-xs text-muted-foreground">{t("acctSales.attachments.loading")}</p>
      ) : files.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("acctSales.attachments.empty")}</p>
      ) : (
        <div className="flex flex-col gap-1">
          {files.map((f) => (
            <AttachmentRowItem key={f.id} file={f} onDeleted={refresh} />
          ))}
        </div>
      )}
    </div>
  );
}

function AttachmentRowItem({ file, onDeleted }: { file: AttachmentRow; onDeleted: () => void }) {
  const { t } = useLanguage();
  const [state, formAction, pending] = useActionState<AttachmentFormState, FormData>(deleteAttachmentAction, undefined);
  const handledRef = useRef<AttachmentFormState>(undefined);

  useEffect(() => {
    if (state?.success && state !== handledRef.current) {
      handledRef.current = state;
      onDeleted();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <a
        href={file.url ?? "#"}
        download={file.fileName}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(event) => {
          if (!file.url) event.preventDefault();
        }}
        className="flex min-w-0 items-center gap-1.5 truncate text-foreground hover:underline"
        title={t("acctSales.attachments.uploadedBy", { fileName: file.fileName, name: file.uploadedByName })}
      >
        <span aria-hidden>{fileIcon(file.mimeType)}</span>
        <span className="truncate">{file.fileName}</span>
        <span className="shrink-0 text-muted-foreground">({formatBytes(file.fileSizeBytes)})</span>
      </a>
      <form action={formAction} className="shrink-0">
        <input type="hidden" name="attachmentId" value={file.id} />
        <Button type="submit" variant="ghost" size="sm" disabled={pending} className="h-6 px-1.5 text-destructive hover:text-destructive">
          {pending ? "…" : t("acctSales.attachments.remove")}
        </Button>
      </form>
      {state?.error && <p className="text-destructive">{state.error}</p>}
    </div>
  );
}
