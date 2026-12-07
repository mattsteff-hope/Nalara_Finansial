/**
 * Minimal CSV parser handling quoted fields with embedded commas/quotes.
 * Good enough for the Import Data template (Description, Amount, Date,
 * Category), avoids pulling in a dependency for four columns.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export const IMPORT_CSV_TEMPLATE = "Description,Amount,Date,Category\nField team lodging - Kupang,1500000,2027-01-15,Direct\n";

/**
 * Import template for the Annual Budget Detail page. "Account Code" is
 * optional but recommended: when it matches an existing Chart of Accounts
 * code exactly, the row targets that account directly instead of relying
 * on fuzzy-matching the description against account names.
 */
export const ANNUAL_IMPORT_CSV_TEMPLATE =
  "Description,Amount,Date,Account Code\nOctober PPh 21 remittance,450000,2027-01-15,6101\n";
