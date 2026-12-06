import { fetchDashboardData } from "@/features/dashboard/dashboardQueryService";
import { guardAuthenticated } from "@/services/security/routeAuth";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";

export async function GET() {
  const auth = await guardAuthenticated();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  try {
    const data = await fetchDashboardData(auth.ctx);
    return apiOk(data);
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Không tải được dữ liệu tổng quan.",
      500
    );
  }
}
