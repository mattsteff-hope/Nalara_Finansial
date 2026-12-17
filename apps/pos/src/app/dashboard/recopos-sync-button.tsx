"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type SyncStatus = {
  ok?: boolean;
  hasSessionToken?: boolean;
  lastImportedDate?: string | null;
  today?: string;
  lastSyncAt?: string | null;
  error?: string;
};

type ChunkResult = {
  ok?: boolean;
  day?: string;
  total?: number;
  processed?: number;
  imported?: number;
  duplicates?: number;
  skipped?: number;
  lines?: number;
  revenueCents?: number;
  nextOffset?: number;
  done?: boolean;
  errors?: string[];
  error?: string;
};

function addDays(iso: string, delta: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

/**
 * Owner-only "Sinkronkan Recopos" button. Runs the server-side Recopos import
 * (no Recopos token ever reaches the browser — the Worker holds the session
 * token saved when the backfill/login helper last ran). Manual, on-demand only.
 */
export function RecoposSyncButton() {
  const router = useRouter();
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/recopos/sync", { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as SyncStatus;
      if (res.ok && json.ok) setStatus(json);
    } catch {
      // status is best-effort
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!message && !error) return;
    const timer = window.setTimeout(() => {
      setMessage(null);
      setError(null);
    }, 15000);
    return () => window.clearTimeout(timer);
  }, [message, error]);

  async function run() {
    if (running) return;
    setRunning(true);
    setError(null);
    setMessage(null);
    setProgress("Memeriksa data…");
    let totalImported = 0;
    let totalDuplicates = 0;
    let totalRevenue = 0;
    let totalLines = 0;
    let daysDone = 0;
    try {
      const statusRes = await fetch("/api/recopos/sync", { cache: "no-store" });
      const st = (await statusRes.json().catch(() => ({}))) as SyncStatus;
      if (!statusRes.ok || !st.ok) throw new Error(st.error ?? "Tidak bisa membaca status sinkronisasi.");
      if (!st.hasSessionToken) {
        throw new Error("Sesi Recopos belum tersimpan. Login ulang di perangkat ini (recopos-bot --login), lalu tekan sinkron lagi.");
      }
      const today = st.today ?? new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
      let from = st.lastImportedDate ? addDays(st.lastImportedDate, 1) : today;
      if (from > today || st.lastImportedDate === today) from = today;
      // Safety cap: at most 10 missing days per button press (older gaps use the backfill script).
      const earliest = addDays(today, -9);
      if (from < earliest) from = earliest;
      const days: string[] = [];
      for (let day = from; day <= today; day = addDays(day, 1)) days.push(day);

      for (const day of days) {
        let offset = 0;
        let dayImported = 0;
        let guard = 0;
        for (;;) {
          guard += 1;
          if (guard > 40) break;
          setProgress(`Menyinkronkan ${day}${offset > 0 ? ` · ${offset}…` : ""}`);
          const res = await fetch("/api/recopos/sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ day, offset, limit: 10 }),
          });
          const json = (await res.json().catch(() => ({}))) as ChunkResult;
          if (!res.ok || json.ok === false) {
            const raw = String(json.error ?? json.errors?.[0] ?? `HTTP ${res.status}`);
            if (res.status === 401 || res.status === 403 || /401|认证|auth|session|sesi/i.test(raw)) {
              throw new Error("Sesi Recopos berakhir — login ulang lalu tekan Sinkronkan lagi.");
            }
            throw new Error(raw);
          }
          dayImported += json.imported ?? 0;
          totalImported += json.imported ?? 0;
          totalDuplicates += json.duplicates ?? 0;
          totalRevenue += json.revenueCents ?? 0;
          totalLines += json.lines ?? 0;
          setProgress(`Menyinkronkan ${day} · ${Math.min((json.nextOffset ?? 0), json.total ?? 0)}/${json.total ?? 0} transaksi${dayImported > 0 ? ` · +${dayImported}` : ""}`);
          if (json.done || (json.processed ?? 0) === 0) break;
          offset = json.nextOffset ?? offset + (json.processed ?? 0);
          if ((json.errors?.length ?? 0) > 0) throw new Error(json.errors?.[0] ?? "Sebagian transaksi gagal diimpor.");
        }
        daysDone += 1;
      }

      await loadStatus();
      router.refresh();
      if (totalImported > 0) {
        const rupiah = Math.round(totalRevenue / 100).toLocaleString("id-ID");
        setMessage(`Selesai: +${totalImported} transaksi (Rp ${rupiah})${totalDuplicates ? `, ${totalDuplicates} sudah ada` : ""}`);
      } else {
        setMessage(`Data sudah lengkap${totalDuplicates ? ` (${totalDuplicates} transaksi sudah ada)` : ""}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sinkronisasi gagal.");
    } finally {
      setRunning(false);
      setProgress("");
      void daysDone;
      void totalLines;
    }
  }

  return (
    <div className="flex items-center gap-2">
      {(message || error) && (
        <span className={`max-w-[260px] truncate text-[10px] font-semibold ${error ? "text-destructive" : "text-emerald-700 dark:text-emerald-300"}`} title={error ?? message ?? undefined}>
          {error ?? message}
        </span>
      )}
      <button
        type="button"
        onClick={() => void run()}
        disabled={running}
        title={status?.lastSyncAt ? `Terakhir sinkron: ${status.lastSyncAt}` : "Tarik transaksi Recopos terbaru ke Nalara"}
        className="rounded-lg border border-brand/40 bg-card px-2.5 py-1.5 text-[11px] font-semibold text-brand hover:bg-accent disabled:opacity-60"
      >
        {running ? progress || "Menyinkronkan…" : "Sinkronkan Recopos"}
      </button>
    </div>
  );
}
