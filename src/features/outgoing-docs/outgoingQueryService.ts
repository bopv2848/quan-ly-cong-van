import { OUTGOING_STATUSES } from "@/constants/statuses";
import { hydrateOutgoingDocuments } from "@/features/outgoing-docs/outgoingServerHelpers";
import { canAccessSchoolWideDocs } from "@/services/security/policyGuard";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import type {
  CurrentUserContext,
  OutgoingDocument,
} from "@/types/domain.types";

export type OutgoingQuickGroup =
  | ""
  | "DRAFT_RETURNED"
  | "WAITING_REVIEW"
  | "ISSUED";

export interface OutgoingListFilters {
  status?: string;
  quickGroup?: OutgoingQuickGroup;
  docType?: string;
  queryText?: string;
  awaitingApproval?: boolean;
  page?: number;
  pageSize?: number;
}

export interface OutgoingPaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface OutgoingStats {
  total: number;
  draftOrReturned: number;
  waitingReviewOrApprove: number;
  issued: number;
}

export interface OutgoingListPagePayload {
  documents: OutgoingDocument[];
  pagination: OutgoingPaginationMeta;
  stats: OutgoingStats;
}

export async function fetchOutgoingDocsPage(
  ctx: CurrentUserContext,
  filters: OutgoingListFilters = {}
): Promise<OutgoingListPagePayload> {
  const statusFilter = filters.status?.trim() || "";
  const quickGroup = filters.quickGroup ?? "";
  const docTypeFilter = filters.docType?.trim() || "";
  const queryText = filters.queryText?.trim() || "";
  const awaitingApproval = Boolean(filters.awaitingApproval);
  const requestedPageSize =
    filters.pageSize && filters.pageSize > 0
      ? Math.min(100, Math.floor(filters.pageSize))
      : null;
  const requestedPage =
    filters.page && filters.page > 0 ? Math.floor(filters.page) : 1;

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("outgoing_documents")
    .select("*", { count: "exact" })
    .order("updated_at", { ascending: false });

  let statsQuery = admin
    .from("outgoing_documents")
    .select("workflow_status");

  if (!canAccessSchoolWideDocs(ctx)) {
    const uid = ctx.user.id;
    const scopeOr = `created_by.eq.${uid},content_reviewer_id.eq.${uid},format_reviewer_id.eq.${uid},approver_id.eq.${uid}`;
    query = query.or(scopeOr);
    statsQuery = statsQuery.or(scopeOr);
  }

  if (awaitingApproval) {
    query = query.in("workflow_status", [
      OUTGOING_STATUSES.CHO_DUYET,
      OUTGOING_STATUSES.CHO_RA_SOAT,
    ]);
  } else if (quickGroup === "DRAFT_RETURNED") {
    query = query.in("workflow_status", [
      OUTGOING_STATUSES.NHAP,
      OUTGOING_STATUSES.TRA_LAI,
    ]);
  } else if (quickGroup === "WAITING_REVIEW") {
    query = query.in("workflow_status", [
      OUTGOING_STATUSES.CHO_RA_SOAT,
      OUTGOING_STATUSES.CHO_DUYET,
      OUTGOING_STATUSES.DA_DUYET_BAN_THAO,
      OUTGOING_STATUSES.DA_KY,
    ]);
  } else if (quickGroup === "ISSUED") {
    query = query.in("workflow_status", [
      OUTGOING_STATUSES.DA_CAP_SO,
      OUTGOING_STATUSES.DA_PHAT_HANH,
      OUTGOING_STATUSES.DA_LUU,
    ]);
  } else if (statusFilter) {
    query = query.eq("workflow_status", statusFilter);
  }

  if (docTypeFilter) {
    query = query.eq("doc_type", docTypeFilter);
  }

  if (queryText) {
    const escaped = queryText.replace(/[%_,]/g, "");
    if (escaped.length > 0) {
      query = query.or(
        `title_summary.ilike.%${escaped}%,official_symbol.ilike.%${escaped}%`
      );
    }
  }

  if (requestedPageSize) {
    const from = (requestedPage - 1) * requestedPageSize;
    const to = from + requestedPageSize - 1;
    query = query.range(from, to);
  } else {
    query = query.limit(120);
  }

  const [{ data: rawDocs, count, error }, { data: allStatuses }] =
    await Promise.all([query, statsQuery]);
  if (error) {
    throw new Error(`Không tải được danh sách công văn đi: ${error.message}`);
  }

  const statusRows = (allStatuses ?? []) as Array<{ workflow_status: string }>;
  const stats: OutgoingStats = {
    total: statusRows.length,
    draftOrReturned: statusRows.filter(
      (r) =>
        r.workflow_status === OUTGOING_STATUSES.NHAP ||
        r.workflow_status === OUTGOING_STATUSES.TRA_LAI
    ).length,
    waitingReviewOrApprove: statusRows.filter(
      (r) =>
        r.workflow_status === OUTGOING_STATUSES.CHO_RA_SOAT ||
        r.workflow_status === OUTGOING_STATUSES.CHO_DUYET ||
        r.workflow_status === OUTGOING_STATUSES.DA_DUYET_BAN_THAO ||
        r.workflow_status === OUTGOING_STATUSES.DA_KY
    ).length,
    issued: statusRows.filter(
      (r) =>
        r.workflow_status === OUTGOING_STATUSES.DA_CAP_SO ||
        r.workflow_status === OUTGOING_STATUSES.DA_PHAT_HANH ||
        r.workflow_status === OUTGOING_STATUSES.DA_LUU
    ).length,
  };

  const hydrated = await hydrateOutgoingDocuments(
    admin,
    (rawDocs ?? []) as OutgoingDocument[]
  );

  const totalItems = count ?? hydrated.length;
  const effectivePageSize = requestedPageSize ?? Math.max(totalItems, 25);
  const totalPages = Math.max(1, Math.ceil(totalItems / effectivePageSize));
  const safePage = requestedPageSize
    ? Math.min(requestedPage, totalPages)
    : 1;

  return {
    documents: hydrated,
    pagination: {
      page: safePage,
      pageSize: effectivePageSize,
      totalItems,
      totalPages,
    },
    stats,
  };
}

export async function fetchOutgoingDocsList(
  ctx: CurrentUserContext,
  filters: OutgoingListFilters = {}
): Promise<OutgoingDocument[]> {
  const res = await fetchOutgoingDocsPage(ctx, filters);
  return res.documents;
}
