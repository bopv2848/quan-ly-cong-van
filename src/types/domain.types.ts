import type { DelegationScope, RoleCode } from "@/constants/roles";
import type {
  AmendmentType,
  ConfidentialityLevel,
  DeliveryMode,
  DispatchStatus,
  IncomingWorkflowStatus,
  NumberingMode,
  OutgoingDocType,
  OutgoingWorkflowStatus,
  ReceiveChannel,
  ReviewStatus,
  TaskStatus,
  TaskSubmissionActionType,
  UrgencyLevel,
  VersionApprovalStatus,
} from "@/constants/statuses";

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
  ai_gemini_model?: string;
  ai_thinking_level?: "low" | "medium" | "high";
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

export interface AiExtractedRequirement {
  title: string;
  detail: string;
  page_ref: string;
  section_ref: string;
  needs_verification: boolean;
}

export interface AiDepartmentSuggestion {
  department_code: string;
  department_name: string;
  role: "CHU_TRI" | "PHOI_HOP";
  reason: string;
}

export interface AiExtractionPayload {
  summary: string;
  school_scope: string;
  source_deadline_text: string | null;
  source_deadline_date: string | null;
  suggested_internal_deadline_date: string | null;
  requirements: AiExtractedRequirement[];
  suggested_departments: AiDepartmentSuggestion[];
  suggested_directive: string;
  missing_appendix_suspected: boolean;
  scan_quality_warning: string | null;
  warning_flags: string[];
  model_used?: string;
}

export interface DocumentExtraction {
  id: string;
  incoming_document_id: string;
  provider: "GEMINI" | "MOCK" | "MANUAL";
  raw_text_by_page: Array<{ page: number; text: string }>;
  structured_payload: AiExtractionPayload;
  has_unverified_flags: boolean;
  is_confirmed_by_clerk: boolean;
  created_by: string | null;
  created_at: string;
}

