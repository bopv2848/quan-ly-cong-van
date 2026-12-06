import { z } from "zod";
import {
  CONFIDENTIALITY_LEVELS,
  type ConfidentialityLevel,
} from "@/constants/statuses";
import { guardBusinessAccess } from "@/services/security/routeAuth";
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  buildPrivateUploadBucketPath,
  MAX_UPLOAD_FILE_SIZE_BYTES,
  signUploadTicket,
  UPLOAD_TICKET_TTL_MS,
  validateUploadOwnerEntity,
} from "@/services/security/uploadTicketService";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";
import { createPrivateSignedUploadUrl } from "@/services/supabase/storageService";
import { apiError, apiOk } from "@/utils/apiResponse";

const requestUploadUrlSchema = z.object({
  filename: z.string().trim().min(1).max(260),
  mime_type: z.string().trim().min(1).max(120),
  file_size: z.number().int().min(1).max(MAX_UPLOAD_FILE_SIZE_BYTES),
  confidentiality_level: z
    .enum([
      CONFIDENTIALITY_LEVELS.THUONG,
      CONFIDENTIALITY_LEVELS.MAT,
      CONFIDENTIALITY_LEVELS.TOI_MAT,
      CONFIDENTIALITY_LEVELS.TUYET_MAT,
    ])
    .default(CONFIDENTIALITY_LEVELS.THUONG),
  owner_entity_type: z.string().trim().optional().nullable(),
  owner_entity_id: z.string().trim().optional().nullable(),
});

export async function POST(request: Request) {
  const auth = await guardBusinessAccess();
  if (!auth.ok) return auth.response;

  if (!isServiceRoleConfigured()) {
    return apiError(
      "Thiếu SUPABASE_SERVICE_ROLE_KEY để cấp liên kết tải tệp trực tiếp.",
      503
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu yêu cầu tải tệp không đúng định dạng JSON.", 400);
  }

  const parsed = requestUploadUrlSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Thông tin tệp tải lên không hợp lệ (tối đa 50MB).",
      400,
      parsed.error.flatten()
    );
  }

  const input = parsed.data;
  if (!ALLOWED_UPLOAD_MIME_TYPES.has(input.mime_type)) {
    return apiError(
      "Chỉ hỗ trợ tải lên tệp PDF, DOCX, PNG hoặc JPG.",
      400
    );
  }

  const admin = createSupabaseAdminClient();
  const ownerCheck = await validateUploadOwnerEntity({
    admin,
    ctx: auth.ctx,
    ownerEntityType: input.owner_entity_type ?? null,
    ownerEntityId: input.owner_entity_id ?? null,
  });
  if (!ownerCheck.ok) {
    return apiError(ownerCheck.error, ownerCheck.status);
  }

  const bucketPath = buildPrivateUploadBucketPath(input.filename);

  let signed: { signedUrl: string; token: string; path: string };
  try {
    signed = await createPrivateSignedUploadUrl(bucketPath);
  } catch (err) {
    return apiError(
      err instanceof Error
        ? err.message
        : "Không tạo được liên kết tải tệp trực tiếp.",
      500
    );
  }

  const uploadTicket = signUploadTicket({
    userId: auth.ctx.user.id,
    bucketPath,
    originalFilename: input.filename,
    mimeType: input.mime_type,
    declaredSize: input.file_size,
    confidentialityLevel: input.confidentiality_level as ConfidentialityLevel,
    ownerEntityType: input.owner_entity_type ?? null,
    ownerEntityId: input.owner_entity_id ?? null,
    exp: Date.now() + UPLOAD_TICKET_TTL_MS,
  });

  return apiOk({
    signed_url: signed.signedUrl,
    token: signed.token,
    bucket_path: bucketPath,
    upload_ticket: uploadTicket,
  });
}
