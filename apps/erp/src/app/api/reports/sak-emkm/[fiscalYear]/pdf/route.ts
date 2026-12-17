import type { NextRequest } from "next/server";
import { auth } from "@nalara/auth";
import { buildSakEmkmPdf } from "@/lib/sak-emkm-pdf";
import { loadSakEmkmPdfData } from "@/lib/sak-emkm-pdf-data";
import { getServerI18n } from "@/lib/lang-server";

const FISCAL_YEAR_RE = /^\d{4}$/;

/**
 * GET /api/reports/sak-emkm/{fiscalYear}/pdf — streams the SAK EMKM
 * three-statement PDF (Laporan Posisi Keuangan / Laporan Laba Rugi /
 * Catatan atas Laporan Keuangan) for one fiscal year (task #131).
 * Modeled directly on /api/documents/[kind]/[id]/pdf (task #128) — a
 * Route Handler rather than a Server Action for the same reason: a
 * binary PDF download needs an <a href> target, not an action result.
 *
 * Read-only: any authenticated member of the owning company (Viewer
 * included) can download, same tier as viewing the Reports tab itself.
 * Tenant isolation is implicit — every query inside loadSakEmkmPdfData
 * is scoped to the session's own companyId, never a param.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/reports/sak-emkm/[fiscalYear]/pdf">) {
  const { t } = await getServerI18n();
  const { fiscalYear } = await ctx.params;
  if (!FISCAL_YEAR_RE.test(fiscalYear)) {
    return new Response(t("errors.notFound"), { status: 404 });
  }

  const session = await auth();
  if (!session?.user) {
    return new Response(t("errors.unauthorized"), { status: 401 });
  }
  const companyId = session.user.companyId;
  if (!companyId) {
    return new Response(t("errors.accountNotLinked"), { status: 403 });
  }

  const input = await loadSakEmkmPdfData(companyId, fiscalYear);
  const pdfBytes = await buildSakEmkmPdf(input);

  return new Response(new Blob([new Uint8Array(pdfBytes)]), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="SAK-EMKM-${fiscalYear}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
