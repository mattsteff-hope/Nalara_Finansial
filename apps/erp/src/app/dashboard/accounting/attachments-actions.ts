"use server";

import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@nalara/db";
import { attachments, bills, expenseClaims, invoices } from "@nalara/db/schema";
import { requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { deleteObject, getPresignedDownloadUrl, getPresignedUploadUrl } from "@/lib/r2";
import { getServerI18n } from "@/lib/lang-server";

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
  const { t } = await getServerI18n();
  let session;
  try {
    session = await requireAccountingWrite();
  } catch {
    return { error: t("acctSales.error.notAuthorized") };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("acctSales.error.companyNotLinked") };

  const { entityType, entityId } = input;
  const fileName = String(input.fileName ?? "").trim();
  const mimeType = String(input.mimeType ?? "application/octet-stream").trim() || "application/octet-stream";
  const fileSizeBytes = Number(input.fileSizeBytes);

  if (!isValidEntityType(entityType)) return { error: t("acctSales.attachments.error.invalidTarget") };
  if (!Number.isInteger(entityId)) return { error: t("acctSales.attachments.error.invalidTarget") };
  if (!fileName) return { error: t("acctSales.attachments.error.noName") };
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    return { error: t("acctSales.attachments.error.emptyFile") };
  }
  if (fileSizeBytes > MAX_FILE_SIZE_BYTES) return { error: t("acctSales.attachments.error.tooLarge") };
  if (!(await entityBelongsToCompany(entityType, entityId, companyId))) {
    return { error: t("acctSales.attachments.error.targetNotFound") };
  }

  try {
    const objectKey = `attachments/${companyId}/${entityType}/${entityId}/${crypto.randomUUID()}-${safeFileName(fileName)}`;
    const uploadUrl = await getPresignedUploadUrl({ key: objectKey, contentType: mimeType });
    return { uploadUrl, objectKey };
  } catch {
    return { error: t("acctSales.attachments.error.prepare") };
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
  const { t } = await getServerI18n();
  let session;
  try {
    session = await requireAccountingWrite();
  } catch {
    return { error: t("acctSales.error.notAuthorized") };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("acctSales.error.companyNotLinked") };

  const { entityType, entityId } = input;
  const fileName = String(input.fileName ?? "").trim();
  const mimeType = String(input.mimeType ?? "application/octet-stream").trim() || "application/octet-stream";
  const fileSizeBytes = Number(input.fileSizeBytes);
  const objectKey = String(input.objectKey ?? "");

  if (!isValidEntityType(entityType)) return { error: t("acctSales.attachments.error.invalidTarget") };
  if (!Number.isInteger(entityId)) return { error: t("acctSales.attachments.error.invalidTarget") };
  if (!fileName) return { error: t("acctSales.attachments.error.noName") };
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    return { error: t("acctSales.attachments.error.emptyFile") };
  }
  if (fileSizeBytes > MAX_FILE_SIZE_BYTES) return { error: t("acctSales.attachments.error.tooLarge") };
  if (!objectKey.startsWith(`attachments/${companyId}/${entityType}/${entityId}/`)) {
    return { error: t("acctSales.attachments.error.invalidUpload") };
  }
  if (!(await entityBelongsToCompany(entityType, entityId, companyId))) {
    return { error: t("acctSales.attachments.error.targetNotFound") };
  }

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
  } catch {
    return { error: t("acctSales.attachments.error.save") };
  }

  revalidateAccounting();
  return { success: t("acctSales.attachments.success.attached") };
}

export async function uploadAttachmentAction(_prevState: AttachmentFormState, formData: FormData): Promise<AttachmentFormState> {
  const { t } = await getServerI18n();
  let session;
  try {
    session = await requireAccountingWrite();
  } catch {
    return { error: t("acctSales.error.notAuthorized") };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("acctSales.error.companyNotLinked") };

  const entityType = String(formData.get("entityType") ?? "");
  const entityId = Number(formData.get("entityId"));
  const fileName = String(formData.get("fileName") ?? "").trim();
  const mimeType = String(formData.get("mimeType") ?? "application/octet-stream").trim();
  const fileSizeBytes = Number(formData.get("fileSizeBytes"));
  const dataUrl = String(formData.get("dataUrl") ?? "");

  if (!isValidEntityType(entityType)) return { error: t("acctSales.attachments.error.invalidTarget") };
  if (!Number.isInteger(entityId)) return { error: t("acctSales.attachments.error.invalidTarget") };
  if (!fileName) return { error: t("acctSales.attachments.error.noName") };
  if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    return { error: t("acctSales.attachments.error.emptyFile") };
  }
  if (fileSizeBytes > MAX_FILE_SIZE_BYTES) return { error: t("acctSales.attachments.error.tooLarge") };
  if (!dataUrl.startsWith("data:")) return { error: t("acctSales.attachments.error.read") };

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
  } catch {
    return { error: t("acctSales.attachments.error.upload") };
  }

  revalidateAccounting();
  return { success: t("acctSales.attachments.success.attached") };
}

export async function deleteAttachmentAction(_prevState: AttachmentFormState, formData: FormData): Promise<AttachmentFormState> {
  const { t } = await getServerI18n();
  let session;
  try {
    session = await requireAccountingWrite();
  } catch {
    return { error: t("acctSales.error.notAuthorized") };
  }
  const companyId = session.user.companyId;
  if (!companyId) return { error: t("acctSales.error.companyNotLinked") };

  const attachmentId = Number(formData.get("attachmentId"));
  if (!Number.isInteger(attachmentId)) return { error: t("acctSales.error.invalidRequest") };

  const [existing] = await db.select().from(attachments).where(and(eq(attachments.id, attachmentId), eq(attachments.companyId, companyId))).limit(1);
  if (!existing) return { error: t("acctSales.attachments.error.notFound") };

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
  } catch {
    return { error: t("acctSales.attachments.error.remove") };
  }

  revalidateAccounting();
  return { success: t("acctSales.attachments.success.removed") };
}
