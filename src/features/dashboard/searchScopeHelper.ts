import {
  canAccessOutgoingDocument,
  canAccessSchoolWideDocs,
} from "@/services/security/policyGuard";
import type { CurrentUserContext } from "@/types/domain.types";

export interface ScopedIncomingCandidate {
  id: string;
  incoming_number: number | null;
  official_symbol: string | null;
  issuing_agency: string;
  summary: string;
  workflow_status: string;
  urgency_level: string;
}

export interface ScopedOutgoingCandidate {
  id: string;
  official_symbol: string | null;
  title_summary: string;
  doc_type: string;
  workflow_status: string;
  created_by: string;
  content_reviewer_id: string | null;
  format_reviewer_id: string | null;
  approver_id: string | null;
}

export interface ScopedTaskCandidate {
  id: string;
  incoming_document_id: string;
  title: string;
  description: string;
  lead_department_id: string;
  coordinating_department_ids: string[];
  cc_user_ids: string[];
  verifier_user_id: string;
  internal_deadline_date: string;
  status: string;
  dispatched_at: string | null;
}

export function canViewScopedTask(
  ctx: CurrentUserContext,
  task: ScopedTaskCandidate
): boolean {
  if (!ctx.canViewBusinessDocs) return false;
  if (canAccessSchoolWideDocs(ctx)) return true;
  if (!task.dispatched_at) return false;
  if (task.verifier_user_id === ctx.user.id) return true;
  if ((task.cc_user_ids ?? []).includes(ctx.user.id)) return true;
  if (ctx.departmentIds.includes(task.lead_department_id)) return true;
  return (task.coordinating_department_ids ?? []).some((id) =>
    ctx.departmentIds.includes(id)
  );
}

export function filterScopedSearchResults(params: {
  ctx: CurrentUserContext;
  query: string;
  incomingDocs: ScopedIncomingCandidate[];
  outgoingDocs: ScopedOutgoingCandidate[];
  tasks: ScopedTaskCandidate[];
}) {
  const { ctx, query, incomingDocs, outgoingDocs, tasks } = params;
  if (!ctx.canViewBusinessDocs) {
    return { incoming: [], outgoing: [], tasks: [] };
  }

  const q = query.trim().toLowerCase();
  const schoolWide = canAccessSchoolWideDocs(ctx);
  const visibleTasks = tasks.filter((t) => canViewScopedTask(ctx, t));
  const visibleIncomingIds = new Set(
    visibleTasks.map((t) => t.incoming_document_id)
  );

  const incoming = incomingDocs
    .filter((doc) => {
      const hasScope =
        schoolWide ||
        (["DA_CHUYEN_GIAO", "DANG_THUC_HIEN", "HOAN_THANH"].includes(
          doc.workflow_status
        ) &&
          visibleIncomingIds.has(doc.id));
      if (!hasScope) return false;
      if (!q) return true;
      return (
        doc.summary.toLowerCase().includes(q) ||
        (doc.official_symbol ?? "").toLowerCase().includes(q) ||
        doc.issuing_agency.toLowerCase().includes(q)
      );
    })
    .slice(0, 10);

  const outgoing = outgoingDocs
    .filter((doc) => {
      if (!canAccessOutgoingDocument(ctx, doc)) return false;
      if (!q) return true;
      return (
        doc.title_summary.toLowerCase().includes(q) ||
        (doc.official_symbol ?? "").toLowerCase().includes(q)
      );
    })
    .slice(0, 10);

  const matchedTasks = visibleTasks
    .filter((t) => {
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    })
    .slice(0, 10);

  return { incoming, outgoing, tasks: matchedTasks };
}
