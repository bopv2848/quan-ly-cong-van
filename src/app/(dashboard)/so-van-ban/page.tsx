import { AccessDeniedCard } from "@/components/common/AccessDeniedCard";
import { PageHeader } from "@/components/common/PageHeader";
import { BooksWorkspace } from "@/features/reports-books/BooksWorkspace";
import { getCurrentUserContext } from "@/services/security/policyGuard";

export default async function SoVanBanPage() {
  const ctx = await getCurrentUserContext();

  if (!ctx || !ctx.canViewBusinessDocs) {
    return (
      <>
        <PageHeader
          title="Sổ văn bản và báo cáo"
          description="Tra cứu Sổ công văn đến, Sổ công văn đi, thống kê tỷ lệ hoàn thành đúng hạn và xuất Excel có khung ký nhận."
        />
        <AccessDeniedCard message="Tài khoản Quản trị kỹ thuật mặc định không được phép xem sổ văn bản nghiệp vụ trừ khi được Ban Giám hiệu cấp quyền tường minh." />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Sổ văn bản và báo cáo"
        description="Sổ đăng ký văn bản đến, Sổ đăng ký văn bản đi chuẩn Phụ lục IV NĐ 30/2020/NĐ-CP, thống kê đúng hạn và xuất Excel có khung ký nhận."
      />
      <BooksWorkspace />
    </>
  );
}
