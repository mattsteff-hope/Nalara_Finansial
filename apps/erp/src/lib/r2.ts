import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Cloudflare R2 client (S3-compatible SDK), per architecture rule #2:
 * invoices, receipts, and attachments are uploaded directly to R2 via
 * pre-signed URLs. Never pipe raw file buffers through a Next.js Server
 * Action, only metadata (object key, content type, size) should ever
 * touch the app server for an upload.
 */
function getR2Client() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "R2 credentials are not set. Copy .env.example to .env.local and fill in R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY.",
    );
  }

  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

const BUCKET = process.env.R2_BUCKET_NAME ?? "nalara-finansial";

/**
 * Server-side helper: returns a pre-signed PUT URL the browser uploads
 * directly to. Call this from a Server Action, then have the client PUT
 * the file straight to R2 using the returned URL, no file bytes pass
 * through Next.js.
 */
export async function getPresignedUploadUrl(params: {
  key: string;
  contentType: string;
  expiresInSeconds?: number;
}) {
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: params.key,
    ContentType: params.contentType,
  });
  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 300,
  });
}

/** Server-side helper: pre-signed GET URL for retrieving a private object. */
export async function getPresignedDownloadUrl(params: {
  key: string;
  expiresInSeconds?: number;
}) {
  const client = getR2Client();
  const command = new GetObjectCommand({ Bucket: BUCKET, Key: params.key });
  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds ?? 300,
  });
}

/** Server-side helper: delete a private object (used when an attachment is removed). */
export async function deleteObject(params: { key: string }) {
  const client = getR2Client();
  const command = new DeleteObjectCommand({ Bucket: BUCKET, Key: params.key });
  await client.send(command);
}

/** Server-side helper: upload bytes directly (used by the authenticated upload route). */
export async function putObject(params: { key: string; body: Uint8Array; contentType: string }) {
  const client = getR2Client();
  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: params.key,
    Body: params.body,
    ContentType: params.contentType,
  });
  await client.send(command);
}
