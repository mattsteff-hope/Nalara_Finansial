"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@nalara/ui/components/ui/button";
import {
  deleteAttachmentAction,
  listAttachmentsAction,
  uploadAttachmentAction,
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

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Couldn't read that file."));
    reader.readAsDataURL(file);
  });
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
    } catch (err) {
      setListError(err instanceof Error ? err.message : "Couldn't load attachments.");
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
      } catch (err) {
        if (cancelled) return;
        setListError(err instanceof Error ? err.message : "Couldn't load attachments.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [entityType, entityId]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError(null);

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setUploadError("Files must be 5 MB or smaller.");
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const formData = new FormData();
      formData.set("entityType", entityType);
      formData.set("entityId", String(entityId));
      formData.set("fileName", file.name);
      formData.set("mimeType", file.type || "application/octet-stream");
      formData.set("fileSizeBytes", String(file.size));
      formData.set("dataUrl", dataUrl);
      const result = await uploadAttachmentAction(undefined, formData);
      if (result?.error) setUploadError(result.error);
      else await refresh();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Couldn't upload that file.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="rounded-md border border-border/60 p-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-muted-foreground">Attachments{files && files.length > 0 ? ` (${files.length})` : ""}</p>
        <Button type="button" variant="outline" size="sm" className="h-6 px-2 text-xs" disabled={uploading} onClick={() => inputRef.current?.click()}>
          {uploading ? "…" : "+ Attach file"}
        </Button>
        <input ref={inputRef} type="file" className="hidden" onChange={handleFileChange} accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx" />
      </div>

      {listError && <p className="text-xs text-destructive">{listError}</p>}
      {uploadError && <p className="text-xs text-destructive">{uploadError}</p>}

      {files === null ? (
        <p className="text-xs text-muted-foreground">Loading…</p>
      ) : files.length === 0 ? (
        <p className="text-xs text-muted-foreground">No files attached yet — receipts, signed copies, or supporting documents.</p>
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
        href={file.dataUrl}
        download={file.fileName}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-w-0 items-center gap-1.5 truncate text-foreground hover:underline"
        title={`${file.fileName} — uploaded by ${file.uploadedByName}`}
      >
        <span aria-hidden>{fileIcon(file.mimeType)}</span>
        <span className="truncate">{file.fileName}</span>
        <span className="shrink-0 text-muted-foreground">({formatBytes(file.fileSizeBytes)})</span>
      </a>
      <form action={formAction} className="shrink-0">
        <input type="hidden" name="attachmentId" value={file.id} />
        <Button type="submit" variant="ghost" size="sm" disabled={pending} className="h-6 px-1.5 text-destructive hover:text-destructive">
          {pending ? "…" : "Remove"}
        </Button>
      </form>
      {state?.error && <p className="text-destructive">{state.error}</p>}
    </div>
  );
}
