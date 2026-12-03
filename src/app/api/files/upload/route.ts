import { randomUUID } from "node:crypto";
import { ROLE_CODES } from "@/constants/roles";
import { CONFIDENTIALITY_LEVELS, type ConfidentialityLevel } from "@/constants/statuses";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import {
  extractDocumentTextSnippet,
  scanConfidentialityLocally,
} from "@/services/security/confidentialityScanner";
import {
  canAccessOutgoingDocument,
  canRegisterIncomingDocs,
  hasAnyRole,
} from "@/services/security/policyGuard";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import {
  deletePrivateDocument,
  uploadPrivateDocumentBuffer,
} from "@/services/supabase/storageService";
import { apiError, apiOk } from "@/utils/apiResponse";
import { computeSha256Hex } from "@/utils/fileHash";
import { hasValidFileMagicBytes, isValidUuid } from "@/utils/validators";

const ALLOWED_OWNER_ENTITY_TYPES = new Set([
  "incoming_documents",
  "tasks",
  "outgoing_documents",
]);

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
]);

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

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

  if (fileEntry.size === 0 || fileEntry.size > MAX_FILE_SIZE_BYTES) {
    return apiError("Dung lượng tệp phải lớn hơn 0 và không vượt quá 25MB.", 400);
  }

  if (!ALLOWED_MIME_TYPES.has(fileEntry.type)) {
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

  if ((ownerEntityType && !ownerEntityId) || (!ownerEntityType && ownerEntityId)) {
    return apiError(
      "Thông tin đối tượng sở hữu tệp không đầy đủ.",
      400
    );
  }

  const admin = createSupabaseAdminClient();
  if (ownerEntityType && ownerEntityId) {
    if (!ALLOWED_OWNER_ENTITY_TYPES.has(ownerEntityType) || !isValidUuid(ownerEntityId)) {
      return apiError("Đối tượng gắn tệp không hợp lệ.", 400);
    }

    if (ownerEntityType === "incoming_documents") {
      if (!canRegisterIncomingDocs(auth.ctx)) {
        return apiError(
          "Bạn không có quyền gắn tệp trực tiếp vào hồ sơ công văn đến.",
          403
        );
      }
      const { data: doc } = await admin
        .from("incoming_documents")
        .select("id")
        .eq("id", ownerEntityId)
        .maybeSingle();
      if (!doc) {
        return apiError("Không tìm thấy hồ sơ công văn đến.", 404);
      }
    } else if (ownerEntityType === "tasks") {
      const { data: task } = await admin
        .from("tasks")
        .select("id, lead_department_id, directive:approval_directives(dispatched_at)")
        .eq("id", ownerEntityId)
        .maybeSingle();
      if (!task) {
        return apiError("Không tìm thấy nhiệm vụ yêu cầu.", 404);
      }
      const directive = Array.isArray(task.directive)
        ? task.directive[0]
        : task.directive;
      const isClerkOrBgh = hasAnyRole(auth.ctx, [
        ROLE_CODES.HIEU_TRUONG,
        ROLE_CODES.PHO_HIEU_TRUONG,
        ROLE_CODES.VAN_THU,
      ]);
      const isLeadDept = auth.ctx.departmentIds.includes(task.lead_department_id);
      if (!directive?.dispatched_at || (!isLeadDept && !isClerkOrBgh)) {
        return apiError(
          "Bạn không có quyền tải tệp minh chứng cho nhiệm vụ này.",
          403
        );
      }
    } else if (ownerEntityType === "outgoing_documents") {
      const { data: outDoc } = await admin
        .from("outgoing_documents")
        .select(
          "id, created_by, content_reviewer_id, format_reviewer_id, approver_id"
        )
        .eq("id", ownerEntityId)
        .maybeSingle();
      if (!outDoc) {
        return apiError("Không tìm thấy hồ sơ công văn đi.", 404);
      }
      if (!canAccessOutgoingDocument(auth.ctx, outDoc)) {
        return apiError(
          "Bạn không có quyền gắn tệp cho hồ sơ công văn đi này.",
          403
        );
      }
    }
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

  const now = new Date();
  const bucketPath = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${randomUUID()}-${sanitizeFilename(fileEntry.name)}`;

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
    },
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk({ file: insertedFile, scan: scanResult }, 201);
}
