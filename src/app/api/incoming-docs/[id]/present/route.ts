import { z } from "zod";
import { ROLE_CODES } from "@/constants/roles";
import { INCOMING_STATUSES, URGENCY_LEVELS, type UrgencyLevel } from "@/constants/statuses";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { createInAppNotifications } from "@/services/security/notificationService";
import { canRegisterIncomingDocs } from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { allocateIncomingNumber } from "@/services/supabase/incomingNumberService";
import { apiError, apiOk } from "@/utils/apiResponse";
import { calculateDuePresentAt } from "@/utils/dateVietnam";
import { isValidUuid } from "@/utils/validators";

const presentSchema = z.object({
  proposed_directive_content: z.string().trim().max(2000).optional().nullable(),
  confirm_extraction_id: z.string().uuid().optional().nullable(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!canRegisterIncomingDocs(auth.ctx)) {
    return apiError(
      "Chỉ Văn thư hoặc Ban Giám hiệu mới có quyền lập và gửi Phiếu trình.",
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
    body = {};
  }

  const parsed = presentSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Dữ liệu trình văn bản không hợp lệ.", 400, parsed.error.flatten());
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError("Mã hồ sơ công văn đến không hợp lệ.", 400);
  }
  const admin = createSupabaseAdminClient();

  const { data: doc, error: docErr } = await admin
    .from("incoming_documents")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (docErr || !doc) {
    return apiError("Không tìm thấy hồ sơ công văn đến.", 404);
  }

  const presentableStatuses: string[] = [
    INCOMING_STATUSES.HANG_DOI,
    INCOMING_STATUSES.DA_DANG_KY,
    INCOMING_STATUSES.YEU_CAU_BO_SUNG,
  ];
  if (!presentableStatuses.includes(doc.workflow_status)) {
    return apiError(
      "Chỉ được lập và gửi Phiếu trình đối với hồ sơ đang ở Hàng đợi, Đã đăng ký hoặc Yêu cầu bổ sung.",
      400
    );
  }

  let incomingNumber = doc.incoming_number;
  if (!incomingNumber) {
    incomingNumber = await allocateIncomingNumber(admin, doc.registry_year);
  }

  const { data: settings } = await admin
    .from("school_settings")
    .select("working_days")
    .limit(1)
    .maybeSingle();

  const nowIso = new Date().toISOString();
  const duePresentAt = calculateDuePresentAt(
    doc.received_at,
    doc.urgency_level as UrgencyLevel,
    settings?.working_days ?? [1, 2, 3, 4, 5]
  );
  const isLatePresentation = new Date(nowIso).getTime() > new Date(duePresentAt).getTime();

  const { data: directive, error: dirErr } = await admin
    .from("approval_directives")
    .insert({
      incoming_document_id: id,
      submitted_by: auth.ctx.user.id,
      submitted_at: nowIso,
      due_present_at: duePresentAt,
      is_late_presentation: isLatePresentation,
      directive_content: parsed.data.proposed_directive_content || null,
    })
    .select("*")
    .single();

  if (dirErr || !directive) {
    return apiError(
      `Không tạo được Phiếu trình: ${dirErr?.message ?? "Lỗi DB"}`,
      500
    );
  }

  if (parsed.data.confirm_extraction_id) {
    await admin
      .from("document_extractions")
      .update({ is_confirmed_by_clerk: true })
      .eq("id", parsed.data.confirm_extraction_id)
      .eq("incoming_document_id", id);
  }

  const { data: updatedDoc, error: updErr } = await admin
    .from("incoming_documents")
    .update({
      incoming_number: incomingNumber,
      workflow_status: INCOMING_STATUSES.CHO_DUYET,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (updErr || !updatedDoc) {
    return apiError(
      `Không cập nhật được trạng thái hồ sơ: ${updErr?.message ?? "Lỗi DB"}`,
      500
    );
  }

  const { data: bghRoles } = await admin
    .from("user_role_assignments")
    .select("user_id")
    .in("role_code", [ROLE_CODES.HIEU_TRUONG, ROLE_CODES.PHO_HIEU_TRUONG])
    .eq("is_active", true);

  const isUrgent = doc.urgency_level !== URGENCY_LEVELS.THUONG;
  await createInAppNotifications(
    (bghRoles ?? []).map((r) => ({
      userId: r.user_id,
      type: isUrgent ? "HO_SO_KHAN" : "VIEC_MOI",
      title: isUrgent
        ? `Hồ sơ KHẨN chờ duyệt: ${doc.summary.slice(0, 80)}`
        : `Phiếu trình chờ duyệt: ${doc.summary.slice(0, 80)}`,
      body: `Số đến ${incomingNumber ?? "chưa cấp"} • Cơ quan ban hành: ${doc.issuing_agency}.`,
      targetUrl: "/ho-so-cho-duyet",
    }))
  );

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "PRESENT_INCOMING_DOC",
    entityType: "incoming_documents",
    entityId: id,
    metadata: {
      directive_id: directive.id,
      incoming_number: incomingNumber,
      due_present_at: duePresentAt,
      is_late_presentation: isLatePresentation,
    },
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk({ document: updatedDoc, directive });
}
