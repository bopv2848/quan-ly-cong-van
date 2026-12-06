import { z } from "zod";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import {
  extractDocumentTextSnippet,
  scanConfidentialityLocally,
} from "@/services/security/confidentialityScanner";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import {
  MAX_UPLOAD_FILE_SIZE_BYTES,
  validateUploadOwnerEntity,
  verifyUploadTicket,
} from "@/services/security/uploadTicketService";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import {
  deletePrivateDocument,
  downloadPrivateDocumentBuffer,
} from "@/services/supabase/storageService";
import { apiError, apiOk } from "@/utils/apiResponse";
import { computeSha256Hex } from "@/utils/fileHash";
import { hasValidFileMagicBytes } from "@/utils/validators";

export const maxDuration = 60;

const completeUploadSchema = z.object({
  upload_ticket: z.string().min(20),
});

export async function POST(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError(
      "Thiếu SUPABASE_SERVICE_ROLE_KEY để hoàn tất xác thực tệp.",
      503
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu xác nhận tải tệp không đúng định dạng JSON.", 400);
  }

  const parsed = completeUploadSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Thiếu phiếu xác nhận tải tệp trực tiếp.", 400);
  }

  const verified = verifyUploadTicket(parsed.data.upload_ticket, auth.ctx.user.id);
  if (!verified.ok) {
    return apiError(verified.error, 403);
  }

  const ticket = verified.payload;
  const admin = createSupabaseAdminClient();

  const ownerCheck = await validateUploadOwnerEntity({
    admin,
    ctx: auth.ctx,
    ownerEntityType: ticket.ownerEntityType,
    ownerEntityId: ticket.ownerEntityId,
  });
  if (!ownerCheck.ok) {
    await deletePrivateDocument(ticket.bucketPath);
    return apiError(ownerCheck.error, ownerCheck.status);
  }

  let buffer: Buffer;
  try {
    buffer = await downloadPrivateDocumentBuffer(ticket.bucketPath);
  } catch {
    return apiError(
      "Không tìm thấy tệp vừa tải trên kho riêng tư. Vui lòng thử tải lại.",
      404
    );
  }

  if (buffer.byteLength === 0 || buffer.byteLength > MAX_UPLOAD_FILE_SIZE_BYTES) {
    await deletePrivateDocument(ticket.bucketPath);
    return apiError(
      "Dung lượng tệp thực tế phải lớn hơn 0 và không vượt quá 50MB.",
      400
    );
  }

  if (!hasValidFileMagicBytes(buffer, ticket.mimeType)) {
    await deletePrivateDocument(ticket.bucketPath);
    return apiError(
      "Nội dung tệp không khớp với định dạng khai báo (PDF/DOCX/PNG/JPG).",
      400
    );
  }

  const sha256Hash = computeSha256Hex(buffer);
  const scanResult = scanConfidentialityLocally({
    selectedLevel: ticket.confidentialityLevel,
    filename: ticket.originalFilename,
    rawTextSnippet: extractDocumentTextSnippet(buffer, ticket.mimeType),
  });

  const { data: insertedFile, error: insertError } = await admin
    .from("document_files")
    .insert({
      bucket_path: ticket.bucketPath,
      original_filename: ticket.originalFilename,
      mime_type: ticket.mimeType,
      file_size: buffer.byteLength,
      sha256_hash: sha256Hash,
      confidentiality_level: ticket.confidentialityLevel,
      is_scanned: ticket.mimeType.startsWith("image/"),
      owner_entity_type: ticket.ownerEntityType,
      owner_entity_id: ticket.ownerEntityId,
      uploaded_by: auth.ctx.user.id,
    })
    .select("*")
    .single();

  if (insertError) {
    await deletePrivateDocument(ticket.bucketPath);
    return apiError(`Lỗi lưu siêu dữ liệu tệp: ${insertError.message}`, 500);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "UPLOAD_PRIVATE_FILE",
    entityType: "document_files",
    entityId: insertedFile.id,
    metadata: {
      filename: ticket.originalFilename,
      sha256_hash: sha256Hash,
      confidentiality_level: ticket.confidentialityLevel,
      is_ai_blocked: scanResult.isAiBlocked,
      upload_mode: "DIRECT_SIGNED",
    },
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk({ file: insertedFile, scan: scanResult }, 201);
}
