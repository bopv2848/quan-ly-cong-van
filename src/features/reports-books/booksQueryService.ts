import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DELIVERY_MODES,
  DOC_TYPE_LABELS,
  INCOMING_STATUS_LABELS,
  OUTGOING_DOC_TYPE_LABELS,
  OUTGOING_STATUS_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUSES,
  type IncomingDocType,
  type IncomingWorkflowStatus,
  type OutgoingDocType,
  type OutgoingWorkflowStatus,
  type TaskStatus,
} from "@/constants/statuses";
import type {
  IncomingBookRow,
  OutgoingBookRow,
  TaskBookRow,
} from "@/services/export/excelBookService";
import { canAccessSchoolWideDocs } from "@/services/security/policyGuard";
import type { CurrentUserContext, OutgoingContentJson } from "@/types/domain.types";
import {
  formatDateVN,
  formatDocSequence,
  getTodayIsoVN,
  isIsoDateInRange,
  toVietnamIsoDate,
} from "@/utils/dateVietnam";

export async function queryScopedBooksData(params: {
  admin: SupabaseClient;
  ctx: CurrentUserContext;
  year: number;
  departmentId?: string;
  statusFilter?: string;
  fromDate?: string;
  toDate?: string;
}) {
  const { admin, ctx, year, departmentId, statusFilter, fromDate, toDate } = params;
  const schoolWide = canAccessSchoolWideDocs(ctx);
  const hasDateRange = Boolean(fromDate || toDate);

  let incomingQuery = admin
    .from("incoming_documents")
    .select("*")
    .order("incoming_number", { ascending: true, nullsFirst: false })
    .order("received_at", { ascending: true });
  let outgoingQuery = admin
    .from("outgoing_documents")
    .select("*")
    .order("official_number", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true });

  if (!hasDateRange) {
    incomingQuery = incomingQuery.eq("registry_year", year);
    outgoingQuery = outgoingQuery.eq("registry_year", year);
  }

  const [settingsRes, deptsRes, incomingRes, outgoingRes, tasksRes] =
    await Promise.all([
      admin
        .from("school_settings")
        .select("school_name, governing_body, locality_name")
        .limit(1)
        .maybeSingle(),
      admin
        .from("departments")
        .select("id, code, name, is_active")
        .order("sort_order", { ascending: true }),
      incomingQuery,
      outgoingQuery,
      admin
        .from("tasks")
        .select("*, directive:approval_directives(dispatched_at)")
        .order("internal_deadline_date", { ascending: true }),
    ]);

  const departments = deptsRes.data ?? [];
  const deptNameMap = new Map(
    departments.map((d) => [d.id as string, d.name as string])
  );

  const allTasks = tasksRes.data ?? [];
  const visibleTasks = allTasks.filter((t) => {
    const dir = Array.isArray(t.directive) ? t.directive[0] : t.directive;
    if (!schoolWide) {
      if (!dir?.dispatched_at) return false;
      const inDept =
        ctx.departmentIds.includes(t.lead_department_id) ||
        (t.coordinating_department_ids ?? []).some((d: string) =>
          ctx.departmentIds.includes(d)
        ) ||
        (t.cc_user_ids ?? []).includes(ctx.user.id) ||
        t.verifier_user_id === ctx.user.id;
      if (!inDept) return false;
    }
    if (departmentId) {
      const matchDept =
        t.lead_department_id === departmentId ||
        (t.coordinating_department_ids ?? []).includes(departmentId);
      if (!matchDept) return false;
    }
    return true;
  });

  const visibleIncomingIds = new Set(
    visibleTasks.map((t) => t.incoming_document_id as string)
  );
  const incomingDeptsByDoc = new Map<string, string[]>();
  for (const t of visibleTasks) {
    const docId = t.incoming_document_id as string;
    const list = incomingDeptsByDoc.get(docId) ?? [];
    const leadName = deptNameMap.get(t.lead_department_id as string);
    if (leadName && !list.includes(leadName)) list.push(leadName);
    incomingDeptsByDoc.set(docId, list);
  }

  const incomingDocs = (incomingRes.data ?? []).filter((doc) => {
    if (
      !schoolWide &&
      !(
        ["DA_CHUYEN_GIAO", "DANG_THUC_HIEN", "HOAN_THANH"].includes(
          doc.workflow_status as string
        ) && visibleIncomingIds.has(doc.id as string)
      )
    ) {
      return false;
    }
    if (departmentId && !incomingDeptsByDoc.has(doc.id as string)) {
      return false;
    }
    if (statusFilter && doc.workflow_status !== statusFilter) return false;
    if (
      hasDateRange &&
      !isIsoDateInRange(
        toVietnamIsoDate(doc.received_at as string),
        fromDate,
        toDate
      )
    ) {
      return false;
    }
    return true;
  });

  const incomingById = new Map(
    (incomingRes.data ?? []).map((d) => [d.id as string, d])
  );

  const outgoingDocs = (outgoingRes.data ?? []).filter((doc) => {
    if (
      !schoolWide &&
      doc.created_by !== ctx.user.id &&
      doc.content_reviewer_id !== ctx.user.id &&
      doc.format_reviewer_id !== ctx.user.id &&
      doc.approver_id !== ctx.user.id
    ) {
      return false;
    }
    if (statusFilter && doc.workflow_status !== statusFilter) return false;
    if (
      hasDateRange &&
      !isIsoDateInRange(
        toVietnamIsoDate(
          (doc.issued_date as string | null) ?? (doc.created_at as string)
        ),
        fromDate,
        toDate
      )
    ) {
      return false;
    }
    return true;
  });

  const versionIds = outgoingDocs
    .map((d) => d.approved_version_id ?? d.current_version_id)
    .filter((id): id is string => Boolean(id));
  const outgoingIds = outgoingDocs.map((d) => d.id as string);

  const [versionsRes, dispatchesRes] = await Promise.all([
    versionIds.length > 0
      ? admin
          .from("outgoing_versions")
          .select("id, content_json, recipients_snapshot")
          .in("id", versionIds)
      : Promise.resolve({ data: [] }),
    outgoingIds.length > 0
      ? admin
          .from("outgoing_dispatches")
          .select("outgoing_document_id, dispatch_channel, dispatched_at")
          .in("outgoing_document_id", outgoingIds)
      : Promise.resolve({ data: [] }),
  ]);

  const versionMap = new Map(
    (versionsRes.data ?? []).map((v) => [v.id as string, v])
  );
  const dispatchMap = new Map(
    (dispatchesRes.data ?? []).map((dp) => [
      dp.outgoing_document_id as string,
      dp,
    ])
  );

  const incomingRows: IncomingBookRow[] = incomingDocs.map((doc, idx) => ({
    stt: idx + 1,
    receivedAt: formatDateVN(doc.received_at as string),
    incomingNumber: doc.incoming_number
      ? formatDocSequence(doc.incoming_number as number)
      : "Chưa số",
    issuingAgency: doc.issuing_agency as string,
    officialSymbol: (doc.official_symbol as string | null) ?? "—",
    issuedDate: formatDateVN(doc.issued_date as string | null),
    docTypeLabel:
      DOC_TYPE_LABELS[doc.doc_type as IncomingDocType] ?? (doc.doc_type as string),
    summary: doc.summary as string,
    assignedTarget:
      (incomingDeptsByDoc.get(doc.id as string) ?? []).join(", ") || "Văn thư/BGH",
    deadlineDate: formatDateVN(doc.source_deadline_date as string | null),
    statusLabel:
      INCOMING_STATUS_LABELS[doc.workflow_status as IncomingWorkflowStatus] ??
      (doc.workflow_status as string),
  }));

  const outgoingRows: OutgoingBookRow[] = outgoingDocs.map((doc, idx) => {
    const ver = versionMap.get(
      (doc.approved_version_id ?? doc.current_version_id) as string
    );
    const content = ver?.content_json as OutgoingContentJson | undefined;
    const recipients =
      (ver?.recipients_snapshot as string[] | undefined) ??
      (doc.intended_recipients as string[]) ??
      [];
    const disp = dispatchMap.get(doc.id as string);

    return {
      stt: idx + 1,
      officialSymbol: (doc.official_symbol as string | null) ?? "Chưa cấp số",
      issuedDate: formatDateVN(doc.issued_date as string | null),
      docTypeLabel:
        OUTGOING_DOC_TYPE_LABELS[doc.doc_type as OutgoingDocType] ??
        (doc.doc_type as string),
      titleSummary: doc.title_summary as string,
      signerName: content?.signer_name || "Chưa xác định",
      recipients: recipients
        .map((r) => r.trim().replace(/;+$/, ""))
        .filter(Boolean)
        .join("; "),
      deliveryAndChannel: `${
        doc.delivery_mode === DELIVERY_MODES.GIAY ? "Bản giấy" : "Điện tử"
      }${disp?.dispatch_channel ? ` (${disp.dispatch_channel})` : ""}`,
      statusLabel:
        OUTGOING_STATUS_LABELS[doc.workflow_status as OutgoingWorkflowStatus] ??
        (doc.workflow_status as string),
    };
  });

  const todayIso = getTodayIsoVN();
  const filteredTasks = visibleTasks.filter((t) => {
    if (statusFilter && t.status !== statusFilter) return false;
    if (hasDateRange) {
      return isIsoDateInRange(
        toVietnamIsoDate(t.internal_deadline_date as string),
        fromDate,
        toDate
      );
    }
    const inc = incomingById.get(t.incoming_document_id as string);
    return !inc || inc.registry_year === year;
  });

  let completedCount = 0;
  let onTimeCompletedCount = 0;
  let overdueOpenCount = 0;
  const deptStatMap = new Map<
    string,
    { departmentName: string; total: number; completed: number; onTime: number; overdue: number }
  >();

  const taskRows: TaskBookRow[] = filteredTasks.map((t, idx) => {
    const inc = incomingById.get(t.incoming_document_id as string);
    const leadName = deptNameMap.get(t.lead_department_id as string) ?? "Bộ phận";
    const coordNames = (t.coordinating_department_ids as string[] | null ?? [])
      .map((id) => deptNameMap.get(id))
      .filter(Boolean)
      .join(", ");

    const deadlineIso = (t.internal_deadline_date as string).slice(0, 10);
    const completedDay = t.completed_at
      ? String(t.completed_at).slice(0, 10)
      : null;

    let timeliness = "Đang theo dõi";
    const deptBucket = deptStatMap.get(t.lead_department_id as string) ?? {
      departmentName: leadName,
      total: 0,
      completed: 0,
      onTime: 0,
      overdue: 0,
    };
    deptBucket.total += 1;

    if (t.status === TASK_STATUSES.HOAN_THANH) {
      completedCount += 1;
      deptBucket.completed += 1;
      if (!completedDay || completedDay <= deadlineIso) {
        onTimeCompletedCount += 1;
        deptBucket.onTime += 1;
        timeliness = "Hoàn thành đúng hạn";
      } else {
        timeliness = "Hoàn thành trễ hạn";
      }
    } else if (deadlineIso < todayIso) {
      overdueOpenCount += 1;
      deptBucket.overdue += 1;
      timeliness = "Đang quá hạn";
    }
    deptStatMap.set(t.lead_department_id as string, deptBucket);

    return {
      stt: idx + 1,
      title: t.title as string,
      sourceDoc: inc
        ? `${inc.official_symbol ?? `Số ${inc.incoming_number ?? "?"}`} — ${inc.summary}`
        : "—",
      leadDepartment: leadName,
      coordinatingDepartments: coordNames || "Không",
      externalDeadline: formatDateVN(t.external_deadline_date as string | null),
      internalDeadline: formatDateVN(t.internal_deadline_date as string),
      statusLabel:
        TASK_STATUS_LABELS[t.status as TaskStatus] ?? (t.status as string),
      timelinessLabel: timeliness,
    };
  });

  const onTimeRatePercent =
    completedCount > 0
      ? Math.round((onTimeCompletedCount / completedCount) * 100)
      : 100;

  return {
    settings: {
      schoolName: settingsRes.data?.school_name ?? "Trường THCS Tân Hải",
      governingBody: settingsRes.data?.governing_body ?? "UBND XÃ TÂN HẢI",
      localityName: settingsRes.data?.locality_name ?? "Tân Hải",
    },
    departments: departments.filter((d) => d.is_active),
    incomingRows,
    outgoingRows,
    taskRows,
    summary: {
      incomingCount: incomingRows.length,
      outgoingCount: outgoingRows.length,
      tasksTotal: taskRows.length,
      tasksCompleted: completedCount,
      tasksOnTime: onTimeCompletedCount,
      tasksOverdue: overdueOpenCount,
      onTimeRatePercent,
    },
    departmentStats: Array.from(deptStatMap.values()),
  };
}
