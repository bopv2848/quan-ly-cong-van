import {
  INCOMING_STATUSES,
  OUTGOING_STATUSES,
  TASK_STATUSES,
  URGENCY_LEVELS,
  type IncomingWorkflowStatus,
  type TaskStatus,
  type UrgencyLevel,
} from "@/constants/statuses";
import { canAccessSchoolWideDocs } from "@/services/security/policyGuard";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import type { CurrentUserContext } from "@/types/domain.types";
import { isDateDueSoonVN, isDateOverdueVN } from "@/utils/dateVietnam";

export interface DashboardPayload {
  mode: "TECH_ADMIN_ONLY" | "SCHOOL_WIDE" | "DEPARTMENT";
  settings: {
    school_name?: string;
    governing_body?: string;
    school_symbol_code?: string;
    outgoing_numbering_mode?: string;
    deadline_warning_days?: number;
  } | null;
  departments: Array<{
    id: string;
    code: string;
    name: string;
    is_active: boolean;
  }>;
  adminStats?: {
    activeUsersCount: number;
    activeDepartmentsCount: number;
    activeDelegationsCount: number;
    auditLogsCount: number;
  };
  stats?: {
    urgentIncomingCount: number;
    pendingDirectiveCount: number;
    pendingDispatchCount: number;
    incomingQueueCount: number;
    pendingOutgoingApprovalCount: number;
    outgoingReadyToNumberCount: number;
    outgoingFailedCount: number;
    newTasksCount: number;
    activeTasksCount: number;
    needSupplementTasksCount: number;
    extensionPendingCount: number;
    overdueTasksCount: number;
    dueSoonTasksCount: number;
    completedTasksCount: number;
  };
  priorityIncoming?: Array<{
    id: string;
    incoming_number: number | null;
    official_symbol: string | null;
    issuing_agency: string;
    summary: string;
    urgency_level: UrgencyLevel;
    workflow_status: IncomingWorkflowStatus;
    received_at: string;
    source_deadline_date: string | null;
  }>;
  priorityTasks?: Array<{
    id: string;
    title: string;
    internal_deadline_date: string;
    status: TaskStatus;
    lead_department_name: string | null;
    is_overdue: boolean;
    is_due_soon: boolean;
  }>;
}

