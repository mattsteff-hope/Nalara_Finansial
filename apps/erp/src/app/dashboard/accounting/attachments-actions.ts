"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { attachments, bills, expenseClaims, invoices } from "@nalara/db/schema";
import { requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { deleteObject, getPresignedDownloadUrl, getPresignedUploadUrl } from "@/lib/r2";

/**
 * File/receipt attachments (Phase 19 — "operational gaps"). Any
 * WRITE-tier role (Client Admin, Accountant, Bookkeeper) can attach or
 * remove a file on an Invoice, Bill, or Expense Claim — a receipt photo,
 * a signed PO, a supporting document. Viewer is blocked by
 * requireAccountingWrite() the same as every other accounting action.
 *
 * Storage follows the same pattern as the company logo
 * (src/components/branding/logo-uploader.tsx): the file is read
 * client-side into a base64 `data:` URL and stored directly in a
 * Postgres `text` column — no S3/blob storage is configured for this
 * project. A 5 MB source-file cap keeps rows reasonably sized (base64
 * adds ~33% overhead on top of the raw bytes).
 */

export type EntityType = "invoice" | "bill" | "expense_claim";
const VALID_ENTITY_TYPES: EntityType[] = ["invoice", "bill", "expense_claim"];

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export type AttachmentRow = {
  id: number;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  /** Inline base64 for legacy rows; null for R2-backed rows. */
  dataUrl: string | null;
  /** Pre-signed download URL (or the legacy data URL). */
  url: string | null;
  uploadedByName: string;
  createdAt: string;
};

export type AttachmentUploadTarget = {
  error?: string;
  uploadUrl?: string;
  objectKey?: string;
};

export type AttachmentFormState = { error?: string; success?: string } | undefined;

function actorName(session: Awaited<ReturnType<typeof requireAccountingWrite>>) {
  return session.user.name ?? session.user.email ?? "Unknown";
}

function isValidEntityType(value: unknown): value is EntityType {
  return typeof value === "string" && (VALID_ENTITY_TYPES as string[]).includes(value);
}

function revalidateAccounting() {
  revalidatePath("/dashboard/accounting");
}

/** Lists attachments for one entity, newest first. Called directly from
 * the client component (not via a <form>) when its panel opens. */
export async function listAttachmentsAction(entityType: EntityType, entityId: number): Promise<AttachmentRow[]> {
  const session = await requireAccountingWrite();
  const companyId = session.user.companyId;
  if (!companyId || !isValidEntityType(entityType) || !Number.isInteger(entityId)) return [];

  const rows = await db
    .select()
    .from(attachments)
    .where(and(eq(attachments.companyId, companyId), eq(attachments.entityType, entityType), eq(attachments.entityId, entityId)))
    .orderBy(desc(attachments.createdAt));

  return Promise.all(
    rows.map(async (r) => {
      let url: string | null = r.dataUrl;
      if (r.objectKey) {
        try {
          url = await getPresignedDownloadUrl({ key: r.objectKey });
        } catch {
          url = null;
        }
      }
      return {
        id: r.id,
        fileName: r.fileName,
        mimeType: r.mimeType,
        fileSizeBytes: r.fileSizeBytes,
        dataUrl: r.dataUrl,
        url,
        uploadedByName: r.uploadedByName,
        createdAt: r.createdAt.toISOString(),
      };
    }),
  );
}

async function entityBelongsToCompany(entityType: EntityType, entityId: number, companyId: number) {
  if (entityType === "invoice") {
    const [row] = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(and(eq(invoices.id, entityId), eq(invoices.companyId, companyId)))
      .limit(1);
    return Boolean(row);
  }
  if (entityType === "bill") {
    const [row] = await db
      .select({ id: bills.id })
      .from(bills)
      .where(and(eq(bills.id, entityId), eq(bills.companyId, companyId)))
      .limit(1);
    return Boolean(row);
  }
  const [row] = await db
    .select({ id: expenseClaims.id })
    .from(expenseClaims)
    .where(and(eq(expenseClaims.id, entityId), eq(expenseClaims.companyId, companyId)))
    .limit(1);
  return Boolean(row);
}

function safeFileName(fileName: string) {
  return fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
}

/**
 * Step 1 of the R2 upload: validate the target and return a pre-signed PUT URL.
 * No database row is written yet, so an abandoned upload leaves nothing behind.
 */
export async function createAttachmentUploadAction(input: {
  entityType: EntityType;
  entityId: number;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}): Promise<AttachmentUploadTarget> {
  let session;
  try {
    session = await requireAccountingWrite();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const { entityType, entityId } = input;
  const fileName = String(input.fileName ?? "").trim();
  const mimeType = String(input.mimeType ?? "application/octet-stream").trim() || "application/octet-stream";
  const fileSizeBytes = Number(input.fileSizeBytes);

  if (!isValidEntityType(entityType)) return { error: "Invalid attachment target." };
  if (!Number.isInteger(entityId)) return { error: "Invalid attachment target." };
  if (!fileName) return { error: "That file has no name." };
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) return { error: "That file appears to be empty." };
  if (fileSizeBytes > MAX_FILE_SIZE_BYTES) return { error: "Files must be 5 MB or smaller." };
  if (!(await entityBelongsToCompany(entityType, entityId, companyId))) return { error: "Attachment target not found." };

  try {
    const objectKey = `attachments/${companyId}/${entityType}/${entityId}/${crypto.randomUUID()}-${safeFileName(fileName)}`;
    const uploadUrl = await getPresignedUploadUrl({ key: objectKey, contentType: mimeType });
    return { uploadUrl, objectKey };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not prepare the upload." };
  }
}

/**
 * Step 2 of the R2 upload: the browser PUT the bytes straight to R2; now record
 * the metadata row (object key only - no file bytes ever reach Postgres).
 */
export async function completeAttachmentUploadAction(input: {
  entityType: EntityType;
  entityId: number;
  objectKey: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
}): Promise<AttachmentFormState> {
  let session;
  try {
    session = await requireAccountingWrite();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const { entityType, entityId } = input;
  const fileName = String(input.fileName ?? "").trim();
  const mimeType = String(input.mimeType ?? "application/octet-stream").trim() || "application/octet-stream";
  const fileSizeBytes = Number(input.fileSizeBytes);
  const objectKey = String(input.objectKey ?? "");

  if (!isValidEntityType(entityType)) return { error: "Invalid attachment target." };
  if (!Number.isInteger(entityId)) return { error: "Invalid attachment target." };
  if (!fileName) return { error: "That file has no name." };
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) return { error: "That file appears to be empty." };
  if (fileSizeBytes > MAX_FILE_SIZE_BYTES) return { error: "Files must be 5 MB or smaller." };
  if (!objectKey.startsWith(`attachments/${companyId}/${entityType}/${entityId}/`)) return { error: "Invalid upload." };
  if (!(await entityBelongsToCompany(entityType, entityId, companyId))) return { error: "Attachment target not found." };

  try {
    await db.transaction(async (tx) => {
      await tx.insert(attachments).values({
        companyId,
        entityType,
        entityId,
        fileName,
        mimeType,
        fileSizeBytes,
        objectKey,
        uploadedByUserId: session.user.id,
        uploadedByName: actorName(session),
      });
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Attachment uploaded",
        detail: `${fileName} on ${entityType.replace("_", " ")} #${entityId}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not save this attachment." };
  }

  revalidateAccounting();
  return { success: "Attached." };
}

export async function uploadAttachmentAction(_prevState: AttachmentFormState, formData: FormData): Promise<AttachmentFormState> {
  let session;
  try {
    session = await requireAccountingWrite();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const entityType = String(formData.get("entityType") ?? "");
  const entityId = Number(formData.get("entityId"));
  const fileName = String(formData.get("fileName") ?? "").trim();
  const mimeType = String(formData.get("mimeType") ?? "application/octet-stream").trim();
  const fileSizeBytes = Number(formData.get("fileSizeBytes"));
  const dataUrl = String(formData.get("dataUrl") ?? "");

  if (!isValidEntityType(entityType)) return { error: "Invalid attachment target." };
  if (!Number.isInteger(entityId)) return { error: "Invalid attachment target." };
  if (!fileName) return { error: "That file has no name." };
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) return { error: "That file appears to be empty." };
  if (fileSizeBytes > MAX_FILE_SIZE_BYTES) return { error: "Files must be 5 MB or smaller." };
  if (!dataUrl.startsWith("data:")) return { error: "Couldn't read that file." };

  try {
    await db.transaction(async (tx) => {
      await tx.insert(attachments).values({
        companyId,
        entityType,
        entityId,
        fileName,
        mimeType,
        fileSizeBytes,
        dataUrl,
        uploadedByUserId: session.user.id,
        uploadedByName: actorName(session),
      });
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Attachment uploaded",
        detail: `${fileName} on ${entityType.replace("_", " ")} #${entityId}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not upload this file." };
  }

  revalidateAccounting();
  return { success: "Attached." };
}

export async function deleteAttachmentAction(_prevState: AttachmentFormState, formData: FormData): Promise<AttachmentFormState> {
  let session;
  try {
    session = await requireAccountingWrite();
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Not authorized." };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: "Your account isn't linked to a company." };

  const attachmentId = Number(formData.get("attachmentId"));
  if (!Number.isInteger(attachmentId)) return { error: "Invalid request." };

  const [existing] = await db.select().from(attachments).where(and(eq(attachments.id, attachmentId), eq(attachments.companyId, companyId))).limit(1);
  if (!existing) return { error: "Attachment not found." };

  if (existing.objectKey) {
    try {
      await deleteObject({ key: existing.objectKey });
    } catch {
      // Keep removing the metadata row even if the object is already gone.
    }
  }

  try {
    await db.transaction(async (tx) => {
      await tx.delete(attachments).where(eq(attachments.id, attachmentId));
      await logAudit(tx, {
        companyId,
        userName: actorName(session),
        action: "Attachment removed",
        detail: `${existing.fileName} from ${existing.entityType.replace("_", " ")} #${existing.entityId}.`,
      });
    });
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not remove this file." };
  }

  revalidateAccounting();
  return { success: "Removed." };
}
