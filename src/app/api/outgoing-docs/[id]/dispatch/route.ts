import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  DELIVERY_MODES,
  DISPATCH_STATUSES,
  OUTGOING_STATUSES,
  VERSION_APPROVAL_STATUSES,
} from "@/constants/statuses";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import {
  bindValidatedDocumentFiles,
  validateAttachableDocumentFiles,
} from "@/services/security/fileOwnership";
import {
  canDispatchOutgoingDocs,
  getOutgoingSigningAuthority,
} from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";
import { isValidUuid } from "@/utils/validators";

const dispatchActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CONFIRM_SIGN"),
    version_id: z.string().uuid("Mã phiên bản không hợp lệ"),
    signing_method: z.enum(["KY_GIAY", "KY_SO_NGOAI_HE_THONG"]),
    evidence_file_ids: z.array(z.string().uuid()).max(10).default([]),
    has_external_signature_confirmation: z.boolean().default(false),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("ISSUE_NUMBER"),
    version_id: z.string().uuid("Mã phiên bản không hợp lệ"),
    idempotency_key: z.string().trim().min(8).max(120),
    manual_number: z.number().int().min(1).max(99999).optional().nullable(),
    manual_symbol: z.string().trim().max(80).optional().nullable(),
  }),
  z.object({
    action: z.literal("MARK_SEALED"),
    version_id: z.string().uuid("Mã phiên bản không hợp lệ"),
    evidence_file_ids: z.array(z.string().uuid()).max(10).default([]),
  }),
  z.object({
    action: z.literal("DISPATCH_SEND"),
    version_id: z.string().uuid("Mã phiên bản không hợp lệ"),
    dispatch_channel: z
      .string()
      .trim()
      .min(2, "Cần nêu rõ kênh phát hành (Email, Trục liên thông, Bưu điện...)")
      .max(200),
    evidence_file_ids: z.array(z.string().uuid()).max(10).default([]),
  }),
  z.object({
    action: z.literal("MARK_SEND_FAILED"),
    version_id: z.string().uuid("Mã phiên bản không hợp lệ"),
    dispatch_channel: z.string().trim().max(200).optional(),
    failure_reason: z
      .string()
      .trim()
      .min(5, "Cần ghi rõ nguyên nhân gửi thất bại (tối thiểu 5 ký tự)")
      .max(1000),
  }),
  z.object({
    action: z.literal("RETRY_DISPATCH"),
    version_id: z.string().uuid("Mã phiên bản không hợp lệ"),
    dispatch_channel: z
      .string()
      .trim()
      .min(2, "Cần nêu rõ kênh gửi lại")
      .max(200),
    evidence_file_ids: z.array(z.string().uuid()).max(10).default([]),
  }),
  z.object({
    action: z.literal("ARCHIVE"),
    version_id: z.string().uuid("Mã phiên bản không hợp lệ"),
  }),
]);

