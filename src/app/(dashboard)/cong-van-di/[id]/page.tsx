import { AccessDeniedCard } from "@/components/common/AccessDeniedCard";
import { PageHeader } from "@/components/common/PageHeader";
import { OutgoingDetailWorkspace } from "@/features/outgoing-docs/OutgoingDetailWorkspace";
import {
  canAccessSchoolWideDocs,
  canDispatchOutgoingDocs,
  getCurrentUserContext,
  getOutgoingSigningAuthority,
} from "@/services/security/policyGuard";

export default async function ChiTietCongVanDiPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await getCurrentUserContext();
  const { id } = await params;

  if (!ctx || !ctx.canViewBusinessDocs) {
    return (
      <>
        <PageHeader
          title="Chi tiết công văn đi"
          description="Soạn thảo, rà soát thể thức NĐ 30, phê duyệt bản thảo và phát hành văn bản đi."
        />
        <AccessDeniedCard message="Tài khoản Quản trị kỹ thuật chưa được cấp quyền xem dữ liệu công văn nghiệp vụ." />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Chi tiết & Xử lý công văn đi"
        description="Kiểm tra thể thức NĐ 30/2020/NĐ-CP, quản lý phiên bản v1/v2, xem trước bản in A4, xuất Word (.docx) và cấp số phát hành."
      />
      <OutgoingDetailWorkspace
        docId={id}
        currentUserId={ctx.user.id}
        isSchoolWideUser={canAccessSchoolWideDocs(ctx)}
        canApproveDraft={getOutgoingSigningAuthority(ctx).allowed}
        canDispatch={canDispatchOutgoingDocs(ctx)}
      />
    </>
  );
}
