/** Khung cho trong luc tai trang: hien ngay khi bam, du lieu ve thi thay vao. */
export function Bone({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200/70 ${className}`} />;
}

export function CardListSkeleton({ rows = 4, grid = false }: { rows?: number; grid?: boolean }) {
  return (
    <div className={grid ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"} aria-busy="true" aria-label="Đang tải">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="card flex items-center gap-4 p-5">
          <Bone className="size-12 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Bone className="h-3 w-20" />
            <Bone className="h-4 w-3/4" />
            <Bone className="h-2 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Đang tải">
      <div className="space-y-2"><Bone className="h-3 w-16" /><Bone className="h-8 w-48" /></div>
      <Bone className="h-16 w-full max-w-md rounded-2xl" />
      <CardListSkeleton rows={4} />
    </div>
  );
}
