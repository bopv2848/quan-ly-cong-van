import { z } from "zod";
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

const updateDepartmentSchema = z.object({
  id: z.string().uuid("Mã bộ phận không hợp lệ"),
  name: z.string().trim().min(2).max(150).optional(),
  subject_scope: z.string().trim().max(300).nullable().optional(),
  is_active: z.boolean().optional(),
});

export async function GET() {
  const auth = await guardAuthenticated();
  if (!auth.ok) return auth.response;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("departments")
    .select("*")
    .order("sort_order", { ascending: true });

  if (error) {
    return apiError(`Không tải được danh sách bộ phận: ${error.message}`, 500);
  }

  return apiOk(data ?? []);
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

  const parsed = updateDepartmentSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Dữ liệu cập nhật bộ phận không hợp lệ.", 400, parsed.error.flatten());
  }

  const { id, ...updates } = parsed.data;
  if (Object.keys(updates).length === 0) {
    return apiError("Không có trường nào cần cập nhật.", 400);
  }

  const supabase = await createSupabaseServerClient();
  const { data: updated, error } = await supabase
    .from("departments")
    .update(updates)
    .eq("id", id)
    .select("*")
    .single();

  if (error) {
    return apiError(`Cập nhật bộ phận thất bại: ${error.message}`, 500);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "UPDATE_DEPARTMENT",
    entityType: "departments",
    entityId: id,
    metadata: updates,
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk(updated);
}
