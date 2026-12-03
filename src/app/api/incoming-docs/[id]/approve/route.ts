import { z } from "zod";
import { INCOMING_STATUSES, TASK_STATUSES } from "@/constants/statuses";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { createInAppNotifications } from "@/services/security/notificationService";
import {
  canDispatchDirective,
  getDirectiveApprovalAuthority,
} from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";
import { formatDateVN } from "@/utils/dateVietnam";
import { isValidUuid } from "@/utils/validators";

const taskItemSchema = z.object({
  title: z.string().trim().min(3, "Tên đầu việc tối thiểu 3 ký tự").max(250),
  description: z.string().trim().min(3, "Cần mô tả nội dung thực hiện").max(2000),
  assignment_reason: z.string().trim().max(500).optional().nullable(),
  lead_department_id: z.string().uuid("Cần chọn bộ phận chủ trì hợp lệ"),
  coordinating_department_ids: z.array(z.string().uuid()).max(20).default([]),
  cc_user_ids: z.array(z.string().uuid()).max(50).default([]),
  verifier_user_id: z.string().uuid("Cần chọn người nhận kết quả / kiểm tra"),
  internal_deadline_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Hạn nội bộ không đúng định dạng YYYY-MM-DD"),
  required_deliverable: z
    .string()
    .trim()
    .min(2, "Cần nêu rõ sản phẩm / kết quả cần nộp")
    .max(500),
});

const approveRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("APPROVE"),
    directive_content: z
      .string()
      .trim()
      .min(3, "Cần nhập nội dung chỉ đạo")
      .max(2000),
    dispatch_now: z.boolean().default(true),
    allow_internal_after_external: z.boolean().default(false),
    tasks: z.array(taskItemSchema).min(1, "Cần giao ít nhất 1 đầu việc").max(30),
  }),
  z.object({
    action: z.literal("RETURN"),
    return_reason: z
      .string()
      .trim()
      .min(5, "Cần nhập lý do trả lại (tối thiểu 5 ký tự)")
      .max(1000),
  }),
  z.object({
    action: z.literal("FOR_INFO_ONLY"),
    directive_content: z.string().trim().max(2000).optional().nullable(),
  }),
  z.object({
    action: z.literal("DISPATCH"),
  }),
]);

