export default function FinanceLoading() {
  return (
    <div className="animate-pulse space-y-6" aria-busy="true" aria-label="Loading finance">
      <div className="h-10 w-64 rounded-lg bg-zinc-800" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="h-28 rounded-xl border border-zinc-800 bg-[#111114]"
          />
        ))}
      </div>
      <div className="h-24 rounded-xl border border-zinc-800 bg-[#111114]" />
      <div className="h-80 rounded-xl border border-zinc-800 bg-[#111114]" />
    </div>
  );
}
