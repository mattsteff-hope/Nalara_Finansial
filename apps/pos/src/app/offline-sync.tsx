"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { readOfflineOps, clearOfflineOps, removeOfflineOps, offlineOpCount, OUTBOX_EVENT } from "@/lib/offline-outbox";
import { syncOfflineOrderActionsAction } from "./pos-actions";

/**
 * Replays queued offline floor/KDS actions when connectivity returns and shows
 * the pending count. Mounted once in the POS shell and on the kitchen board.
 */
export function OfflineSync() {
  const router = useRouter();
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(() => setPending(offlineOpCount()), []);

  const flush = useCallback(async () => {
    const ops = readOfflineOps();
    if (ops.length === 0 || !navigator.onLine) return;
    setSyncing(true);
    setMessage(null);
    try {
      const result = await syncOfflineOrderActionsAction({ ops });
      if (result.ok) {
        clearOfflineOps();
        setMessage(`${result.applied} aksi offline tersinkron.`);
        router.refresh();
      } else if (result.succeededIds.length > 0) {
        removeOfflineOps(result.succeededIds);
        setMessage(`${result.applied} aksi tersinkron, ${result.errors.length} gagal: ${result.errors[0] ?? ""}`);
        router.refresh();
      } else {
        setMessage(result.errors[0] ?? "Sebagian aksi gagal disinkronkan.");
      }
    } catch {
      setMessage("Gagal menyinkronkan — coba lagi.");
    } finally {
      setSyncing(false);
      refresh();
    }
  }, [router, refresh]);

  useEffect(() => {
    refresh();
    const onChange = () => refresh();
    const onOnline = () => {
      refresh();
      void flush();
    };
    window.addEventListener(OUTBOX_EVENT, onChange);
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener(OUTBOX_EVENT, onChange);
      window.removeEventListener("online", onOnline);
    };
  }, [refresh, flush]);

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => setMessage(null), 6000);
    return () => window.clearTimeout(timer);
  }, [message]);

  if (pending === 0 && !message) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-[11.5px] font-semibold text-sky-700 dark:text-sky-300">
      <span className="size-2 rounded-full bg-sky-500" />
      {pending > 0 ? `${pending} aksi offline menunggu sinkron` : message}
      {pending > 0 && (
        <button
          type="button"
          onClick={() => void flush()}
          disabled={syncing || !navigator.onLine}
          className="rounded-md border border-sky-500/40 bg-card px-2 py-0.5 text-[10.5px] font-bold text-sky-700 disabled:opacity-60 dark:text-sky-300"
        >
          {syncing ? "Menyinkron…" : "Sinkron sekarang"}
        </button>
      )}
      {pending > 0 && !navigator.onLine && <span className="text-[10px] font-normal">(menunggu koneksi)</span>}
    </div>
  );
}
