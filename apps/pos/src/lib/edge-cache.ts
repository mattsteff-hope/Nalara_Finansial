/**
 * Shared Cloudflare edge cache helper (Cache API — no extra binding needed).
 * Falls back silently to "no cache" outside the Workers runtime (build/tests).
 * Keys are namespaced under /__edge-cache/ on the POS origin so they never
 * collide with real routes.
 */
const ORIGIN = "https://pos.nalarafinansial.com";

function cacheRequest(key: string): Request {
  return new Request(`${ORIGIN}/__edge-cache/${encodeURIComponent(key)}`, { method: "GET" });
}

function defaultCache(): Cache | null {
  try {
    const cachesAny = (globalThis as unknown as { caches?: { default?: Cache } }).caches;
    return cachesAny?.default ?? null;
  } catch {
    return null;
  }
}

export async function edgeGet<T>(key: string): Promise<T | null> {
  const cache = defaultCache();
  if (!cache) return null;
  try {
    const response = await cache.match(cacheRequest(key));
    if (!response) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function edgeSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const cache = defaultCache();
  if (!cache) return;
  try {
    await cache.put(
      cacheRequest(key),
      new Response(JSON.stringify(value), {
        headers: {
          "content-type": "application/json",
          "cache-control": `public, max-age=${Math.max(1, Math.round(ttlSeconds))}`,
        },
      }),
    );
  } catch {
    // cache is best-effort
  }
}

/** Isolate-local layer (fast even if the shared edge cache is unavailable). */
const memory = new Map<string, { at: number; ttlMs: number; value: unknown }>();

/** Read-through cache: memory -> shared edge cache -> loader. */
export async function cachedRows<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<T> {
  const local = memory.get(key);
  if (local && Date.now() - local.at < local.ttlMs) return local.value as T;
  const hit = await edgeGet<T>(key);
  if (hit !== null) {
    memory.set(key, { at: Date.now(), ttlMs: ttlSeconds * 1000, value: hit });
    return hit;
  }
  const value = await loader();
  memory.set(key, { at: Date.now(), ttlMs: ttlSeconds * 1000, value });
  await edgeSet(key, value, ttlSeconds);
  if (memory.size > 200) {
    const oldest = memory.keys().next().value;
    if (oldest) memory.delete(oldest);
  }
  return value;
}

/** Drop one key from this isolate's memory layer and the shared edge cache. */
export async function invalidateCachedRows(key: string): Promise<void> {
  memory.delete(key);
  const cache = defaultCache();
  if (!cache) return;
  try {
    await cache.delete(cacheRequest(key));
  } catch {
    // cache is best-effort
  }
}
