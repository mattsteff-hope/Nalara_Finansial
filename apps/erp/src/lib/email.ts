import { Resend } from "resend";

/**
 * Transactional email via Resend. Lazily constructed so `next build`
 * doesn't hard-fail in an environment without RESEND_API_KEY set yet.
 *
 * Every template follows Brand Book Vol. 02's System layer: Fern Mist
 * canvas, Pure Ledger White sheet, Spruce Jade header and action, Warm
 * Amber Gold rule, Forest Ink body, Muted Pine footer. No Signal Red,
 * Cobalt, glass or Instrument Serif. Notifications default to Bahasa
 * Indonesia and address the recipient as "Bapak/Ibu".
 */
function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error(
      "RESEND_API_KEY is not set. Copy .env.example to .env.local and fill it in.",
    );
  }
  return new Resend(apiKey);
}

const FROM = process.env.EMAIL_FROM ?? "Nalara Finansial <notifications@nalarafinansial.com>";

export type EmailLang = "id" | "en";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function documentLabel(label: string, lang: EmailLang): string {
  if (lang !== "id") return label;
  const idLabel: Record<string, string> = {
    Invoice: "Faktur",
    Bill: "Tagihan",
    "Expense Claim": "Klaim Biaya",
  };
  return idLabel[label] ?? label;
}

function emailShell({
  preheader,
  heading,
  bodyHtml,
  footerText,
  lang,
}: {
  preheader: string;
  heading: string;
  bodyHtml: string;
  footerText: string;
  lang: EmailLang;
}) {
  const tagline =
    lang === "id"
      ? "Nalara Finansial · Keuangan yang bernalar, disampaikan dengan lugas."
      : "Nalara Finansial · Reasoned finance, plainly told.";
  return `<!doctype html>
<html lang="${lang}">
  <body style="margin:0;padding:0;background:#F3F7F4;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
    <div style="margin:0;padding:32px 12px;background:#F3F7F4;font-family:'IBM Plex Sans',Arial,Helvetica,sans-serif;color:#101C18;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #D4E0D9;border-radius:8px;border-collapse:separate;overflow:hidden;">
        <tr><td style="height:4px;background:#165B49;font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr>
          <td style="padding:28px 28px 0 28px;">
            <span style="font-family:Sora,Arial,Helvetica,sans-serif;font-size:20px;font-weight:700;color:#165B49;letter-spacing:-0.01em;">Nalara</span>
            <span style="font-family:'IBM Plex Sans',Arial,Helvetica,sans-serif;font-size:10px;font-weight:600;letter-spacing:0.22em;color:#4A5D56;text-transform:uppercase;">Finansial</span>
            <div style="width:56px;height:2px;background:#C88A2E;margin:16px 0 22px 0;font-size:0;line-height:0;">&nbsp;</div>
            <h1 style="margin:0 0 16px 0;font-family:Sora,Arial,Helvetica,sans-serif;font-size:22px;line-height:1.25;font-weight:600;color:#101C18;">${escapeHtml(heading)}</h1>
          </td>
        </tr>
        <tr>
          <td style="padding:0 28px 26px 28px;font-size:14px;line-height:1.65;color:#101C18;">
            ${bodyHtml}
          </td>
        </tr>
        <tr>
          <td style="border-top:1px solid #D4E0D9;padding:16px 28px 18px 28px;font-size:12px;line-height:1.55;color:#4A5D56;">
            ${footerText}
            <p style="margin:8px 0 0 0;color:#4A5D56;">Nalara Finansial · The Ledger Edition</p>
          </td>
        </tr>
      </table>
      <p style="max-width:560px;margin:14px auto 0 auto;font-size:11px;line-height:1.5;color:#4A5D56;text-align:center;">
        ${escapeHtml(tagline)}
      </p>
    </div>
  </body>
</html>`;
}

function actionButton(href: string, label: string) {
  return `<p style="margin:24px 0;"><a href="${escapeHtml(href)}" style="display:inline-block;background:#165B49;color:#F3F7F4;padding:11px 20px;border-radius:6px;text-decoration:none;font-size:14px;font-weight:600;">${escapeHtml(label)}</a></p>`;
}

