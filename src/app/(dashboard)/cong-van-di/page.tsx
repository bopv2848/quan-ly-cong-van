import { Suspense } from "react";
import { AccessDeniedCard } from "@/components/common/AccessDeniedCard";
import { PageHeader } from "@/components/common/PageHeader";
import { OutgoingDocsWorkspace } from "@/features/outgoing-docs/OutgoingDocsWorkspace";
import {
  fetchOutgoingDocsPage,
  type OutgoingListPagePayload,
} from "@/features/outgoing-docs/outgoingQueryService";
import { getCurrentUserContext } from "@/services/security/policyGuard";
import { isServiceRoleConfigured } from "@/services/supabase/config";

export default async function CongVanDiPage() {
  const ctx = await getCurrentUserContext();

  if (!ctx || !ctx.canViewBusinessDocs) {
    return (
      <>
        <PageHeader
          title="Công văn đi"
          description="Soạn thảo theo 6 mẫu NĐ 30, rà soát nội dung/thể thức, quản lý phiên bản và phát hành tách luồng giấy – điện tử."
        />
        <AccessDeniedCard message="Tài khoản Quản trị kỹ thuật mặc định không được phép xem nội dung công văn nghiệp vụ trừ khi được Ban Giám hiệu cấp quyền tường minh." />
      </>
    );
  }

  let initialData: OutgoingListPagePayload | null = null;
  if (isServiceRoleConfigured()) {
    try {
      initialData = await fetchOutgoingDocsPage(ctx, {
        page: 1,
        pageSize: 25,
      });
    } catch {
      initialData = null;
    }
  }

  return (
    <>
      <PageHeader
        title="Công văn đi"
        description="Soạn thảo theo 6 mẫu chuẩn Nghị định 30/2020/NĐ-CP, khóa chặt phiên bản duyệt, cấp số nguyên tử 01–09 và theo dõi phát hành."
      />
      <Suspense
        fallback={
          <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            Đang tải giao diện công văn đi...
          </div>
        }
      >
        <OutgoingDocsWorkspace initialData={initialData} />
      </Suspense>
    </>
  );
}
