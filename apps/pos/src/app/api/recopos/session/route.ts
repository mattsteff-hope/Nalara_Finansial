import { NextResponse } from "next/server";
import { businessToday, isRecoposSessionError, listOrders, recoposTokenCandidates } from "@/lib/recopos-client";
import {
  authorized,
  clearSessionToken,
  isTargetOwner,
  resolveTarget,
  saveSessionToken,
} from "@/lib/recopos-sync-state";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Connect/renew the Recopos session used by the dashboard sync button.
 *
 * Recopos authenticates with the Admin-Token cookie on s.recopos.com. That
 * cookie cannot be read by Nalara's server (different origin), so a login in
 * another browser tab does NOT reach the server by itself. The owner copies the
 * cookie value from the logged-in tab and posts it here; we verify it against
 * Recopos before saving it in `recopos_sync_state`.
 *
 * Owner session (RECOPOS_SYNC_EMAIL) or the sync script token may use this
 * endpoint. The token is never logged and never sent back in a response.
 */

async function canManageSession(request: Request) {
  if (authorized(request)) return true;
  return isTargetOwner();
}

export async function POST(request: Request) {
  if (!(await canManageSession(request))) return new NextResponse("forbidden", { status: 403 });

  const body = (await request.json().catch(() => ({}))) as { token?: string };
  const headerToken = (request.headers.get("x-recopos-token") ?? "").trim();
  const rawToken = typeof body.token === "string" && body.token.trim() ? body.token : headerToken;
  const candidates = recoposTokenCandidates(rawToken);
  if (candidates.length === 0) {
    return NextResponse.json({ ok: false, error: "Token Recopos wajib diisi." }, { status: 400 });
  }
  if (candidates.some((token) => token.length > 4096)) {
    return NextResponse.json({ ok: false, error: "Token Recopos terlalu panjang." }, { status: 400 });
  }

  const target = await resolveTarget();
  if (!target) return NextResponse.json({ ok: false, error: "Target account not found." }, { status: 404 });

  // One lightweight Recopos call proves the token works before replacing the
  // stored session; a bad paste must not break a session that still works.
  const day = businessToday();
  let lastError: unknown = null;
  for (const token of candidates) {
    try {
      await listOrders(day, token, { pageSize: 1, maxPages: 1 });
      await saveSessionToken(target.companyId, token);
      return NextResponse.json({
        ok: true,
        hasSessionToken: true,
        sessionUpdatedAt: new Date().toISOString(),
        verifiedDay: day,
        target: { email: target.owner.email, companyId: target.companyId },
      });
    } catch (error) {
      lastError = error;
      // Only the URL-decoded variant of the same token is worth another try;
      // an upstream/network failure would fail the same way.
      if (!isRecoposSessionError(error)) break;
    }
  }

  if (isRecoposSessionError(lastError)) {
    return NextResponse.json(
      {
        ok: false,
        code: "RECOPOS_SESSION_INVALID",
        sessionExpired: true,
        error:
          "Token Recopos tidak valid atau sesinya sudah berakhir. Login ulang di tab Recopos, lalu salin nilai cookie Admin-Token yang baru.",
      },
      { status: 401 },
    );
  }
  return NextResponse.json(
    {
      ok: false,
      code: "RECOPOS_UPSTREAM_ERROR",
      error: lastError instanceof Error ? lastError.message : "Recopos tidak bisa dihubungi.",
    },
    { status: 502 },
  );
}

export async function DELETE(request: Request) {
  if (!(await canManageSession(request))) return new NextResponse("forbidden", { status: 403 });
  const target = await resolveTarget();
  if (!target) return NextResponse.json({ ok: false, error: "Target account not found." }, { status: 404 });
  await clearSessionToken(target.companyId);
  return NextResponse.json({ ok: true, hasSessionToken: false });
}
