import type { DelegationScope, RoleCode } from "@/constants/roles";
import type { ConfidentialityLevel, NumberingMode } from "@/constants/statuses";

export type DepartmentType =
  | "BGH"
  | "VAN_THU"
  | "DOAN_TN"
  | "DOI_TNTP"
  | "TO_CHUYEN_MON"
  | "VAN_PHONG";

export interface SchoolSettings {
  id: string;
  school_name: string;
  governing_body: string;
  locality_name: string;
  school_symbol_code: string;
  logo_path: string;
  outgoing_numbering_mode: NumberingMode;
  working_days: number[];
  holidays: string[];
  deadline_warning_days: number;
  allow_ai_for_internal_docs: boolean;
  updated_at: string;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  type: DepartmentType;
  subject_scope: string | null;
  is_active: boolean;
  sort_order: number;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  position_title: string | null;
  is_active: boolean;
  must_change_password?: boolean;
  password_changed_at?: string | null;
  created_at: string;
}

export interface UserRoleAssignment {
  id: string;
  user_id: string;
  role_code: RoleCode;
  department_id: string | null;
  assigned_domain: string | null;
  can_view_business_docs: boolean;
  is_active: boolean;
  department?: Pick<Department, "id" | "code" | "name" | "type"> | null;
}

export interface Delegation {
  id: string;
  grantor_id: string;
  grantee_id: string;
  scope_type: DelegationScope;
  domain_filter: string | null;
  basis_document_number: string;
  valid_from: string;
  valid_until: string;
  is_revoked: boolean;
  created_at: string;
  grantor?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
  grantee?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
}

export interface DocumentCounter {
  id: string;
  registry_year: number;
  counter_group_key: string;
  doc_type_label: string;
  symbol_pattern: string;
  last_number: number;
  external_numbering_mode: boolean;
}

export interface DocumentFile {
  id: string;
  bucket_path: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  sha256_hash: string;
  page_count: number | null;
  confidentiality_level: ConfidentialityLevel;
  is_scanned: boolean;
  scan_quality_flag: string | null;
  owner_entity_type: string | null;
  owner_entity_id: string | null;
  uploaded_by: string;
  created_at: string;
}

export interface CurrentUserContext {
  user: UserProfile;
  roles: UserRoleAssignment[];
  activeDelegations: Delegation[];
  departmentIds: string[];
  roleCodes: RoleCode[];
  canViewBusinessDocs: boolean;
  canManageAdmin: boolean;
  isTechAdminOnly: boolean;
  mustChangePassword: boolean;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: string;
  details?: unknown;
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;
