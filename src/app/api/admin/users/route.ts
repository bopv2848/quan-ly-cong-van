import { z } from "zod";
import { ROLE_CODES, type RoleCode } from "@/constants/roles";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { guardAdminAccess } from "@/services/security/routeAuth";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { createSupabaseServerClient } from "@/services/supabase/server";
import { apiError, apiOk } from "@/utils/apiResponse";

const roleEnum = z.enum([
  ROLE_CODES.HIEU_TRUONG,
  ROLE_CODES.PHO_HIEU_TRUONG,
  ROLE_CODES.VAN_THU,
  ROLE_CODES.DAU_MOI_DOAN,
  ROLE_CODES.DAU_MOI_DOI,
  ROLE_CODES.TO_TRUONG,
  ROLE_CODES.ADMIN_KY_THUAT,
  ROLE_CODES.QUAN_TRI_NGHIEP_VU,
]);

const createUserSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email("Email không hợp lệ"),
  password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự"),
  phone: z.string().trim().max(20).optional().nullable(),
  position_title: z.string().trim().max(120).optional().nullable(),
  roles: z
    .array(
      z.object({
        role_code: roleEnum,
        department_id: z.string().uuid().nullable().optional(),
        assigned_domain: z.string().trim().max(120).nullable().optional(),
        can_view_business_docs: z.boolean().optional(),
      })
    )
    .min(1, "Cần gán ít nhất 1 vai trò"),
});

const patchUserSchema = z.object({
  user_id: z.string().uuid(),
  is_active: z.boolean().optional(),
  add_role: z
    .object({
      role_code: roleEnum,
      department_id: z.string().uuid().nullable().optional(),
      assigned_domain: z.string().trim().max(120).nullable().optional(),
      can_view_business_docs: z.boolean().optional(),
    })
    .optional(),
  remove_assignment_id: z.string().uuid().optional(),
});

export async function GET() {
  const auth = await guardAdminAccess(false);
  if (!auth.ok) return auth.response;

  const supabase = await createSupabaseServerClient();
  const { data: users, error } = await supabase
    .from("users")
    .select(
      "*, roles:user_role_assignments(id, user_id, role_code, department_id, assigned_domain, can_view_business_docs, is_active, department:departments(id, code, name, type))"
    )
    .order("created_at", { ascending: true });

  if (error) {
    return apiError(`Không tải được danh sách người dùng: ${error.message}`, 500);
  }

  return apiOk(users ?? []);
}

export async function POST(request: Request) {
  const auth = await guardAdminAccess(true);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Thông tin tài khoản không hợp lệ.", 400, parsed.error.flatten());
  }

  const admin = createSupabaseAdminClient();
  const { data: createdAuth, error: authErr } =
    await admin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      app_metadata: { must_change_password: true },
      user_metadata: { full_name: parsed.data.full_name },
    });

  if (authErr || !createdAuth.user) {
    return apiError(
      `Không tạo được tài khoản xác thực: ${authErr?.message ?? "Lỗi không rõ"}`,
      400
    );
  }

  const newUserId = createdAuth.user.id;
  const baseProfile = {
    id: newUserId,
    full_name: parsed.data.full_name,
    email: parsed.data.email,
    phone: parsed.data.phone ?? null,
    position_title: parsed.data.position_title ?? null,
    is_active: true,
  };

  let { error: profileErr } = await admin.from("users").insert({
    ...baseProfile,
    must_change_password: true,
  });

  if (
    profileErr &&
    (profileErr.code === "42703" ||
      profileErr.code === "PGRST204" ||
      profileErr.message.includes("must_change_password"))
  ) {
    ({ error: profileErr } = await admin.from("users").insert(baseProfile));
  }

  if (profileErr) {
    await admin.auth.admin.deleteUser(newUserId);
    return apiError(`Lỗi lưu hồ sơ người dùng: ${profileErr.message}`, 500);
  }

  const roleRows = parsed.data.roles.map((r) => ({
    user_id: newUserId,
    role_code: r.role_code as RoleCode,
    department_id: r.department_id ?? null,
    assigned_domain: r.assigned_domain ?? null,
    can_view_business_docs:
      r.role_code === ROLE_CODES.ADMIN_KY_THUAT
        ? Boolean(r.can_view_business_docs)
        : true,
    is_active: true,
  }));

  const { error: roleErr } = await admin
    .from("user_role_assignments")
    .insert(roleRows);

  if (roleErr) {
    await admin.auth.admin.deleteUser(newUserId);
    return apiError(`Lỗi gán vai trò: ${roleErr.message}`, 500);
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "CREATE_USER_ACCOUNT",
    entityType: "users",
    entityId: newUserId,
    metadata: { email: parsed.data.email, roles: parsed.data.roles },
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk({ id: newUserId, email: parsed.data.email }, 201);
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

  const parsed = patchUserSchema.safeParse(body);
  if (!parsed.success) {
    return apiError("Dữ liệu cập nhật tài khoản không hợp lệ.", 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();

  if (typeof parsed.data.is_active === "boolean") {
    const { error } = await supabase
      .from("users")
      .update({ is_active: parsed.data.is_active })
      .eq("id", parsed.data.user_id);
    if (error) {
      return apiError(`Không cập nhật được trạng thái tài khoản: ${error.message}`, 500);
    }
  }

  if (parsed.data.add_role) {
    const r = parsed.data.add_role;
    const { error } = await supabase.from("user_role_assignments").insert({
      user_id: parsed.data.user_id,
      role_code: r.role_code,
      department_id: r.department_id ?? null,
      assigned_domain: r.assigned_domain ?? null,
      can_view_business_docs:
        r.role_code === ROLE_CODES.ADMIN_KY_THUAT
          ? Boolean(r.can_view_business_docs)
          : true,
      is_active: true,
    });
    if (error) {
      return apiError(`Không thêm được vai trò: ${error.message}`, 400);
    }
  }

  if (parsed.data.remove_assignment_id) {
    const { error } = await supabase
      .from("user_role_assignments")
      .delete()
      .eq("id", parsed.data.remove_assignment_id)
      .eq("user_id", parsed.data.user_id);
    if (error) {
      return apiError(`Không gỡ được vai trò: ${error.message}`, 500);
    }
  }

  await writeAuditLog({
    actorId: auth.ctx.user.id,
    actorRoleSnapshot: auth.ctx.roleCodes.join(","),
    actionCode: "UPDATE_USER_ROLES",
    entityType: "users",
    entityId: parsed.data.user_id,
    metadata: parsed.data,
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk({ updated: true });
}
