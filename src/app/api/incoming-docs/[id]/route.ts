import { z } from "zod";
import {
  CONFIDENTIALITY_LEVELS,
  INCOMING_STATUSES,
  URGENCY_LEVELS,
} from "@/constants/statuses";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { scanConfidentialityLocally } from "@/services/security/confidentialityScanner";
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
import { apiError, apiOk } from "@/utils/apiResponse";
import { isValidUuid } from "@/utils/validators";

const patchIncomingSchema = z.object({
  official_symbol: z.string().trim().max(80).optional().nullable(),
  issuing_agency: z.string().trim().min(2).max(200).optional(),
  issued_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  doc_type: z.string().trim().min(2).max(50).optional(),
  summary: z.string().trim().min(3).max(1000).optional(),
  urgency_level: z
    .enum([
      URGENCY_LEVELS.THUONG,
      URGENCY_LEVELS.KHAN,
      URGENCY_LEVELS.THUONG_KHAN,
      URGENCY_LEVELS.HOA_TOC,
    ])
    .optional(),
  confidentiality_level: z
    .enum([
      CONFIDENTIALITY_LEVELS.THUONG,
      CONFIDENTIALITY_LEVELS.MAT,
      CONFIDENTIALITY_LEVELS.TOI_MAT,
      CONFIDENTIALITY_LEVELS.TUYET_MAT,
    ])
    .optional(),
  source_deadline_text: z.string().trim().max(200).optional().nullable(),
  source_deadline_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  missing_appendix_flag: z.boolean().optional(),
  append_appendix_file_ids: z.array(z.string().uuid()).max(20).optional(),
  assign_incoming_number: z.boolean().optional(),
  confirm_extraction_id: z.string().uuid().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError("Mã hồ sơ công văn đến không hợp lệ.", 400);
  }
  const admin = createSupabaseAdminClient();
  const schoolWide = canAccessSchoolWideDocs(auth.ctx);

  const [docRes, rawTasksRes] = await Promise.all([
    admin.from("incoming_documents").select("*").eq("id", id).maybeSingle(),
    admin
      .from("tasks")
      .select(
        "*, lead_department:departments!tasks_lead_department_id_fkey(id, code, name, type), verifier:users!tasks_verifier_user_id_fkey(id, full_name, position_title), directive:approval_directives(id, directive_content, dispatched_at, approved_at)"
      )
      .eq("incoming_document_id", id)
      .order("created_at", { ascending: true }),
  ]);

  const { data: doc, error: docErr } = docRes;
  if (docErr) {
    return apiError(`Lỗi truy vấn hồ sơ: ${docErr.message}`, 500);
  }
  if (!doc) {
    return apiError("Không tìm thấy hồ sơ công văn đến.", 404);
  }

  const allTasks = rawTasksRes.data ?? [];
  const matchingTasks = allTasks.filter((t) => {
    const dir = Array.isArray(t.directive) ? t.directive[0] : t.directive;
    if (!dir?.dispatched_at) return false;
    return (
      t.verifier_user_id === auth.ctx.user.id ||
      (t.cc_user_ids ?? []).includes(auth.ctx.user.id) ||
      auth.ctx.departmentIds.includes(t.lead_department_id) ||
      (t.coordinating_department_ids ?? []).some((deptId: string) =>
        auth.ctx.departmentIds.includes(deptId)
      )
    );
  });

  if (!schoolWide) {
    const canSeeDoc =
      ["DA_CHUYEN_GIAO", "DANG_THUC_HIEN", "HOAN_THANH"].includes(
        doc.workflow_status
      ) && matchingTasks.length > 0;

    if (!canSeeDoc) {
      return apiError(
        "Bạn chưa được phân công hoặc hồ sơ này chưa được Hiệu trưởng chuyển giao.",
        403
      );
    }
  }

  const fileIds = [
    ...(doc.primary_file_id ? [doc.primary_file_id] : []),
    ...(doc.appendix_file_ids ?? []),
  ];

  const [filesRes, extractionsRes, directivesRes, settingsRes] =
    await Promise.all([
      fileIds.length > 0
        ? admin.from("document_files").select("*").in("id", fileIds)
        : Promise.resolve({ data: [] }),
      schoolWide
        ? admin
            .from("document_extractions")
            .select("*")
            .eq("incoming_document_id", id)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
      admin
        .from("approval_directives")
        .select(
          "*, submitter:users!approval_directives_submitted_by_fkey(id, full_name, position_title), approver:users!approval_directives_approved_by_fkey(id, full_name, position_title)"
        )
        .eq("incoming_document_id", id)
        .order("created_at", { ascending: false }),
      admin.from("school_settings").select("*").limit(1).maybeSingle(),
    ]);

  const files = filesRes.data;
  const extractions = extractionsRes.data;
  const directives = directivesRes.data;
  const schoolSettings = settingsRes.data;

  const resolvedAiModel =
    (typeof schoolSettings?.ai_gemini_model === "string" &&
      schoolSettings.ai_gemini_model.trim()) ||
    process.env.GEMINI_MODEL?.trim() ||
    "gemini-4-hydrogen";
  const resolvedThinkingLevel =
    typeof schoolSettings?.ai_thinking_level === "string" &&
    ["low", "medium", "high"].includes(schoolSettings.ai_thinking_level)
      ? (schoolSettings.ai_thinking_level as "low" | "medium" | "high")
      : "medium";

  return apiOk({
    document: doc,
    files: files ?? [],
    extractions: extractions ?? [],
    directives: schoolWide
      ? directives ?? []
      : (directives ?? []).filter((d) => Boolean(d.dispatched_at)),
    tasks: schoolWide ? allTasks : matchingTasks,
    aiConfig: {
      model: resolvedAiModel,
      thinkingLevel: resolvedThinkingLevel,
      allowAi: Boolean(schoolSettings?.allow_ai_for_internal_docs),
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!canRegisterIncomingDocs(auth.ctx)) {
    return apiError("Bạn không có quyền chỉnh sửa hồ sơ công văn đến.", 403);
  }

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError("Mã hồ sơ công văn đến không hợp lệ.", 400);
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = patchIncomingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Dữ liệu cập nhật không hợp lệ.",
      400,
      parsed.error.flatten()
    );
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("incoming_documents")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return apiError("Không tìm thấy hồ sơ công văn đến.", 404);
  }

  const input = parsed.data;
  const updatePayload: Record<string, unknown> = {};

  if (input.official_symbol !== undefined)
    updatePayload.official_symbol = input.official_symbol || null;
  if (input.issuing_agency !== undefined)
    updatePayload.issuing_agency = input.issuing_agency;
  if (input.issued_date !== undefined)
    updatePayload.issued_date = input.issued_date || null;
  if (input.doc_type !== undefined) updatePayload.doc_type = input.doc_type;
  if (input.summary !== undefined) updatePayload.summary = input.summary;
  if (input.urgency_level !== undefined)
    updatePayload.urgency_level = input.urgency_level;
  if (input.source_deadline_text !== undefined)
    updatePayload.source_deadline_text = input.source_deadline_text || null;
  if (input.source_deadline_date !== undefined)
    updatePayload.source_deadline_date = input.source_deadline_date || null;
  if (input.missing_appendix_flag !== undefined)
    updatePayload.missing_appendix_flag = input.missing_appendix_flag;

  if (input.confidentiality_level !== undefined) {
    updatePayload.confidentiality_level = input.confidentiality_level;
    const scan = scanConfidentialityLocally({
      selectedLevel: input.confidentiality_level,
      filename: input.summary ?? existing.summary,
    });
    if (scan.isAiBlocked) {
      updatePayload.is_ai_blocked = true;
    }
  }

  let unattachedAppendixIds: string[] = [];
  if (
    input.append_appendix_file_ids &&
    input.append_appendix_file_ids.length > 0
  ) {
    const fileCheck = await validateAttachableDocumentFiles({
      admin,
      fileIds: input.append_appendix_file_ids,
      actorId: auth.ctx.user.id,
      targetEntityType: "incoming_documents",
      targetEntityId: id,
    });
    if (!fileCheck.ok) {
      return apiError(fileCheck.error, fileCheck.status);
    }
    unattachedAppendixIds = fileCheck.unattachedIds;

    const mergedIds = Array.from(
      new Set([
        ...(existing.appendix_file_ids ?? []),
        ...input.append_appendix_file_ids,
      ])
    );
    updatePayload.appendix_file_ids = mergedIds;
    if (input.missing_appendix_flag === undefined) {
      updatePayload.missing_appendix_flag = false;
    }
  }

  if (input.assign_incoming_number && !existing.incoming_number) {
    updatePayload.incoming_number = await allocateIncomingNumber(
      admin,
      existing.registry_year
    );
    if (existing.workflow_status === INCOMING_STATUSES.HANG_DOI) {
      updatePayload.workflow_status = INCOMING_STATUSES.DA_DANG_KY;
    }
  }

  if (input.confirm_extraction_id) {
    await admin
      .from("document_extractions")
      .update({ is_confirmed_by_clerk: true })
      .eq("id", input.confirm_extraction_id)
      .eq("incoming_document_id", id);
  }

  let updatedDoc = existing;
  if (Object.keys(updatePayload).length > 0) {
    const { data: saved, error: updErr } = await admin
      .from("incoming_documents")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (updErr || !saved) {
      return apiError(
        `Không thể cập nhật hồ sơ: ${updErr?.message ?? "Lỗi DB"}`,
        500
      );
    }
    updatedDoc = saved;
  }

  if (unattachedAppendixIds.length > 0) {
    await bindValidatedDocumentFiles({
      admin,
      fileIds: unattachedAppendixIds,
      targetEntityType: "incoming_documents",
      targetEntityId: id,
    });
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "UPDATE_INCOMING_DOC",
    entityType: "incoming_documents",
    entityId: id,
    metadata: updatePayload,
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk({ document: updatedDoc });
}
