import {
  INCOMING_STATUSES,
  URGENCY_LEVELS,
  type UrgencyLevel,
} from "@/constants/statuses";
import { canAccessSchoolWideDocs } from "@/services/security/policyGuard";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import type {
  CurrentUserContext,
  IncomingDocument,
} from "@/types/domain.types";
import {
  calculateDuePresentAt,
  isIsoDateInRange,
  toVietnamIsoDate,
} from "@/utils/dateVietnam";

export interface IncomingListItem extends IncomingDocument {
  primary_file?: {
    id: string;
    original_filename: string;
    mime_type: string;
    file_size?: number;
    sha256_hash?: string;
    confidentiality_level?: string;
    is_scanned?: boolean;
  } | null;
  directives?: unknown[];
  latest_extraction?: unknown | null;
}

export interface IncomingStats {
  urgentPending: number;
  waitingApproval: number;
  overduePresent: number;
  total: number;
}

export interface IncomingPaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export interface IncomingListPayload {
  items: IncomingListItem[];
  stats: IncomingStats;
  pagination: IncomingPaginationMeta;
}

export type IncomingQuickFilter = "" | "URGENT_PENDING" | "OVERDUE_PRESENT";

export interface IncomingListFilters {
  status?: string;
  urgency?: string;
  quickFilter?: IncomingQuickFilter;
  search?: string;
  year?: number;
  fromDate?: string;
  toDate?: string;
  page?: number;
  pageSize?: number;
  includeLatestExtractions?: boolean;
}

