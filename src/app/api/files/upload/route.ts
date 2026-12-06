import { CONFIDENTIALITY_LEVELS, type ConfidentialityLevel } from "@/constants/statuses";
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
  ALLOWED_UPLOAD_MIME_TYPES,
  buildPrivateUploadBucketPath,
  MAX_UPLOAD_FILE_SIZE_BYTES,
  validateUploadOwnerEntity,
} from "@/services/security/uploadTicketService";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import {
  deletePrivateDocument,
  uploadPrivateDocumentBuffer,
} from "@/services/supabase/storageService";
import { apiError, apiOk } from "@/utils/apiResponse";
import { computeSha256Hex } from "@/utils/fileHash";
import { hasValidFileMagicBytes } from "@/utils/validators";

export async function POST(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError(
      "Thiếu SUPABASE_SERVICE_ROLE_KEY để lưu tệp vào vùng riêng tư.",
      503
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return apiError("Yêu cầu phải gửi ở dạng multipart/form-data.", 400);
  }

  const fileEntry = formData.get("file");
  if (!(fileEntry instanceof File)) {
    return apiError("Không tìm thấy tệp đính kèm (trường 'file').", 400);
  }

  if (fileEntry.size === 0 || fileEntry.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
    return apiError("Dung lượng tệp phải lớn hơn 0 và không vượt quá 50MB.", 400);
  }

  if (!ALLOWED_UPLOAD_MIME_TYPES.has(fileEntry.type)) {
    return apiError(
      "Chỉ hỗ trợ tải lên tệp PDF, DOCX, PNG hoặc JPG.",
      400
    );
  }

  const levelRaw = String(
    formData.get("confidentiality_level") ?? CONFIDENTIALITY_LEVELS.THUONG
  ) as ConfidentialityLevel;
  const validLevels = Object.values(CONFIDENTIALITY_LEVELS);
  if (!validLevels.includes(levelRaw)) {
    return apiError("Mức độ mật không hợp lệ.", 400);
  }

  const ownerEntityType = formData.get("owner_entity_type")
    ? String(formData.get("owner_entity_type")).trim()
    : null;
  const ownerEntityId = formData.get("owner_entity_id")
    ? String(formData.get("owner_entity_id")).trim()
    : null;

  const admin = createSupabaseAdminClient();
  const ownerCheck = await validateUploadOwnerEntity({
    admin,
    ctx: auth.ctx,
    ownerEntityType,
    ownerEntityId,
  });
  if (!ownerCheck.ok) {
    return apiError(ownerCheck.error, ownerCheck.status);
  }

  const arrayBuffer = await fileEntry.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  if (!hasValidFileMagicBytes(buffer, fileEntry.type)) {
    return apiError(
      "Nội dung tệp không khớp với định dạng khai báo (PDF/DOCX/PNG/JPG).",
      400
    );
  }
  const sha256Hash = computeSha256Hex(buffer);

  const scanResult = scanConfidentialityLocally({
    selectedLevel: levelRaw,
    filename: fileEntry.name,
    rawTextSnippet: extractDocumentTextSnippet(buffer, fileEntry.type),
  });

  const bucketPath = buildPrivateUploadBucketPath(fileEntry.name);

  try {
    await uploadPrivateDocumentBuffer({
      bucketPath,
      buffer,
      contentType: fileEntry.type,
    });
  } catch (err) {
    return apiError(
      err instanceof Error ? err.message : "Lỗi tải tệp lên kho lưu trữ.",
      500
    );
  }

  const { data: insertedFile, error: insertError } = await admin
    .from("document_files")
    .insert({
      bucket_path: bucketPath,
      original_filename: fileEntry.name,
      mime_type: fileEntry.type,
      file_size: fileEntry.size,
      sha256_hash: sha256Hash,
      confidentiality_level: levelRaw,
      is_scanned: fileEntry.type.startsWith("image/"),
      owner_entity_type: ownerEntityType,
      owner_entity_id: ownerEntityId,
      uploaded_by: auth.ctx.user.id,
    })
    .select("*")
    .single();

  if (insertError) {
    await deletePrivateDocument(bucketPath);
    return apiError(`Lỗi lưu siêu dữ liệu tệp: ${insertError.message}`, 500);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "UPLOAD_PRIVATE_FILE",
    entityType: "document_files",
    entityId: insertedFile.id,
    metadata: {
      filename: fileEntry.name,
      sha256_hash: sha256Hash,
      confidentiality_level: levelRaw,
      is_ai_blocked: scanResult.isAiBlocked,
      upload_mode: "PROXY_API",
    },
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk({ file: insertedFile, scan: scanResult }, 201);
}
