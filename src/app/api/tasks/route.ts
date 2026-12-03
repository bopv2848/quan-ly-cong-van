import { canAccessSchoolWideDocs } from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";

export async function GET(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status") ?? "";
  const includeUndispatched = searchParams.get("includeUndispatched") === "1";

  const admin = createSupabaseAdminClient();
  const schoolWide = canAccessSchoolWideDocs(auth.ctx);

  const { data: rawTasks, error } = await admin
    .from("tasks")
    .select(
      "*, lead_department:departments!tasks_lead_department_id_fkey(id, code, name, type), verifier:users!tasks_verifier_user_id_fkey(id, full_name, position_title), incoming_document:incoming_documents(id, incoming_number, official_symbol, issuing_agency, summary, urgency_level, source_deadline_date, workflow_status), directive:approval_directives(id, directive_content, dispatched_at, approved_at)"
    )
    .order("internal_deadline_date", { ascending: true });

  if (error) {
    return apiError(`Không tải được danh sách việc được giao: ${error.message}`, 500);
  }

  // Lọc nghiêm ngặt theo Nghiệm thu 1: chỉ nhiệm vụ đã chuyển giao mới hiện với bộ phận
  const visibleTasks = (rawTasks ?? []).filter((t) => {
    const dir = Array.isArray(t.directive) ? t.directive[0] : t.directive;
    const isDispatched = Boolean(dir?.dispatched_at);

    if (schoolWide) {
      if (!includeUndispatched && !isDispatched) return false;
      if (statusFilter && t.status !== statusFilter) return false;
      return true;
    }

    if (!isDispatched) return false;

    const isRelevant =
      t.verifier_user_id === auth.ctx.user.id ||
      (t.cc_user_ids ?? []).includes(auth.ctx.user.id) ||
      auth.ctx.departmentIds.includes(t.lead_department_id) ||
      (t.coordinating_department_ids ?? []).some((deptId: string) =>
        auth.ctx.departmentIds.includes(deptId)
      );

    if (!isRelevant) return false;
    if (statusFilter && t.status !== statusFilter) return false;
    return true;
  });

  const taskIds = visibleTasks.map((t) => t.id);
  const { data: submissions } =
    taskIds.length > 0
      ? await admin
          .from("task_submissions")
          .select(
            "*, actor:users!task_submissions_actor_id_fkey(id, full_name, position_title)"
          )
          .in("task_id", taskIds)
          .order("created_at", { ascending: false })
      : { data: [] };

  const allAttachmentIds = Array.from(
    new Set(
      (submissions ?? []).flatMap((s) => s.attachment_file_ids ?? [])
    )
  );
  const { data: attachmentFiles } =
    allAttachmentIds.length > 0
      ? await admin
          .from("document_files")
          .select("id, original_filename, mime_type, file_size, created_at")
          .in("id", allAttachmentIds)
      : { data: [] };

  const fileById = new Map((attachmentFiles ?? []).map((f) => [f.id, f]));

  const coordDeptIds = Array.from(
    new Set(visibleTasks.flatMap((t) => t.coordinating_department_ids ?? []))
  );
  const { data: coordDepts } =
    coordDeptIds.length > 0
      ? await admin
          .from("departments")
          .select("id, code, name, type")
          .in("id", coordDeptIds)
      : { data: [] };
  const deptById = new Map((coordDepts ?? []).map((d) => [d.id, d]));

  const subsByTask = new Map<string, Array<Record<string, unknown>>>();
  for (const sub of submissions ?? []) {
    const enriched = {
      ...sub,
      attachments: (sub.attachment_file_ids ?? [])
        .map((fid: string) => fileById.get(fid))
        .filter(Boolean),
    };
    const arr = subsByTask.get(sub.task_id) ?? [];
    arr.push(enriched);
    subsByTask.set(sub.task_id, arr);
  }

  const enrichedTasks = visibleTasks.map((t) => ({
    ...t,
    coordinating_departments: (t.coordinating_department_ids ?? [])
      .map((did: string) => deptById.get(did))
      .filter(Boolean),
    submissions: subsByTask.get(t.id) ?? [],
  }));

  return apiOk(enrichedTasks);
}
