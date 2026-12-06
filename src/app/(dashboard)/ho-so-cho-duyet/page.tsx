import { AccessDeniedCard } from "@/components/common/AccessDeniedCard";
import { PageHeader } from "@/components/common/PageHeader";
import {
  fetchApprovalsInitialData,
  type ApprovalsInitialData,
} from "@/features/approvals/approvalsQueryService";
import { ApprovalsWorkspace } from "@/features/approvals/ApprovalsWorkspace";
import {
  canDispatchDirective,
  getCurrentUserContext,
  getDirectiveApprovalAuthority,
} from "@/services/security/policyGuard";
import { isServiceRoleConfigured } from "@/services/supabase/config";

export default async function HoSoChoDuyetPage() {
  const ctx = await getCurrentUserContext();

  if (!ctx || !ctx.canViewBusinessDocs) {
    return (
      <>
        <PageHeader
          title="Hồ sơ chờ duyệt"
          description="Hàng chờ duyệt nhanh phiếu trình công văn đến và đề nghị gia hạn cho Hiệu trưởng / Phó Hiệu trưởng."
        />
        <AccessDeniedCard message="Tài khoản Quản trị kỹ thuật chưa được cấp quyền xem nội dung công văn nghiệp vụ." />
      </>
    );
  }

  let initialData: ApprovalsInitialData | null = null;
  if (isServiceRoleConfigured()) {
    try {
      initialData = await fetchApprovalsInitialData(ctx);
    } catch {
      initialData = null;
    }
  }

  return (
    <>
      <PageHeader
        title="Hồ sơ chờ duyệt"
        description="Ưu tiên văn bản Khẩn, duyệt chỉ đạo theo thẩm quyền hoặc ủy quyền, kiểm soát hạn nội bộ và bấm lệnh Chuyển giao."
      />
      <ApprovalsWorkspace
        currentUserId={ctx.user.id}
        canApprove={getDirectiveApprovalAuthority(ctx).allowed}
        canDispatch={canDispatchDirective(ctx)}
        initialData={initialData}
      />
    </>
  );
}
