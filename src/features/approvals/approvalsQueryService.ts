import { TASK_STATUSES } from "@/constants/statuses";
import type { ApprovalUserOption } from "@/features/approvals/DirectiveApprovalCard";
import { fetchIncomingDocsList } from "@/features/incoming-docs/incomingQueryService";
import { fetchOutgoingDocsList } from "@/features/outgoing-docs/outgoingQueryService";
import { fetchTasksList } from "@/features/tasks/tasksQueryService";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import type {
  CurrentUserContext,
  Department,
  IncomingDocument,
  OutgoingDocument,
  TaskItem,
} from "@/types/domain.types";

export interface ApprovalsInitialData {
  docs: IncomingDocument[];
  outgoingDocs: OutgoingDocument[];
  extensionTasks: TaskItem[];
  departments: Department[];
  users: ApprovalUserOption[];
}

export async function fetchApprovalsInitialData(
  ctx: CurrentUserContext
): Promise<ApprovalsInitialData> {
  const admin = createSupabaseAdminClient();

  const [incomingPayload, outgoingDocs, extensionTasks, deptsRes, usersRes] =
    await Promise.all([
      fetchIncomingDocsList(ctx, { includeLatestExtractions: true }),
      fetchOutgoingDocsList(ctx, { awaitingApproval: true }),
      fetchTasksList(ctx, { status: TASK_STATUSES.DE_NGHI_GIA_HAN }),
      admin
        .from("departments")
        .select("id, code, name, type, subject_scope, is_active, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      admin
        .from("users")
        .select(
          "id, full_name, email, position_title, is_active, roles:user_role_assignments(role_code, department_id, is_active)"
        )
        .eq("is_active", true)
        .order("full_name", { ascending: true }),
    ]);

  return {
    docs: incomingPayload.items as IncomingDocument[],
    outgoingDocs,
    extensionTasks,
    departments: (deptsRes.data ?? []) as Department[],
    users: (usersRes.data ?? []) as ApprovalUserOption[],
  };
}
