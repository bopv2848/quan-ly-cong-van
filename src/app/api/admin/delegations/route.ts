import { z } from "zod";
import { DELEGATION_SCOPES, ROLE_CODES } from "@/constants/roles";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { hasAnyRole } from "@/services/security/policyGuard";
import { guardAdminAccess } from "@/services/security/routeAuth";
import { createSupabaseServerClient } from "@/services/supabase/server";
import { apiError, apiOk } from "@/utils/apiResponse";

const createDelegationSchema = z.object({
  grantor_id: z.string().uuid().optional(),
  grantee_id: z.string().uuid("Chưa chọn người được ủy quyền"),
  scope_type: z.enum([
    DELEGATION_SCOPES.DUYET_CHI_DAO,
    DELEGATION_SCOPES.KY_THAY_VAN_BAN,
  ]),
  domain_filter: z.string().trim().max(150).nullable().optional(),
  basis_document_number: z
    .string()
    .trim()
    .min(2, "Cần nhập số quyết định / thông báo phân công"),
  valid_from: z.string().datetime({ message: "Ngày bắt đầu không hợp lệ" }),
  valid_until: z.string().datetime({ message: "Ngày kết thúc không hợp lệ" }),
});

const revokeDelegationSchema = z.object({
  id: z.string().uuid(),
  is_revoked: z.boolean(),
});

export async function GET() {
  const auth = await guardAdminAccess(false);
  if (!auth.ok) return auth.response;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("delegations")
    .select(
      "*, grantor:users!delegations_grantor_id_fkey(id, full_name, position_title), grantee:users!delegations_grantee_id_fkey(id, full_name, position_title)"
    )
    .order("created_at", { ascending: false });

  if (error) {
    return apiError(`Không tải được danh sách ủy quyền: ${error.message}`, 500);
  }

  return apiOk(data ?? []);
}

export async function POST(request: Request) {
  const auth = await guardAdminAccess(false);
  if (!auth.ok) return auth.response;

  if (
    !hasAnyRole(auth.ctx, [
      ROLE_CODES.HIEU_TRUONG,
      ROLE_CODES.QUAN_TRI_NGHIEP_VU,
      ROLE_CODES.ADMIN_KY_THUAT,
    ])
  ) {
    return apiError("Bạn không có quyền tạo văn bản ủy quyền.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = createDelegationSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Thông tin ủy quyền không hợp lệ.", 400, parsed.error.flatten());
  }

  const grantorId = parsed.data.grantor_id ?? auth.ctx.user.id;
  if (grantorId === parsed.data.grantee_id) {
    return apiError("Người ủy quyền và người nhận ủy quyền không thể trùng nhau.", 400);
  }

  if (new Date(parsed.data.valid_until) <= new Date(parsed.data.valid_from)) {
    return apiError("Thời hạn kết thúc phải sau thời điểm bắt đầu.", 400);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("delegations")
    .insert({
      grantor_id: grantorId,
      grantee_id: parsed.data.grantee_id,
      scope_type: parsed.data.scope_type,
      domain_filter: parsed.data.domain_filter ?? null,
      basis_document_number: parsed.data.basis_document_number,
      valid_from: parsed.data.valid_from,
      valid_until: parsed.data.valid_until,
    })
    .select("*")
    .single();

  if (error) {
    return apiError(`Không tạo được ủy quyền: ${error.message}`, 500);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "CREATE_DELEGATION",
    entityType: "delegations",
    entityId: data.id,
    metadata: parsed.data,
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk(data, 201);
}

export async function PATCH(request: Request) {
  const auth = await guardAdminAccess(false);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = revokeDelegationSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Yêu cầu cập nhật ủy quyền không hợp lệ.", 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("delegations")
    .update({ is_revoked: parsed.data.is_revoked })
    .eq("id", parsed.data.id)
    .select("*")
    .single();

  if (error) {
    return apiError(`Không cập nhật được ủy quyền: ${error.message}`, 500);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: parsed.data.is_revoked
      ? "REVOKE_DELEGATION"
      : "RESTORE_DELEGATION",
    entityType: "delegations",
    entityId: parsed.data.id,
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk(data);
}
