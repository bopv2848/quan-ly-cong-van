import type { OutgoingDocType } from "@/constants/statuses";
import { generateNd30DocxBuffer } from "@/services/export/docxExportService";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { canAccessOutgoingDocument } from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import type { OutgoingContentJson } from "@/types/domain.types";
import { apiError } from "@/utils/apiResponse";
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
    return apiError("Mã hồ sơ công văn đi không hợp lệ.", 400);
  }

  const { searchParams } = new URL(request.url);
  const versionIdParam = searchParams.get("versionId");

  const admin = createSupabaseAdminClient();
  const { data: doc } = await admin
    .from("outgoing_documents")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!doc) {
    return apiError("Không tìm thấy hồ sơ công văn đi.", 404);
  }

  if (!canAccessOutgoingDocument(auth.ctx, doc)) {
    return apiError("Bạn không có quyền tải bản thảo công văn đi này.", 403);
  }

  const targetVersionId =
    versionIdParam && isValidUuid(versionIdParam)
      ? versionIdParam
      : (doc.current_version_id as string | null);

  if (!targetVersionId) {
    return apiError("Hồ sơ chưa có phiên bản dự thảo để xuất.", 404);
  }

  const [{ data: version }, { data: settings }] = await Promise.all([
    admin
      .from("outgoing_versions")
      .select("*")
      .eq("id", targetVersionId)
      .eq("outgoing_document_id", id)
      .maybeSingle(),
    admin
      .from("school_settings")
      .select("school_symbol_code")
      .limit(1)
      .maybeSingle(),
  ]);

  if (!version) {
    return apiError("Không tìm thấy phiên bản dự thảo yêu cầu.", 404);
  }

  const buffer = await generateNd30DocxBuffer({
    docType: doc.doc_type as OutgoingDocType,
    officialSymbol: (doc.official_symbol as string | null) ?? null,
    issuedDate: (doc.issued_date as string | null) ?? null,
    schoolSymbolCode: settings?.school_symbol_code ?? "THCSTH",
    content: version.content_json as OutgoingContentJson,
    recipients: (version.recipients_snapshot as string[]) ?? [],
  });

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "EXPORT_OUTGOING_DOCX",
    entityType: "outgoing_documents",
    entityId: id,
    versionNumber: version.version_number as number,
    ipAddress: extractRequestIp(request.headers),
  });

  const safeSlug = String(doc.official_symbol ?? `du-thao-v${version.version_number}`)
    .replace(/[^a-zA-Z0-9._-]/g, "_");

  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${safeSlug}.docx"`,
      "Cache-Control": "no-store",
    },
  });
}
