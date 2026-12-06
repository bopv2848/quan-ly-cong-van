import { z } from "zod";
import {
  ALLOWED_GEMINI_MODELS,
  ALLOWED_THINKING_LEVELS,
} from "@/constants/aiModels";
import { NUMBERING_MODES } from "@/constants/statuses";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import {
  guardAdminAccess,
  guardAuthenticated,
} from "@/services/security/routeAuth";
import { createSupabaseServerClient } from "@/services/supabase/server";
import { apiError, apiOk } from "@/utils/apiResponse";

const updateSettingsSchema = z.object({
  school_name: z.string().trim().min(3).max(200),
  governing_body: z.string().trim().min(3).max(200),
  locality_name: z.string().trim().min(2).max(100),
  school_symbol_code: z
    .string()
    .trim()
    .min(2)
    .max(30)
    .regex(/^[A-ZĐ0-9-]+$/i, "Mã ký hiệu chỉ gồm chữ, số và dấu gạch nối"),
  outgoing_numbering_mode: z.enum([
    NUMBERING_MODES.RIENG_THEO_LOAI,
    NUMBERING_MODES.CHUNG_HANH_CHINH_RIENG_QD,
    NUMBERING_MODES.HE_THONG_NGOAI,
  ]),
  working_days: z.array(z.number().int().min(0).max(6)).min(1),
  deadline_warning_days: z.number().int().min(1).max(30),
  allow_ai_for_internal_docs: z.boolean(),
  ai_gemini_model: z.enum(ALLOWED_GEMINI_MODELS).optional(),
  ai_thinking_level: z.enum(ALLOWED_THINKING_LEVELS).optional(),
});

export async function GET() {
  const auth = await guardAuthenticated();
  if (!auth.ok) return auth.response;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("school_settings")
    .select("*")
    .limit(1)
    .maybeSingle();

  if (error) {
    return apiError(`Không đọc được cấu hình trường: ${error.message}`, 500);
  }

  return apiOk(data);
}

export async function PATCH(request: Request) {
  const auth = await guardAdminAccess(false);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Dữ liệu cấu hình không hợp lệ.", 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("school_settings")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (!existing) {
    return apiError("Chưa khởi tạo bản ghi cấu hình trường.", 404);
  }

  const payload = {
    ...parsed.data,
    school_symbol_code: parsed.data.school_symbol_code.toUpperCase(),
  };

  const { data: updated, error } = await supabase
    .from("school_settings")
    .update(payload)
    .eq("id", existing.id)
    .select("*")
    .single();

  if (error) {
    if (/ai_gemini_model|ai_thinking_level/i.test(error.message)) {
      return apiError(
        "CSDL chưa có cột cấu hình AI (ai_gemini_model / ai_thinking_level). Vui lòng chạy file SQL migration 010_ai_model_settings.sql trên Supabase trước khi lưu.",
        500
      );
    }
    return apiError(`Cập nhật cấu hình thất bại: ${error.message}`, 500);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "UPDATE_SCHOOL_SETTINGS",
    entityType: "school_settings",
    entityId: existing.id,
    metadata: payload,
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk(updated);
}
