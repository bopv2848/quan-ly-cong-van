import { OUTGOING_STATUSES } from "@/constants/statuses";
import { createOutgoingSchema } from "@/features/outgoing-docs/outgoingSchemas";
import { hydrateOutgoingDocuments } from "@/features/outgoing-docs/outgoingServerHelpers";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import {
  bindValidatedDocumentFiles,
  validateAttachableDocumentFiles,
} from "@/services/security/fileOwnership";
import { canAccessSchoolWideDocs } from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import type { OutgoingDocument } from "@/types/domain.types";
import { apiError, apiOk } from "@/utils/apiResponse";
import { buildDefaultContentJson } from "@/utils/nd30FormatRules";

export async function GET(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status")?.trim() || "";
  const docTypeFilter = searchParams.get("doc_type")?.trim() || "";
  const queryText = searchParams.get("q")?.trim() || "";
  const awaitingApproval = searchParams.get("awaiting_approval") === "1";

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("outgoing_documents")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(120);

  if (!canAccessSchoolWideDocs(auth.ctx)) {
    const uid = auth.ctx.user.id;
    query = query.or(
      `created_by.eq.${uid},content_reviewer_id.eq.${uid},format_reviewer_id.eq.${uid},approver_id.eq.${uid}`
    );
  }

  if (awaitingApproval) {
    query = query.in("workflow_status", [
      OUTGOING_STATUSES.CHO_DUYET,
      OUTGOING_STATUSES.CHO_RA_SOAT,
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

  const { data: rawDocs, error } = await query;
  if (error) {
    return apiError(`Không tải được danh sách công văn đi: ${error.message}`, 500);
  }

  const hydrated = await hydrateOutgoingDocuments(
    admin,
    (rawDocs ?? []) as OutgoingDocument[]
  );

  return apiOk({ documents: hydrated });
}

export async function POST(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = createOutgoingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Dữ liệu tạo công văn đi không hợp lệ.",
      400,
      parsed.error.flatten()
    );
  }

  const input = parsed.data;
  const admin = createSupabaseAdminClient();
  const ipAddress = extractRequestIp(request.headers);

  const allFileIds = [
    ...(input.draft_file_id ? [input.draft_file_id] : []),
    ...input.appendix_file_ids,
  ];
  const fileCheck = await validateAttachableDocumentFiles({
    admin,
    fileIds: allFileIds,
    actorId: auth.ctx.user.id,
    targetEntityType: "outgoing_documents",
    targetEntityId: null,
  });
  if (!fileCheck.ok) {
    return apiError(fileCheck.error, fileCheck.status);
  }

  const [{ data: template }, { data: settings }] = await Promise.all([
    admin
      .from("document_templates")
      .select("id, body_template")
      .eq("doc_type", input.doc_type)
      .maybeSingle(),
    admin
      .from("school_settings")
      .select("school_name, governing_body, locality_name")
      .limit(1)
      .maybeSingle(),
  ]);

  const defaultContent = buildDefaultContentJson({
    docType: input.doc_type,
    governingBody: settings?.governing_body ?? "UBND XÃ TÂN HẢI",
    schoolName: settings?.school_name ?? "Trường THCS Tân Hải",
    localityName: settings?.locality_name ?? "Tân Hải",
    titleSummary: input.title_summary,
    bodyTemplate: template?.body_template,
  });

  const mergedContent = input.content_json
    ? {
        ...defaultContent,
        ...input.content_json,
        body_paragraphs:
          input.content_json.body_paragraphs.length > 0
            ? input.content_json.body_paragraphs
            : defaultContent.body_paragraphs,
      }
    : defaultContent;

  const { data: createdDoc, error: createDocErr } = await admin
    .from("outgoing_documents")
    .insert({
      linked_incoming_id: input.linked_incoming_id ?? null,
      linked_task_id: input.linked_task_id ?? null,
      doc_type: input.doc_type,
      template_id: template?.id ?? null,
      title_summary: input.title_summary,
      intended_recipients: input.intended_recipients,
      delivery_mode: input.delivery_mode,
      content_reviewer_id: input.content_reviewer_id ?? null,
      format_reviewer_id: input.format_reviewer_id ?? null,
      approver_id: input.approver_id ?? null,
      workflow_status: OUTGOING_STATUSES.NHAP,
      amendment_type: input.amendment_type,
      related_outgoing_id: input.related_outgoing_id ?? null,
      created_by: auth.ctx.user.id,
    })
    .select("*")
    .single();

  if (createDocErr || !createdDoc) {
    return apiError(
      `Không tạo được hồ sơ công văn đi: ${createDocErr?.message ?? "Lỗi DB"}`,
      500
    );
  }

  const { data: v1, error: v1Err } = await admin
    .from("outgoing_versions")
    .insert({
      outgoing_document_id: createdDoc.id,
      version_number: 1,
      content_json: mergedContent,
      draft_file_id: input.draft_file_id ?? null,
      appendix_file_ids: input.appendix_file_ids,
      recipients_snapshot: input.intended_recipients,
      created_by: auth.ctx.user.id,
    })
    .select("*")
    .single();

  if (v1Err || !v1) {
    await admin.from("outgoing_documents").delete().eq("id", createdDoc.id);
    return apiError(
      `Không khởi tạo được phiên bản dự thảo v1: ${v1Err?.message ?? "Lỗi DB"}`,
      500
    );
  }

  const { data: updatedDoc } = await admin
    .from("outgoing_documents")
    .update({ current_version_id: v1.id })
    .eq("id", createdDoc.id)
    .select("*")
    .single();

  if (fileCheck.unattachedIds.length > 0) {
    await bindValidatedDocumentFiles({
      admin,
      fileIds: fileCheck.unattachedIds,
      targetEntityType: "outgoing_documents",
      targetEntityId: createdDoc.id as string,
    });
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "CREATE_OUTGOING_DOC",
    entityType: "outgoing_documents",
    entityId: createdDoc.id as string,
    versionNumber: 1,
    metadata: {
      doc_type: input.doc_type,
      amendment_type: input.amendment_type,
      linked_incoming_id: input.linked_incoming_id ?? null,
      linked_task_id: input.linked_task_id ?? null,
    },
    ipAddress,
  });

  return apiOk({ document: updatedDoc ?? createdDoc, version: v1 }, 201);
}
