import { z } from "zod";
import { ROLE_CODES } from "@/constants/roles";
import {
  CONFIDENTIALITY_LEVELS,
  INCOMING_STATUSES,
  URGENCY_LEVELS,
  type ConfidentialityLevel,
  type UrgencyLevel,
} from "@/constants/statuses";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import {
  extractDocumentTextSnippet,
  scanConfidentialityLocally,
} from "@/services/security/confidentialityScanner";
import { createInAppNotifications } from "@/services/security/notificationService";
import {
  bindValidatedDocumentFiles,
  validateAttachableDocumentFiles,
} from "@/services/security/fileOwnership";
import {
  canAccessSchoolWideDocs,
  canRegisterIncomingDocs,
} from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { allocateIncomingNumber } from "@/services/supabase/incomingNumberService";
import { downloadPrivateDocumentBuffer } from "@/services/supabase/storageService";
import { apiError, apiOk } from "@/utils/apiResponse";
import {
  calculateDuePresentAt,
  isIsoDateInRange,
  toVietnamIsoDate,
} from "@/utils/dateVietnam";

const createIncomingSchema = z.object({
  issuing_agency: z.string().trim().min(2, "Cần nhập cơ quan ban hành").max(200),
  summary: z.string().trim().min(3, "Cần nhập trích yếu văn bản").max(1000),
  official_symbol: z.string().trim().max(80).optional().nullable(),
  issued_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  doc_type: z.string().trim().min(2).max(50).default("CONG_VAN"),
  urgency_level: z
    .enum([
      URGENCY_LEVELS.THUONG,
      URGENCY_LEVELS.KHAN,
      URGENCY_LEVELS.THUONG_KHAN,
      URGENCY_LEVELS.HOA_TOC,
    ])
    .default(URGENCY_LEVELS.THUONG),
  confidentiality_level: z
    .enum([
      CONFIDENTIALITY_LEVELS.THUONG,
      CONFIDENTIALITY_LEVELS.MAT,
      CONFIDENTIALITY_LEVELS.TOI_MAT,
      CONFIDENTIALITY_LEVELS.TUYET_MAT,
    ])
    .default(CONFIDENTIALITY_LEVELS.THUONG),
  receive_channel: z
    .enum(["GIAY", "EMAIL", "TRUC_LIEN_THONG_THU_CONG"])
    .default("GIAY"),
  source_deadline_text: z.string().trim().max(200).optional().nullable(),
  source_deadline_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  missing_appendix_flag: z.boolean().default(false),
  primary_file_id: z.string().uuid().optional().nullable(),
  appendix_file_ids: z.array(z.string().uuid()).max(20).default([]),
  duplicate_resolution_reason: z.string().trim().max(500).optional().nullable(),
  present_immediately: z.boolean().default(false),
  save_to_queue_only: z.boolean().default(false),
  proposed_directive_content: z.string().trim().max(2000).optional().nullable(),
});

