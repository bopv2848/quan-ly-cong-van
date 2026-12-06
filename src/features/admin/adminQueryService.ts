import type { UserWithRoles } from "@/features/admin/UsersRolesPanel";
import { createSupabaseServerClient } from "@/services/supabase/server";
import type {
  Delegation,
  Department,
  DocumentCounter,
  SchoolSettings,
} from "@/types/domain.types";

export interface AdminInitialData {
  settings: SchoolSettings | null;
  counters: DocumentCounter[];
  departments: Department[];
  users: UserWithRoles[];
  delegations: Delegation[];
}

export async function fetchAdminInitialData(): Promise<AdminInitialData> {
  const supabase = await createSupabaseServerClient();
  const currentYear = new Date().getFullYear();

  const [settingsRes, countersRes, deptsRes, usersRes, delegationsRes] =
    await Promise.all([
      supabase.from("school_settings").select("*").limit(1).maybeSingle(),
      supabase
        .from("document_number_counters")
        .select("*")
        .eq("registry_year", currentYear)
        .order("counter_group_key", { ascending: true }),
      supabase
        .from("departments")
        .select("*")
        .order("sort_order", { ascending: true }),
      supabase
        .from("users")
        .select(
          "*, roles:user_role_assignments(id, user_id, role_code, department_id, assigned_domain, can_view_business_docs, is_active, department:departments(id, code, name, type))"
        )
        .order("created_at", { ascending: true }),
      supabase
        .from("delegations")
        .select(
          "*, grantor:users!delegations_grantor_id_fkey(id, full_name, position_title), grantee:users!delegations_grantee_id_fkey(id, full_name, position_title)"
        )
        .order("created_at", { ascending: false }),
    ]);

  return {
    settings: (settingsRes.data as SchoolSettings | null) ?? null,
    counters: (countersRes.data ?? []) as DocumentCounter[],
    departments: (deptsRes.data ?? []) as Department[],
    users: (usersRes.data ?? []) as UserWithRoles[],
    delegations: (delegationsRes.data ?? []) as Delegation[],
  };
}
