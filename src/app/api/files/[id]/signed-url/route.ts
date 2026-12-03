import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { canAccessDocumentFile } from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import {
  createPrivateSignedUrl,
  SIGNED_URL_EXPIRES_SECONDS,
} from "@/services/supabase/storageService";
import type { DocumentFile } from "@/types/domain.types";
import { apiError, apiOk } from "@/utils/apiResponse";
import { isValidUuid } from "@/utils/validators";

export async function GET(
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
    return apiError("Mã tệp không hợp lệ.", 400);
  }
  const admin = createSupabaseAdminClient();
  const { data: file, error } = await admin
    .from("document_files")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    return apiError(`Không truy vấn được thông tin tệp: ${error.message}`, 500);
  }

  if (!file) {
    return apiError("Không tìm thấy tệp yêu cầu.", 404);
  }

  const allowed = await canAccessDocumentFile(auth.ctx, file as DocumentFile);
  if (!allowed) {
    return apiError(
      "Bạn chưa được cấp quyền hoặc hồ sơ chưa được chuyển giao để xem tệp này.",
      403
    );
  }

  const { searchParams } = new URL(request.url);
  const isDownload = searchParams.get("download") === "1";

  try {
    const signedUrl = await createPrivateSignedUrl(
      file.bucket_path,
      isDownload ? file.original_filename : undefined
    );

    await writeAuditLog({
      actorId: auth.ctx.user.id,
      actorRoleSnapshot: auth.ctx.roleCodes.join(","),
      actionCode: isDownload ? "DOWNLOAD_PRIVATE_FILE" : "VIEW_PRIVATE_FILE",
      entityType: "document_files",
      entityId: file.id,
      metadata: { filename: file.original_filename },
      ipAddress: extractRequestIp(request.headers),
    });

    return apiOk({
      signedUrl,
      expiresInSeconds: SIGNED_URL_EXPIRES_SECONDS,
      filename: file.original_filename,
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Không thể cấp liên kết tải tệp.",
      500
    );
  }
}
