import { fetchTasksList } from "@/features/tasks/tasksQueryService";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { apiError, apiOk } from "@/utils/apiResponse";

export async function GET(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError("Thiếu cấu hình khóa máy chủ Supabase.", 503);
  }

  const { searchParams } = new URL(request.url);
  const statusFilter = searchParams.get("status") ?? "";
  const includeUndispatched = searchParams.get("includeUndispatched") === "1";

  try {
    const enrichedTasks = await fetchTasksList(auth.ctx, {
      status: statusFilter,
      includeUndispatched,
    });
    return apiOk(enrichedTasks);
  } catch (err) {
    return apiError(
      err instanceof Error
        ? err.message
        : "Không tải được danh sách việc được giao.",
      500
    );
  }
}
