export default function AdminLoading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="جاري التحميل">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-2.5">
          <div className="h-8 w-56 rounded-xl bg-etaam-soft" />
          <div className="h-4 w-80 max-w-full rounded-lg bg-etaam-soft/80" />
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-10 w-28 rounded-xl bg-etaam-soft" />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="etaam-card p-5 h-32 flex flex-col justify-between"
          >
            <div className="h-3.5 w-28 rounded bg-etaam-soft" />
            <div className="h-8 w-20 rounded-lg bg-etaam-soft" />
            <div className="h-3 w-36 rounded bg-etaam-soft/75" />
          </div>
        ))}
      </div>

      <div className="etaam-card p-6 space-y-4">
        <div className="h-5 w-44 rounded bg-etaam-soft" />
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="h-14 w-full rounded-2xl bg-etaam-soft/65"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