export async function POST(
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

  const parsed = dispatchActionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Thao tác phát hành không hợp lệ.",
      400,
      parsed.error.flatten()
    );
  }

  const admin = createSupabaseAdminClient();
  const ipAddress = extractRequestIp(request.headers);

  const { data: doc } = await admin
    .from("outgoing_documents")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!doc) {
    return apiError("Không tìm thấy hồ sơ công văn đi.", 404);
  }

  const input = parsed.data;

  // Chốt chặn Nghiệm thu 3: Khóa cứng phát hành phiên bản cũ (trả 409 nếu không khớp approved_version_id hoặc đã SUPERSEDED_LOCKED)
  if (!doc.approved_version_id || input.version_id !== doc.approved_version_id) {
    return apiError(
      "Phiên bản này không phải bản thảo đã được duyệt hiện hành (hoặc đã bị khóa do có chỉnh sửa mới). Không thể ký/cấp số/phát hành.",
      409
    );
  }

  const { data: approvedVer } = await admin
    .from("outgoing_versions")
    .select("*")
    .eq("id", input.version_id)
    .eq("outgoing_document_id", id)
    .maybeSingle();

  if (
    !approvedVer ||
    approvedVer.approval_status !== VERSION_APPROVAL_STATUSES.APPROVED
  ) {
    return apiError(
      "Phiên bản dự thảo đã bị khóa (SUPERSEDED_LOCKED) hoặc chưa được duyệt hợp lệ.",
      409
    );
  }

  const isDispatcher = canDispatchOutgoingDocs(auth.ctx);
  const hasSignAuthority = getOutgoingSigningAuthority(auth.ctx).allowed;
  const nowIso = new Date().toISOString();

  const { data: existingDispatch } = await admin
    .from("outgoing_dispatches")
    .select("*")
    .eq("outgoing_document_id", id)
    .eq("approved_version_id", approvedVer.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (input.action === "CONFIRM_SIGN") {
    if (!isDispatcher && !hasSignAuthority) {
      return apiError(
        "Chỉ Văn thư hoặc Hiệu trưởng/người được ủy quyền ký thay mới được xác nhận ký ban hành.",
        403
      );
    }

    if (
      doc.delivery_mode === DELIVERY_MODES.GIAY &&
      input.signing_method !== "KY_GIAY"
    ) {
      return apiError(
        "Hồ sơ đang chọn luồng Bản giấy, phương thức ký phải là Ký giấy.",
        400
      );
    }
    if (
      doc.delivery_mode === DELIVERY_MODES.DIEN_TU &&
      input.signing_method !== "KY_SO_NGOAI_HE_THONG"
    ) {
      return apiError(
        "Hồ sơ đang chọn luồng Bản điện tử, phương thức ký phải là Ký số/xác thực kênh ngoài.",
        400
      );
    }

    if (
      input.signing_method === "KY_SO_NGOAI_HE_THONG" &&
      input.evidence_file_ids.length === 0 &&
      !input.has_external_signature_confirmation
    ) {
      return apiError(
        "Bản điện tử cần đính kèm tệp đã ký số hoặc xác nhận đã đối chiếu chữ ký số hợp lệ trên kênh trường trước khi ban hành.",
        400
      );
    }

    const fileCheck = await validateAttachableDocumentFiles({
      admin,
      fileIds: input.evidence_file_ids,
      actorId: auth.ctx.user.id,
      targetEntityType: "outgoing_documents",
      targetEntityId: id,
    });
    if (!fileCheck.ok) {
      return apiError(fileCheck.error, fileCheck.status);
    }

    const mergedEvidence = Array.from(
      new Set([
        ...((existingDispatch?.evidence_file_ids as string[]) ?? []),
        ...input.evidence_file_ids,
      ])
    );

    let dispatchRow;
    if (existingDispatch) {
      const { data: upd } = await admin
        .from("outgoing_dispatches")
        .update({
          signing_method: input.signing_method,
          signed_verified_by: auth.ctx.user.id,
          signed_at: nowIso,
          evidence_file_ids: mergedEvidence,
        })
        .eq("id", existingDispatch.id)
        .select("*")
        .single();
      dispatchRow = upd;
    } else {
      const { data: ins } = await admin
        .from("outgoing_dispatches")
        .insert({
          outgoing_document_id: id,
          approved_version_id: approvedVer.id,
          signing_method: input.signing_method,
          signed_verified_by: auth.ctx.user.id,
          signed_at: nowIso,
          evidence_file_ids: mergedEvidence,
          idempotency_key: `sign-${approvedVer.id}-${randomUUID()}`,
        })
        .select("*")
        .single();
      dispatchRow = ins;
    }

    if (fileCheck.unattachedIds.length > 0) {
      await bindValidatedDocumentFiles({
        admin,
        fileIds: fileCheck.unattachedIds,
        targetEntityType: "outgoing_documents",
        targetEntityId: id,
      });
    }

    const nextDocStatus =
      doc.official_number !== null ? doc.workflow_status : OUTGOING_STATUSES.DA_KY;
    const { data: updatedDoc } = await admin
      .from("outgoing_documents")
      .update({ workflow_status: nextDocStatus })
      .eq("id", id)
      .select("*")
      .single();

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: `OUTGOING_SIGN_${input.signing_method}`,
      entityType: "outgoing_documents",
      entityId: id,
      versionNumber: approvedVer.version_number as number,
      reason: input.note,
      metadata: {
        approved_version_id: approvedVer.id,
        evidence_count: mergedEvidence.length,
      },
      ipAddress,
    });

    return apiOk({ document: updatedDoc, dispatch: dispatchRow });
  }

  if (!isDispatcher) {
    return apiError(
      "Chỉ Văn thư, Hiệu trưởng hoặc Quản trị nghiệp vụ mới được thực hiện bước cấp số và phát hành.",
      403
    );
  }

  if (input.action === "ISSUE_NUMBER") {
    const { data: rpcData, error: rpcErr } = await admin.rpc(
      "issue_outgoing_document_number",
      {
        p_outgoing_id: id,
        p_actor_id: auth.ctx.user.id,
        p_idempotency_key: input.idempotency_key,
        p_manual_number: input.manual_number ?? null,
        p_manual_symbol: input.manual_symbol ?? null,
        p_actor_role_snapshot: auth.ctx.roleCodes.join(","),
      }
    );

    if (rpcErr) {
      const msg = rpcErr.message || "Không cấp được số văn bản đi.";
      const status = msg.includes("duplicate") || msg.includes("unique") ? 409 : 400;
      return apiError(msg, status);
    }

    const { data: updatedDoc } = await admin
      .from("outgoing_documents")
      .select("*")
      .eq("id", id)
      .single();

    return apiOk({
      numbering: rpcData,
      document: updatedDoc,
    });
  }

  if (doc.official_number === null) {
    return apiError(
      "Văn bản chưa được cấp số phát hành. Vui lòng thực hiện bước Cấp số trước.",
      400
    );
  }

  if (input.action === "MARK_SEALED") {
    const fileCheck = await validateAttachableDocumentFiles({
      admin,
      fileIds: input.evidence_file_ids,
      actorId: auth.ctx.user.id,
      targetEntityType: "outgoing_documents",
      targetEntityId: id,
    });
    if (!fileCheck.ok) {
      return apiError(fileCheck.error, fileCheck.status);
    }

    const mergedEvidence = Array.from(
      new Set([
        ...((existingDispatch?.evidence_file_ids as string[]) ?? []),
        ...input.evidence_file_ids,
      ])
    );

    let dispatchRow;
    if (existingDispatch) {
      const { data: upd } = await admin
        .from("outgoing_dispatches")
        .update({
          sealed_at: nowIso,
          evidence_file_ids: mergedEvidence,
        })
        .eq("id", existingDispatch.id)
        .select("*")
        .single();
      dispatchRow = upd;
    } else {
      const { data: ins } = await admin
        .from("outgoing_dispatches")
        .insert({
          outgoing_document_id: id,
          approved_version_id: approvedVer.id,
          signing_method:
            doc.delivery_mode === DELIVERY_MODES.GIAY
              ? "KY_GIAY"
              : "KY_SO_NGOAI_HE_THONG",
          sealed_at: nowIso,
          evidence_file_ids: mergedEvidence,
          idempotency_key: `seal-${approvedVer.id}-${randomUUID()}`,
        })
        .select("*")
        .single();
      dispatchRow = ins;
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
      actionCode: "OUTGOING_MARK_SEALED",
      entityType: "outgoing_documents",
      entityId: id,
      versionNumber: approvedVer.version_number as number,
      metadata: { official_symbol: doc.official_symbol },
      ipAddress,
    });

    return apiOk({ dispatch: dispatchRow });
  }

  if (
    input.action === "DISPATCH_SEND" ||
    input.action === "RETRY_DISPATCH"
  ) {
    if (
      doc.delivery_mode === DELIVERY_MODES.DIEN_TU &&
      (!existingDispatch || !existingDispatch.signed_verified_by)
    ) {
      return apiError(
        "Bản điện tử chỉ được phát hành sau khi đã đối chiếu xác nhận chữ ký số hợp lệ.",
        400
      );
    }

    const fileCheck = await validateAttachableDocumentFiles({
      admin,
      fileIds: input.evidence_file_ids,
      actorId: auth.ctx.user.id,
      targetEntityType: "outgoing_documents",
      targetEntityId: id,
    });
    if (!fileCheck.ok) {
      return apiError(fileCheck.error, fileCheck.status);
    }

    const mergedEvidence = Array.from(
      new Set([
        ...((existingDispatch?.evidence_file_ids as string[]) ?? []),
        ...input.evidence_file_ids,
      ])
    );

    let dispatchRow;
    if (existingDispatch) {
      const { data: upd } = await admin
        .from("outgoing_dispatches")
        .update({
          dispatch_channel: input.dispatch_channel,
          dispatch_status: DISPATCH_STATUSES.DA_GUI,
          failure_reason: null,
          evidence_file_ids: mergedEvidence,
          dispatched_at: nowIso,
          dispatched_by: auth.ctx.user.id,
        })
        .eq("id", existingDispatch.id)
        .select("*")
        .single();
      dispatchRow = upd;
    } else {
      const { data: ins } = await admin
        .from("outgoing_dispatches")
        .insert({
          outgoing_document_id: id,
          approved_version_id: approvedVer.id,
          signing_method:
            doc.delivery_mode === DELIVERY_MODES.GIAY
              ? "KY_GIAY"
              : "KY_SO_NGOAI_HE_THONG",
          dispatch_channel: input.dispatch_channel,
          dispatch_status: DISPATCH_STATUSES.DA_GUI,
          evidence_file_ids: mergedEvidence,
          dispatched_at: nowIso,
          dispatched_by: auth.ctx.user.id,
          idempotency_key: `send-${approvedVer.id}-${randomUUID()}`,
        })
        .select("*")
        .single();
      dispatchRow = ins;
    }

    if (fileCheck.unattachedIds.length > 0) {
      await bindValidatedDocumentFiles({
        admin,
        fileIds: fileCheck.unattachedIds,
        targetEntityType: "outgoing_documents",
        targetEntityId: id,
      });
    }

    const { data: updatedDoc } = await admin
      .from("outgoing_documents")
      .update({ workflow_status: OUTGOING_STATUSES.DA_PHAT_HANH })
      .eq("id", id)
      .select("*")
      .single();

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode:
        input.action === "RETRY_DISPATCH"
          ? "OUTGOING_RETRY_DISPATCH_SUCCESS"
          : "OUTGOING_DISPATCH_SUCCESS",
      entityType: "outgoing_documents",
      entityId: id,
      versionNumber: approvedVer.version_number as number,
      metadata: {
        official_symbol: doc.official_symbol,
        dispatch_channel: input.dispatch_channel,
        evidence_count: mergedEvidence.length,
      },
      ipAddress,
    });

    return apiOk({ document: updatedDoc, dispatch: dispatchRow });
  }

  if (input.action === "MARK_SEND_FAILED") {
    let dispatchRow;
    if (existingDispatch) {
      const { data: upd } = await admin
        .from("outgoing_dispatches")
        .update({
          dispatch_channel:
            input.dispatch_channel || existingDispatch.dispatch_channel,
          dispatch_status: DISPATCH_STATUSES.GUI_THAT_BAI,
          failure_reason: input.failure_reason,
          dispatched_by: auth.ctx.user.id,
        })
        .eq("id", existingDispatch.id)
        .select("*")
        .single();
      dispatchRow = upd;
    } else {
      const { data: ins } = await admin
        .from("outgoing_dispatches")
        .insert({
          outgoing_document_id: id,
          approved_version_id: approvedVer.id,
          signing_method:
            doc.delivery_mode === DELIVERY_MODES.GIAY
              ? "KY_GIAY"
              : "KY_SO_NGOAI_HE_THONG",
          dispatch_channel: input.dispatch_channel || null,
          dispatch_status: DISPATCH_STATUSES.GUI_THAT_BAI,
          failure_reason: input.failure_reason,
          dispatched_by: auth.ctx.user.id,
          idempotency_key: `fail-${approvedVer.id}-${randomUUID()}`,
        })
        .select("*")
        .single();
      dispatchRow = ins;
    }

    const { data: updatedDoc } = await admin
      .from("outgoing_documents")
      .update({ workflow_status: OUTGOING_STATUSES.GUI_THAT_BAI })
      .eq("id", id)
      .select("*")
      .single();

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: "OUTGOING_DISPATCH_FAILED",
      entityType: "outgoing_documents",
      entityId: id,
      versionNumber: approvedVer.version_number as number,
      reason: input.failure_reason,
      metadata: {
        official_symbol: doc.official_symbol,
        dispatch_channel: input.dispatch_channel || null,
      },
      ipAddress,
    });

    return apiOk({ document: updatedDoc, dispatch: dispatchRow });
  }

  // ARCHIVE
  if (doc.workflow_status !== OUTGOING_STATUSES.DA_PHAT_HANH) {
    return apiError(
      "Chỉ lưu hồ sơ sau khi công văn đi đã phát hành thành công.",
      400
    );
  }

  const { data: updatedDoc } = await admin
    .from("outgoing_documents")
    .update({ workflow_status: OUTGOING_STATUSES.DA_LUU })
    .eq("id", id)
    .select("*")
    .single();

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "ARCHIVE_OUTGOING_DOC",
    entityType: "outgoing_documents",
    entityId: id,
    versionNumber: approvedVer.version_number as number,
    ipAddress,
  });

  return apiOk({ document: updatedDoc });
}
