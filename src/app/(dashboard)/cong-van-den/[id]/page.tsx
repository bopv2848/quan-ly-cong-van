import { AccessDeniedCard } from "@/components/common/AccessDeniedCard";
import { PageHeader } from "@/components/common/PageHeader";
import { IncomingDetailSplitView } from "@/features/incoming-docs/IncomingDetailSplitView";
import {
  canRegisterIncomingDocs,
  getCurrentUserContext,
  getDirectiveApprovalAuthority,
} from "@/services/security/policyGuard";

export default async function ChiTietCongVanDenPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getCurrentUserContext();

  if (!ctx || !ctx.canViewBusinessDocs) {
    return (
      <>
        <PageHeader
          title="Chi tiết công văn đến"
          description="Rà soát 2 cột bản gốc và Phiếu trình / chỉ đạo."
        />
        <AccessDeniedCard message="Tài khoản Quản trị kỹ thuật chưa được cấp quyền xem nội dung công văn nghiệp vụ." />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Rà soát & Chi tiết Công văn đến"
        description="Đối chiếu bản gốc (trái) với Phiếu trình, dẫn chiếu AI và lịch sử giao việc (phải)."
      />
      <IncomingDetailSplitView
        docId={id}
        canEditAndPresent={canRegisterIncomingDocs(ctx)}
        canApprove={getDirectiveApprovalAuthority(ctx).allowed}
      />
    </>
  );
}
