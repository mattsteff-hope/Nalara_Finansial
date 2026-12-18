"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type SyncStatus = {
  ok?: boolean;
  hasSessionToken?: boolean;
  sessionUpdatedAt?: string | null;
  lastImportedDate?: string | null;
  today?: string;
  lastSyncAt?: string | null;
  lastSyncMessage?: string | null;
  error?: string;
};

type ChunkResult = {
  ok?: boolean;
  code?: string;
  sessionExpired?: boolean;
  checkOnly?: boolean;
  upToDate?: boolean;
  newCount?: number;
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

type SessionResult = {
  ok?: boolean;
  code?: string;
  error?: string;
  hasSessionToken?: boolean;
  sessionUpdatedAt?: string | null;
};

function addDays(iso: string, delta: number) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function isSessionExpired(status: number, body: { code?: string; sessionExpired?: boolean }) {
  return (
    status === 401 ||
    body.code === "RECOPOS_SESSION_EXPIRED" ||
    body.code === "RECOPOS_SESSION_INVALID" ||
    body.sessionExpired === true
  );
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Owner-only "Sinkronkan Recopos" button. Runs the server-side Recopos import
 * with the session token stored server-side. A Recopos login in another browser
 * tab is on a different origin and cannot be read by Nalara, so the owner
 * connects that session once by pasting the Admin-Token cookie value into the
 * modal (see /api/recopos/session); manual sync only.
 */
export function RecoposSyncButton() {
  const router = useRouter();
  const [status, setStatus] = useState<SyncStatus | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  // Remember a recent "nothing new" check so repeated clicks answer instantly.
  const lastCheckRef = useRef<{ at: number; key: string } | null>(null);
  const statusAtRef = useRef(0);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/recopos/sync", { cache: "no-store" });
      const json = (await res.json().catch(() => ({}))) as SyncStatus;
      if (res.ok && json.ok) {
        setStatus(json);
        statusAtRef.current = Date.now();
      }
    } catch {
      // status is best-effort
    }
  }, []);

  useEffect(() => {
    // The fetch resolves asynchronously; setState only runs after the response.
    // eslint-disable-next-line react-hooks/set-state-in-effect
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

  useEffect(() => {
    if (!connectOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !connecting) setConnectOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [connectOpen, connecting]);

  function openConnect(reason?: string | null) {
    setConnectError(reason ?? null);
    setConnectOpen(true);
  }

  function failedSession(messageText: string) {
    setConnectError(messageText);
    setConnectOpen(true);
    return new Error(messageText);
  }

  async function run() {
    if (running) return;
    // Within 12s of a "nothing new" check, answer immediately without any network call.
    if (lastCheckRef.current && Date.now() - lastCheckRef.current.at < 12000) {
      setError(null);
      setMessage("Data sudah lengkap — tidak ada transaksi baru (dicek baru saja).");
      return;
    }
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
      let st: SyncStatus | null = status && Date.now() - statusAtRef.current < 30000 ? status : null;
      if (!st) {
        const statusRes = await fetch("/api/recopos/sync", { cache: "no-store" });
        const fresh = (await statusRes.json().catch(() => ({}))) as SyncStatus;
        if (!statusRes.ok || !fresh.ok) throw new Error(fresh.error ?? "Tidak bisa membaca status sinkronisasi.");
        st = fresh;
        setStatus(fresh);
        statusAtRef.current = Date.now();
      }
      if (!st.hasSessionToken) {
        throw failedSession("Sesi Recopos belum tersimpan. Login di tab Recopos, lalu hubungkan sesinya.");
      }
      const today = st.today ?? new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });
      let from = st.lastImportedDate ? addDays(st.lastImportedDate, 1) : today;
      if (from > today || st.lastImportedDate === today) from = today;
      // Safety cap: at most 10 missing days per button press (older gaps use the backfill script).
      const earliest = addDays(today, -9);
      if (from < earliest) from = earliest;
      const days: string[] = [];
      for (let day = from; day <= today; day = addDays(day, 1)) days.push(day);

      const checkKey = `${st.lastImportedDate ?? ""}|${today}`;
      let sawNew = false;
      for (const day of days) {
        // Fast check first: one Recopos order-list call + one DB query; when the day
        // is already fully imported this returns in ~1-2s without touching details.
        setProgress(`Mengecek ${day}…`);
        const checkRes = await fetch("/api/recopos/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ day, checkOnly: true, offset: 0, limit: 1 }),
        });
        const checkJson = (await checkRes.json().catch(() => ({}))) as ChunkResult;
        if (!checkRes.ok || checkJson.ok === false) {
          if (isSessionExpired(checkRes.status, checkJson)) {
            throw failedSession("Sesi Recopos berakhir — login ulang di tab Recopos lalu hubungkan sesinya.");
          }
          throw new Error(String(checkJson.error ?? `HTTP ${checkRes.status}`));
        }
        if (checkJson.checkOnly && checkJson.upToDate) continue;
        sawNew = true;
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
            if (isSessionExpired(res.status, json)) {
              throw failedSession("Sesi Recopos berakhir — login ulang di tab Recopos lalu hubungkan sesinya.");
            }
            throw new Error(String(json.error ?? json.errors?.[0] ?? `HTTP ${res.status}`));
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

      void loadStatus();
      statusAtRef.current = 0;
      if (totalImported > 0 || sawNew) router.refresh();
      if (totalImported > 0) {
        const rupiah = Math.round(totalRevenue / 100).toLocaleString("id-ID");
        setMessage(`Selesai: +${totalImported} transaksi (Rp ${rupiah})${totalDuplicates ? `, ${totalDuplicates} sudah ada` : ""}`);
        lastCheckRef.current = null;
      } else {
        lastCheckRef.current = { at: Date.now(), key: checkKey };
        setMessage("Data sudah lengkap — tidak ada transaksi baru.");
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

  async function connect() {
    if (connecting) return;
    const token = tokenInput.trim();
    if (!token) {
      setConnectError("Tempel nilai cookie Admin-Token dari tab Recopos dulu.");
      return;
    }
    setConnecting(true);
    setConnectError(null);
    setError(null);
    try {
      const res = await fetch("/api/recopos/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const json = (await res.json().catch(() => ({}))) as SessionResult;
      if (!res.ok || !json.ok) {
        setConnectError(json.error ?? `Gagal menyimpan sesi Recopos (HTTP ${res.status}).`);
        return;
      }
      setStatus((prev) => ({
        ...(prev ?? { ok: true }),
        ok: true,
        hasSessionToken: true,
        sessionUpdatedAt: json.sessionUpdatedAt ?? new Date().toISOString(),
      }));
      // Force run() to re-read status: its closure still holds the pre-connect state.
      statusAtRef.current = 0;
      lastCheckRef.current = null;
      setConnectOpen(false);
      setTokenInput("");
      setShowToken(false);
      setMessage("Sesi Recopos terhubung — menyinkronkan…");
      setError(null);
      await run();
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : "Gagal menghubungkan sesi Recopos.");
    } finally {
      setConnecting(false);
    }
  }

  async function disconnect() {
    if (connecting) return;
    setConnecting(true);
    setConnectError(null);
    try {
      const res = await fetch("/api/recopos/session", { method: "DELETE" });
      const json = (await res.json().catch(() => ({}))) as SessionResult;
      if (!res.ok || !json.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      setStatus((prev) => ({ ...(prev ?? { ok: true }), ok: true, hasSessionToken: false, sessionUpdatedAt: null }));
      setTokenInput("");
      setShowToken(false);
      setMessage("Sesi Recopos yang tersimpan sudah diputus.");
      setError(null);
    } catch (err) {
      setConnectError(err instanceof Error ? err.message : "Gagal memutus sesi Recopos.");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <>
      <div className="flex items-center gap-2">
        {(message || error) && (
          <span
            className={`max-w-[260px] truncate text-[10px] font-semibold ${error ? "text-destructive" : "text-emerald-700 dark:text-emerald-300"}`}
            title={error ?? message ?? undefined}
          >
            {error ?? message}
          </span>
        )}
        {status && !status.hasSessionToken && (
          <button
            type="button"
            onClick={() => openConnect(null)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-semibold text-brand hover:bg-accent"
          >
            Hubungkan sesi
          </button>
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

      {connectOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="recopos-session-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !connecting) setConnectOpen(false);
          }}
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-4 text-foreground shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="recopos-session-title" className="text-sm font-extrabold">
                  Hubungkan sesi Recopos
                </h2>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Nalara tidak bisa membaca login Recopos dari tab lain (beda domain). Hubungkan sekali dengan
                  menyalin nilai cookie Admin-Token.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConnectOpen(false)}
                disabled={connecting}
                aria-label="Tutup"
                className="rounded-md px-1.5 py-0.5 text-muted-foreground hover:bg-accent disabled:opacity-50"
              >
                ×
              </button>
            </div>
            <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-[11px] text-muted-foreground">
              <li>
                Buka{" "}
                <a
                  href="https://s.recopos.com"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-brand underline"
                >
                  s.recopos.com
                </a>{" "}
                dan pastikan sudah login (tab yang sedang login juga boleh).
              </li>
              <li>
                Tekan F12 → tab{" "}
                <span className="font-semibold text-foreground">Application/Storage</span> →{" "}
                <span className="font-semibold text-foreground">Cookies</span> →{" "}
                <span className="font-semibold text-foreground">https://s.recopos.com</span>.
              </li>
              <li>
                Cari cookie{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">Admin-Token</code>, salin{" "}
                <span className="font-semibold text-foreground">Value</span>-nya, lalu tempel di sini.
              </li>
            </ol>
            <label className="mt-3 block text-[11px] font-semibold" htmlFor="recopos-admin-token">
              Token Admin-Token
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="recopos-admin-token"
                type={showToken ? "text" : "password"}
                value={tokenInput}
                onChange={(event) => setTokenInput(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="Tempel token di sini…"
                className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-[11px] outline-none focus:border-brand"
                disabled={connecting}
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowToken((value) => !value)}
                disabled={connecting}
                className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px] font-semibold text-muted-foreground hover:bg-accent disabled:opacity-50"
              >
                {showToken ? "Sembunyikan" : "Tampilkan"}
              </button>
            </div>
            {connectError && (
              <p className="mt-2 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-[11px] font-medium text-destructive">
                {connectError}
              </p>
            )}
            <div className="mt-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void disconnect()}
                disabled={connecting || !status?.hasSessionToken}
                className="text-[11px] font-semibold text-muted-foreground underline disabled:opacity-40"
              >
                Putuskan sesi tersimpan
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConnectOpen(false)}
                  disabled={connecting}
                  className="rounded-lg border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-muted-foreground hover:bg-accent disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void connect()}
                  disabled={connecting || tokenInput.trim().length === 0}
                  className="rounded-lg bg-brand px-3 py-1.5 text-[11px] font-semibold text-brand-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {connecting ? "Menghubungkan…" : "Simpan & sinkronkan"}
                </button>
              </div>
            </div>
            {status?.sessionUpdatedAt && (
              <p className="mt-3 text-[10px] text-muted-foreground">
                Sesi tersimpan diperbarui: {formatDateTime(status.sessionUpdatedAt)}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
