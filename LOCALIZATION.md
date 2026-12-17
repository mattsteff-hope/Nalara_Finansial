# ERP localization

Nalara Finansial ships in Bahasa Indonesia (default) and English. Both
languages must stay complete wherever an operator can see a sentence,
label, status, message or document.

## Message tables

- `packages/i18n/src/messages.ts` is the source of truth. It has no
  `"use client"` boundary, so Server Components, Server Actions and Route
  Handlers can import it.
- `.../messages.ts` contains the legacy core dictionary and merges small
  domain fragments from `packages/i18n/src/messages/*.ts`.
- Add new keys to the fragment that owns your feature instead of growing
  the core dictionary. Each entry has both languages:

  ```ts
  "acctSales.invoice.status.draft": { en: "Draft", id: "Draf" },
  ```

- Keys use dot-separated namespaces. Interpolation is `{name}`:

  ```ts
  "acctSales.invoice.created": {
    en: "Invoice {number} created.",
    id: "Faktur {number} dibuat.",
  },
  ```

- For pluralisable keys use `${key}.one` and `${key}.other`, then call
  `tCount(key, count)`.
- Role names stored in the database (for example `Bookkeeper`) are
  translated through `roleLabel(role)`.
- Chart of Accounts rows carry their own `nameEn` / `nameId`; use
  `accountDisplayName(row, lang)` rather than translating the account name.

## Client Components

```tsx
"use client";
import { useLanguage } from "@nalara/i18n";

export function Example() {
  const { t, tCount, roleLabel } = useLanguage();
  return <button>{t("acctSales.invoice.save")}</button>;
}
```

`LanguageSwitch` writes both localStorage and the `nalara-lang` cookie,
then calls `router.refresh()` so server-rendered sections switch too.

## Server Components, Server Actions, Route Handlers

```tsx
import { getServerI18n } from "@/lib/lang-server";

export default async function Page() {
  const { t } = await getServerI18n();
  return <h1>{t("acctSales.invoice.title")}</h1>;
}

export async function createInvoice() {
  "use server";
  const { t } = await getServerI18n();
  return { error: t("acctSales.invoice.error.save") };
}
```

Use `getServerI18n()` in async server functions. It reads the same cookie
as the client switch. Do not import `useLanguage` in a Server Component,
and do not add `"use client"` just to reach a label.

## Writing the copy

- Bahasa Indonesia first; use "Anda" in UI and notifications. Keep
  established Indonesian finance and tax terms (Bagan Akun, Buku Besar,
  Faktur, Tagihan, PPh Final UMKM) and established product terms
  (Nalara ERP, The Ledger Edition).
- Do not mix languages inside a sentence. Use the same term across a
  screen once it has been translated.
- Keep numbers, dates, invoice numbers and data values intact. Do not
  translate stored enum values, roles or HTTP/API identifiers.
- Keep error messages useful and calm. Do not expose raw English Zod or
  database errors to the operator.
- Never replace a business label with a raw translation key. A missing
  key falls back to the key itself.

## QA checklist

- Every visible label, table header, empty state, status badge, button,
  helper text, placeholder, validation message and toast has a key in
  both languages.
- Server-rendered headings switch after toggling ID/EN.
- Server Action success and error messages follow the cookie language.
- No English sentences remain in Indonesian mode, and no Indonesian
  sentences remain in English mode, except data and defined terms.

## Recorded data

Some strings are records rather than interface copy:

- `audit_log.action` / `audit_log.detail` values, stored actor-name
  fallbacks, and journal memos were generated when the transaction was
  recorded. They are not retranslated when the language changes.
- Chart of Accounts `category` values are part of the stored account
  taxonomy and are intentionally kept in their canonical form.
- Account names are stored bilingually (`nameEn` / `nameId`) and should be
  displayed through `accountDisplayName(row, lang)`.

Supporting historical audit records in both languages would require a
canonical event code plus parameters rather than the current free-text
action/detail fields.
