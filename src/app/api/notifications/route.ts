import { z } from "zod";
import { guardAuthenticated } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";

const markReadSchema = z.object({
  id: z.string().uuid().optional(),
  mark_all: z.boolean().optional(),
});

export async function GET() {
  const auth = await guardAuthenticated();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const admin = createSupabaseAdminClient();
  const [{ data: items, error }, { count: unreadCount }] = await Promise.all([
    admin
      .from("notifications")
      .select("id, type, title, body, target_url, is_read, created_at")
      .eq("user_id", auth.ctx.user.id)
      .order("created_at", { ascending: false })
      .limit(20),
    admin
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", auth.ctx.user.id)
      .eq("is_read", false),
  ]);

  if (error) {
    return apiError(`Không tải được thông báo: ${error.message}`, 500);
  }

  return apiOk({
    items: items ?? [],
    unreadCount: unreadCount ?? 0,
  });
}

export async function PATCH(request: Request) {
  const auth = await guardAuthenticated();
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

  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Yêu cầu cập nhật thông báo không hợp lệ.", 400);
  }

  const admin = createSupabaseAdminClient();
  if (parsed.data.mark_all) {
    await admin
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", auth.ctx.user.id)
      .eq("is_read", false);
  } else if (parsed.data.id) {
    await admin
      .from("notifications")
      .update({ is_read: true })
      .eq("id", parsed.data.id)
      .eq("user_id", auth.ctx.user.id);
  }

  return apiOk({ updated: true });
}
