import { z } from "zod";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import {
  canEditCounters,
  guardAuthenticated,
} from "@/services/security/routeAuth";
import { createSupabaseServerClient } from "@/services/supabase/server";
import { apiError, apiOk } from "@/utils/apiResponse";

const updateCounterSchema = z.object({
  id: z.string().uuid(),
  symbol_pattern: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .refine(
      (val) => val.includes("{num}"),
      "Mẫu ký hiệu phải chứa {num} để chèn số văn bản"
    )
    .optional(),
  last_number: z.number().int().min(0).max(99999).optional(),
  external_numbering_mode: z.boolean().optional(),
});

export async function GET(request: Request) {
  const auth = await guardAuthenticated();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const yearParam = Number(
    searchParams.get("year") ?? new Date().getFullYear()
  );
  const year = Number.isInteger(yearParam)
    ? yearParam
    : new Date().getFullYear();

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("document_number_counters")
    .select("*")
    .eq("registry_year", year)
    .order("counter_group_key", { ascending: true });

  if (error) {
    return apiError(`Không đọc được bộ đếm số: ${error.message}`, 500);
  }

  return apiOk(data ?? []);
}

export async function PATCH(request: Request) {
  const auth = await guardAuthenticated();
  if (!auth.ok) return auth.response;

  if (!canEditCounters(auth.ctx)) {
    return apiError(
      "Chỉ Văn thư, Hiệu trưởng hoặc Quản trị mới được cấu hình bộ đếm số.",
      403
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = updateCounterSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Thông số bộ đếm không hợp lệ.", 400, parsed.error.flatten());
  }

  const { id, ...updates } = parsed.data;
  const supabase = await createSupabaseServerClient();
  const { data: updated, error } = await supabase
    .from("document_number_counters")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return apiError(`Cập nhật bộ đếm thất bại: ${error.message}`, 500);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "UPDATE_NUMBER_COUNTER",
    entityType: "document_number_counters",
    entityId: id,
    metadata: updates,
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk(updated);
}
