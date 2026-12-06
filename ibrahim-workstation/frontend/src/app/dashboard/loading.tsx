export default function DashboardLoading() {
  return (
    <div aria-label="Loading dashboard" className="animate-pulse" role="status">
      <div className="h-4 w-36 rounded bg-muted" />
      <div className="mt-3 h-8 w-64 rounded bg-muted" />
      <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[1, 2, 3, 4, 5].map(item => <div className="h-32 rounded-xl border bg-card" key={item} />)}
      </div>
      <span className="sr-only">Loading dashboard data...</span>
    </div>
  );
}
