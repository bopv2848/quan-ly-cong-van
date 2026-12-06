import { BookOpen, Settings } from "lucide-react";
import Link from "next/link";
import {
  fetchDashboardData,
  type DashboardPayload,
} from "@/features/dashboard/dashboardQueryService";
import { DashboardWorkspace } from "@/features/dashboard/DashboardWorkspace";
import { getCurrentUserContext } from "@/services/security/policyGuard";
import { isServiceRoleConfigured } from "@/services/supabase/config";

export const dynamic = "force-dynamic";

export default async function TongQuanPage() {
  const ctx = await getCurrentUserContext();
  let initialData: DashboardPayload | null = null;

  if (ctx && isServiceRoleConfigured()) {
    try {
      initialData = await fetchDashboardData(ctx);
    } catch {
      initialData = null;
    }
  }

  const departmentNames = Array.from(
    new Set(
      (ctx?.roles ?? [])
        .map((r) => r.department?.name)
        .filter((name): name is string => Boolean(name))
    )
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-brand-navy sm:text-2xl">
            Xin chào, {ctx?.user.full_name ?? "Cán bộ"}
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Theo dõi và điều hành hoạt động văn bản, công việc của{" "}
            {initialData?.settings?.school_name ?? "Trường THCS Tân Hải"}.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {ctx?.canViewBusinessDocs ? (
            <Link
              href="/so-van-ban"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-brand-navy shadow-2xs transition-colors hover:border-brand-sky/40 hover:bg-blue-50/50"
            >
              <BookOpen className="h-4 w-4 text-brand-sky" />
              <span>Mở Sổ văn bản</span>
            </Link>
          ) : null}
          {ctx?.canManageAdmin ? (
            <Link
              href="/quan-tri"
              className="inline-flex items-center gap-2 rounded-xl bg-brand-navy px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-navy-hover"
            >
              <Settings className="h-4 w-4" />
              <span>Cấu hình Quản trị</span>
            </Link>
          ) : null}
        </div>
      </div>

      <DashboardWorkspace
        roleCodes={ctx?.roleCodes ?? []}
        canViewBusinessDocs={Boolean(ctx?.canViewBusinessDocs)}
        initialData={initialData}
        currentUser={
          ctx
            ? {
                fullName: ctx.user.full_name,
                positionTitle: ctx.user.position_title,
                departmentNames,
                activeDelegationsCount: ctx.activeDelegations.length,
              }
            : undefined
        }
      />
    </div>
  );
}
