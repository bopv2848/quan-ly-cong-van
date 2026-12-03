import { canAccessSchoolWideDocs } from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";
import { isValidUuid } from "@/utils/validators";

export async function GET(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const { searchParams } = new URL(request.url);
  const fromIncomingId = searchParams.get("fromIncoming");
  const taskId = searchParams.get("taskId");

  const admin = createSupabaseAdminClient();
  const [templatesRes, settingsRes, usersRes, publishedRes] = await Promise.all([
    admin
      .from("document_templates")
      .select("*")
      .eq("is_active", true)
      .order("display_name", { ascending: true }),
    admin
      .from("school_settings")
      .select(
        "school_name, governing_body, locality_name, school_symbol_code, outgoing_numbering_mode, allow_ai_for_internal_docs"
      )
      .limit(1)
      .maybeSingle(),
    admin
      .from("users")
      .select(
        "id, full_name, email, position_title, roles:user_role_assignments(role_code, department_id, is_active)"
      )
      .eq("is_active", true)
      .order("full_name", { ascending: true }),
    admin
      .from("outgoing_documents")
      .select("id, official_symbol, title_summary, doc_type, issued_date")
      .in("workflow_status", ["DA_CAP_SO", "DA_PHAT_HANH", "DA_LUU"])
      .order("issued_date", { ascending: false })
      .limit(50),
  ]);

  if (templatesRes.error) {
    return apiError(
      `Không tải được danh sách mẫu văn bản: ${templatesRes.error.message}`,
      500
    );
  }

  let prefill: {
    linked_incoming_id: string | null;
    linked_task_id: string | null;
    incoming_summary: string | null;
    incoming_symbol: string | null;
    issuing_agency: string | null;
    task_title: string | null;
  } | null = null;

  if (fromIncomingId && isValidUuid(fromIncomingId)) {
    const { data: incoming } = await admin
      .from("incoming_documents")
      .select("id, official_symbol, issuing_agency, summary, workflow_status")
      .eq("id", fromIncomingId)
      .maybeSingle();

    if (incoming) {
      let allowed = canAccessSchoolWideDocs(auth.ctx);
      let taskTitle: string | null = null;

      const { data: tasks } = await admin
        .from("tasks")
        .select(
          "id, title, lead_department_id, coordinating_department_ids, cc_user_ids, verifier_user_id, directive:approval_directives(dispatched_at)"
        )
        .eq("incoming_document_id", incoming.id);

      for (const t of tasks ?? []) {
        const dir = Array.isArray(t.directive) ? t.directive[0] : t.directive;
        const isAssigned =
          Boolean(dir?.dispatched_at) &&
          (t.verifier_user_id === auth.ctx.user.id ||
            (t.cc_user_ids ?? []).includes(auth.ctx.user.id) ||
            auth.ctx.departmentIds.includes(t.lead_department_id) ||
            (t.coordinating_department_ids ?? []).some((d: string) =>
              auth.ctx.departmentIds.includes(d)
            ));
        if (isAssigned) {
          allowed = true;
        }
        if (taskId && t.id === taskId && (allowed || isAssigned)) {
          taskTitle = t.title as string;
        }
      }

      if (allowed) {
        prefill = {
          linked_incoming_id: incoming.id as string,
          linked_task_id: taskTitle && taskId ? taskId : null,
          incoming_summary: incoming.summary as string,
          incoming_symbol: (incoming.official_symbol as string | null) ?? null,
          issuing_agency: incoming.issuing_agency as string,
          task_title: taskTitle,
        };
      }
    }
  }

  return apiOk({
    templates: templatesRes.data ?? [],
    settings: settingsRes.data ?? {
      school_name: "Trường THCS Tân Hải",
      governing_body: "UBND XÃ TÂN HẢI",
      locality_name: "Tân Hải",
      school_symbol_code: "THCSTH",
      outgoing_numbering_mode: "RIENG_THEO_LOAI",
      allow_ai_for_internal_docs: false,
    },
    users: usersRes.data ?? [],
    publishedDocs: publishedRes.data ?? [],
    prefill,
  });
}
