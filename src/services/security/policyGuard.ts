import { cache } from "react";
import {
  ADMIN_ROLES,
  ROLE_CODES,
  type RoleCode,
} from "@/constants/roles";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/services/supabase/config";
import { createSupabaseServerClient } from "@/services/supabase/server";
import type {
  CurrentUserContext,
  Delegation,
  DocumentFile,
  UserProfile,
  UserRoleAssignment,
} from "@/types/domain.types";

async function loadCurrentUserContext(): Promise<CurrentUserContext | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !authUser) return null;

  const nowIso = new Date().toISOString();
  const [profileRes, rolesRes, delegationsRes] = await Promise.all([
    supabase
      .from("users")
      .select("*")
      .eq("id", authUser.id)
      .maybeSingle(),
    supabase
      .from("user_role_assignments")
      .select(
        "id, user_id, role_code, department_id, assigned_domain, can_view_business_docs, is_active, department:departments(id, code, name, type)"
      )
      .eq("user_id", authUser.id)
      .eq("is_active", true),
    supabase
      .from("delegations")
      .select("*")
      .eq("grantee_id", authUser.id)
      .eq("is_revoked", false)
      .lte("valid_from", nowIso)
      .gte("valid_until", nowIso),
  ]);

  const { data: profile, error: profileError } = profileRes;
  if (profileError || !profile || !profile.is_active) return null;

  const rawRoles = rolesRes.data;
  const rawDelegations = delegationsRes.data;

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

export const getCurrentUserContext = cache(loadCurrentUserContext);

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

export function canRegisterIncomingDocs(ctx: CurrentUserContext): boolean {
  if (!ctx.canViewBusinessDocs) return false;
  return hasAnyRole(ctx, [
    ROLE_CODES.VAN_THU,
    ROLE_CODES.HIEU_TRUONG,
    ROLE_CODES.PHO_HIEU_TRUONG,
    ROLE_CODES.QUAN_TRI_NGHIEP_VU,
  ]);
}

export function getDirectiveApprovalAuthority(ctx: CurrentUserContext): {
  allowed: boolean;
  delegationId: string | null;
} {
  if (!ctx.canViewBusinessDocs) {
    return { allowed: false, delegationId: null };
  }
  if (hasAnyRole(ctx, [ROLE_CODES.HIEU_TRUONG])) {
    return { allowed: true, delegationId: null };
  }
  if (hasAnyRole(ctx, [ROLE_CODES.PHO_HIEU_TRUONG])) {
    const activeDelegation = ctx.activeDelegations.find(
      (d) => d.scope_type === "DUYET_CHI_DAO" && !d.is_revoked
    );
    if (activeDelegation) {
      return { allowed: true, delegationId: activeDelegation.id };
    }
  }
  return { allowed: false, delegationId: null };
}

export function canDispatchDirective(ctx: CurrentUserContext): boolean {
  if (!ctx.canViewBusinessDocs) return false;
  if (hasAnyRole(ctx, [ROLE_CODES.HIEU_TRUONG, ROLE_CODES.VAN_THU])) {
    return true;
  }
  return getDirectiveApprovalAuthority(ctx).allowed;
}

export function getOutgoingSigningAuthority(ctx: CurrentUserContext): {
  allowed: boolean;
  delegationId: string | null;
} {
  if (!ctx.canViewBusinessDocs) {
    return { allowed: false, delegationId: null };
  }
  if (hasAnyRole(ctx, [ROLE_CODES.HIEU_TRUONG])) {
    return { allowed: true, delegationId: null };
  }
  if (hasAnyRole(ctx, [ROLE_CODES.PHO_HIEU_TRUONG])) {
    const activeDelegation = ctx.activeDelegations.find(
      (d) => d.scope_type === "KY_THAY_VAN_BAN" && !d.is_revoked
    );
    if (activeDelegation) {
      return { allowed: true, delegationId: activeDelegation.id };
    }
  }
  return { allowed: false, delegationId: null };
}

export function canDispatchOutgoingDocs(ctx: CurrentUserContext): boolean {
  if (!ctx.canViewBusinessDocs) return false;
  return hasAnyRole(ctx, [
    ROLE_CODES.VAN_THU,
    ROLE_CODES.HIEU_TRUONG,
    ROLE_CODES.QUAN_TRI_NGHIEP_VU,
  ]);
}

export function canAccessOutgoingDocument(
  ctx: CurrentUserContext,
  doc: {
    created_by: string;
    content_reviewer_id: string | null;
    format_reviewer_id: string | null;
    approver_id: string | null;
  }
): boolean {
  if (!ctx.canViewBusinessDocs) return false;
  if (canAccessSchoolWideDocs(ctx)) return true;
  return (
    doc.created_by === ctx.user.id ||
    doc.content_reviewer_id === ctx.user.id ||
    doc.format_reviewer_id === ctx.user.id ||
    doc.approver_id === ctx.user.id
  );
}

export interface DocumentAccessQueryClient {
  from: ReturnType<typeof createSupabaseAdminClient>["from"];
}

export async function canAccessDocumentFile(
  ctx: CurrentUserContext,
  file: DocumentFile,
  clientOverride?: DocumentAccessQueryClient
): Promise<boolean> {
  if (!ctx.canViewBusinessDocs) return false;
  if (file.uploaded_by === ctx.user.id) return true;
  if (canAccessSchoolWideDocs(ctx)) return true;

  const getClient = async (): Promise<DocumentAccessQueryClient> => {
    if (clientOverride) return clientOverride;
    return isServiceRoleConfigured()
      ? createSupabaseAdminClient()
      : await createSupabaseServerClient();
  };

  if (
    file.owner_entity_type === "incoming_documents" &&
    file.owner_entity_id
  ) {
    const client = await getClient();
    const { data: incoming } = await client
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

    const { data: tasks } = await client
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

  if (file.owner_entity_type === "tasks" && file.owner_entity_id) {
    const client = await getClient();
    const { data: task } = await client
      .from("tasks")
      .select(
        "lead_department_id, coordinating_department_ids, cc_user_ids, verifier_user_id, directive:approval_directives(dispatched_at)"
      )
      .eq("id", file.owner_entity_id)
      .maybeSingle();

    if (!task) return false;
    const directive = Array.isArray(task.directive)
      ? task.directive[0]
      : task.directive;
    if (!directive?.dispatched_at) return false;

    if (task.verifier_user_id === ctx.user.id) return true;
    if ((task.cc_user_ids ?? []).includes(ctx.user.id)) return true;
    if (ctx.departmentIds.includes(task.lead_department_id)) return true;
    return (task.coordinating_department_ids ?? []).some((deptId: string) =>
      ctx.departmentIds.includes(deptId)
    );
  }

  if (
    file.owner_entity_type === "outgoing_documents" &&
    file.owner_entity_id
  ) {
    const client = await getClient();
    const { data: outDoc } = await client
      .from("outgoing_documents")
      .select(
        "created_by, content_reviewer_id, format_reviewer_id, approver_id"
      )
      .eq("id", file.owner_entity_id)
      .maybeSingle();

    if (!outDoc) return false;
    return canAccessOutgoingDocument(ctx, outDoc);
  }

  return false;
}