export async function GET(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status") ?? "";
  const urgencyFilter = searchParams.get("urgency") ?? "";
  const searchFilter = (searchParams.get("search") ?? "").trim().toLowerCase();
  const yearParam = Number(searchParams.get("year") || new Date().getFullYear());
  const fromDate = searchParams.get("fromDate")?.trim() || undefined;
  const toDate = searchParams.get("toDate")?.trim() || undefined;

  if (
    (fromDate && !/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) ||
    (toDate && !/^\d{4}-\d{2}-\d{2}$/.test(toDate))
  ) {
    return apiError("Khoảng ngày lọc không đúng định dạng YYYY-MM-DD.", 400);
  }
  if (fromDate && toDate && fromDate > toDate) {
    return apiError("Từ ngày không được lớn hơn Đến ngày.", 400);
  }

  const admin = createSupabaseAdminClient();
  const schoolWide = canAccessSchoolWideDocs(auth.ctx);

  let allowedIncomingIds: string[] | null = null;
  if (!schoolWide) {
    // Nghiệm thu 1: Bộ phận chỉ xem được văn bản sau khi đã Chuyển giao và thuộc phạm vi nhiệm vụ của mình
    const { data: tasks, error: taskErr } = await admin
      .from("tasks")
      .select(
        "incoming_document_id, lead_department_id, coordinating_department_ids, cc_user_ids, verifier_user_id, directive:approval_directives(dispatched_at)"
      );

    if (taskErr) {
      return apiError(`Lỗi kiểm tra phạm vi hồ sơ: ${taskErr.message}`, 500);
    }

    const matchedIds = new Set<string>();
    for (const t of tasks ?? []) {
      const directive = Array.isArray(t.directive)
        ? t.directive[0]
        : t.directive;
      if (!directive?.dispatched_at) continue;

      const isRelevant =
        t.verifier_user_id === auth.ctx.user.id ||
        (t.cc_user_ids ?? []).includes(auth.ctx.user.id) ||
        auth.ctx.departmentIds.includes(t.lead_department_id) ||
        (t.coordinating_department_ids ?? []).some((id: string) =>
          auth.ctx.departmentIds.includes(id)
        );
      if (isRelevant) {
        matchedIds.add(t.incoming_document_id);
      }
    }
    allowedIncomingIds = Array.from(matchedIds);
    if (allowedIncomingIds.length === 0) {
      return apiOk({
        items: [],
        stats: { urgentPending: 0, waitingApproval: 0, overduePresent: 0, total: 0 },
      });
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
    return apiError(`Không tải được danh sách công văn đến: ${error.message}`, 500);
  }

  const allItems = (docs ?? []).filter((d) =>
    isIsoDateInRange(toVietnamIsoDate(d.received_at), fromDate, toDate)
  );
  const nowMs = Date.now();
  const stats = {
    urgentPending: allItems.filter(
      (d) =>
        d.urgency_level !== URGENCY_LEVELS.THUONG &&
        ![
          INCOMING_STATUSES.HOAN_THANH,
          INCOMING_STATUSES.CHI_DE_BIET_KET_THUC,
        ].includes(d.workflow_status)
    ).length,
    waitingApproval: allItems.filter(
      (d) => d.workflow_status === INCOMING_STATUSES.CHO_DUYET
    ).length,
    overduePresent: allItems.filter((d) => {
      if (
        ![
          INCOMING_STATUSES.HANG_DOI,
          INCOMING_STATUSES.DA_DANG_KY,
          INCOMING_STATUSES.YEU_CAU_BO_SUNG,
        ].includes(d.workflow_status)
      ) {
        return false;
      }
      const dueIso = calculateDuePresentAt(d.received_at, d.urgency_level as UrgencyLevel);
      return new Date(dueIso).getTime() < nowMs;
    }).length,
    total: allItems.length,
  };

  const filtered = allItems.filter((d) => {
    if (statusFilter && d.workflow_status !== statusFilter) return false;
    if (urgencyFilter && d.urgency_level !== urgencyFilter) return false;
    if (searchFilter) {
      const hay = `${d.incoming_number ?? ""} ${d.official_symbol ?? ""} ${d.issuing_agency} ${d.summary}`.toLowerCase();
      if (!hay.includes(searchFilter)) return false;
    }
    return true;
  });

  const latestExtractionByDocId = new Map<string, unknown>();
  if (schoolWide && filtered.length > 0) {
    const docIds = filtered.map((d) => d.id as string);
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

  const enrichedItems = filtered.map((d) => ({
    ...d,
    latest_extraction: schoolWide
      ? latestExtractionByDocId.get(d.id as string) ?? null
      : null,
  }));

  return apiOk({ items: enrichedItems, stats });
}

export async function POST(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!canRegisterIncomingDocs(auth.ctx)) {
    return apiError(
      "Chỉ Văn thư hoặc Ban Giám hiệu mới được quyền tiếp nhận và đăng ký công văn đến.",
      403
    );
  }

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = createIncomingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Dữ liệu tiếp nhận công văn chưa hợp lệ.",
      400,
      parsed.error.flatten()
    );
  }

  const data = parsed.data;
  const admin = createSupabaseAdminClient();
  const currentYear = new Date().getFullYear();

  const requestedFileIds = [
    ...(data.primary_file_id ? [data.primary_file_id] : []),
    ...data.appendix_file_ids,
  ];
  const fileCheck = await validateAttachableDocumentFiles({
    admin,
    fileIds: requestedFileIds,
    actorId: auth.ctx.user.id,
    targetEntityType: "incoming_documents",
    targetEntityId: null,
  });
  if (!fileCheck.ok) {
    return apiError(fileCheck.error, fileCheck.status);
  }

  // Kiểm tra nghi trùng theo SHA-256 của tệp chính hoặc Số/ký hiệu + Cơ quan ban hành
  let duplicateMatch: {
    id: string;
    incoming_number: number | null;
    official_symbol: string | null;
    issuing_agency: string;
    summary: string;
    reason: string;
  } | null = null;

  let primaryFileRow: {
    id: string;
    bucket_path: string;
    original_filename: string;
    mime_type: string;
    sha256_hash: string;
  } | null = null;

  if (data.primary_file_id) {
    const { data: pf } = await admin
      .from("document_files")
      .select("id, bucket_path, original_filename, mime_type, sha256_hash")
      .eq("id", data.primary_file_id)
      .maybeSingle();

    if (!pf) {
      return apiError("Không tìm thấy tệp chính vừa tải lên.", 404);
    }
    primaryFileRow = pf;

    const { data: sameHashFiles } = await admin
      .from("document_files")
      .select("id, owner_entity_id")
      .eq("sha256_hash", pf.sha256_hash)
      .eq("owner_entity_type", "incoming_documents")
      .neq("id", pf.id)
      .limit(1);

    const existingOwnerId = sameHashFiles?.[0]?.owner_entity_id;
    if (existingOwnerId) {
      const { data: existingDoc } = await admin
        .from("incoming_documents")
        .select("id, incoming_number, official_symbol, issuing_agency, summary")
        .eq("id", existingOwnerId)
        .maybeSingle();
      if (existingDoc) {
        duplicateMatch = {
          ...existingDoc,
          reason: "Trùng mã băm nội dung tệp (SHA-256) với công văn đã tiếp nhận.",
        };
      }
    }
  }

  if (!duplicateMatch && data.official_symbol) {
    const { data: sameSymbolDoc } = await admin
      .from("incoming_documents")
      .select("id, incoming_number, official_symbol, issuing_agency, summary")
      .eq("registry_year", currentYear)
      .ilike("official_symbol", data.official_symbol)
      .ilike("issuing_agency", data.issuing_agency)
      .limit(1)
      .maybeSingle();

    if (sameSymbolDoc) {
      duplicateMatch = {
        ...sameSymbolDoc,
        reason: "Trùng Số/ký hiệu và Cơ quan ban hành trong năm hiện tại.",
      };
    }
  }

  if (duplicateMatch && !data.duplicate_resolution_reason) {
    return apiError(
      `Phát hiện công văn nghi trùng (${duplicateMatch.reason}). Vui lòng xác nhận lý do tiếp nhận nếu đây là bản cập nhật/bổ sung hợp lệ.`,
      409,
      { duplicate_suspected: duplicateMatch }
    );
  }

  // Chốt chặn độ Mật 2 lớp khi tiếp nhận
  let rawSnippet = data.summary;
  if (primaryFileRow) {
    try {
      const buf = await downloadPrivateDocumentBuffer(primaryFileRow.bucket_path);
      rawSnippet = `${data.summary}\n${extractDocumentTextSnippet(buf, primaryFileRow.mime_type)}`;
    } catch {
      // Ignore read failure; continue with filename + summary scan
    }
  }

  const scan = scanConfidentialityLocally({
    selectedLevel: data.confidentiality_level as ConfidentialityLevel,
    filename: primaryFileRow?.original_filename ?? data.summary,
    rawTextSnippet: rawSnippet,
  });

  let nextWorkflowStatus: string = INCOMING_STATUSES.DA_DANG_KY;
  if (data.present_immediately) {
    nextWorkflowStatus = INCOMING_STATUSES.CHO_DUYET;
  } else if (data.save_to_queue_only) {
    nextWorkflowStatus = INCOMING_STATUSES.HANG_DOI;
  }

  let incomingNumber: number | null = null;
  if (nextWorkflowStatus !== INCOMING_STATUSES.HANG_DOI) {
    incomingNumber = await allocateIncomingNumber(admin, currentYear);
  }

  const receivedAtIso = new Date().toISOString();
  const { data: createdDoc, error: insertErr } = await admin
    .from("incoming_documents")
    .insert({
      registry_year: currentYear,
      incoming_number: incomingNumber,
      official_symbol: data.official_symbol || null,
      issuing_agency: data.issuing_agency,
      issued_date: data.issued_date || null,
      doc_type: data.doc_type,
      summary: data.summary,
      urgency_level: data.urgency_level,
      confidentiality_level: data.confidentiality_level,
      is_ai_blocked: scan.isAiBlocked,
      receive_channel: data.receive_channel,
      received_at: receivedAtIso,
      duplicate_suspected_of_id: duplicateMatch?.id ?? null,
      duplicate_resolution_reason: data.duplicate_resolution_reason || null,
      missing_appendix_flag: data.missing_appendix_flag,
      source_deadline_text: data.source_deadline_text || null,
      source_deadline_date: data.source_deadline_date || null,
      primary_file_id: data.primary_file_id ?? null,
      appendix_file_ids: data.appendix_file_ids,
      workflow_status: nextWorkflowStatus,
      registered_by: auth.ctx.user.id,
    })
    .select("*")
    .single();

  if (insertErr || !createdDoc) {
    return apiError(
      `Không tạo được hồ sơ công văn đến: ${insertErr?.message ?? "Lỗi DB"}`,
      500
    );
  }

  if (fileCheck.unattachedIds.length > 0) {
    await bindValidatedDocumentFiles({
      admin,
      fileIds: fileCheck.unattachedIds,
      targetEntityType: "incoming_documents",
      targetEntityId: createdDoc.id,
    });
  }

  if (data.present_immediately) {
    const { data: settings } = await admin
      .from("school_settings")
      .select("working_days")
      .limit(1)
      .maybeSingle();

    const duePresentAt = calculateDuePresentAt(
      receivedAtIso,
      data.urgency_level as UrgencyLevel,
      settings?.working_days ?? [1, 2, 3, 4, 5]
    );

    await admin.from("approval_directives").insert({
      incoming_document_id: createdDoc.id,
      submitted_by: auth.ctx.user.id,
      submitted_at: receivedAtIso,
      due_present_at: duePresentAt,
      is_late_presentation: false,
      directive_content: data.proposed_directive_content || null,
    });

    const { data: bghRoles } = await admin
      .from("user_role_assignments")
      .select("user_id")
      .in("role_code", [ROLE_CODES.HIEU_TRUONG, ROLE_CODES.PHO_HIEU_TRUONG])
      .eq("is_active", true);

    await createInAppNotifications(
      (bghRoles ?? []).map((r) => ({
        userId: r.user_id,
        type:
          data.urgency_level !== URGENCY_LEVELS.THUONG
            ? "HO_SO_KHAN"
            : "VIEC_MOI",
        title:
          data.urgency_level !== URGENCY_LEVELS.THUONG
            ? `Hồ sơ KHẨN trình duyệt: ${data.summary.slice(0, 80)}`
            : `Phiếu trình công văn mới: ${data.summary.slice(0, 80)}`,
        body: `Cơ quan ban hành: ${data.issuing_agency}. Mời Lãnh đạo xem và phê duyệt chỉ đạo.`,
        targetUrl: "/ho-so-cho-duyet",
      }))
    );
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: data.present_immediately
      ? "REGISTER_AND_PRESENT_INCOMING_DOC"
      : "CREATE_INCOMING_DOC",
    entityType: "incoming_documents",
    entityId: createdDoc.id,
    metadata: {
      incoming_number: incomingNumber,
      urgency_level: data.urgency_level,
      is_ai_blocked: scan.isAiBlocked,
      duplicate_suspected_of_id: duplicateMatch?.id ?? null,
    },
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk({ document: createdDoc, securityScan: scan }, 201);
}
