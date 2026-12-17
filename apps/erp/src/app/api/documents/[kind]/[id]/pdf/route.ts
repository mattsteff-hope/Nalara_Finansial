import type { NextRequest } from "next/server";
import { auth } from "@nalara/auth";
import { buildDocumentPdf } from "@/lib/document-pdf";
import { loadDocumentPdfData, type DocumentKind } from "@/lib/document-pdf-data";
import { getServerI18n } from "@/lib/lang-server";

const VALID_KINDS: DocumentKind[] = ["invoice", "bill", "expense-claim"];

/**
 * GET /api/documents/{invoice|bill|expense-claim}/{id}/pdf — streams the
 * generated PDF for one document (task #128). A Route Handler rather
 * than a Server Action: Server Actions aren't a good fit for returning
 * a binary download (no <a href> to point at, no way to open it in a
 * new tab) — this is the first Route Handler in the app beyond
 * next-auth/inngest's framework-required ones, see document-pdf.ts's
 * header comment for why pdf-lib (not a headless-browser render) does
 * the actual generation.
 *
 * Read-only: any authenticated member of the owning company (Viewer
 * included) can download — same tier as viewing the document in the
 * Accounting UI in the first place. Tenant isolation is enforced by
 * loadDocumentPdfData(id, companyId), same as every other accounting
 * query in this app.
 */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/documents/[kind]/[id]/pdf">) {
  const { t, lang } = await getServerI18n();
  const { kind: kindParam, id: idParam } = await ctx.params;

  if (!VALID_KINDS.includes(kindParam as DocumentKind)) {
    return new Response(t("errors.notFound"), { status: 404 });
  }
  const kind = kindParam as DocumentKind;

  const id = Number(idParam);
  if (!Number.isInteger(id) || id <= 0) {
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

  const source = await loadDocumentPdfData(kind, id, companyId);
  if (!source) {
    return new Response(t("errors.notFound"), { status: 404 });
  }

  const pdfBytes = await buildDocumentPdf({ ...source.input, lang });

  return new Response(new Blob([new Uint8Array(pdfBytes)]), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${source.suggestedFileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
