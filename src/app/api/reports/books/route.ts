import { queryScopedBooksData } from "@/features/reports-books/booksQueryService";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";
import { isValidUuid } from "@/utils/validators";

export async function GET(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const { searchParams } = new URL(request.url);
  const yearParam = Number(
    searchParams.get("year") ?? new Date().getFullYear()
  );
  const year = Number.isInteger(yearParam)
    ? yearParam
    : new Date().getFullYear();
  const departmentId = searchParams.get("departmentId")?.trim() || undefined;
  const statusFilter = searchParams.get("status")?.trim() || undefined;

  if (departmentId && !isValidUuid(departmentId)) {
    return apiError("Mã bộ phận lọc không hợp lệ.", 400);
  }

  const admin = createSupabaseAdminClient();
  const data = await queryScopedBooksData({
    admin,
    ctx: auth.ctx,
    year,
    departmentId,
    statusFilter,
  });

  return apiOk({ year, ...data });
}
