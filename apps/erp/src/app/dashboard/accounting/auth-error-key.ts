/**
 * Maps errors thrown by requireAccountingWrite()/requireCompanyId() to
 * the sales dictionary. Keeps the two specific conditions distinct while
 * retaining the generic fallback for other auth failures.
 */
export function salesAuthErrorKey(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (message.includes("read-only")) return "acctSales.error.readOnly";
  if (message.includes("linked to a company")) return "acctSales.error.companyNotLinked";
  return "acctSales.error.notAuthorized";
}
