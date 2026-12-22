export default function DashboardLoading() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-5">
      <span className="sr-only">Memuat ruang kerja / Loading workspace</span>
      <div className="flex flex-col gap-3">
        <div className="desk-shimmer h-3 w-36 rounded-full" />
        <div className="desk-shimmer h-9 w-72 max-w-[70%] rounded-xl" />
        <div className="desk-shimmer h-4 w-full max-w-xl rounded-full" />
      </div>
      <div className="desk-card h-52 p-6 sm:p-8">
        <div className="flex h-full flex-col justify-between gap-6">
          <div className="flex flex-col gap-3">
            <div className="desk-shimmer h-4 w-28 rounded-full" />
            <div className="desk-shimmer h-10 w-2/3 max-w-md rounded-xl" />
            <div className="desk-shimmer h-4 w-1/2 max-w-sm rounded-full" />
          </div>
          <div className="flex gap-2">
            <div className="desk-shimmer h-9 w-36 rounded-full" />
            <div className="desk-shimmer h-9 w-32 rounded-full" />
          </div>
        </div>
      </div>
      <div className="desk-stagger grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="desk-card flex h-36 flex-col justify-between p-5">
            <div className="desk-shimmer h-3 w-24 rounded-full" />
            <div className="desk-shimmer h-8 w-2/3 rounded-lg" />
            <div className="desk-shimmer h-3 w-1/2 rounded-full" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="desk-card h-72 p-5 xl:col-span-7">
          <div className="desk-shimmer h-4 w-32 rounded-full" />
          <div className="desk-shimmer mt-3 h-3 w-52 rounded-full" />
          <div className="mt-8 flex h-40 items-end gap-3">
            {[45, 72, 54, 84, 62, 95].map((height, index) => (
              <div key={index} className="desk-shimmer flex-1 rounded-t-xl" style={{ height: `${height}%` }} />
            ))}
          </div>
        </div>
        <div className="desk-card h-72 p-5 xl:col-span-5">
          <div className="desk-shimmer h-4 w-32 rounded-full" />
          <div className="desk-shimmer mt-3 h-3 w-48 rounded-full" />
          <div className="mt-7 flex flex-col gap-4">
            {[0, 1, 2].map((item) => (
              <div key={item} className="flex items-center gap-3">
                <div className="desk-shimmer size-9 rounded-xl" />
                <div className="desk-shimmer h-4 flex-1 rounded-full" />
                <div className="desk-shimmer h-4 w-14 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