async function notifyAssignedDepartments(params: {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  docSummary: string;
  tasks: Array<{
    id: string;
    title: string;
    lead_department_id: string;
    coordinating_department_ids: string[];
    cc_user_ids: string[];
    internal_deadline_date: string;
  }>;
}) {
  const deptIds = new Set<string>();
  const ccUsers = new Set<string>();
  for (const t of params.tasks) {
    deptIds.add(t.lead_department_id);
    for (const c of t.coordinating_department_ids) deptIds.add(c);
    for (const u of t.cc_user_ids) ccUsers.add(u);
  }

  const { data: deptUsers } =
    deptIds.size > 0
      ? await params.admin
          .from("user_role_assignments")
          .select("user_id, department_id")
          .in("department_id", Array.from(deptIds))
          .eq("is_active", true)
      : { data: [] };

  const targetUserIds = new Set<string>(Array.from(ccUsers));
  for (const row of deptUsers ?? []) {
    targetUserIds.add(row.user_id);
  }

  await createInAppNotifications(
    Array.from(targetUserIds).map((userId) => ({
      userId,
      type: "VIEC_MOI" as const,
      title: `Nhiệm vụ mới từ công văn: ${params.docSummary.slice(0, 80)}`,
      body: `Hiệu trưởng đã chuyển giao ${params.tasks.length} đầu việc. Mời bộ phận xác nhận nhận việc.`,
      targetUrl: "/viec-duoc-giao",
    }))
  );
}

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

  const parsed = approveRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Dữ liệu phê duyệt không hợp lệ.",
      400,
      parsed.error.flatten()
    );
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError("Mã hồ sơ công văn đến không hợp lệ.", 400);
  }
  const admin = createSupabaseAdminClient();
  const ipAddress = extractRequestIp(request.headers);

  const { data: doc, error: docErr } = await admin
    .from("incoming_documents")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (docErr || !doc) {
    return apiError("Không tìm thấy hồ sơ công văn đến.", 404);
  }

  const { data: latestDirective } = await admin
    .from("approval_directives")
    .select("*")
    .eq("incoming_document_id", id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const input = parsed.data;

  if (input.action === "DISPATCH") {
    if (!canDispatchDirective(auth.ctx)) {
      return apiError("Bạn không có quyền thực hiện lệnh Chuyển giao.", 403);
    }
    if (doc.workflow_status !== INCOMING_STATUSES.DA_DUYET || !latestDirective) {
      return apiError(
        "Chỉ được Chuyển giao sau khi Hiệu trưởng (hoặc người được ủy quyền) đã duyệt chỉ đạo.",
        400
      );
    }

    const nowIso = new Date().toISOString();
    const { data: updatedDir, error: updDirErr } = await admin
      .from("approval_directives")
      .update({
        dispatched_at: nowIso,
        dispatched_by: auth.ctx.user.id,
      })
      .eq("id", latestDirective.id)
      .select("*")
      .single();

    if (updDirErr) {
      return apiError(`Lỗi cập nhật chuyển giao: ${updDirErr.message}`, 500);
    }

    const { data: updatedDoc } = await admin
      .from("incoming_documents")
      .update({ workflow_status: INCOMING_STATUSES.DA_CHUYEN_GIAO })
      .eq("id", id)
      .select("*")
      .single();

    const { data: docTasks } = await admin
      .from("tasks")
      .select(
        "id, title, lead_department_id, coordinating_department_ids, cc_user_ids, internal_deadline_date"
      )
      .eq("directive_id", latestDirective.id);

    await notifyAssignedDepartments({
      admin,
      docSummary: doc.summary,
      tasks: docTasks ?? [],
    });

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: "DISPATCH_INCOMING_DOC",
      entityType: "incoming_documents",
      entityId: id,
      metadata: {
        directive_id: latestDirective.id,
        task_count: (docTasks ?? []).length,
      },
      ipAddress,
    });

    return apiOk({ document: updatedDoc, directive: updatedDir });
  }

  // Các hành động APPROVE / RETURN / FOR_INFO_ONLY bắt buộc có thẩm quyền duyệt chỉ đạo
  const authority = getDirectiveApprovalAuthority(auth.ctx);
  if (!authority.allowed) {
    return apiError(
      "Chỉ Hiệu trưởng hoặc Phó Hiệu trưởng có văn bản ủy quyền duyệt chỉ đạo còn hiệu lực mới được thực hiện.",
      403
    );
  }

  const approvableStatuses: string[] = [
    INCOMING_STATUSES.HANG_DOI,
    INCOMING_STATUSES.DA_DANG_KY,
    INCOMING_STATUSES.CHO_DUYET,
    INCOMING_STATUSES.YEU_CAU_BO_SUNG,
  ];
  if (!approvableStatuses.includes(doc.workflow_status)) {
    return apiError(
      "Hồ sơ đã được duyệt, chuyển giao hoặc kết thúc, không thể thao tác duyệt lại.",
      400
    );
  }

  const nowIso = new Date().toISOString();

  if (input.action === "RETURN") {
    if (latestDirective) {
      await admin
        .from("approval_directives")
        .update({
          return_reason: input.return_reason,
          approved_by: auth.ctx.user.id,
          delegation_id: authority.delegationId,
          approved_at: nowIso,
        })
        .eq("id", latestDirective.id);
    }

    const { data: updatedDoc, error: updErr } = await admin
      .from("incoming_documents")
      .update({ workflow_status: INCOMING_STATUSES.YEU_CAU_BO_SUNG })
      .eq("id", id)
      .select("*")
      .single();

    if (updErr) {
      return apiError(`Lỗi trả lại hồ sơ: ${updErr.message}`, 500);
    }

    const notifyTarget = latestDirective?.submitted_by ?? doc.registered_by;
    if (notifyTarget) {
      await createInAppNotifications([
        {
          userId: notifyTarget,
          type: "BI_TRA_LAI",
          title: `Phiếu trình bị trả lại: ${doc.summary.slice(0, 70)}`,
          body: `Lý do: ${input.return_reason}`,
          targetUrl: `/cong-van-den/${id}`,
        },
      ]);
    }

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: "RETURN_INCOMING_DOC",
      entityType: "incoming_documents",
      entityId: id,
      reason: input.return_reason,
      metadata: { delegation_id: authority.delegationId },
      ipAddress,
    });

    return apiOk({ document: updatedDoc });
  }

  if (input.action === "FOR_INFO_ONLY") {
    let directiveId = latestDirective?.id;
    if (directiveId) {
      await admin
        .from("approval_directives")
        .update({
          approved_by: auth.ctx.user.id,
          delegation_id: authority.delegationId,
          approved_at: nowIso,
          is_for_info_only: true,
          directive_content:
            input.directive_content || "Chỉ để biết, lưu hồ sơ theo dõi.",
          return_reason: null,
        })
        .eq("id", directiveId);
    } else {
      const { data: createdDir } = await admin
        .from("approval_directives")
        .insert({
          incoming_document_id: id,
          submitted_by: doc.registered_by ?? auth.ctx.user.id,
          submitted_at: nowIso,
          approved_by: auth.ctx.user.id,
          delegation_id: authority.delegationId,
          approved_at: nowIso,
          is_for_info_only: true,
          directive_content:
            input.directive_content || "Chỉ để biết, lưu hồ sơ theo dõi.",
        })
        .select("id")
        .single();
      directiveId = createdDir?.id;
    }

    const { data: updatedDoc } = await admin
      .from("incoming_documents")
      .update({ workflow_status: INCOMING_STATUSES.CHI_DE_BIET_KET_THUC })
      .eq("id", id)
      .select("*")
      .single();

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: "MARK_INCOMING_FOR_INFO",
      entityType: "incoming_documents",
      entityId: id,
      metadata: { directive_id: directiveId, delegation_id: authority.delegationId },
      ipAddress,
    });

    return apiOk({ document: updatedDoc });
  }

  // APPROVE: kiểm tra bộ phận đang hoạt động & đối chiếu hạn nội bộ vs hạn nguồn
  const requestedDeptIds = Array.from(
    new Set(
      input.tasks.flatMap((t) => [
        t.lead_department_id,
        ...t.coordinating_department_ids,
      ])
    )
  );
  const { data: activeDepts } = await admin
    .from("departments")
    .select("id, name")
    .in("id", requestedDeptIds)
    .eq("is_active", true);

  if ((activeDepts ?? []).length !== requestedDeptIds.length) {
    return apiError(
      "Có bộ phận đang bị tắt (inactive) hoặc không tồn tại trong cơ cấu trường.",
      400
    );
  }

  if (doc.source_deadline_date && !input.allow_internal_after_external) {
    const lateTask = input.tasks.find(
      (t) => t.internal_deadline_date > doc.source_deadline_date
    );
    if (lateTask) {
      return apiError(
        `Hạn nội bộ (${formatDateVN(lateTask.internal_deadline_date)}) của đầu việc "${lateTask.title}" đang muộn hơn hạn văn bản nguồn (${formatDateVN(doc.source_deadline_date)}). Vui lòng điều chỉnh hoặc xác nhận ngoại lệ.`,
        400,
        { requireDeadlineOverride: true }
      );
    }
  }

  let directiveRow;
  if (latestDirective && !latestDirective.approved_at) {
    const { data: updDir, error: updDirErr } = await admin
      .from("approval_directives")
      .update({
        approved_by: auth.ctx.user.id,
        delegation_id: authority.delegationId,
        approved_at: nowIso,
        directive_content: input.directive_content,
        is_for_info_only: false,
        return_reason: null,
        dispatched_at: input.dispatch_now ? nowIso : null,
        dispatched_by: input.dispatch_now ? auth.ctx.user.id : null,
      })
      .eq("id", latestDirective.id)
      .select("*")
      .single();

    if (updDirErr || !updDir) {
      return apiError(`Lỗi lưu phiếu chỉ đạo: ${updDirErr?.message ?? "Lỗi DB"}`, 500);
    }
    directiveRow = updDir;
  } else {
    const { data: newDir, error: newDirErr } = await admin
      .from("approval_directives")
      .insert({
        incoming_document_id: id,
        submitted_by: doc.registered_by ?? auth.ctx.user.id,
        submitted_at: nowIso,
        approved_by: auth.ctx.user.id,
        delegation_id: authority.delegationId,
        approved_at: nowIso,
        directive_content: input.directive_content,
        is_for_info_only: false,
        dispatched_at: input.dispatch_now ? nowIso : null,
        dispatched_by: input.dispatch_now ? auth.ctx.user.id : null,
      })
      .select("*")
      .single();

    if (newDirErr || !newDir) {
      return apiError(`Lỗi tạo phiếu chỉ đạo: ${newDirErr?.message ?? "Lỗi DB"}`, 500);
    }
    directiveRow = newDir;
  }

  const taskRowsToInsert = input.tasks.map((t) => ({
    incoming_document_id: id,
    directive_id: directiveRow.id,
    title: t.title,
    description: t.description,
    assignment_reason: t.assignment_reason || null,
    lead_department_id: t.lead_department_id,
    coordinating_department_ids: t.coordinating_department_ids,
    cc_user_ids: t.cc_user_ids,
    verifier_user_id: t.verifier_user_id,
    external_deadline_date: doc.source_deadline_date || null,
    internal_deadline_date: t.internal_deadline_date,
    required_deliverable: t.required_deliverable,
    status: TASK_STATUSES.DA_CHUYEN,
  }));

  const { data: insertedTasks, error: taskErr } = await admin
    .from("tasks")
    .insert(taskRowsToInsert)
    .select(
      "id, title, lead_department_id, coordinating_department_ids, cc_user_ids, internal_deadline_date"
    );

  if (taskErr) {
    return apiError(`Không thể tạo đầu việc phân công: ${taskErr.message}`, 500);
  }

  const nextStatus = input.dispatch_now
    ? INCOMING_STATUSES.DA_CHUYEN_GIAO
    : INCOMING_STATUSES.DA_DUYET;

  const { data: updatedDoc } = await admin
    .from("incoming_documents")
    .update({ workflow_status: nextStatus })
    .eq("id", id)
    .select("*")
    .single();

  if (input.dispatch_now && insertedTasks) {
    await notifyAssignedDepartments({
      admin,
      docSummary: doc.summary,
      tasks: insertedTasks,
    });
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: input.dispatch_now
      ? "APPROVE_AND_DISPATCH_INCOMING_DOC"
      : "APPROVE_INCOMING_DIRECTIVE",
    entityType: "incoming_documents",
    entityId: id,
    metadata: {
      directive_id: directiveRow.id,
      delegation_id: authority.delegationId,
      dispatch_now: input.dispatch_now,
      task_ids: (insertedTasks ?? []).map((t) => t.id),
    },
    ipAddress,
  });

  return apiOk({
    document: updatedDoc,
    directive: directiveRow,
    tasks: insertedTasks ?? [],
  });
}
