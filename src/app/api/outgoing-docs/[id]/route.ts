import {
  OUTGOING_STATUSES,
  VERSION_APPROVAL_STATUSES,
} from "@/constants/statuses";
import { patchOutgoingSchema } from "@/features/outgoing-docs/outgoingSchemas";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import {
  bindValidatedDocumentFiles,
  validateAttachableDocumentFiles,
} from "@/services/security/fileOwnership";
import {
  canAccessOutgoingDocument,
  canAccessSchoolWideDocs,
} from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import type {
  OutgoingContentJson,
  OutgoingVersion,
} from "@/types/domain.types";
import { apiError, apiOk } from "@/utils/apiResponse";
import { detectMaterialDraftChange } from "@/utils/nd30FormatRules";
import { isValidUuid } from "@/utils/validators";

const LOCKED_FINAL_STATUSES: string[] = [
  OUTGOING_STATUSES.DA_CAP_SO,
  OUTGOING_STATUSES.DA_PHAT_HANH,
  OUTGOING_STATUSES.GUI_THAT_BAI,
  OUTGOING_STATUSES.DA_LUU,
];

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
    return apiError("Mã hồ sơ công văn đi không hợp lệ.", 400);
  }

  const admin = createSupabaseAdminClient();
  const { data: doc, error: docErr } = await admin
    .from("outgoing_documents")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (docErr) {
    return apiError(`Lỗi truy vấn hồ sơ công văn đi: ${docErr.message}`, 500);
  }
  if (!doc) {
    return apiError("Không tìm thấy hồ sơ công văn đi.", 404);
  }

  if (!canAccessOutgoingDocument(auth.ctx, doc)) {
    return apiError(
      "Bạn không có quyền truy cập hồ sơ công văn đi này.",
      403
    );
  }

  const [
    versionsRes,
    dispatchesRes,
    filesRes,
    incomingRes,
    relatedRes,
    amendmentsRes,
    settingsRes,
  ] = await Promise.all([
    admin
      .from("outgoing_versions")
      .select("*")
      .eq("outgoing_document_id", id)
      .order("version_number", { ascending: false }),
    admin
      .from("outgoing_dispatches")
      .select("*")
      .eq("outgoing_document_id", id)
      .order("created_at", { ascending: false }),
    admin
      .from("document_files")
      .select("*")
      .eq("owner_entity_type", "outgoing_documents")
      .eq("owner_entity_id", id)
      .order("created_at", { ascending: true }),
    doc.linked_incoming_id
      ? admin
          .from("incoming_documents")
          .select("id, incoming_number, official_symbol, summary, issuing_agency")
          .eq("id", doc.linked_incoming_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    doc.related_outgoing_id
      ? admin
          .from("outgoing_documents")
          .select("id, official_symbol, title_summary, amendment_type, issued_date")
          .eq("id", doc.related_outgoing_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    admin
      .from("outgoing_documents")
      .select("id, official_symbol, title_summary, amendment_type, workflow_status, created_at")
      .eq("related_outgoing_id", id)
      .order("created_at", { ascending: false }),
    admin
      .from("school_settings")
      .select(
        "school_name, governing_body, locality_name, school_symbol_code, outgoing_numbering_mode, allow_ai_for_internal_docs"
      )
      .limit(1)
      .maybeSingle(),
  ]);

  const versions = (versionsRes.data ?? []) as OutgoingVersion[];
  const dispatches = dispatchesRes.data ?? [];

  const userIds = Array.from(
    new Set(
      [
        doc.created_by,
        doc.content_reviewer_id,
        doc.format_reviewer_id,
        doc.approver_id,
        ...versions.flatMap((v) => [v.created_by, v.approved_by]),
        ...dispatches.flatMap((dp) => [dp.signed_verified_by, dp.dispatched_by]),
      ].filter((uid): uid is string => Boolean(uid))
    )
  );

  const { data: usersList } =
    userIds.length > 0
      ? await admin
          .from("users")
          .select("id, full_name, position_title")
          .in("id", userIds)
      : { data: [] };

  const userMap = new Map(
    (usersList ?? []).map((u) => [u.id as string, u])
  );

  return apiOk({
    document: {
      ...doc,
      creator: userMap.get(doc.created_by as string) ?? null,
      content_reviewer: doc.content_reviewer_id
        ? userMap.get(doc.content_reviewer_id as string) ?? null
        : null,
      format_reviewer: doc.format_reviewer_id
        ? userMap.get(doc.format_reviewer_id as string) ?? null
        : null,
      approver: doc.approver_id
        ? userMap.get(doc.approver_id as string) ?? null
        : null,
      linked_incoming: incomingRes.data ?? null,
      related_outgoing: relatedRes.data ?? null,
    },
    versions: versions.map((v) => ({
      ...v,
      creator: userMap.get(v.created_by) ?? null,
      approver: v.approved_by ? userMap.get(v.approved_by) ?? null : null,
    })),
    dispatches: dispatches.map((dp) => ({
      ...dp,
      signed_verifier: dp.signed_verified_by
        ? userMap.get(dp.signed_verified_by as string) ?? null
        : null,
      dispatcher: dp.dispatched_by
        ? userMap.get(dp.dispatched_by as string) ?? null
        : null,
    })),
    files: filesRes.data ?? [],
    amendments: amendmentsRes.data ?? [],
    settings: settingsRes.data,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError("Mã hồ sơ công văn đi không hợp lệ.", 400);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = patchOutgoingSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Dữ liệu cập nhật dự thảo không hợp lệ.",
      400,
      parsed.error.flatten()
    );
  }

  const admin = createSupabaseAdminClient();
  const ipAddress = extractRequestIp(request.headers);

  const { data: doc, error: docErr } = await admin
    .from("outgoing_documents")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (docErr || !doc) {
    return apiError("Không tìm thấy hồ sơ công văn đi.", 404);
  }

  if (
    doc.created_by !== auth.ctx.user.id &&
    !canAccessSchoolWideDocs(auth.ctx)
  ) {
    return apiError(
      "Chỉ người soạn thảo hoặc Văn thư/Ban Giám hiệu mới được chỉnh sửa dự thảo.",
      403
    );
  }

  if (LOCKED_FINAL_STATUSES.includes(doc.workflow_status)) {
    return apiError(
      "Văn bản đã được cấp số hoặc phát hành, không thể sửa dự thảo. Nếu cần chỉnh sửa, hãy tạo văn bản Đính chính hoặc Thay thế.",
      409
    );
  }

  const input = parsed.data;
  const allFileIds = [
    ...(input.draft_file_id ? [input.draft_file_id] : []),
    ...(input.appendix_file_ids ?? []),
  ];
  const fileCheck = await validateAttachableDocumentFiles({
    admin,
    fileIds: allFileIds,
    actorId: auth.ctx.user.id,
    targetEntityType: "outgoing_documents",
    targetEntityId: id,
  });
  if (!fileCheck.ok) {
    return apiError(fileCheck.error, fileCheck.status);
  }

  const { data: currentVersion } = await admin
    .from("outgoing_versions")
    .select("*")
    .eq("id", doc.current_version_id)
    .maybeSingle();

  if (!currentVersion) {
    return apiError("Không tìm thấy phiên bản dự thảo hiện tại.", 404);
  }

  const nextTitle = input.title_summary ?? (doc.title_summary as string);
  const nextRecipients =
    input.intended_recipients ??
    (currentVersion.recipients_snapshot as string[]) ??
    [];
  const nextContent: OutgoingContentJson = input.content_json
    ? input.content_json
    : (currentVersion.content_json as OutgoingContentJson);
  const nextDraftFileId =
    input.draft_file_id !== undefined
      ? input.draft_file_id
      : (currentVersion.draft_file_id as string | null);
  const nextAppendixIds =
    input.appendix_file_ids !== undefined
      ? input.appendix_file_ids
      : ((currentVersion.appendix_file_ids as string[]) ?? []);

  const isCurrentlyApproved =
    doc.workflow_status === OUTGOING_STATUSES.DA_DUYET_BAN_THAO ||
    doc.workflow_status === OUTGOING_STATUSES.DA_KY ||
    currentVersion.approval_status === VERSION_APPROVAL_STATUSES.APPROVED;

  const hasMaterialChange = detectMaterialDraftChange(
    {
      titleSummary: doc.title_summary as string,
      content: currentVersion.content_json as OutgoingContentJson,
      draftFileId: (currentVersion.draft_file_id as string | null) ?? null,
      appendixFileIds: (currentVersion.appendix_file_ids as string[]) ?? [],
      recipients: (currentVersion.recipients_snapshot as string[]) ?? [],
    },
    {
      titleSummary: nextTitle,
      content: nextContent,
      draftFileId: nextDraftFileId,
      appendixFileIds: nextAppendixIds,
      recipients: nextRecipients,
    }
  );

  // Nghiệm thu 3: Nếu sửa nội dung / tệp / phụ lục / nơi nhận trên bản Đã duyệt -> Khóa cứng bản cũ & tự sinh v+1
  if (isCurrentlyApproved && hasMaterialChange) {
    const { data: maxVerRow } = await admin
      .from("outgoing_versions")
      .select("version_number")
      .eq("outgoing_document_id", id)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVerNumber = ((maxVerRow?.version_number as number) ?? 1) + 1;

    await admin
      .from("outgoing_versions")
      .update({
        approval_status: VERSION_APPROVAL_STATUSES.SUPERSEDED_LOCKED,
      })
      .eq("id", currentVersion.id);

    const { data: newVer, error: newVerErr } = await admin
      .from("outgoing_versions")
      .insert({
        outgoing_document_id: id,
        version_number: nextVerNumber,
        content_json: nextContent,
        draft_file_id: nextDraftFileId,
        appendix_file_ids: nextAppendixIds,
        recipients_snapshot: nextRecipients,
        created_by: auth.ctx.user.id,
      })
      .select("*")
      .single();

    if (newVerErr || !newVer) {
      return apiError(
        `Không tạo được phiên bản mới v${nextVerNumber}: ${newVerErr?.message ?? "Lỗi DB"}`,
        500
      );
    }

    const { data: updatedDoc, error: updDocErr } = await admin
      .from("outgoing_documents")
      .update({
        title_summary: nextTitle,
        delivery_mode: input.delivery_mode ?? doc.delivery_mode,
        intended_recipients: nextRecipients,
        content_reviewer_id:
          input.content_reviewer_id !== undefined
            ? input.content_reviewer_id
            : doc.content_reviewer_id,
        format_reviewer_id:
          input.format_reviewer_id !== undefined
            ? input.format_reviewer_id
            : doc.format_reviewer_id,
        approver_id:
          input.approver_id !== undefined
            ? input.approver_id
            : doc.approver_id,
        current_version_id: newVer.id,
        approved_version_id: null,
        workflow_status: OUTGOING_STATUSES.NHAP,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (updDocErr) {
      return apiError(`Lỗi cập nhật hồ sơ: ${updDocErr.message}`, 500);
    }

    if (fileCheck.unattachedIds.length > 0) {
      await bindValidatedDocumentFiles({
        admin,
        fileIds: fileCheck.unattachedIds,
        targetEntityType: "outgoing_documents",
        targetEntityId: id,
      });
    }

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: "SUPERSEDE_OUTGOING_VERSION",
      entityType: "outgoing_documents",
      entityId: id,
      versionNumber: nextVerNumber,
      reason: `Chỉnh sửa bản đã duyệt v${currentVersion.version_number}; khóa bản cũ và tạo v${nextVerNumber}.`,
      metadata: {
        locked_version_id: currentVersion.id,
        new_version_id: newVer.id,
      },
      ipAddress,
    });

    return apiOk({
      document: updatedDoc,
      version: newVer,
      superseded: true,
      lockedVersionNumber: currentVersion.version_number,
    });
  }

  // Cập nhật trực tiếp trên phiên bản hiện tại (NHAP / TRA_LAI / CHO_RA_SOAT)
  const { data: updatedVer, error: updVerErr } = await admin
    .from("outgoing_versions")
    .update({
      content_json: nextContent,
      draft_file_id: nextDraftFileId,
      appendix_file_ids: nextAppendixIds,
      recipients_snapshot: nextRecipients,
      ...(hasMaterialChange
        ? {
            content_review_status: "PENDING",
            format_review_status: "PENDING",
            approval_status: VERSION_APPROVAL_STATUSES.PENDING,
          }
        : {}),
    })
    .eq("id", currentVersion.id)
    .select("*")
    .single();

  if (updVerErr) {
    return apiError(`Lỗi lưu nội dung phiên bản: ${updVerErr.message}`, 500);
  }

  const { data: updatedDoc, error: updDocErr } = await admin
    .from("outgoing_documents")
    .update({
      title_summary: nextTitle,
      delivery_mode: input.delivery_mode ?? doc.delivery_mode,
      intended_recipients: nextRecipients,
      content_reviewer_id:
        input.content_reviewer_id !== undefined
          ? input.content_reviewer_id
          : doc.content_reviewer_id,
      format_reviewer_id:
        input.format_reviewer_id !== undefined
          ? input.format_reviewer_id
          : doc.format_reviewer_id,
      approver_id:
        input.approver_id !== undefined ? input.approver_id : doc.approver_id,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (updDocErr) {
    return apiError(`Lỗi cập nhật hồ sơ công văn đi: ${updDocErr.message}`, 500);
  }

  if (fileCheck.unattachedIds.length > 0) {
    await bindValidatedDocumentFiles({
      admin,
      fileIds: fileCheck.unattachedIds,
      targetEntityType: "outgoing_documents",
      targetEntityId: id,
    });
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "UPDATE_OUTGOING_DRAFT",
    entityType: "outgoing_documents",
    entityId: id,
    versionNumber: currentVersion.version_number as number,
    ipAddress,
  });

  return apiOk({
    document: updatedDoc,
    version: updatedVer,
    superseded: false,
  });
}
