import { AccessDeniedCard } from "@/components/common/AccessDeniedCard";
import { PageHeader } from "@/components/common/PageHeader";
import { IncomingDocsWorkspace } from "@/features/incoming-docs/IncomingDocsWorkspace";
import {
  fetchIncomingDocsList,
  type IncomingListPayload,
} from "@/features/incoming-docs/incomingQueryService";
import {
  canRegisterIncomingDocs,
  getCurrentUserContext,
} from "@/services/security/policyGuard";
import { isServiceRoleConfigured } from "@/services/supabase/config";

export default async function CongVanDenPage() {
  const ctx = await getCurrentUserContext();

  if (!ctx || !ctx.canViewBusinessDocs) {
    return (
      <>
        <PageHeader
          title="Công văn đến"
          description="Tiếp nhận hàng đợi nhiều tệp, phát hiện nghi trùng SHA-256, rà soát 2 cột và theo dõi mốc trình Điều 23."
        />
        <AccessDeniedCard message="Tài khoản Quản trị kỹ thuật mặc định không được phép xem nội dung công văn nghiệp vụ trừ khi được Ban Giám hiệu cấp quyền tường minh." />
      </>
    );
  }

  let initialData: IncomingListPayload | null = null;
  if (isServiceRoleConfigured()) {
    try {
      initialData = await fetchIncomingDocsList(ctx, {
        page: 1,
        pageSize: 25,
        includeLatestExtractions: false,
      });
    } catch {
      initialData = null;
    }
  }

  return (
    <>
      <PageHeader
        title="Công văn đến"
        description="Tiếp nhận hàng đợi nhiều tệp, phát hiện nghi trùng SHA-256, chốt chặn độ Mật 2 lớp và lập Phiếu trình theo Điều 23 NĐ 30/2020/NĐ-CP."
      />
      <IncomingDocsWorkspace
        canRegister={canRegisterIncomingDocs(ctx)}
        initialData={initialData}
      />
    </>
  );
}
