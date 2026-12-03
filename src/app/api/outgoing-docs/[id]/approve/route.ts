import { z } from "zod";
import {
  OUTGOING_STATUSES,
  VERSION_APPROVAL_STATUSES,
  type OutgoingDocType,
} from "@/constants/statuses";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { createInAppNotifications } from "@/services/security/notificationService";
import { getOutgoingSigningAuthority } from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import type { OutgoingContentJson } from "@/types/domain.types";
import { apiError, apiOk } from "@/utils/apiResponse";
import {
  checkNd30Format,
  hasBlockingNd30Errors,
} from "@/utils/nd30FormatRules";
import { isValidUuid } from "@/utils/validators";

const approveSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("APPROVE_DRAFT"),
    version_id: z.string().uuid("Mã phiên bản không hợp lệ"),
    note: z.string().trim().max(1000).optional(),
  }),
  z.object({
    action: z.literal("RETURN_DRAFT"),
    version_id: z.string().uuid("Mã phiên bản không hợp lệ"),
    reason: z
      .string()
      .trim()
      .min(5, "Khi trả lại dự thảo bắt buộc nêu rõ lý do (tối thiểu 5 ký tự)")
      .max(1000),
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

  const authority = getOutgoingSigningAuthority(auth.ctx);
  if (!authority.allowed) {
    return apiError(
      "Chỉ Hiệu trưởng hoặc Phó Hiệu trưởng có văn bản ủy quyền ký thay (KY_THAY_VAN_BAN) còn hiệu lực mới được duyệt bản thảo công văn đi.",
      403
    );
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

  const parsed = approveSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Dữ liệu phê duyệt không hợp lệ.",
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
  if (input.version_id !== doc.current_version_id) {
    return apiError(
      "Phiên bản được chọn không phải là phiên bản hiện tại mới nhất. Vui lòng tải lại trang.",
      409
    );
  }

  const { data: version } = await admin
    .from("outgoing_versions")
    .select("*")
    .eq("id", input.version_id)
    .eq("outgoing_document_id", id)
    .maybeSingle();

  if (!version) {
    return apiError("Không tìm thấy phiên bản dự thảo.", 404);
  }

  if (version.approval_status === VERSION_APPROVAL_STATUSES.SUPERSEDED_LOCKED) {
    return apiError(
      "Phiên bản này đã bị khóa do có chỉnh sửa mới.",
      409
    );
  }

  const nowIso = new Date().toISOString();

  if (input.action === "RETURN_DRAFT") {
    await admin
      .from("outgoing_versions")
      .update({
        approval_status: VERSION_APPROVAL_STATUSES.RETURNED,
        approval_reason: input.reason,
        approved_by: auth.ctx.user.id,
        approved_at: nowIso,
      })
      .eq("id", version.id);

    const { data: updatedDoc } = await admin
      .from("outgoing_documents")
      .update({
        workflow_status: OUTGOING_STATUSES.TRA_LAI,
        approved_version_id: null,
      })
      .eq("id", id)
      .select("*")
      .single();

    await createInAppNotifications([
      {
        userId: doc.created_by as string,
        type: "BI_TRA_LAI",
        title: `Bản thảo công văn đi bị trả lại: ${(doc.title_summary as string).slice(0, 70)}`,
        body: `Lý do: ${input.reason}`,
        targetUrl: `/cong-van-di/${id}`,
      },
    ]);

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: "RETURN_OUTGOING_DRAFT",
      entityType: "outgoing_documents",
      entityId: id,
      versionNumber: version.version_number as number,
      reason: input.reason,
      metadata: {
        version_id: version.id,
        delegation_id: authority.delegationId,
      },
      ipAddress,
    });

    return apiOk({ document: updatedDoc });
  }

  // APPROVE_DRAFT
  const nd30Findings = checkNd30Format({
    docType: doc.doc_type as OutgoingDocType,
    titleSummary: doc.title_summary as string,
    content: version.content_json as OutgoingContentJson,
    recipients: (version.recipients_snapshot as string[]) ?? [],
  });
  if (hasBlockingNd30Errors(nd30Findings)) {
    return apiError(
      "Bản thảo còn lỗi thể thức bắt buộc theo NĐ 30/2020/NĐ-CP nên chưa thể duyệt ban hành.",
      400,
      { findings: nd30Findings }
    );
  }

  const { data: updatedVer } = await admin
    .from("outgoing_versions")
    .update({
      approval_status: VERSION_APPROVAL_STATUSES.APPROVED,
      approval_reason: input.note || "Đã duyệt bản thảo chuẩn thể thức NĐ 30.",
      approved_by: auth.ctx.user.id,
      approved_at: nowIso,
    })
    .eq("id", version.id)
    .select("*")
    .single();

  const { data: updatedDoc } = await admin
    .from("outgoing_documents")
    .update({
      approved_version_id: version.id,
      approver_id: auth.ctx.user.id,
      workflow_status: OUTGOING_STATUSES.DA_DUYET_BAN_THAO,
    })
    .eq("id", id)
    .select("*")
    .single();

  await createInAppNotifications([
    {
      userId: doc.created_by as string,
      type: "VIEC_MOI",
      title: `Đã duyệt bản thảo v${version.version_number}: ${(doc.title_summary as string).slice(0, 70)}`,
      body: "Hiệu trưởng đã duyệt bản thảo. Văn thư có thể tiến hành ký/cấp số/phát hành.",
      targetUrl: `/cong-van-di/${id}`,
    },
  ]);

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "APPROVE_OUTGOING_DRAFT",
    entityType: "outgoing_documents",
    entityId: id,
    versionNumber: version.version_number as number,
    reason: input.note,
    metadata: {
      approved_version_id: version.id,
      delegation_id: authority.delegationId,
    },
    ipAddress,
  });

  return apiOk({ document: updatedDoc, version: updatedVer });
}