export async function fetchDashboardData(
  ctx: CurrentUserContext
): Promise<DashboardPayload> {
  const admin = createSupabaseAdminClient();

  if (!ctx.canViewBusinessDocs) {
    const [
      settingsRes,
      deptsRes,
      usersCountRes,
      delegationsCountRes,
      auditCountRes,
    ] = await Promise.all([
      admin.from("school_settings").select("*").limit(1).maybeSingle(),
      admin
        .from("departments")
        .select("id, code, name, type, is_active, sort_order")
        .order("sort_order", { ascending: true }),
      admin
        .from("users")
        .select("id", { count: "exact", head: true })
        .eq("is_active", true),
      admin
        .from("delegations")
        .select("id", { count: "exact", head: true })
        .eq("is_revoked", false),
      admin.from("audit_logs").select("id", { count: "exact", head: true }),
    ]);

    const settings = settingsRes.data;
    const departments = deptsRes.data ?? [];

    return {
      mode: "TECH_ADMIN_ONLY",
      settings,
      departments,
      adminStats: {
        activeUsersCount: usersCountRes.count ?? 0,
        activeDepartmentsCount: departments.filter((d) => d.is_active).length,
        activeDelegationsCount: delegationsCountRes.count ?? 0,
        auditLogsCount: auditCountRes.count ?? 0,
      },
    };
  }

  const schoolWide = canAccessSchoolWideDocs(ctx);

  const [settingsRes, deptsRes, incomingRes, outgoingRes, tasksRes] =
    await Promise.all([
      admin.from("school_settings").select("*").limit(1).maybeSingle(),
      admin
        .from("departments")
        .select("id, code, name, type, is_active, sort_order")
        .order("sort_order", { ascending: true }),
      admin
        .from("incoming_documents")
        .select(
          "id, incoming_number, official_symbol, issuing_agency, summary, urgency_level, workflow_status, source_deadline_date, received_at"
        )
        .order("received_at", { ascending: false })
        .limit(200),
      admin
        .from("outgoing_documents")
        .select(
          "id, official_symbol, title_summary, doc_type, workflow_status, delivery_mode, created_by, content_reviewer_id, format_reviewer_id, approver_id, updated_at"
        )
        .order("updated_at", { ascending: false })
        .limit(200),
      admin
        .from("tasks")
        .select(
          "id, incoming_document_id, title, lead_department_id, coordinating_department_ids, cc_user_ids, verifier_user_id, internal_deadline_date, status, directive:approval_directives(dispatched_at)"
        )
        .order("internal_deadline_date", { ascending: true })
        .limit(300),
    ]);

  const settings = settingsRes.data;
  const departments = deptsRes.data ?? [];
  const warningDays = Number(settings?.deadline_warning_days ?? 2);

  const rawTasks = tasksRes.data ?? [];
  const visibleTasks = rawTasks.filter((t) => {
    if (schoolWide) return true;
    const dir = Array.isArray(t.directive) ? t.directive[0] : t.directive;
    if (!dir?.dispatched_at) return false;
    if (t.verifier_user_id === ctx.user.id) return true;
    if ((t.cc_user_ids ?? []).includes(ctx.user.id)) return true;
    if (ctx.departmentIds.includes(t.lead_department_id)) return true;
    return (t.coordinating_department_ids ?? []).some((d: string) =>
      ctx.departmentIds.includes(d)
    );
  });

  const visibleIncomingIds = new Set(
    visibleTasks.map((t) => t.incoming_document_id as string)
  );

  const visibleIncoming = (incomingRes.data ?? []).filter((inc) => {
    if (schoolWide) return true;
    return (
      ["DA_CHUYEN_GIAO", "DANG_THUC_HIEN", "HOAN_THANH"].includes(
        inc.workflow_status as string
      ) && visibleIncomingIds.has(inc.id as string)
    );
  });

  const visibleOutgoing = (outgoingRes.data ?? []).filter((out) => {
    if (schoolWide) return true;
    return (
      out.created_by === ctx.user.id ||
      out.content_reviewer_id === ctx.user.id ||
      out.format_reviewer_id === ctx.user.id ||
      out.approver_id === ctx.user.id
    );
  });

  const urgentIncoming = visibleIncoming.filter(
    (d) =>
      d.urgency_level !== URGENCY_LEVELS.THUONG &&
      d.workflow_status !== INCOMING_STATUSES.HOAN_THANH &&
      d.workflow_status !== INCOMING_STATUSES.CHI_DE_BIET_KET_THUC
  );

  const overdueTasks = visibleTasks.filter(
    (t) =>
      t.status !== TASK_STATUSES.HOAN_THANH &&
      isDateOverdueVN(t.internal_deadline_date as string)
  );
  const dueSoonTasks = visibleTasks.filter(
    (t) =>
      t.status !== TASK_STATUSES.HOAN_THANH &&
      isDateDueSoonVN(t.internal_deadline_date as string, warningDays)
  );

  const deptNameById = new Map(
    departments.map((d) => [d.id as string, d.name as string])
  );

  const priorityIncoming = [...visibleIncoming]
    .filter(
      (d) =>
        d.workflow_status !== INCOMING_STATUSES.HOAN_THANH &&
        d.workflow_status !== INCOMING_STATUSES.CHI_DE_BIET_KET_THUC
    )
    .sort((a, b) => {
      const aUrgent = a.urgency_level === URGENCY_LEVELS.THUONG ? 1 : 0;
      const bUrgent = b.urgency_level === URGENCY_LEVELS.THUONG ? 1 : 0;
      return aUrgent - bUrgent;
    })
    .slice(0, 6)
    .map((d) => ({
      id: d.id as string,
      incoming_number: (d.incoming_number as number | null) ?? null,
      official_symbol: (d.official_symbol as string | null) ?? null,
      issuing_agency: d.issuing_agency as string,
      summary: d.summary as string,
      urgency_level: d.urgency_level as UrgencyLevel,
      workflow_status: d.workflow_status as IncomingWorkflowStatus,
      received_at: d.received_at as string,
      source_deadline_date: (d.source_deadline_date as string | null) ?? null,
    }));

  const priorityTasks = [...visibleTasks]
    .filter((t) => t.status !== TASK_STATUSES.HOAN_THANH)
    .map((t) => {
      const deadline = t.internal_deadline_date as string;
      const isOverdue = isDateOverdueVN(deadline);
      const isDueSoon = !isOverdue && isDateDueSoonVN(deadline, warningDays);
      return {
        id: t.id as string,
        title: t.title as string,
        internal_deadline_date: deadline,
        status: t.status as TaskStatus,
        lead_department_name:
          deptNameById.get(t.lead_department_id as string) ?? null,
        is_overdue: isOverdue,
        is_due_soon: isDueSoon,
      };
    })
    .sort((a, b) => {
      if (a.is_overdue !== b.is_overdue) return a.is_overdue ? -1 : 1;
      if (a.is_due_soon !== b.is_due_soon) return a.is_due_soon ? -1 : 1;
      return a.internal_deadline_date.localeCompare(b.internal_deadline_date);
    })
    .slice(0, 6);

  return {
    mode: schoolWide ? "SCHOOL_WIDE" : "DEPARTMENT",
    settings,
    departments,
    stats: {
      urgentIncomingCount: urgentIncoming.length,
      pendingDirectiveCount: visibleIncoming.filter(
        (d) => d.workflow_status === INCOMING_STATUSES.CHO_DUYET
      ).length,
      pendingDispatchCount: visibleIncoming.filter(
        (d) => d.workflow_status === INCOMING_STATUSES.DA_DUYET
      ).length,
      incomingQueueCount: visibleIncoming.filter(
        (d) =>
          d.workflow_status === INCOMING_STATUSES.HANG_DOI ||
          d.workflow_status === INCOMING_STATUSES.DA_DANG_KY ||
          d.workflow_status === INCOMING_STATUSES.YEU_CAU_BO_SUNG
      ).length,
      pendingOutgoingApprovalCount: visibleOutgoing.filter(
        (o) => o.workflow_status === OUTGOING_STATUSES.CHO_DUYET
      ).length,
      outgoingReadyToNumberCount: visibleOutgoing.filter(
        (o) =>
          o.workflow_status === OUTGOING_STATUSES.DA_DUYET_BAN_THAO ||
          o.workflow_status === OUTGOING_STATUSES.DA_KY
      ).length,
      outgoingFailedCount: visibleOutgoing.filter(
        (o) => o.workflow_status === OUTGOING_STATUSES.GUI_THAT_BAI
      ).length,
      newTasksCount: visibleTasks.filter(
        (t) => t.status === TASK_STATUSES.DA_CHUYEN
      ).length,
      activeTasksCount: visibleTasks.filter(
        (t) =>
          t.status === TASK_STATUSES.DA_XAC_NHAN_NHAN ||
          t.status === TASK_STATUSES.DANG_LAM
      ).length,
      needSupplementTasksCount: visibleTasks.filter(
        (t) => t.status === TASK_STATUSES.YEU_CAU_BO_SUNG
      ).length,
      extensionPendingCount: visibleTasks.filter(
        (t) => t.status === TASK_STATUSES.DE_NGHI_GIA_HAN
      ).length,
      overdueTasksCount: overdueTasks.length,
      dueSoonTasksCount: dueSoonTasks.length,
      completedTasksCount: visibleTasks.filter(
        (t) => t.status === TASK_STATUSES.HOAN_THANH
      ).length,
    },
    priorityIncoming,
    priorityTasks,
  };
}
