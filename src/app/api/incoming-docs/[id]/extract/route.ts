import { z } from "zod";
import { executeIncomingExtraction } from "@/features/ai-assistant/extractIncomingService";
import { extractRequestIp } from "@/services/security/auditLogService";
import { canRegisterIncomingDocs } from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import type { DocumentFile, IncomingDocument } from "@/types/domain.types";
import { apiError, apiOk } from "@/utils/apiResponse";
import { isValidUuid } from "@/utils/validators";

export const maxDuration = 60;

const extractRequestSchema = z.object({
  mode: z.enum(["AUTO", "MOCK", "MANUAL"]).default("AUTO"),
  manualPayload: z
    .object({
      summary: z.string().trim().min(1),
      school_scope: z.string().default("Toàn trường"),
      source_deadline_text: z.string().nullable().default(null),
      source_deadline_date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .default(null),
      suggested_internal_deadline_date: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .nullable()
        .default(null),
      requirements: z
        .array(
          z.object({
            title: z.string(),
            detail: z.string(),
            page_ref: z.string().default("Thủ công"),
            section_ref: z.string().default("Văn thư nhập"),
            needs_verification: z.boolean().default(false),
          })
        )
        .max(50)
        .default([]),
      suggested_departments: z
        .array(
          z.object({
            department_code: z.string(),
            department_name: z.string(),
            role: z.enum(["CHU_TRI", "PHOI_HOP"]).default("CHU_TRI"),
            reason: z.string(),
          })
        )
        .max(20)
        .default([]),
      suggested_directive: z.string().default(""),
      missing_appendix_suspected: z.boolean().default(false),
      scan_quality_warning: z.string().nullable().default(null),
      warning_flags: z.array(z.string()).max(30).default([]),
    })
    .optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!canRegisterIncomingDocs(auth.ctx)) {
    return apiError(
      "Bạn không có quyền chạy Trợ lý AI hoặc lập phiếu trình cho hồ sơ này.",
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

  const parsed = extractRequestSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Tham số trích xuất không hợp lệ.", 400, parsed.error.flatten());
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

  let primaryFile: DocumentFile | null = null;
  if (doc.primary_file_id) {
    const { data: pf } = await admin
      .from("document_files")
      .select("*")
      .eq("id", doc.primary_file_id)
      .maybeSingle();
    primaryFile = (pf as DocumentFile | null) ?? null;
  }

  try {
    const result = await executeIncomingExtraction({
      doc: doc as IncomingDocument,
      primaryFile,
      mode: parsed.data.mode,
      manualPayload: parsed.data.manualPayload,
      ctx: auth.ctx,
      ipAddress: extractRequestIp(request.headers),
    });

    if (result.blocked) {
      return apiError(result.reason, 403, {
        blocked: true,
        indicators: result.indicators,
      });
    }

    return apiOk(
      {
        extraction: result.extraction,
        fallbackNotice: result.fallbackNotice ?? null,
      },
      201
    );
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Không thể xử lý trích xuất văn bản.",
      500
    );
  }
}
