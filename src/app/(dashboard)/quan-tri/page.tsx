import { AccessDeniedCard } from "@/components/common/AccessDeniedCard";
import { PageHeader } from "@/components/common/PageHeader";
import {
  fetchAdminInitialData,
  type AdminInitialData,
} from "@/features/admin/adminQueryService";
import { AdminWorkspace } from "@/features/admin/AdminWorkspace";
import { getCurrentUserContext } from "@/services/security/policyGuard";

export default async function QuanTriPage() {
  const ctx = await getCurrentUserContext();

  if (!ctx || !ctx.canManageAdmin) {
    return (
      <>
        <PageHeader
          title="Quản trị hệ thống"
          description="Cấu hình Trường THCS Tân Hải, cơ cấu bộ phận, phân quyền và ủy quyền."
        />
        <AccessDeniedCard
          title="Không có quyền Quản trị"
          message="Chức năng này chỉ dành cho Hiệu trưởng, Quản trị nghiệp vụ hoặc Quản trị kỹ thuật."
        />
      </>
    );
  }

  let initialData: AdminInitialData | null = null;
  try {
    initialData = await fetchAdminInitialData();
  } catch {
    initialData = null;
  }

  return (
    <>
      <PageHeader
        title="Quản trị hệ thống"
        description="Cấu hình Trường THCS Tân Hải, quy tắc đánh số NĐ 30, cơ cấu 6 tổ, tài khoản và ủy quyền có thời hạn."
      />
      <AdminWorkspace initialData={initialData} />
    </>
  );
}
