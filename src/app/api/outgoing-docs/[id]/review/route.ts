import { z } from "zod";

export const maxDuration = 60;
import { ROLE_CODES } from "@/constants/roles";
import {
  OUTGOING_STATUSES,
  REVIEW_STATUSES,
  type AmendmentType,
  type OutgoingDocType,
} from "@/constants/statuses";
import { runOutgoingAiReview } from "@/features/ai-assistant/reviewOutgoingService";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { createInAppNotifications } from "@/services/security/notificationService";
import {
  canAccessOutgoingDocument,
  canAccessSchoolWideDocs,
  hasAnyRole,
} from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import type {
  OutgoingContentJson,
  OutgoingReviewFinding,
} from "@/types/domain.types";
import { apiError, apiOk } from "@/utils/apiResponse";
import {
  checkNd30Format,
  hasBlockingNd30Errors,
} from "@/utils/nd30FormatRules";
import { isValidUuid } from "@/utils/validators";

const reviewActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("RUN_FORMAT_CHECK"),
    use_ai: z.boolean().default(false),
  }),
  z.object({
    action: z.literal("SUBMIT_FOR_REVIEW"),
  }),
  z.object({
    action: z.literal("CONTENT_REVIEW"),
    decision: z.enum(["PASSED", "ISSUES_FOUND"]),
    note: z.string().trim().max(1000).optional(),
    location: z.string().trim().max(200).optional(),
    suggestion: z.string().trim().max(1000).optional(),
  }),
  z.object({
    action: z.literal("FORMAT_REVIEW"),
    decision: z.enum(["PASSED", "ISSUES_FOUND"]),
    note: z.string().trim().max(1000).optional(),
    location: z.string().trim().max(200).optional(),
    suggestion: z.string().trim().max(1000).optional(),
  }),
  z.object({
    action: z.literal("SUBMIT_FOR_APPROVAL"),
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

  const parsed = reviewActionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      parsed.error.issues[0]?.message ?? "Thao tác rà soát không hợp lệ.",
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

  if (!canAccessOutgoingDocument(auth.ctx, doc)) {
    return apiError("Bạn không có quyền thao tác hồ sơ công văn đi này.", 403);
  }

  const { data: version } = await admin
    .from("outgoing_versions")
    .select("*")
    .eq("id", doc.current_version_id)
    .maybeSingle();

  if (!version) {
    return apiError("Không tìm thấy phiên bản dự thảo hiện tại.", 404);
  }

  const content = version.content_json as OutgoingContentJson;
  const recipients = (version.recipients_snapshot as string[]) ?? [];
  const nd30Findings = checkNd30Format({
    docType: doc.doc_type as OutgoingDocType,
    titleSummary: doc.title_summary as string,
    content,
    recipients,
  });
  const hasHardErrors = hasBlockingNd30Errors(nd30Findings);
  const input = parsed.data;

  if (input.action === "RUN_FORMAT_CHECK") {
    let aiFindings: OutgoingReviewFinding[] = [];
    let aiNotice: string | undefined;
    let aiModel: string | undefined;

    if (input.use_ai) {
      const { data: settings } = await admin
        .from("school_settings")
        .select("*")
        .limit(1)
        .maybeSingle();

      const aiRes = await runOutgoingAiReview({
        docType: doc.doc_type as OutgoingDocType,
        amendmentType: doc.amendment_type as AmendmentType,
        titleSummary: doc.title_summary as string,
        content,
        recipients,
        allowAiForInternalDocs: Boolean(settings?.allow_ai_for_internal_docs),
        preferredModel:
          typeof settings?.ai_gemini_model === "string"
            ? settings.ai_gemini_model
            : undefined,
        thinkingLevel:
          typeof settings?.ai_thinking_level === "string"
            ? (settings.ai_thinking_level as "low" | "medium" | "high")
            : undefined,
      });
      aiFindings = aiRes.findings;
      aiNotice = aiRes.notice;
      aiModel = aiRes.model;
    }

    const existingReviewerFindings = (
      (version.review_findings as OutgoingReviewFinding[]) ?? []
    ).filter((f) => f.source === "REVIEWER");
    const combinedFindings = [
      ...nd30Findings,
      ...aiFindings,
      ...existingReviewerFindings,
    ];

    const { data: updatedVer } = await admin
      .from("outgoing_versions")
      .update({
        review_findings: combinedFindings,
        format_review_status: hasHardErrors
          ? REVIEW_STATUSES.ISSUES_FOUND
          : version.format_review_status,
      })
      .eq("id", version.id)
      .select("*")
      .single();

    return apiOk({
      version: updatedVer,
      findings: combinedFindings,
      hasBlockingErrors: hasHardErrors,
      notice: aiNotice,
      aiModel,
    });
  }

  if (input.action === "SUBMIT_FOR_REVIEW") {
    if (
      doc.created_by !== auth.ctx.user.id &&
      !canAccessSchoolWideDocs(auth.ctx)
    ) {
      return apiError("Bạn không có quyền gửi rà soát hồ sơ này.", 403);
    }
    if (hasHardErrors) {
      await admin
        .from("outgoing_versions")
        .update({
          review_findings: nd30Findings,
          format_review_status: REVIEW_STATUSES.ISSUES_FOUND,
        })
        .eq("id", version.id);
      return apiError(
        "Dự thảo còn lỗi thể thức bắt buộc theo NĐ 30/2020/NĐ-CP. Vui lòng sửa theo gợi ý trước khi gửi rà soát.",
        400,
        { findings: nd30Findings }
      );
    }

    await admin
      .from("outgoing_versions")
      .update({ review_findings: nd30Findings })
      .eq("id", version.id);

    const { data: updatedDoc } = await admin
      .from("outgoing_documents")
      .update({ workflow_status: OUTGOING_STATUSES.CHO_RA_SOAT })
      .eq("id", id)
      .select("*")
      .single();

    const reviewerIds = Array.from(
      new Set(
        [doc.content_reviewer_id, doc.format_reviewer_id].filter(
          (uid): uid is string => Boolean(uid)
        )
      )
    );
    if (reviewerIds.length > 0) {
      await createInAppNotifications(
        reviewerIds.map((uid) => ({
          userId: uid,
          type: "VIEC_MOI" as const,
          title: `Dự thảo công văn đi chờ rà soát: ${(doc.title_summary as string).slice(0, 70)}`,
          body: `Phiên bản v${version.version_number} đã được gửi rà soát nội dung/thể thức.`,
          targetUrl: `/cong-van-di/${id}`,
        }))
      );
    }

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: "SUBMIT_OUTGOING_FOR_REVIEW",
      entityType: "outgoing_documents",
      entityId: id,
      versionNumber: version.version_number as number,
      ipAddress,
    });

    return apiOk({ document: updatedDoc, findings: nd30Findings });
  }

  if (input.action === "CONTENT_REVIEW") {
    const canReviewContent =
      doc.content_reviewer_id === auth.ctx.user.id ||
      hasAnyRole(auth.ctx, [
        ROLE_CODES.HIEU_TRUONG,
        ROLE_CODES.PHO_HIEU_TRUONG,
        ROLE_CODES.QUAN_TRI_NGHIEP_VU,
      ]);
    if (!canReviewContent) {
      return apiError(
        "Bạn không phải người được phân công rà soát nội dung của dự thảo này.",
        403
      );
    }
    if (
      input.decision === "ISSUES_FOUND" &&
      (!input.note || input.note.trim().length < 5)
    ) {
      return apiError(
        "Khi đánh dấu có lỗi nội dung, cần ghi rõ lý do và gợi ý chỉnh sửa (tối thiểu 5 ký tự).",
        400
      );
    }

    const existing = ((version.review_findings as OutgoingReviewFinding[]) ?? []).filter(
      (f) => !(f.source === "REVIEWER" && f.category === "CONTENT")
    );
    const nextFindings =
      input.decision === "ISSUES_FOUND"
        ? [
            ...existing,
            {
              id: `rev-content-${Date.now()}`,
              source: "REVIEWER" as const,
              category: "CONTENT" as const,
              severity: "ERROR" as const,
              location: input.location || "Nội dung dự thảo",
              reason: input.note!.trim(),
              suggestion:
                input.suggestion || "Chỉnh sửa lại nội dung theo góp ý người rà soát.",
            },
          ]
        : existing;

    const { data: updatedVer } = await admin
      .from("outgoing_versions")
      .update({
        content_review_status: input.decision,
        review_findings: nextFindings,
      })
      .eq("id", version.id)
      .select("*")
      .single();

    if (input.decision === "ISSUES_FOUND") {
      await admin
        .from("outgoing_documents")
        .update({ workflow_status: OUTGOING_STATUSES.TRA_LAI })
        .eq("id", id);

      await createInAppNotifications([
        {
          userId: doc.created_by as string,
          type: "BI_TRA_LAI",
          title: `Rà soát nội dung trả lại: ${(doc.title_summary as string).slice(0, 70)}`,
          body: input.note!,
          targetUrl: `/cong-van-di/${id}`,
        },
      ]);
    }

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: `OUTGOING_CONTENT_REVIEW_${input.decision}`,
      entityType: "outgoing_documents",
      entityId: id,
      versionNumber: version.version_number as number,
      reason: input.note,
      ipAddress,
    });

    return apiOk({ version: updatedVer, findings: nextFindings });
  }

  if (input.action === "FORMAT_REVIEW") {
    const canReviewFormat =
      doc.format_reviewer_id === auth.ctx.user.id ||
      hasAnyRole(auth.ctx, [
        ROLE_CODES.VAN_THU,
        ROLE_CODES.HIEU_TRUONG,
        ROLE_CODES.PHO_HIEU_TRUONG,
        ROLE_CODES.QUAN_TRI_NGHIEP_VU,
      ]);
    if (!canReviewFormat) {
      return apiError(
        "Bạn không phải người được phân công rà soát thể thức NĐ 30 của dự thảo này.",
        403
      );
    }

    if (input.decision === "PASSED" && hasHardErrors) {
      return apiError(
        "Không thể xác nhận đạt thể thức vì bản thảo vẫn còn lỗi bắt buộc theo NĐ 30/2020/NĐ-CP.",
        400,
        { findings: nd30Findings }
      );
    }

    if (
      input.decision === "ISSUES_FOUND" &&
      (!input.note || input.note.trim().length < 5)
    ) {
      return apiError(
        "Khi đánh dấu lỗi thể thức, cần ghi rõ vị trí và cách sửa (tối thiểu 5 ký tự).",
        400
      );
    }

    const existing = ((version.review_findings as OutgoingReviewFinding[]) ?? []).filter(
      (f) => f.source === "REVIEWER" && f.category === "CONTENT"
    );
    const nextFindings: OutgoingReviewFinding[] = [
      ...nd30Findings,
      ...existing,
      ...(input.decision === "ISSUES_FOUND"
        ? [
            {
              id: `rev-format-${Date.now()}`,
              source: "REVIEWER" as const,
              category: "FORMAT" as const,
              severity: "ERROR" as const,
              location: input.location || "Thể thức NĐ 30",
              reason: input.note!.trim(),
              suggestion:
                input.suggestion || "Điều chỉnh thể thức đúng Phụ lục I NĐ 30.",
            },
          ]
        : []),
    ];

    const { data: updatedVer } = await admin
      .from("outgoing_versions")
      .update({
        format_review_status: input.decision,
        review_findings: nextFindings,
      })
      .eq("id", version.id)
      .select("*")
      .single();

    if (input.decision === "ISSUES_FOUND") {
      await admin
        .from("outgoing_documents")
        .update({ workflow_status: OUTGOING_STATUSES.TRA_LAI })
        .eq("id", id);

      await createInAppNotifications([
        {
          userId: doc.created_by as string,
          type: "BI_TRA_LAI",
          title: `Lỗi thể thức NĐ 30: ${(doc.title_summary as string).slice(0, 70)}`,
          body: input.note!,
          targetUrl: `/cong-van-di/${id}`,
        },
      ]);
    }

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: `OUTGOING_FORMAT_REVIEW_${input.decision}`,
      entityType: "outgoing_documents",
      entityId: id,
      versionNumber: version.version_number as number,
      reason: input.note,
      ipAddress,
    });

    return apiOk({ version: updatedVer, findings: nextFindings });
  }

  // SUBMIT_FOR_APPROVAL
  if (hasHardErrors) {
    await admin
      .from("outgoing_versions")
      .update({
        review_findings: nd30Findings,
        format_review_status: REVIEW_STATUSES.ISSUES_FOUND,
      })
      .eq("id", version.id);
    return apiError(
      "Không thể trình duyệt vì dự thảo còn lỗi thể thức bắt buộc theo NĐ 30/2020/NĐ-CP.",
      400,
      { findings: nd30Findings }
    );
  }

  const { data: updatedDoc } = await admin
    .from("outgoing_documents")
    .update({ workflow_status: OUTGOING_STATUSES.CHO_DUYET })
    .eq("id", id)
    .select("*")
    .single();

  const approverTarget = doc.approver_id as string | null;
  if (approverTarget) {
    await createInAppNotifications([
      {
        userId: approverTarget,
        type: "VIEC_MOI",
        title: `Công văn đi chờ duyệt bản thảo: ${(doc.title_summary as string).slice(0, 70)}`,
        body: `Phiên bản v${version.version_number} đã sẵn sàng trình Hiệu trưởng duyệt bản thảo.`,
        targetUrl: `/cong-van-di/${id}`,
      },
    ]);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "SUBMIT_OUTGOING_FOR_APPROVAL",
    entityType: "outgoing_documents",
    entityId: id,
    versionNumber: version.version_number as number,
    ipAddress,
  });

  return apiOk({ document: updatedDoc });
}
