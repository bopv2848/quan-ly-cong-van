import { AccessDeniedCard } from "@/components/common/AccessDeniedCard";
import { PageHeader } from "@/components/common/PageHeader";
import { ROLE_CODES } from "@/constants/roles";
import { fetchTasksList } from "@/features/tasks/tasksQueryService";
import { TasksWorkspace } from "@/features/tasks/TasksWorkspace";
import {
  getCurrentUserContext,
  getDirectiveApprovalAuthority,
  hasAnyRole,
} from "@/services/security/policyGuard";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import type { TaskItem } from "@/types/domain.types";

export default async function ViecDuocGiaoPage() {
  const ctx = await getCurrentUserContext();

  if (!ctx || !ctx.canViewBusinessDocs) {
    return (
      <>
        <PageHeader
          title="Việc được giao"
          description="Nhận việc, cập nhật tiến độ, đề nghị gia hạn, nộp minh chứng và liên kết báo cáo trả lời."
        />
        <AccessDeniedCard message="Tài khoản Quản trị kỹ thuật chưa được cấp quyền xem nội dung công văn nghiệp vụ." />
      </>
    );
  }

  let initialTasks: TaskItem[] | null = null;
  if (isServiceRoleConfigured()) {
    try {
      initialTasks = await fetchTasksList(ctx);
    } catch {
      initialTasks = null;
    }
  }

  return (
    <>
      <PageHeader
        title="Việc được giao"
        description="Vòng đời xử lý công việc: Xác nhận nhận → Đang thực hiện → Gia hạn (khi được duyệt) → Nộp minh chứng / Tạo công văn trả lời → Hoàn thành."
      />
      <TasksWorkspace
        currentUserId={ctx.user.id}
        userDepartmentIds={ctx.departmentIds}
        isApprovalAuthority={getDirectiveApprovalAuthority(ctx).allowed}
        isClerkOrBgh={hasAnyRole(ctx, [
          ROLE_CODES.HIEU_TRUONG,
          ROLE_CODES.PHO_HIEU_TRUONG,
          ROLE_CODES.VAN_THU,
        ])}
        initialTasks={initialTasks}
      />
    </>
  );
}
