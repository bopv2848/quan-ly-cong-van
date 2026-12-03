import { z } from "zod";
import { ROLE_CODES } from "@/constants/roles";
import { INCOMING_STATUSES, TASK_STATUSES } from "@/constants/statuses";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { createInAppNotifications } from "@/services/security/notificationService";
import {
  bindValidatedDocumentFiles,
  validateAttachableDocumentFiles,
} from "@/services/security/fileOwnership";
import {
  getDirectiveApprovalAuthority,
  hasAnyRole,
} from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";
import { formatDateVN } from "@/utils/dateVietnam";
import { isValidUuid } from "@/utils/validators";

const taskActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("XAC_NHAN_NHAN"),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("BAT_DAU_LAM"),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("DE_NGHI_GIA_HAN"),
    requested_new_deadline: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày đề nghị gia hạn không hợp lệ"),
    note: z.string().trim().min(5, "Cần nêu rõ lý do đề nghị gia hạn").max(1000),
  }),
  z.object({
    action: z.literal("NOP_KET_QUA"),
    note: z.string().trim().min(3, "Cần nhập báo cáo/ghi chú nộp kết quả").max(2000),
    attachment_file_ids: z.array(z.string().uuid()).max(20).default([]),
  }),
  z.object({
    action: z.literal("DUYET_GIA_HAN"),
    approved_new_deadline: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    note: z.string().trim().max(1000).optional(),
  }),
  z.object({
    action: z.literal("TU_CHOI_GIA_HAN"),
    note: z.string().trim().min(5, "Cần nêu lý do từ chối gia hạn").max(1000),
  }),
  z.object({
    action: z.literal("YEU_CAU_BO_SUNG"),
    note: z.string().trim().min(5, "Cần nêu rõ nội dung cần bổ sung").max(1000),
  }),
  z.object({
    action: z.literal("XAC_NHAN_HOAN_THANH"),
    note: z.string().trim().max(1000).optional(),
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = taskActionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Thao tác nhiệm vụ không hợp lệ.",
      400,
      parsed.error.flatten()
    );
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError("Mã nhiệm vụ không hợp lệ.", 400);
  }
  const admin = createSupabaseAdminClient();
  const ipAddress = extractRequestIp(request.headers);

  const { data: task, error: taskErr } = await admin
    .from("tasks")
    .select("*, directive:approval_directives(dispatched_at)")
    .eq("id", id)
    .maybeSingle();

  if (taskErr || !task) {
    return apiError("Không tìm thấy nhiệm vụ yêu cầu.", 404);
  }

  if (task.status === TASK_STATUSES.HOAN_THANH) {
    return apiError(
      "Nhiệm vụ đã hoàn thành, không thể thực hiện thao tác thêm.",
      400
    );
  }

  const directive = Array.isArray(task.directive)
    ? task.directive[0]
    : task.directive;
  if (!directive?.dispatched_at) {
    return apiError(
      "Nhiệm vụ này chưa được chuyển giao nên không thể thao tác.",
      403
    );
  }

  const isLeadDepartment = auth.ctx.departmentIds.includes(
    task.lead_department_id
  );
  const isVerifier = task.verifier_user_id === auth.ctx.user.id;
  const isApprovalAuthority = getDirectiveApprovalAuthority(auth.ctx).allowed;
  const isClerkOrBgh = hasAnyRole(auth.ctx, [
    ROLE_CODES.HIEU_TRUONG,
    ROLE_CODES.PHO_HIEU_TRUONG,
    ROLE_CODES.VAN_THU,
  ]);

  const input = parsed.data;
  const nowIso = new Date().toISOString();

  const isAssigneeAction = [
    "XAC_NHAN_NHAN",
    "BAT_DAU_LAM",
    "DE_NGHI_GIA_HAN",
    "NOP_KET_QUA",
  ].includes(input.action);

  if (isAssigneeAction && !isLeadDepartment && !isClerkOrBgh) {
    return apiError(
      "Chỉ đầu mối bộ phận chủ trì hoặc Ban Giám hiệu/Văn thư mới được thực hiện thao tác này.",
      403
    );
  }

  if (!isAssigneeAction && !isVerifier && !isApprovalAuthority) {
    return apiError(
      "Chỉ người giao việc / người nhận kết quả hoặc Hiệu trưởng mới có quyền duyệt gia hạn, yêu cầu bổ sung hoặc xác nhận hoàn thành.",
      403
    );
  }

  let nextStatus = task.status;
  const taskUpdate: Record<string, unknown> = {};
  let submissionActionType:
    | "NOP_KET_QUA"
    | "DE_NGHI_GIA_HAN"
    | "DUYET_GIA_HAN"
    | "TU_CHOI_GIA_HAN"
    | "YEU_CAU_BO_SUNG"
    | "XAC_NHAN_HOAN_THANH"
    | null = null;
  let requestedNewDeadline: string | null = null;
  let attachmentIds: string[] = [];
  let unattachedTaskFileIds: string[] = [];
  let noteText: string | null = input.note ?? null;

  if (input.action === "XAC_NHAN_NHAN") {
    nextStatus = TASK_STATUSES.DA_XAC_NHAN_NHAN;
    taskUpdate.acknowledged_at = task.acknowledged_at ?? nowIso;
    await admin
      .from("incoming_documents")
      .update({ workflow_status: INCOMING_STATUSES.DANG_THUC_HIEN })
      .eq("id", task.incoming_document_id)
      .eq("workflow_status", INCOMING_STATUSES.DA_CHUYEN_GIAO);
  } else if (input.action === "BAT_DAU_LAM") {
    nextStatus = TASK_STATUSES.DANG_LAM;
    taskUpdate.acknowledged_at = task.acknowledged_at ?? nowIso;
    await admin
      .from("incoming_documents")
      .update({ workflow_status: INCOMING_STATUSES.DANG_THUC_HIEN })
      .eq("id", task.incoming_document_id)
      .eq("workflow_status", INCOMING_STATUSES.DA_CHUYEN_GIAO);
  } else if (input.action === "DE_NGHI_GIA_HAN") {
    // Nghiệm thu 4: Đề nghị gia hạn KHÔNG tự ý đổi internal_deadline_date cho tới khi được duyệt
    nextStatus = TASK_STATUSES.DE_NGHI_GIA_HAN;
    submissionActionType = "DE_NGHI_GIA_HAN";
    requestedNewDeadline = input.requested_new_deadline;
    noteText = input.note;

    await createInAppNotifications([
      {
        userId: task.verifier_user_id,
        type: "SAP_DEN_HAN",
        title: `Đề nghị gia hạn: ${task.title.slice(0, 70)}`,
        body: `Đề xuất hạn mới: ${formatDateVN(input.requested_new_deadline)}. Lý do: ${input.note}`,
        targetUrl: "/ho-so-cho-duyet",
      },
    ]);
  } else if (input.action === "NOP_KET_QUA") {
    const fileCheck = await validateAttachableDocumentFiles({
      admin,
      fileIds: input.attachment_file_ids,
      actorId: auth.ctx.user.id,
      targetEntityType: "tasks",
      targetEntityId: id,
    });
    if (!fileCheck.ok) {
      return apiError(fileCheck.error, fileCheck.status);
    }

    nextStatus = TASK_STATUSES.DA_NOP;
    submissionActionType = "NOP_KET_QUA";
    attachmentIds = input.attachment_file_ids;
    unattachedTaskFileIds = fileCheck.unattachedIds;
    noteText = input.note;

    await createInAppNotifications([
      {
        userId: task.verifier_user_id,
        type: "VIEC_MOI",
        title: `Đã nộp kết quả: ${task.title.slice(0, 70)}`,
        body: input.note.slice(0, 150),
        targetUrl: "/viec-duoc-giao",
      },
    ]);
  } else if (input.action === "DUYET_GIA_HAN") {
    if (task.status !== TASK_STATUSES.DE_NGHI_GIA_HAN) {
      return apiError("Nhiệm vụ hiện không ở trạng thái chờ duyệt gia hạn.", 400);
    }
    let deadlineToApply = input.approved_new_deadline ?? null;
    if (!deadlineToApply) {
      const { data: lastReq } = await admin
        .from("task_submissions")
        .select("requested_new_deadline")
        .eq("task_id", id)
        .eq("action_type", "DE_NGHI_GIA_HAN")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      deadlineToApply = lastReq?.requested_new_deadline ?? null;
    }
    if (!deadlineToApply) {
      return apiError("Không tìm thấy ngày gia hạn đề nghị để phê duyệt.", 400);
    }

    taskUpdate.internal_deadline_date = deadlineToApply;
    nextStatus = TASK_STATUSES.DANG_LAM;
    submissionActionType = "DUYET_GIA_HAN";
    requestedNewDeadline = deadlineToApply;
    noteText = input.note || `Đã duyệt gia hạn đến ngày ${formatDateVN(deadlineToApply)}.`;
  } else if (input.action === "TU_CHOI_GIA_HAN") {
    if (task.status !== TASK_STATUSES.DE_NGHI_GIA_HAN) {
      return apiError("Nhiệm vụ hiện không ở trạng thái chờ duyệt gia hạn.", 400);
    }
    nextStatus = TASK_STATUSES.DANG_LAM;
    submissionActionType = "TU_CHOI_GIA_HAN";
    noteText = input.note;
  } else if (input.action === "YEU_CAU_BO_SUNG") {
    nextStatus = TASK_STATUSES.YEU_CAU_BO_SUNG;
    submissionActionType = "YEU_CAU_BO_SUNG";
    noteText = input.note;

    const { data: deptMembers } = await admin
      .from("user_role_assignments")
      .select("user_id")
      .eq("department_id", task.lead_department_id)
      .eq("is_active", true);

    await createInAppNotifications(
      (deptMembers ?? []).map((m) => ({
        userId: m.user_id,
        type: "BI_TRA_LAI" as const,
        title: `Yêu cầu bổ sung kết quả: ${task.title.slice(0, 70)}`,
        body: input.note,
        targetUrl: "/viec-duoc-giao",
      }))
    );
  } else if (input.action === "XAC_NHAN_HOAN_THANH") {
    nextStatus = TASK_STATUSES.HOAN_THANH;
    taskUpdate.completed_at = nowIso;
    submissionActionType = "XAC_NHAN_HOAN_THANH";
    noteText = input.note || "Đã nghiệm thu hoàn thành nhiệm vụ.";
  }

  taskUpdate.status = nextStatus;

  const { data: updatedTask, error: updErr } = await admin
    .from("tasks")
    .update(taskUpdate)
    .eq("id", id)
    .select("*")
    .single();

  if (updErr || !updatedTask) {
    return apiError(
      `Không thể cập nhật nhiệm vụ: ${updErr?.message ?? "Lỗi DB"}`,
      500
    );
  }

  if (unattachedTaskFileIds.length > 0) {
    await bindValidatedDocumentFiles({
      admin,
      fileIds: unattachedTaskFileIds,
      targetEntityType: "tasks",
      targetEntityId: id,
    });
  }

  if (submissionActionType) {
    await admin.from("task_submissions").insert({
      task_id: id,
      action_type: submissionActionType,
      note: noteText,
      requested_new_deadline: requestedNewDeadline,
      attachment_file_ids: attachmentIds,
      actor_id: auth.ctx.user.id,
    });
  }

  if (input.action === "XAC_NHAN_HOAN_THANH") {
    const { data: siblingTasks } = await admin
      .from("tasks")
      .select("id, status")
      .eq("incoming_document_id", task.incoming_document_id);

    const allDone =
      (siblingTasks ?? []).length > 0 &&
      (siblingTasks ?? []).every((s) => s.status === TASK_STATUSES.HOAN_THANH);

    if (allDone) {
      await admin
        .from("incoming_documents")
        .update({ workflow_status: INCOMING_STATUSES.HOAN_THANH })
        .eq("id", task.incoming_document_id);
    }
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: `TASK_ACTION_${input.action}`,
    entityType: "tasks",
    entityId: id,
    reason: noteText ?? undefined,
    metadata: {
      previous_status: task.status,
      new_status: nextStatus,
      requested_new_deadline: requestedNewDeadline,
      attachment_count: attachmentIds.length,
    },
    ipAddress,
  });

  return apiOk({ task: updatedTask });
}
