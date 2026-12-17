import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@nalara/db";
import { attachments, bills, expenseClaims, invoices } from "@nalara/db/schema";
import { requireAccountingWrite } from "@nalara/auth";
import { logAudit } from "@nalara/accounting-core";
import { putObject } from "@/lib/r2";
import { getServerI18n } from "@/lib/lang-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const VALID_ENTITY_TYPES = ["invoice", "bill", "expense_claim"] as const;
type EntityType = (typeof VALID_ENTITY_TYPES)[number];

/**
 * Authenticated attachment upload (P5 R2 wiring).
 *
 * Uploads through the Worker rather than a browser->R2 pre-signed PUT so the
 * feature works without a bucket CORS rule (the bucket-scoped R2 token cannot
 * set CORS; a dashboard rule can be added later to switch to direct PUTs).
 * Files are capped at 5 MB; only the object key is stored in Postgres.
 */
export async function POST(request: Request) {
  const { t } = await getServerI18n();
  let session;
  try {
    session = await requireAccountingWrite();
  } catch {
    return NextResponse.json({ error: t("errors.notAuthorized") }, { status: 403 });
  }
  const companyId = session.user.companyId;
  if (!companyId) return NextResponse.json({ error: t("errors.accountNotLinked") }, { status: 400 });

  const formData = await request.formData();
  const file = formData.get("file");
  const entityType = String(formData.get("entityType") ?? "") as EntityType;
  const entityId = Number(formData.get("entityId"));

  if (!(file instanceof File)) return NextResponse.json({ error: t("errors.fileMissing") }, { status: 400 });
  if (!VALID_ENTITY_TYPES.includes(entityType)) {
    return NextResponse.json({ error: t("errors.attachmentTargetInvalid") }, { status: 400 });
  }
  if (!Number.isInteger(entityId)) {
    return NextResponse.json({ error: t("errors.attachmentTargetInvalid") }, { status: 400 });
  }
  if (file.size <= 0) return NextResponse.json({ error: t("errors.fileEmpty") }, { status: 400 });
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return NextResponse.json({ error: t("errors.fileTooLarge", { maxMb: 5 }) }, { status: 400 });
  }

  const belongs = await entityBelongsToCompany(entityType, entityId, companyId);
  if (!belongs) return NextResponse.json({ error: t("errors.attachmentTargetNotFound") }, { status: 404 });

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "file";
  const objectKey = `attachments/${companyId}/${entityType}/${entityId}/${crypto.randomUUID()}-${safeName}`;
  const mimeType = file.type || "application/octet-stream";

  try {
    await putObject({ key: objectKey, body: new Uint8Array(await file.arrayBuffer()), contentType: mimeType });
    await db.transaction(async (tx) => {
      await tx.insert(attachments).values({
        companyId,
        entityType,
        entityId,
        fileName: file.name,
        mimeType,
        fileSizeBytes: file.size,
        objectKey,
        uploadedByUserId: session.user.id,
        uploadedByName: session.user.name ?? session.user.email ?? "Unknown",
      });
      await logAudit(tx, {
        companyId,
        userName: session.user.name ?? session.user.email ?? "Unknown",
        action: "Attachment uploaded",
        detail: `${file.name} on ${entityType.replace("_", " ")} #${entityId}.`,
      });
    });
  } catch (error) {
    console.error("Attachment upload failed", error);
    return NextResponse.json({ error: t("errors.uploadFailed") }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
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
