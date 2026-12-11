"use client";

import { useEffect, useState } from "react";

/** Registers the Nalara POS service worker (Phase 1 offline shell). */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // offline support is best-effort; never block the till
      });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);
  return null;
}

/** Thin connectivity strip shown when the device loses the restaurant network. */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;
  return (
    <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11.5px] font-semibold text-amber-700 dark:text-amber-300">
      <span className="size-2 animate-pulse rounded-full bg-amber-500" />
      Mode offline — koneksi terputus. Transaksi kasir yang diantrekan akan dikirim saat online kembali.
    </div>
  );
}
