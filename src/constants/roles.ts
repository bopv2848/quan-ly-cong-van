export const ROLE_CODES = {
  HIEU_TRUONG: "HIEU_TRUONG",
  PHO_HIEU_TRUONG: "PHO_HIEU_TRUONG",
  VAN_THU: "VAN_THU",
  DAU_MOI_DOAN: "DAU_MOI_DOAN",
  DAU_MOI_DOI: "DAU_MOI_DOI",
  TO_TRUONG: "TO_TRUONG",
  ADMIN_KY_THUAT: "ADMIN_KY_THUAT",
  QUAN_TRI_NGHIEP_VU: "QUAN_TRI_NGHIEP_VU",
} as const;

export type RoleCode = (typeof ROLE_CODES)[keyof typeof ROLE_CODES];

export const ROLE_LABELS: Record<RoleCode, string> = {
  HIEU_TRUONG: "Hiệu trưởng",
  PHO_HIEU_TRUONG: "Phó Hiệu trưởng",
  VAN_THU: "Văn thư",
  DAU_MOI_DOAN: "Đầu mối Đoàn Thanh niên",
  DAU_MOI_DOI: "Đầu mối Liên đội",
  TO_TRUONG: "Tổ trưởng chuyên môn / Văn phòng",
  ADMIN_KY_THUAT: "Quản trị kỹ thuật (IT)",
  QUAN_TRI_NGHIEP_VU: "Quản trị nghiệp vụ",
};

export const BUSINESS_ROLES: RoleCode[] = [
  ROLE_CODES.HIEU_TRUONG,
  ROLE_CODES.PHO_HIEU_TRUONG,
  ROLE_CODES.VAN_THU,
  ROLE_CODES.DAU_MOI_DOAN,
  ROLE_CODES.DAU_MOI_DOI,
  ROLE_CODES.TO_TRUONG,
  ROLE_CODES.QUAN_TRI_NGHIEP_VU,
];

export const ADMIN_ROLES: RoleCode[] = [
  ROLE_CODES.ADMIN_KY_THUAT,
  ROLE_CODES.QUAN_TRI_NGHIEP_VU,
  ROLE_CODES.HIEU_TRUONG,
];

export const DELEGATION_SCOPES = {
  DUYET_CHI_DAO: "DUYET_CHI_DAO",
  KY_THAY_VAN_BAN: "KY_THAY_VAN_BAN",
} as const;

export type DelegationScope =
  (typeof DELEGATION_SCOPES)[keyof typeof DELEGATION_SCOPES];

export const DELEGATION_SCOPE_LABELS: Record<DelegationScope, string> = {
  DUYET_CHI_DAO: "Duyệt chỉ đạo công văn đến",
  KY_THAY_VAN_BAN: "Duyệt / Ký thay công văn đi",
};
