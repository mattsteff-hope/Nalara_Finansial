/**
 * Instant navigation feedback for the POS shell: Next renders this while the
 * next route's RSC payload is in flight, so a tab click never looks frozen.
 */
export default function Loading() {
  return (
    <div className="flex min-h-screen w-full bg-[#F5EEE3] dark:bg-[#14110E]" aria-busy="true" aria-label="Memuat…">
      <aside className="hidden w-[240px] shrink-0 flex-col gap-3 bg-[#1C1915] p-4 md:flex">
        <div className="h-9 w-32 animate-pulse rounded-md bg-white/10" />
        <div className="mt-6 h-3 w-20 animate-pulse rounded bg-white/10" />
        {Array.from({ length: 7 }).map((_, index) => (
          <div key={index} className="h-8 w-full animate-pulse rounded-lg bg-white/[0.07]" />
        ))}
        <div className="mt-auto flex items-center gap-2">
          <div className="size-8 animate-pulse rounded-full bg-white/10" />
          <div className="h-3 w-24 animate-pulse rounded bg-white/10" />
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-[72px] items-center justify-between border-b border-black/5 px-5 dark:border-white/10">
          <div className="flex flex-col gap-2">
            <div className="h-5 w-40 animate-pulse rounded bg-black/10 dark:bg-white/10" />
            <div className="h-3 w-28 animate-pulse rounded bg-black/5 dark:bg-white/5" />
          </div>
          <div className="h-7 w-28 animate-pulse rounded-full bg-black/5 dark:bg-white/10" />
        </div>
        <main className="flex flex-1 flex-col gap-4 p-5">
          <div className="h-8 w-56 animate-pulse rounded-full bg-black/5 dark:bg-white/10" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-24 animate-pulse rounded-xl border border-black/5 bg-white/60 dark:border-white/10 dark:bg-white/[0.04]" />
            ))}
          </div>
          <div className="grid flex-1 grid-cols-1 gap-3 lg:grid-cols-[1.4fr_1fr]">
            <div className="min-h-[220px] animate-pulse rounded-xl border border-black/5 bg-white/60 dark:border-white/10 dark:bg-white/[0.04]" />
            <div className="min-h-[220px] animate-pulse rounded-xl border border-black/5 bg-white/60 dark:border-white/10 dark:bg-white/[0.04]" />
          </div>
        </main>
      </div>
    </div>
  );
}
