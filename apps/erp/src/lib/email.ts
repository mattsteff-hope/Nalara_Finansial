import { Resend } from "resend";

/**
 * Transactional email via Resend, confirmed 2026-08-16. Lazily
 * constructed (see the same pattern in src/lib/r2.ts) so `next build`
 * doesn't hard-fail in an environment without RESEND_API_KEY set yet.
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

const FROM = process.env.EMAIL_FROM ?? "Nalara Finansial <onboarding@resend.dev>";

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function sendInviteEmail(params: {
  to: string;
  companyName: string;
  inviteUrl: string;
  invitedByName: string | null;
}) {
  const resend = getResendClient();
  const invitedBy = params.invitedByName ?? "A teammate";

  const { error } = await resend.emails.send({
    from: FROM,
    to: params.to,
    subject: `You're invited to join ${params.companyName} on Nalara Finansial`,
    html: `
      <div style="font-family: 'IBM Plex Sans', Arial, sans-serif; max-width: 480px; margin: 0 auto;">
        <h1 style="color: #1C2B4A; font-family: Sora, Arial, sans-serif; font-size: 20px;">Nalara Finansial</h1>
        <p style="color: #0F0F13; font-size: 14px; line-height: 1.6;">
          ${invitedBy} has invited you to join <strong>${params.companyName}</strong> on Nalara Finansial, reasoned finance for the businesses that run Indonesia.
        </p>
        <p style="margin: 24px 0;">
          <a href="${params.inviteUrl}" style="background: #1C2B4A; color: #F6F1E7; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-size: 14px;">Accept invite</a>
        </p>
        <p style="color: #4B4B55; font-size: 12px;">This link expires in 7 days. If you weren't expecting this, you can ignore this email.</p>
      </div>
    `,
  });

  if (error) {
    throw new Error(`Failed to send invite email: ${error.message}`);
  }
}

export async function sendPasswordResetEmail(params: { to: string; resetUrl: string }) {
  const resend = getResendClient();

  const { error } = await resend.emails.send({
    from: FROM,
    to: params.to,
    subject: "Reset your Nalara Finansial password",
    html: `
      <div style="font-family: 'IBM Plex Sans', Arial, sans-serif; max-width: 480px; margin: 0 auto;">
        <h1 style="color: #1C2B4A; font-family: Sora, Arial, sans-serif; font-size: 20px;">Nalara Finansial</h1>
        <p style="color: #0F0F13; font-size: 14px; line-height: 1.6;">
          We received a request to reset the password on this account. If this was you, choose a new password below.
        </p>
        <p style="margin: 24px 0;">
          <a href="${params.resetUrl}" style="background: #1C2B4A; color: #F6F1E7; padding: 10px 20px; border-radius: 6px; text-decoration: none; font-size: 14px;">Reset password</a>
        </p>
        <p style="color: #4B4B55; font-size: 12px;">This link expires in 1 hour. If you didn't request a password reset, you can safely ignore this email — your password won't be changed.</p>
      </div>
    `,
  });

  if (error) {
    throw new Error(`Failed to send password reset email: ${error.message}`);
  }
}

/**
 * Emails a generated invoice/bill/expense-claim PDF (task #128) to its
 * customer/vendor/employee. Reuses the same lazy Resend client as
 * sendInviteEmail above — this is the second real usage of the
 * already-working Resend integration, not a new provider.
 */
export async function sendDocumentPdfEmail(params: {
  to: string;
  companyName: string;
  docLabel: string; // "Invoice" | "Bill" | "Expense Claim"
  docNumber: string;
  message: string | null;
  pdfBytes: Uint8Array;
  fileName: string;
}) {
  const resend = getResendClient();

  const { error } = await resend.emails.send({
    from: FROM,
    to: params.to,
    subject: `${params.docLabel} ${params.docNumber} from ${params.companyName}`,
    html: `
      <div style="font-family: 'IBM Plex Sans', Arial, sans-serif; max-width: 480px; margin: 0 auto;">
        <h1 style="color: #1C2B4A; font-family: Sora, Arial, sans-serif; font-size: 20px;">${escapeHtml(params.companyName)}</h1>
        <p style="color: #0F0F13; font-size: 14px; line-height: 1.6;">
          Please find ${escapeHtml(params.docLabel.toLowerCase())} <strong>${escapeHtml(params.docNumber)}</strong> attached as a PDF.
        </p>
        ${params.message ? `<p style="color: #0F0F13; font-size: 14px; line-height: 1.6; white-space: pre-line;">${escapeHtml(params.message)}</p>` : ""}
        <p style="color: #4B4B55; font-size: 12px;">Sent via Nalara Finansial.</p>
      </div>
    `,
    attachments: [{ filename: params.fileName, content: Buffer.from(params.pdfBytes) }],
  });

  if (error) {
    throw new Error(`Failed to send ${params.docLabel.toLowerCase()} email: ${error.message}`);
  }
}