export async function sendInviteEmail(params: {
  to: string;
  companyName: string;
  inviteUrl: string;
  invitedByName: string | null;
  lang?: EmailLang;
}) {
  const resend = getResendClient();
  const lang = params.lang ?? "id";
  const invitedBy = params.invitedByName ?? (lang === "id" ? "Anggota tim" : "A teammate");
  const company = escapeHtml(params.companyName);
  const inviter = escapeHtml(invitedBy);

  const subject =
    lang === "id"
      ? `Undangan bergabung dengan ${params.companyName} di Nalara Finansial`
      : `You're invited to join ${params.companyName} on Nalara Finansial`;

  const heading = lang === "id" ? "Undangan bergabung" : "You have been invited";
  const greeting = lang === "id" ? "Bapak/Ibu," : "Hello,";
  const body =
    lang === "id"
      ? `<p style="margin:0 0 14px 0;">${greeting}</p>
         <p style="margin:0;">${inviter} mengundang Anda untuk bergabung dengan <strong>${company}</strong> di Nalara Finansial.</p>
         ${actionButton(params.inviteUrl, "Terima undangan")}
         <p style="margin:0;color:#4A5D56;">Tautan ini berlaku 7 hari. Jika Anda tidak merasa diundang, abaikan email ini.</p>`
      : `<p style="margin:0 0 14px 0;">${greeting}</p>
         <p style="margin:0;">${inviter} has invited you to join <strong>${company}</strong> on Nalara Finansial, reasoned finance for the businesses that run Indonesia.</p>
         ${actionButton(params.inviteUrl, "Accept invite")}
         <p style="margin:0;color:#4A5D56;">This link expires in 7 days. If you weren't expecting this, you can ignore this email.</p>`;

  const { error } = await resend.emails.send({
    from: FROM,
    to: params.to,
    subject,
    html: emailShell({
      preheader: subject,
      heading,
      bodyHtml: body,
      footerText:
        lang === "id"
          ? "Dikirim melalui Nalara Finansial. Jangan teruskan email ini; tautannya bersifat pribadi."
          : "Sent via Nalara Finansial. Please do not forward this email; the link is personal.",
      lang,
    }),
    text:
      lang === "id"
        ? `${greeting}\n\n${invitedBy} mengundang Anda untuk bergabung dengan ${params.companyName} di Nalara Finansial.\n\nTerima undangan: ${params.inviteUrl}\n\nTautan ini berlaku 7 hari. Jika Anda tidak merasa diundang, abaikan email ini.`
        : `${greeting}\n\n${invitedBy} has invited you to join ${params.companyName} on Nalara Finansial.\n\nAccept invite: ${params.inviteUrl}\n\nThis link expires in 7 days. If you weren't expecting this, you can ignore this email.`,
  });

  if (error) {
    throw new Error(`Failed to send invite email: ${error.message}`);
  }
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
  lang?: EmailLang;
}) {
  const resend = getResendClient();
  const lang = params.lang ?? "id";

  const subject =
    lang === "id" ? "Atur ulang kata sandi Nalara Finansial Anda" : "Reset your Nalara Finansial password";
  const heading = lang === "id" ? "Atur ulang kata sandi" : "Reset your password";
  const greeting = lang === "id" ? "Bapak/Ibu," : "Hello,";
  const body =
    lang === "id"
      ? `<p style="margin:0 0 14px 0;">${greeting}</p>
         <p style="margin:0;">Kami menerima permintaan untuk mengatur ulang kata sandi akun ini. Jika permintaan itu dari Anda, pilih kata sandi baru melalui tautan di bawah.</p>
         ${actionButton(params.resetUrl, "Atur ulang kata sandi")}
         <p style="margin:0;color:#4A5D56;">Tautan ini berlaku 1 jam. Jika Anda tidak meminta pengaturan ulang, abaikan email ini. Kata sandi Anda tidak berubah.</p>`
      : `<p style="margin:0 0 14px 0;">${greeting}</p>
         <p style="margin:0;">We received a request to reset the password on this account. If this was you, choose a new password below.</p>
         ${actionButton(params.resetUrl, "Reset password")}
         <p style="margin:0;color:#4A5D56;">This link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email — your password won't be changed.</p>`;

  const { error } = await resend.emails.send({
    from: FROM,
    to: params.to,
    subject,
    html: emailShell({
      preheader: subject,
      heading,
      bodyHtml: body,
      footerText:
        lang === "id"
          ? "Dikirim melalui Nalara Finansial. Jangan teruskan email ini; tautannya bersifat pribadi."
          : "Sent via Nalara Finansial. Please do not forward this email; the link is personal.",
      lang,
    }),
    text:
      lang === "id"
        ? `${greeting}\n\nKami menerima permintaan untuk mengatur ulang kata sandi akun ini. Jika permintaan itu dari Anda, buka tautan berikut untuk memilih kata sandi baru:\n\n${params.resetUrl}\n\nTautan ini berlaku 1 jam. Jika Anda tidak meminta pengaturan ulang, abaikan email ini. Kata sandi Anda tidak berubah.`
        : `${greeting}\n\nWe received a request to reset the password on this account. If this was you, choose a new password here:\n\n${params.resetUrl}\n\nThis link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email — your password won't be changed.`,
  });

  if (error) {
    throw new Error(`Failed to send password reset email: ${error.message}`);
  }
}