export async function fetchIncomingDocsList(
  ctx: CurrentUserContext,
  filters: IncomingListFilters = {}
): Promise<IncomingListPayload> {
  const statusFilter = filters.status ?? "";
  const urgencyFilter = filters.urgency ?? "";
  const quickFilter = filters.quickFilter ?? "";
  const searchFilter = (filters.search ?? "").trim().toLowerCase();
  const yearParam = filters.year || new Date().getFullYear();
  const fromDate = filters.fromDate?.trim() || undefined;
  const toDate = filters.toDate?.trim() || undefined;
  const includeLatestExtractions = filters.includeLatestExtractions ?? true;
  const requestedPageSize =
    filters.pageSize && filters.pageSize > 0
      ? Math.min(100, Math.floor(filters.pageSize))
      : null;
  const requestedPage =
    filters.page && filters.page > 0 ? Math.floor(filters.page) : 1;

  const admin = createSupabaseAdminClient();
  const schoolWide = canAccessSchoolWideDocs(ctx);

  let allowedIncomingIds: string[] | null = null;
  if (!schoolWide) {
    const { data: tasks, error: taskErr } = await admin
      .from("tasks")
      .select(
        "incoming_document_id, lead_department_id, coordinating_department_ids, cc_user_ids, verifier_user_id, directive:approval_directives(dispatched_at)"
      );

    if (taskErr) {
      throw new Error(`Lỗi kiểm tra phạm vi hồ sơ: ${taskErr.message}`);
    }

    const matchedIds = new Set<string>();
    for (const t of tasks ?? []) {
      const directive = Array.isArray(t.directive)
        ? t.directive[0]
        : t.directive;
      if (!directive?.dispatched_at) continue;

      const isRelevant =
        t.verifier_user_id === ctx.user.id ||
        (t.cc_user_ids ?? []).includes(ctx.user.id) ||
        ctx.departmentIds.includes(t.lead_department_id) ||
        (t.coordinating_department_ids ?? []).some((id: string) =>
          ctx.departmentIds.includes(id)
        );
      if (isRelevant) {
        matchedIds.add(t.incoming_document_id);
      }
    }
    allowedIncomingIds = Array.from(matchedIds);
    if (allowedIncomingIds.length === 0) {
      return {
        items: [],
        stats: {
          urgentPending: 0,
          waitingApproval: 0,
          overduePresent: 0,
          total: 0,
        },
        pagination: {
          page: 1,
          pageSize: requestedPageSize ?? 25,
          totalItems: 0,
          totalPages: 1,
        },
      };
    }
  }

  let query = admin
    .from("incoming_documents")
    .select(
      "*, primary_file:document_files!incoming_documents_primary_file_id_fkey(id, original_filename, mime_type, file_size, sha256_hash, confidentiality_level, is_scanned), directives:approval_directives(id, submitted_at, due_present_at, is_late_presentation, approved_at, dispatched_at, directive_content, return_reason)"
    )
    .order("received_at", { ascending: false });

  if (!fromDate && !toDate) {
    query = query.eq("registry_year", yearParam);
  }

  if (allowedIncomingIds) {
    query = query
      .in("id", allowedIncomingIds)
      .in("workflow_status", [
        INCOMING_STATUSES.DA_CHUYEN_GIAO,
        INCOMING_STATUSES.DANG_THUC_HIEN,
        INCOMING_STATUSES.HOAN_THANH,
      ]);
  }

  const { data: docs, error } = await query;
  if (error) {
    throw new Error(`Không tải được danh sách công văn đến: ${error.message}`);
  }

  const allItems = (docs ?? []).filter((d) =>
    isIsoDateInRange(toVietnamIsoDate(d.received_at), fromDate, toDate)
  );
  const nowMs = Date.now();
  const isUrgentPendingDoc = (d: {
    urgency_level: string;
    workflow_status: string;
  }) =>
    d.urgency_level !== URGENCY_LEVELS.THUONG &&
    ![
      INCOMING_STATUSES.HOAN_THANH,
      INCOMING_STATUSES.CHI_DE_BIET_KET_THUC,
    ].includes(d.workflow_status as never);

  const isOverduePresentDoc = (d: {
    workflow_status: string;
    received_at: string;
    urgency_level: string;
  }) => {
    if (
      ![
        INCOMING_STATUSES.HANG_DOI,
        INCOMING_STATUSES.DA_DANG_KY,
        INCOMING_STATUSES.YEU_CAU_BO_SUNG,
      ].includes(d.workflow_status as never)
    ) {
      return false;
    }
    const dueIso = calculateDuePresentAt(
      d.received_at,
      d.urgency_level as UrgencyLevel
    );
    return new Date(dueIso).getTime() < nowMs;
  };

  const stats: IncomingStats = {
    urgentPending: allItems.filter(isUrgentPendingDoc).length,
    waitingApproval: allItems.filter(
      (d) => d.workflow_status === INCOMING_STATUSES.CHO_DUYET
    ).length,
    overduePresent: allItems.filter(isOverduePresentDoc).length,
    total: allItems.length,
  };

  const filtered = allItems.filter((d) => {
    if (quickFilter === "URGENT_PENDING" && !isUrgentPendingDoc(d)) {
      return false;
    }
    if (quickFilter === "OVERDUE_PRESENT" && !isOverduePresentDoc(d)) {
      return false;
    }
    if (statusFilter && d.workflow_status !== statusFilter) return false;
    if (urgencyFilter && d.urgency_level !== urgencyFilter) return false;
    if (searchFilter) {
      const hay = `${d.incoming_number ?? ""} ${d.official_symbol ?? ""} ${d.issuing_agency} ${d.summary}`.toLowerCase();
      if (!hay.includes(searchFilter)) return false;
    }
    return true;
  });

  const totalItems = filtered.length;
  const effectivePageSize = requestedPageSize ?? Math.max(totalItems, 25);
  const totalPages = Math.max(1, Math.ceil(totalItems / effectivePageSize));
  const safePage = requestedPageSize
    ? Math.min(requestedPage, totalPages)
    : 1;
  const pagedDocs = requestedPageSize
    ? filtered.slice(
        (safePage - 1) * effectivePageSize,
        safePage * effectivePageSize
      )
    : filtered;

  const latestExtractionByDocId = new Map<string, unknown>();
  if (includeLatestExtractions && schoolWide && pagedDocs.length > 0) {
    const docIds = pagedDocs.map((d) => d.id as string);
    const { data: extRows } = await admin
      .from("document_extractions")
      .select("id, incoming_document_id, provider, structured_payload, created_at")
      .in("incoming_document_id", docIds)
      .order("created_at", { ascending: false });

    for (const ext of extRows ?? []) {
      const docId = ext.incoming_document_id as string;
      if (!latestExtractionByDocId.has(docId)) {
        latestExtractionByDocId.set(docId, ext);
      }
    }
  }

  const enrichedItems = pagedDocs.map((d) => ({
    ...(d as IncomingListItem),
    latest_extraction:
      includeLatestExtractions && schoolWide
        ? latestExtractionByDocId.get(d.id as string) ?? null
        : null,
  }));

  return {
    items: enrichedItems,
    stats,
    pagination: {
      page: safePage,
      pageSize: effectivePageSize,
      totalItems,
      totalPages,
    },
  };
}
