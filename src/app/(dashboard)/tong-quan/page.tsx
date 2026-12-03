import Link from "next/link";
import { PageHeader } from "@/components/common/PageHeader";
import { DashboardWorkspace } from "@/features/dashboard/DashboardWorkspace";
import { getCurrentUserContext } from "@/services/security/policyGuard";

export const dynamic = "force-dynamic";

export default async function TongQuanPage() {
  const ctx = await getCurrentUserContext();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tổng quan điều hành"
        description={`Xin chào ${ctx?.user.full_name ?? "Cán bộ"} — Bảng điều khiển theo thẩm quyền Trường THCS Tân Hải`}
        actions={
          <div className="flex flex-wrap gap-2">
            {ctx?.canViewBusinessDocs ? (
              <Link
                href="/so-van-ban"
                className="rounded-lg border border-brand-navy/30 bg-white px-4 py-2 text-sm font-medium text-brand-navy hover:bg-brand-navy/5"
              >
                Mở Sổ văn bản
              </Link>
            ) : null}
            {ctx?.canManageAdmin ? (
              <Link
                href="/quan-tri"
                className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-medium text-white hover:bg-brand-navy-hover"
              >
                Mở cấu hình Quản trị
              </Link>
            ) : null}
          </div>
        }
      />

      <DashboardWorkspace
        roleCodes={ctx?.roleCodes ?? []}
        canViewBusinessDocs={Boolean(ctx?.canViewBusinessDocs)}
      />
    </div>
  );
}
