import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";

export async function GET() {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const admin = createSupabaseAdminClient();
  const [{ data: departments, error: deptErr }, { data: users, error: userErr }, { data: settings }] =
    await Promise.all([
      admin
        .from("departments")
        .select("id, code, name, type, subject_scope, is_active, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      admin
        .from("users")
        .select(
          "id, full_name, email, position_title, is_active, roles:user_role_assignments(role_code, department_id, is_active)"
        )
        .eq("is_active", true)
        .order("full_name", { ascending: true }),
      admin
        .from("school_settings")
        .select("working_days, deadline_warning_days, allow_ai_for_internal_docs")
        .limit(1)
        .maybeSingle(),
    ]);

  if (deptErr || userErr) {
    return apiError(
      `Không tải được danh mục hệ thống: ${(deptErr ?? userErr)?.message}`,
      500
    );
  }

  return apiOk({
    departments: departments ?? [],
    users: users ?? [],
    settings: settings ?? {
      working_days: [1, 2, 3, 4, 5],
      deadline_warning_days: 2,
      allow_ai_for_internal_docs: false,
    },
  });
}
