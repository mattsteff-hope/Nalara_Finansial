"use client";

import { useEffect } from "react";

/** Auto-opens the browser print dialog for receipt/kitchen tickets, with a manual fallback. */
export function AutoPrint({ auto = true }: { auto?: boolean }) {
  useEffect(() => {
    if (!auto) return;
    const timer = window.setTimeout(() => window.print(), 500);
    return () => window.clearTimeout(timer);
  }, [auto]);
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="print:hidden fixed bottom-4 right-4 z-50 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow"
    >
      Print again
    </button>
  );
}
