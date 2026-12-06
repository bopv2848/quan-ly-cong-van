import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { ROLE_CODES } from "@/constants/roles";
import type { ConfidentialityLevel } from "@/constants/statuses";
import {
  canAccessOutgoingDocument,
  canRegisterIncomingDocs,
  hasAnyRole,
} from "@/services/security/policyGuard";
import type { createSupabaseAdminClient } from "@/services/supabase/admin";
import type { CurrentUserContext } from "@/types/domain.types";
import { isValidUuid } from "@/utils/validators";

export const MAX_UPLOAD_FILE_SIZE_BYTES = 50 * 1024 * 1024;
export const DIRECT_UPLOAD_THRESHOLD_BYTES = 4 * 1024 * 1024;
export const UPLOAD_TICKET_TTL_MS = 10 * 60 * 1000;

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
]);

export const ALLOWED_OWNER_ENTITY_TYPES = new Set([
  "incoming_documents",
  "tasks",
  "outgoing_documents",
]);

export interface UploadTicketPayload {
  userId: string;
  bucketPath: string;
  originalFilename: string;
  mimeType: string;
  declaredSize: number;
  confidentialityLevel: ConfidentialityLevel;
  ownerEntityType: string | null;
  ownerEntityId: string | null;
  exp: number;
}

function getTicketSecret(secretOverride?: string): string {
  const secret = (
    secretOverride ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    ""
  ).trim();
  if (!secret) {
    throw new Error("Thiếu khóa máy chủ để ký phiếu tải tệp trực tiếp.");
  }
  return secret;
}

export function sanitizeUploadFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";
}

export function buildPrivateUploadBucketPath(filename: string): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}/${month}/${randomUUID()}-${sanitizeUploadFilename(filename)}`;
}

export function signUploadTicket(
  payload: UploadTicketPayload,
  secretOverride?: string
): string {
  const secret = getTicketSecret(secretOverride);
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const signature = createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifyUploadTicket(
  ticket: string,
  expectedUserId: string,
  secretOverride?: string
):
  | { ok: true; payload: UploadTicketPayload }
  | { ok: false; error: string } {
  const parts = ticket.trim().split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, error: "Phiếu tải tệp không đúng định dạng." };
  }

  let secret: string;
  try {
    secret = getTicketSecret(secretOverride);
  } catch {
    return { ok: false, error: "Thiếu khóa máy chủ để xác thực phiếu tải tệp." };
  }

  const [encoded, receivedSig] = parts;
  const expectedSig = createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");

  const sigBufA = Buffer.from(receivedSig, "utf8");
  const sigBufB = Buffer.from(expectedSig, "utf8");
  if (sigBufA.length !== sigBufB.length || !timingSafeEqual(sigBufA, sigBufB)) {
    return { ok: false, error: "Chữ ký phiếu tải tệp không hợp lệ." };
  }

  let payload: UploadTicketPayload;
  try {
    payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as UploadTicketPayload;
  } catch {
    return { ok: false, error: "Nội dung phiếu tải tệp bị hỏng." };
  }

  if (payload.userId !== expectedUserId) {
    return { ok: false, error: "Phiếu tải tệp không thuộc tài khoản hiện tại." };
  }

  if (!Number.isFinite(payload.exp) || payload.exp < Date.now()) {
    return {
      ok: false,
      error: "Phiếu tải tệp trực tiếp đã hết hạn. Vui lòng tải lại tệp.",
    };
  }

  if (
    !payload.bucketPath ||
    payload.bucketPath.includes("..") ||
    !/^\d{4}\/\d{2}\/[a-zA-Z0-9._-]+$/.test(payload.bucketPath)
  ) {
    return { ok: false, error: "Đường dẫn lưu trữ trong phiếu tải không hợp lệ." };
  }

  return { ok: true, payload };
}

export async function validateUploadOwnerEntity(params: {
  admin: ReturnType<typeof createSupabaseAdminClient>;
  ctx: CurrentUserContext;
  ownerEntityType: string | null;
  ownerEntityId: string | null;
}): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const { admin, ctx, ownerEntityType, ownerEntityId } = params;

  if ((ownerEntityType && !ownerEntityId) || (!ownerEntityType && ownerEntityId)) {
    return {
      ok: false,
      error: "Thông tin đối tượng sở hữu tệp không đầy đủ.",
      status: 400,
    };
  }

  if (!ownerEntityType || !ownerEntityId) {
    return { ok: true };
  }

  if (!ALLOWED_OWNER_ENTITY_TYPES.has(ownerEntityType) || !isValidUuid(ownerEntityId)) {
    return { ok: false, error: "Đối tượng gắn tệp không hợp lệ.", status: 400 };
  }

  if (ownerEntityType === "incoming_documents") {
    if (!canRegisterIncomingDocs(ctx)) {
      return {
        ok: false,
        error: "Bạn không có quyền gắn tệp trực tiếp vào hồ sơ công văn đến.",
        status: 403,
      };
    }
    const { data: doc } = await admin
      .from("incoming_documents")
      .select("id")
      .eq("id", ownerEntityId)
      .maybeSingle();
    if (!doc) {
      return { ok: false, error: "Không tìm thấy hồ sơ công văn đến.", status: 404 };
    }
    return { ok: true };
  }

  if (ownerEntityType === "tasks") {
    const { data: task } = await admin
      .from("tasks")
      .select("id, lead_department_id, directive:approval_directives(dispatched_at)")
      .eq("id", ownerEntityId)
      .maybeSingle();
    if (!task) {
      return { ok: false, error: "Không tìm thấy nhiệm vụ yêu cầu.", status: 404 };
    }
    const directive = Array.isArray(task.directive)
      ? task.directive[0]
      : task.directive;
    const isClerkOrBgh = hasAnyRole(ctx, [
      ROLE_CODES.HIEU_TRUONG,
      ROLE_CODES.PHO_HIEU_TRUONG,
      ROLE_CODES.VAN_THU,
    ]);
    const isLeadDept = ctx.departmentIds.includes(task.lead_department_id);
    if (!directive?.dispatched_at || (!isLeadDept && !isClerkOrBgh)) {
      return {
        ok: false,
        error: "Bạn không có quyền tải tệp minh chứng cho nhiệm vụ này.",
        status: 403,
      };
    }
    return { ok: true };
  }

  if (ownerEntityType === "outgoing_documents") {
    const { data: outDoc } = await admin
      .from("outgoing_documents")
      .select(
        "id, created_by, content_reviewer_id, format_reviewer_id, approver_id"
      )
      .eq("id", ownerEntityId)
      .maybeSingle();
    if (!outDoc) {
      return { ok: false, error: "Không tìm thấy hồ sơ công văn đi.", status: 404 };
    }
    if (!canAccessOutgoingDocument(ctx, outDoc)) {
      return {
        ok: false,
        error: "Bạn không có quyền gắn tệp cho hồ sơ công văn đi này.",
        status: 403,
      };
    }
  }

  return { ok: true };
}
