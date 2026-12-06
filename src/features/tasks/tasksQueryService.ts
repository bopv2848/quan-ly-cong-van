import { canAccessSchoolWideDocs } from "@/services/security/policyGuard";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import type { CurrentUserContext, TaskItem } from "@/types/domain.types";

export interface TasksListFilters {
  status?: string;
  includeUndispatched?: boolean;
}

export async function fetchTasksList(
  ctx: CurrentUserContext,
  filters: TasksListFilters = {}
): Promise<TaskItem[]> {
  const statusFilter = filters.status ?? "";
  const includeUndispatched = Boolean(filters.includeUndispatched);

  const admin = createSupabaseAdminClient();
  const schoolWide = canAccessSchoolWideDocs(ctx);

  const { data: rawTasks, error } = await admin
    .from("tasks")
    .select(
      "*, lead_department:departments!tasks_lead_department_id_fkey(id, code, name, type), verifier:users!tasks_verifier_user_id_fkey(id, full_name, position_title), incoming_document:incoming_documents(id, incoming_number, official_symbol, issuing_agency, summary, urgency_level, source_deadline_date, workflow_status), directive:approval_directives(id, directive_content, dispatched_at, approved_at)"
    )
    .order("internal_deadline_date", { ascending: true });

  if (error) {
    throw new Error(`Không tải được danh sách việc được giao: ${error.message}`);
  }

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
      t.verifier_user_id === ctx.user.id ||
      (t.cc_user_ids ?? []).includes(ctx.user.id) ||
      ctx.departmentIds.includes(t.lead_department_id) ||
      (t.coordinating_department_ids ?? []).some((deptId: string) =>
        ctx.departmentIds.includes(deptId)
      );

    if (!isRelevant) return false;
    if (statusFilter && t.status !== statusFilter) return false;
    return true;
  });

  const taskIds = visibleTasks.map((t) => t.id);
  const coordDeptIds = Array.from(
    new Set(visibleTasks.flatMap((t) => t.coordinating_department_ids ?? []))
  );

  const [subsRes, coordDeptsRes] = await Promise.all([
    taskIds.length > 0
      ? admin
          .from("task_submissions")
          .select(
            "*, actor:users!task_submissions_actor_id_fkey(id, full_name, position_title)"
          )
          .in("task_id", taskIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    coordDeptIds.length > 0
      ? admin
          .from("departments")
          .select("id, code, name, type")
          .in("id", coordDeptIds)
      : Promise.resolve({ data: [] }),
  ]);

  const submissions = subsRes.data ?? [];
  const allAttachmentIds = Array.from(
    new Set(submissions.flatMap((s) => s.attachment_file_ids ?? []))
  );

  const { data: attachmentFiles } =
    allAttachmentIds.length > 0
      ? await admin
          .from("document_files")
          .select("id, original_filename, mime_type, file_size, created_at")
          .in("id", allAttachmentIds)
      : { data: [] };

  const fileById = new Map((attachmentFiles ?? []).map((f) => [f.id, f]));
  const deptById = new Map((coordDeptsRes.data ?? []).map((d) => [d.id, d]));

  const subsByTask = new Map<string, Array<Record<string, unknown>>>();
  for (const sub of submissions) {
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

  return visibleTasks.map((t) => ({
    ...t,
    coordinating_departments: (t.coordinating_department_ids ?? [])
      .map((did: string) => deptById.get(did))
      .filter(Boolean),
    submissions: subsByTask.get(t.id) ?? [],
  })) as TaskItem[];
}