/**
 * Emails a generated invoice/bill/expense-claim PDF to its
 * customer/vendor/employee. Uses the same lazy Resend client as the
 * invite and reset emails.
 */
export async function sendDocumentPdfEmail(params: {
  to: string;
  companyName: string;
  docLabel: string; // "Invoice" | "Bill" | "Expense Claim"
  docNumber: string;
  message: string | null;
  pdfBytes: Uint8Array;
  fileName: string;
  lang?: EmailLang;
}) {
  const resend = getResendClient();
  const lang = params.lang ?? "id";
  const label = documentLabel(params.docLabel, lang);
  const company = escapeHtml(params.companyName);
  const labelLower = label.toLowerCase();
  const greeting = lang === "id" ? "Bapak/Ibu," : "Hello,";

  const subject =
    lang === "id"
      ? `${label} ${params.docNumber} dari ${params.companyName}`
      : `${params.docLabel} ${params.docNumber} from ${params.companyName}`;
  const heading = lang === "id" ? `${label} ${params.docNumber}` : `${params.docLabel} ${params.docNumber}`;
  const body =
    lang === "id"
      ? `<p style="margin:0 0 14px 0;">${greeting}</p>
         <p style="margin:0;">Berikut ${escapeHtml(labelLower)} <strong>${escapeHtml(params.docNumber)}</strong> dari ${company} dalam format PDF.</p>
         ${params.message ? `<p style="margin:14px 0 0 0;white-space:pre-line;">${escapeHtml(params.message)}</p>` : ""}
         <p style="margin:18px 0 0 0;color:#4A5D56;">Dokumen ini dikirim sebagai lampiran PDF.</p>`
      : `<p style="margin:0 0 14px 0;">${greeting}</p>
         <p style="margin:0;">Please find ${escapeHtml(labelLower)} <strong>${escapeHtml(params.docNumber)}</strong> from ${company} attached as a PDF.</p>
         ${params.message ? `<p style="margin:14px 0 0 0;white-space:pre-line;">${escapeHtml(params.message)}</p>` : ""}`;

  const { error } = await resend.emails.send({
    from: FROM,
    to: params.to,
    subject,
    html: emailShell({
      preheader: subject,
      heading,
      bodyHtml: body,
      footerText:
        lang === "id"
          ? "Dikirim melalui Nalara Finansial."
          : "Sent via Nalara Finansial.",
      lang,
    }),
    text:
      lang === "id"
        ? `${greeting}\n\nBerikut ${labelLower} ${params.docNumber} dari ${params.companyName} dalam format PDF.${params.message ? `\n\n${params.message}` : ""}`
        : `${greeting}\n\nPlease find ${labelLower} ${params.docNumber} from ${params.companyName} attached as a PDF.${params.message ? `\n\n${params.message}` : ""}`,
    attachments: [{ filename: params.fileName, content: Buffer.from(params.pdfBytes) }],
  });

  if (error) {
    throw new Error(`Failed to send ${labelLower} email: ${error.message}`);
  }
}
