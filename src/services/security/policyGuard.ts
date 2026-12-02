import {
  ADMIN_ROLES,
  ROLE_CODES,
  type RoleCode,
} from "@/constants/roles";
import { isSupabaseConfigured } from "@/services/supabase/config";
import { createSupabaseServerClient } from "@/services/supabase/server";
import type {
  CurrentUserContext,
  Delegation,
  DocumentFile,
  UserProfile,
  UserRoleAssignment,
} from "@/types/domain.types";

export async function getCurrentUserContext(): Promise<CurrentUserContext | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) return null;

  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle();

  if (profileError || !profile || !profile.is_active) return null;

  const { data: rawRoles } = await supabase
    .from("user_role_assignments")
    .select(
      "id, user_id, role_code, department_id, assigned_domain, can_view_business_docs, is_active, department:departments(id, code, name, type)"
    )
    .eq("user_id", authUser.id)
    .eq("is_active", true);

  const roles: UserRoleAssignment[] = (rawRoles ?? []).map((row) => ({
    id: row.id,
    user_id: row.user_id,
    role_code: row.role_code as RoleCode,
    department_id: row.department_id,
    assigned_domain: row.assigned_domain,
    can_view_business_docs: row.can_view_business_docs,
    is_active: row.is_active,
    department: Array.isArray(row.department)
      ? row.department[0] ?? null
      : row.department ?? null,
  }));

  const nowIso = new Date().toISOString();
  const { data: rawDelegations } = await supabase
    .from("delegations")
    .select("*")
    .eq("grantee_id", authUser.id)
    .eq("is_revoked", false)
    .lte("valid_from", nowIso)
    .gte("valid_until", nowIso);

  const roleCodes = Array.from(new Set(roles.map((r) => r.role_code)));
  const departmentIds = Array.from(
    new Set(
      roles
        .map((r) => r.department_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  // Nghiệm thu 1: Quản trị kỹ thuật (IT Admin) KHÔNG xem được nội dung nghiệp vụ trừ khi được cấp cờ can_view_business_docs
  const canViewBusinessDocs = roles.some(
    (r) => r.role_code !== ROLE_CODES.ADMIN_KY_THUAT || r.can_view_business_docs
  );
  const canManageAdmin = roleCodes.some((code) => ADMIN_ROLES.includes(code));
  const isTechAdminOnly =
    roleCodes.includes(ROLE_CODES.ADMIN_KY_THUAT) && !canViewBusinessDocs;

  const typedProfile = profile as UserProfile;
  const mustChangePassword =
    authUser.app_metadata?.must_change_password === true ||
    Boolean(typedProfile.must_change_password);

  return {
    user: typedProfile,
    roles,
    activeDelegations: (rawDelegations ?? []) as Delegation[],
    departmentIds,
    roleCodes,
    canViewBusinessDocs,
    canManageAdmin,
    isTechAdminOnly,
    mustChangePassword,
  };
}

export function hasAnyRole(
  ctx: CurrentUserContext,
  allowedRoles: RoleCode[]
): boolean {
  return ctx.roleCodes.some((code) => allowedRoles.includes(code));
}

export function canAccessSchoolWideDocs(ctx: CurrentUserContext): boolean {
  if (!ctx.canViewBusinessDocs) return false;
  return hasAnyRole(ctx, [
    ROLE_CODES.HIEU_TRUONG,
    ROLE_CODES.PHO_HIEU_TRUONG,
    ROLE_CODES.VAN_THU,
    ROLE_CODES.QUAN_TRI_NGHIEP_VU,
  ]);
}

export async function canAccessDocumentFile(
  ctx: CurrentUserContext,
  file: DocumentFile
): Promise<boolean> {
  if (!ctx.canViewBusinessDocs) return false;
  if (file.uploaded_by === ctx.user.id) return true;
  if (canAccessSchoolWideDocs(ctx)) return true;

  if (
    file.owner_entity_type === "incoming_documents" &&
    file.owner_entity_id
  ) {
    const supabase = await createSupabaseServerClient();
    const { data: incoming } = await supabase
      .from("incoming_documents")
      .select("id, workflow_status")
      .eq("id", file.owner_entity_id)
      .maybeSingle();

    if (
      !incoming ||
      !["DA_CHUYEN_GIAO", "DANG_THUC_HIEN", "HOAN_THANH"].includes(
        incoming.workflow_status
      )
    ) {
      return false;
    }

    const { data: tasks } = await supabase
      .from("tasks")
      .select("lead_department_id, coordinating_department_ids, cc_user_ids, verifier_user_id")
      .eq("incoming_document_id", incoming.id);

    return (tasks ?? []).some((task) => {
      if (task.verifier_user_id === ctx.user.id) return true;
      if ((task.cc_user_ids ?? []).includes(ctx.user.id)) return true;
      if (ctx.departmentIds.includes(task.lead_department_id)) return true;
      return (task.coordinating_department_ids ?? []).some((deptId: string) =>
        ctx.departmentIds.includes(deptId)
      );
    });
  }

  return false;
}
