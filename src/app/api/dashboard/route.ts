import {
  INCOMING_STATUSES,
  OUTGOING_STATUSES,
  TASK_STATUSES,
  URGENCY_LEVELS,
} from "@/constants/statuses";
import { canAccessSchoolWideDocs } from "@/services/security/policyGuard";
import { guardAuthenticated } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";
import { isDateDueSoonVN, isDateOverdueVN } from "@/utils/dateVietnam";

export async function GET() {
  const auth = await guardAuthenticated();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const admin = createSupabaseAdminClient();
  const [settingsRes, deptsRes] = await Promise.all([
    admin.from("school_settings").select("*").limit(1).maybeSingle(),
    admin
      .from("departments")
      .select("id, code, name, type, is_active, sort_order")
      .order("sort_order", { ascending: true }),
  ]);

  const settings = settingsRes.data;
  const departments = deptsRes.data ?? [];
  const warningDays = Number(settings?.deadline_warning_days ?? 2);

  // Nghiệm thu 1: IT Admin không có quyền nghiệp vụ chỉ nhận số liệu cấu hình/hệ thống
  if (!auth.ctx.canViewBusinessDocs) {
    const [usersCountRes, delegationsCountRes, auditCountRes] = await Promise.all([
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

    return apiOk({
      mode: "TECH_ADMIN_ONLY",
      settings,
      departments,
      adminStats: {
        activeUsersCount: usersCountRes.count ?? 0,
        activeDepartmentsCount: departments.filter((d) => d.is_active).length,
        activeDelegationsCount: delegationsCountRes.count ?? 0,
        auditLogsCount: auditCountRes.count ?? 0,
      },
    });
  }

  const schoolWide = canAccessSchoolWideDocs(auth.ctx);

  const [incomingRes, outgoingRes, tasksRes] = await Promise.all([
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

  const rawTasks = tasksRes.data ?? [];
  const visibleTasks = rawTasks.filter((t) => {
    if (schoolWide) return true;
    const dir = Array.isArray(t.directive) ? t.directive[0] : t.directive;
    if (!dir?.dispatched_at) return false;
    if (t.verifier_user_id === auth.ctx.user.id) return true;
    if ((t.cc_user_ids ?? []).includes(auth.ctx.user.id)) return true;
    if (auth.ctx.departmentIds.includes(t.lead_department_id)) return true;
    return (t.coordinating_department_ids ?? []).some((d: string) =>
      auth.ctx.departmentIds.includes(d)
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
      out.created_by === auth.ctx.user.id ||
      out.content_reviewer_id === auth.ctx.user.id ||
      out.format_reviewer_id === auth.ctx.user.id ||
      out.approver_id === auth.ctx.user.id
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
    .slice(0, 6);

  const priorityTasks = [...visibleTasks]
    .filter((t) => t.status !== TASK_STATUSES.HOAN_THANH)
    .slice(0, 6);

  return apiOk({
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
  });
}
