import {
  filterScopedSearchResults,
  type ScopedIncomingCandidate,
  type ScopedOutgoingCandidate,
  type ScopedTaskCandidate,
} from "@/features/dashboard/searchScopeHelper";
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
  const q = searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return apiOk({ incoming: [], outgoing: [], tasks: [] });
  }

  const admin = createSupabaseAdminClient();
  const [incRes, outRes, taskRes] = await Promise.all([
    admin
      .from("incoming_documents")
      .select(
        "id, incoming_number, official_symbol, issuing_agency, summary, workflow_status, urgency_level"
      )
      .order("received_at", { ascending: false })
      .limit(200),
    admin
      .from("outgoing_documents")
      .select(
        "id, official_symbol, title_summary, doc_type, workflow_status, created_by, content_reviewer_id, format_reviewer_id, approver_id"
      )
      .order("updated_at", { ascending: false })
      .limit(200),
    admin
      .from("tasks")
      .select(
        "id, incoming_document_id, title, description, lead_department_id, coordinating_department_ids, cc_user_ids, verifier_user_id, internal_deadline_date, status, directive:approval_directives(dispatched_at)"
      )
      .order("updated_at", { ascending: false })
      .limit(300),
  ]);

  const normalizedTasks: ScopedTaskCandidate[] = (taskRes.data ?? []).map(
    (t) => {
      const dir = Array.isArray(t.directive) ? t.directive[0] : t.directive;
      return {
        id: t.id as string,
        incoming_document_id: t.incoming_document_id as string,
        title: t.title as string,
        description: (t.description as string) ?? "",
        lead_department_id: t.lead_department_id as string,
        coordinating_department_ids:
          (t.coordinating_department_ids as string[]) ?? [],
        cc_user_ids: (t.cc_user_ids as string[]) ?? [],
        verifier_user_id: t.verifier_user_id as string,
        internal_deadline_date: t.internal_deadline_date as string,
        status: t.status as string,
        dispatched_at: (dir?.dispatched_at as string | null) ?? null,
      };
    }
  );

  const results = filterScopedSearchResults({
    ctx: auth.ctx,
    query: q,
    incomingDocs: (incRes.data ?? []) as ScopedIncomingCandidate[],
    outgoingDocs: (outRes.data ?? []) as ScopedOutgoingCandidate[],
    tasks: normalizedTasks,
  });

  return apiOk(results);
}