export interface IncomingDocument {
  id: string;
  registry_year: number;
  incoming_number: number | null;
  official_symbol: string | null;
  issuing_agency: string;
  issued_date: string | null;
  doc_type: string;
  summary: string;
  urgency_level: UrgencyLevel;
  confidentiality_level: ConfidentialityLevel;
  is_ai_blocked: boolean;
  receive_channel: ReceiveChannel;
  received_at: string;
  sender_verification_status:
    | "CHO_KIEM_TRA"
    | "DA_KIEM_TRA"
    | "DA_XAC_NHAN_NOI_GUI";
  duplicate_suspected_of_id: string | null;
  duplicate_resolution_reason: string | null;
  missing_appendix_flag: boolean;
  source_deadline_text: string | null;
  source_deadline_date: string | null;
  primary_file_id: string | null;
  appendix_file_ids: string[];
  workflow_status: IncomingWorkflowStatus;
  registered_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApprovalDirective {
  id: string;
  incoming_document_id: string;
  submitted_by: string;
  submitted_at: string;
  due_present_at: string | null;
  is_late_presentation: boolean;
  approved_by: string | null;
  delegation_id: string | null;
  approved_at: string | null;
  directive_content: string | null;
  is_for_info_only: boolean;
  return_reason: string | null;
  dispatched_at: string | null;
  dispatched_by: string | null;
  created_at: string;
  submitter?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
  approver?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
}

export interface TaskSubmission {
  id: string;
  task_id: string;
  action_type: TaskSubmissionActionType;
  note: string | null;
  requested_new_deadline: string | null;
  attachment_file_ids: string[];
  actor_id: string;
  created_at: string;
  actor?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
  attachments?: DocumentFile[];
}

export interface TaskItem {
  id: string;
  incoming_document_id: string;
  directive_id: string;
  title: string;
  description: string;
  assignment_reason: string | null;
  lead_department_id: string;
  coordinating_department_ids: string[];
  cc_user_ids: string[];
  verifier_user_id: string;
  external_deadline_date: string | null;
  internal_deadline_date: string;
  required_deliverable: string;
  status: TaskStatus;
  acknowledged_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  lead_department?: Pick<Department, "id" | "code" | "name" | "type"> | null;
  coordinating_departments?: Array<
    Pick<Department, "id" | "code" | "name" | "type">
  >;
  verifier?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
  incoming_document?: Pick<
    IncomingDocument,
    | "id"
    | "incoming_number"
    | "official_symbol"
    | "issuing_agency"
    | "summary"
    | "urgency_level"
    | "source_deadline_date"
    | "workflow_status"
  > | null;
  directive?: Pick<
    ApprovalDirective,
    "id" | "directive_content" | "dispatched_at" | "approved_at"
  > | null;
  submissions?: TaskSubmission[];
}

export interface DocumentTemplate {
  id: string;
  doc_type: OutgoingDocType;
  display_name: string;
  symbol_prefix: string;
  required_fields: string[];
  page_spec: {
    paper: string;
    font: string;
    fontSizePt: number;
    marginMm: { top: number; bottom: number; left: number; right: number };
  };
  body_template: string;
  is_active: boolean;
}

export interface OutgoingContentJson {
  governing_body: string;
  school_name: string;
  locality_name: string;
  doc_title: string;
  kinh_gui: string;
  legal_bases: string;
  body_paragraphs: string[];
  signer_title: string;
  signer_name: string;
  issue_date_text?: string;
}

export interface OutgoingReviewFinding {
  id: string;
  source: "ND30_RULE" | "AI_ASSISTANT" | "REVIEWER";
  category: "CONTENT" | "FORMAT";
  severity: "ERROR" | "WARNING";
  location: string;
  reason: string;
  suggestion: string;
}

export interface OutgoingVersion {
  id: string;
  outgoing_document_id: string;
  version_number: number;
  content_json: OutgoingContentJson;
  draft_file_id: string | null;
  appendix_file_ids: string[];
  recipients_snapshot: string[];
  content_review_status: ReviewStatus;
  format_review_status: ReviewStatus;
  review_findings: OutgoingReviewFinding[];
  approval_status: VersionApprovalStatus;
  approval_reason: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  approver?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
  creator?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
}

export interface OutgoingDispatch {
  id: string;
  outgoing_document_id: string;
  approved_version_id: string;
  signing_method: "KY_GIAY" | "KY_SO_NGOAI_HE_THONG";
  signed_verified_by: string | null;
  signed_at: string | null;
  sealed_at: string | null;
  dispatch_channel: string | null;
  dispatch_status: DispatchStatus;
  failure_reason: string | null;
  evidence_file_ids: string[];
  dispatched_at: string | null;
  dispatched_by: string | null;
  idempotency_key: string;
  created_at: string;
  updated_at: string;
  signed_verifier?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
  dispatcher?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
}

export interface OutgoingDocument {
  id: string;
  registry_year: number;
  linked_incoming_id: string | null;
  linked_task_id: string | null;
  doc_type: OutgoingDocType;
  template_id: string | null;
  title_summary: string;
  intended_recipients: string[];
  delivery_mode: DeliveryMode;
  content_reviewer_id: string | null;
  format_reviewer_id: string | null;
  approver_id: string | null;
  current_version_id: string | null;
  approved_version_id: string | null;
  workflow_status: OutgoingWorkflowStatus;
  official_number: number | null;
  official_symbol: string | null;
  official_symbol_normalized: string | null;
  issued_date: string | null;
  amendment_type: AmendmentType;
  related_outgoing_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  creator?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
  content_reviewer?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
  format_reviewer?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
  approver?: Pick<UserProfile, "id" | "full_name" | "position_title"> | null;
  current_version?: OutgoingVersion | null;
  linked_incoming?: Pick<
    IncomingDocument,
    "id" | "incoming_number" | "official_symbol" | "summary"
  > | null;
  related_outgoing?: {
    id: string;
    official_symbol: string | null;
    title_summary: string;
    amendment_type: AmendmentType;
  } | null;
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;
