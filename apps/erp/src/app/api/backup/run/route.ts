import { NextResponse } from "next/server";
import { gzipSync } from "node:zlib";
import { putObject } from "@/lib/r2";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Automated backup run: dumps the scoped company (BACKUP_COMPANY_ID, default 3),
 * gzips the SQL and stores it in R2 under backups/company-<id>/<date>/<timestamp>.sql.gz.
 * Protected by x-backup-token = BACKUP_TOKEN (Worker secret). Triggered by the daily
 * scheduled task (or manually with the token). Never returns the SQL body.
 */
export async function POST(request: Request) {
  const expected = process.env.BACKUP_TOKEN;
  const token = request.headers.get("x-backup-token") ?? "";
  if (!expected || token !== expected) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }

  const companyId = Number(process.env.BACKUP_COMPANY_ID ?? "3");
  try {
    const backupUrl = new URL("/api/backup", request.url);
    const backupRes = await fetch(backupUrl, {
      headers: { "x-backup-token": token },
      cache: "no-store",
    });
    if (!backupRes.ok) {
      const errText = (await backupRes.text().catch(() => "")).slice(0, 200);
      return NextResponse.json({ ok: false, error: `backup dump failed: HTTP ${backupRes.status} ${errText}` }, { status: 502 });
    }
    const sqlText = await backupRes.text();
    if (sqlText.length < 200 || !/INSERT INTO|CREATE TABLE|COMMIT/.test(sqlText)) {
      return NextResponse.json({ ok: false, error: `backup dump looks empty (${sqlText.length} bytes)` }, { status: 502 });
    }
    const gz = gzipSync(Buffer.from(sqlText, "utf8"));
    const now = new Date();
    const date = now.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    const stamp = now.toISOString().replace(/[:.]/g, "-");
    const key = `backups/company-${companyId}/${date}/company-${companyId}-${stamp}.sql.gz`;
    await putObject({ key, body: new Uint8Array(gz), contentType: "application/gzip" });
    return NextResponse.json({ ok: true, key, date, sqlBytes: sqlText.length, gzipBytes: gz.byteLength, at: now.toISOString() });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "backup failed" }, { status: 500 });
  }
}
