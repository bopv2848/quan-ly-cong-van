interface WorkspaceSkeletonProps {
  variant?: "table" | "cards" | "detail";
  count?: number;
}

export function WorkspaceSkeleton({
  variant = "table",
  count = 4,
}: WorkspaceSkeletonProps) {
  if (variant === "detail") {
    return (
      <div
        className="space-y-5"
        aria-busy="true"
        aria-label="Đang tải chi tiết hồ sơ"
      >
        <div className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="h-7 w-24 animate-pulse rounded-lg bg-slate-200" />
              <div className="h-6 w-28 animate-pulse rounded-full bg-slate-200" />
              <div className="h-6 w-20 animate-pulse rounded-full bg-slate-100" />
            </div>
            <div className="h-7 w-44 animate-pulse rounded-full bg-slate-100" />
          </div>
          <div className="h-5 w-3/4 animate-pulse rounded-lg bg-slate-200" />
          <div className="grid grid-cols-5 gap-3 rounded-xl bg-slate-50 p-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="space-y-1.5">
                <div className="h-6 w-6 animate-pulse rounded-full bg-slate-200" />
                <div className="h-3 w-16 animate-pulse rounded bg-slate-200" />
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <div className="h-[520px] animate-pulse rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs lg:col-span-6">
            <div className="h-5 w-40 rounded bg-slate-200" />
            <div className="mt-4 h-[430px] rounded-xl bg-slate-100" />
          </div>
          <div className="space-y-4 lg:col-span-6">
            <div className="h-60 animate-pulse rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <div className="h-5 w-48 rounded bg-slate-200" />
              <div className="mt-4 space-y-3">
                <div className="h-10 w-full rounded-xl bg-slate-100" />
                <div className="h-10 w-full rounded-xl bg-slate-100" />
                <div className="h-16 w-full rounded-xl bg-slate-100" />
              </div>
            </div>
            <div className="h-56 animate-pulse rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
              <div className="h-5 w-44 rounded bg-slate-200" />
              <div className="mt-4 space-y-2.5">
                <div className="h-4 w-full rounded bg-slate-100" />
                <div className="h-4 w-5/6 rounded bg-slate-100" />
                <div className="h-4 w-2/3 rounded bg-slate-100" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (variant === "cards") {
    return (
      <div
        className="space-y-4"
        aria-busy="true"
        aria-label="Đang tải danh sách hồ sơ"
      >
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-3.5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="h-6 w-24 animate-pulse rounded-full bg-slate-200" />
                <div className="h-6 w-20 animate-pulse rounded-full bg-slate-100" />
                <div className="h-5 w-32 animate-pulse rounded-md bg-slate-100" />
              </div>
              <div className="h-8 w-28 animate-pulse rounded-xl bg-slate-100" />
            </div>
            <div className="space-y-2">
              <div className="h-5 w-4/5 animate-pulse rounded-lg bg-slate-200" />
              <div className="h-3.5 w-3/5 animate-pulse rounded bg-slate-100" />
            </div>
            <div className="grid grid-cols-5 gap-3 rounded-xl bg-slate-50 p-3">
              {Array.from({ length: 5 }).map((__, sIdx) => (
                <div key={sIdx} className="space-y-1.5">
                  <div className="h-5 w-5 animate-pulse rounded-full bg-slate-200" />
                  <div className="h-2.5 w-14 animate-pulse rounded bg-slate-200" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div aria-busy="true" aria-label="Đang tải bảng dữ liệu">
      {/* Desktop table skeleton */}
      <div className="hidden overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs md:block">
        <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-3.5">
          <div className="grid grid-cols-6 gap-4">
            <div className="h-3.5 w-16 animate-pulse rounded bg-slate-200" />
            <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
            <div className="col-span-2 h-3.5 w-36 animate-pulse rounded bg-slate-200" />
            <div className="h-3.5 w-24 animate-pulse rounded bg-slate-200" />
            <div className="ml-auto h-3.5 w-16 animate-pulse rounded bg-slate-200" />
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {Array.from({ length: count }).map((_, idx) => (
            <div
              key={idx}
              className="grid grid-cols-6 items-center gap-4 px-4 py-4"
            >
              <div className="h-6 w-16 animate-pulse rounded-lg bg-slate-200" />
              <div className="space-y-1.5">
                <div className="h-4 w-28 animate-pulse rounded bg-slate-200" />
                <div className="h-3 w-24 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="col-span-2 space-y-1.5">
                <div className="h-4 w-11/12 animate-pulse rounded bg-slate-200" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
              </div>
              <div className="h-6 w-24 animate-pulse rounded-full bg-slate-100" />
              <div className="ml-auto h-8 w-24 animate-pulse rounded-xl bg-slate-100" />
            </div>
          ))}
        </div>
      </div>

      {/* Mobile card skeleton */}
      <div className="space-y-3 md:hidden">
        {Array.from({ length: Math.min(count, 4) }).map((_, idx) => (
          <div
            key={idx}
            className="space-y-2.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="h-6 w-20 animate-pulse rounded-lg bg-slate-200" />
              <div className="h-6 w-24 animate-pulse rounded-full bg-slate-100" />
            </div>
            <div className="h-4 w-11/12 animate-pulse rounded bg-slate-200" />
            <div className="h-3.5 w-3/4 animate-pulse rounded bg-slate-100" />
            <div className="flex items-center justify-between border-t border-slate-100 pt-2.5">
              <div className="h-3.5 w-24 animate-pulse rounded bg-slate-100" />
              <div className="h-8 w-24 animate-pulse rounded-xl bg-slate-200" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
