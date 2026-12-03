export const URGENCY_LEVELS = {
  THUONG: "THUONG",
  KHAN: "KHAN",
  THUONG_KHAN: "THUONG_KHAN",
  HOA_TOC: "HOA_TOC",
} as const;

export type UrgencyLevel = (typeof URGENCY_LEVELS)[keyof typeof URGENCY_LEVELS];

export const URGENCY_LABELS: Record<UrgencyLevel, string> = {
  THUONG: "Thường",
  KHAN: "Khẩn",
  THUONG_KHAN: "Thượng khẩn",
  HOA_TOC: "Hỏa tốc",
};

export const URGENCY_TONES: Record<
  UrgencyLevel,
  "slate" | "amber" | "crimson"
> = {
  THUONG: "slate",
  KHAN: "amber",
  THUONG_KHAN: "crimson",
  HOA_TOC: "crimson",
};

export const CONFIDENTIALITY_LEVELS = {
  THUONG: "THUONG",
  MAT: "MAT",
  TOI_MAT: "TOI_MAT",
  TUYET_MAT: "TUYET_MAT",
} as const;

export type ConfidentialityLevel =
  (typeof CONFIDENTIALITY_LEVELS)[keyof typeof CONFIDENTIALITY_LEVELS];

export const CONFIDENTIALITY_LABELS: Record<ConfidentialityLevel, string> = {
  THUONG: "Thường",
  MAT: "Mật",
  TOI_MAT: "Tối mật",
  TUYET_MAT: "Tuyệt mật",
};

export const RECEIVE_CHANNEL_LABELS = {
  GIAY: "Bản giấy trực tiếp",
  EMAIL: "Hộp thư điện tử (Email)",
  TRUC_LIEN_THONG_THU_CONG: "Trục liên thông (nhập thủ công)",
} as const;

export type ReceiveChannel = keyof typeof RECEIVE_CHANNEL_LABELS;

export const DOC_TYPE_LABELS = {
  CONG_VAN: "Công văn",
  QUYET_DINH: "Quyết định",
  BAO_CAO: "Báo cáo",
  KE_HOACH: "Kế hoạch",
  THONG_BAO: "Thông báo",
  TO_TRINH: "Tờ trình",
  GIAY_MOI: "Giấy mời",
  KHAC: "Văn bản khác",
} as const;

export type IncomingDocType = keyof typeof DOC_TYPE_LABELS;

export const INCOMING_STATUSES = {
  HANG_DOI: "HANG_DOI",
  DA_DANG_KY: "DA_DANG_KY",
  CHO_DUYET: "CHO_DUYET",
  YEU_CAU_BO_SUNG: "YEU_CAU_BO_SUNG",
  DA_DUYET: "DA_DUYET",
  DA_CHUYEN_GIAO: "DA_CHUYEN_GIAO",
  DANG_THUC_HIEN: "DANG_THUC_HIEN",
  HOAN_THANH: "HOAN_THANH",
  CHI_DE_BIET_KET_THUC: "CHI_DE_BIET_KET_THUC",
} as const;

export type IncomingWorkflowStatus =
  (typeof INCOMING_STATUSES)[keyof typeof INCOMING_STATUSES];

export const INCOMING_STATUS_LABELS: Record<IncomingWorkflowStatus, string> = {
  HANG_DOI: "Hàng đợi tiếp nhận",
  DA_DANG_KY: "Đã đăng ký sổ đến",
  CHO_DUYET: "Chờ Hiệu trưởng duyệt",
  YEU_CAU_BO_SUNG: "Yêu cầu bổ sung",
  DA_DUYET: "Đã duyệt — Chờ chuyển giao",
  DA_CHUYEN_GIAO: "Đã chuyển giao",
  DANG_THUC_HIEN: "Đang thực hiện",
  HOAN_THANH: "Hoàn thành",
  CHI_DE_BIET_KET_THUC: "Chỉ để biết (Kết thúc)",
};

export const INCOMING_STATUS_TONES: Record<
  IncomingWorkflowStatus,
  "navy" | "sky" | "emerald" | "amber" | "crimson" | "slate"
> = {
  HANG_DOI: "slate",
  DA_DANG_KY: "sky",
  CHO_DUYET: "amber",
  YEU_CAU_BO_SUNG: "crimson",
  DA_DUYET: "navy",
  DA_CHUYEN_GIAO: "sky",
  DANG_THUC_HIEN: "navy",
  HOAN_THANH: "emerald",
  CHI_DE_BIET_KET_THUC: "slate",
};

export const TASK_STATUSES = {
  DA_CHUYEN: "DA_CHUYEN",
  DA_XAC_NHAN_NHAN: "DA_XAC_NHAN_NHAN",
  DANG_LAM: "DANG_LAM",
  DE_NGHI_GIA_HAN: "DE_NGHI_GIA_HAN",
  DA_NOP: "DA_NOP",
  YEU_CAU_BO_SUNG: "YEU_CAU_BO_SUNG",
  HOAN_THANH: "HOAN_THANH",
} as const;

export type TaskStatus = (typeof TASK_STATUSES)[keyof typeof TASK_STATUSES];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  DA_CHUYEN: "Đã chuyển giao",
  DA_XAC_NHAN_NHAN: "Đã xác nhận nhận",
  DANG_LAM: "Đang thực hiện",
  DE_NGHI_GIA_HAN: "Đề nghị gia hạn",
  DA_NOP: "Đã nộp kết quả",
  YEU_CAU_BO_SUNG: "Yêu cầu bổ sung",
  HOAN_THANH: "Hoàn thành",
};

export const TASK_STATUS_TONES: Record<
  TaskStatus,
  "navy" | "sky" | "emerald" | "amber" | "crimson" | "slate"
> = {
  DA_CHUYEN: "sky",
  DA_XAC_NHAN_NHAN: "navy",
  DANG_LAM: "navy",
  DE_NGHI_GIA_HAN: "amber",
  DA_NOP: "sky",
  YEU_CAU_BO_SUNG: "crimson",
  HOAN_THANH: "emerald",
};

export const TASK_SUBMISSION_ACTION_LABELS = {
  NOP_KET_QUA: "Nộp kết quả thực hiện",
  DE_NGHI_GIA_HAN: "Đề nghị gia hạn",
  DUYET_GIA_HAN: "Duyệt gia hạn",
  TU_CHOI_GIA_HAN: "Từ chối gia hạn",
  YEU_CAU_BO_SUNG: "Yêu cầu bổ sung",
  XAC_NHAN_HOAN_THANH: "Xác nhận hoàn thành",
} as const;

export type TaskSubmissionActionType =
  keyof typeof TASK_SUBMISSION_ACTION_LABELS;

export const NUMBERING_MODES = {
  RIENG_THEO_LOAI: "RIENG_THEO_LOAI",
  CHUNG_HANH_CHINH_RIENG_QD: "CHUNG_HANH_CHINH_RIENG_QD",
  HE_THONG_NGOAI: "HE_THONG_NGOAI",
} as const;

export type NumberingMode =
  (typeof NUMBERING_MODES)[keyof typeof NUMBERING_MODES];

export const NUMBERING_MODE_LABELS: Record<NumberingMode, string> = {
  RIENG_THEO_LOAI: "Mỗi loại văn bản 1 dãy số riêng từ 01",
  CHUNG_HANH_CHINH_RIENG_QD:
    "Quyết định đánh riêng; văn bản hành chính khác dùng chung 1 dãy số",
  HE_THONG_NGOAI: "Nhập số từ hệ thống chính thức bên ngoài",
};

export const OUTGOING_DOC_TYPES = {
  CONG_VAN: "CONG_VAN",
  QUYET_DINH: "QUYET_DINH",
  BAO_CAO: "BAO_CAO",
  KE_HOACH: "KE_HOACH",
  THONG_BAO: "THONG_BAO",
  TO_TRINH: "TO_TRINH",
} as const;

export type OutgoingDocType =
  (typeof OUTGOING_DOC_TYPES)[keyof typeof OUTGOING_DOC_TYPES];

export const OUTGOING_DOC_TYPE_LABELS: Record<OutgoingDocType, string> = {
  CONG_VAN: "Công văn",
  QUYET_DINH: "Quyết định",
  BAO_CAO: "Báo cáo",
  KE_HOACH: "Kế hoạch",
  THONG_BAO: "Thông báo",
  TO_TRINH: "Tờ trình",
};

export const OUTGOING_STATUSES = {
  NHAP: "NHAP",
  CHO_RA_SOAT: "CHO_RA_SOAT",
  TRA_LAI: "TRA_LAI",
  CHO_DUYET: "CHO_DUYET",
  DA_DUYET_BAN_THAO: "DA_DUYET_BAN_THAO",
  DA_KY: "DA_KY",
  DA_CAP_SO: "DA_CAP_SO",
  DA_PHAT_HANH: "DA_PHAT_HANH",
  GUI_THAT_BAI: "GUI_THAT_BAI",
  DA_LUU: "DA_LUU",
} as const;

export type OutgoingWorkflowStatus =
  (typeof OUTGOING_STATUSES)[keyof typeof OUTGOING_STATUSES];

export const OUTGOING_STATUS_LABELS: Record<OutgoingWorkflowStatus, string> = {
  NHAP: "Bản nháp",
  CHO_RA_SOAT: "Chờ rà soát",
  TRA_LAI: "Trả lại chỉnh sửa",
  CHO_DUYET: "Chờ duyệt bản thảo",
  DA_DUYET_BAN_THAO: "Đã duyệt bản thảo",
  DA_KY: "Đã ký ban hành",
  DA_CAP_SO: "Đã cấp số",
  DA_PHAT_HANH: "Đã phát hành",
  GUI_THAT_BAI: "Gửi thất bại",
  DA_LUU: "Đã lưu hồ sơ",
};

export const OUTGOING_STATUS_TONES: Record<
  OutgoingWorkflowStatus,
  "navy" | "sky" | "emerald" | "amber" | "crimson" | "slate"
> = {
  NHAP: "slate",
  CHO_RA_SOAT: "sky",
  TRA_LAI: "crimson",
  CHO_DUYET: "amber",
  DA_DUYET_BAN_THAO: "navy",
  DA_KY: "navy",
  DA_CAP_SO: "sky",
  DA_PHAT_HANH: "emerald",
  GUI_THAT_BAI: "crimson",
  DA_LUU: "emerald",
};

export const DELIVERY_MODES = {
  GIAY: "GIAY",
  DIEN_TU: "DIEN_TU",
} as const;

export type DeliveryMode = (typeof DELIVERY_MODES)[keyof typeof DELIVERY_MODES];

export const DELIVERY_MODE_LABELS: Record<DeliveryMode, string> = {
  GIAY: "Bản giấy (Ký tay -> Cấp số -> Đóng dấu)",
  DIEN_TU: "Bản điện tử (Ký số/xác thực kênh ngoài -> Cấp số -> Phát hành)",
};

export const AMENDMENT_TYPES = {
  BINH_THUONG: "BINH_THUONG",
  DINH_CHINH: "DINH_CHINH",
  THAY_THE: "THAY_THE",
  THU_HOI: "THU_HOI",
} as const;

export type AmendmentType =
  (typeof AMENDMENT_TYPES)[keyof typeof AMENDMENT_TYPES];

export const AMENDMENT_TYPE_LABELS: Record<AmendmentType, string> = {
  BINH_THUONG: "Văn bản mới",
  DINH_CHINH: "Văn bản đính chính",
  THAY_THE: "Văn bản thay thế",
  THU_HOI: "Văn bản thu hồi",
};

export const VERSION_APPROVAL_STATUSES = {
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  RETURNED: "RETURNED",
  SUPERSEDED_LOCKED: "SUPERSEDED_LOCKED",
} as const;

export type VersionApprovalStatus =
  (typeof VERSION_APPROVAL_STATUSES)[keyof typeof VERSION_APPROVAL_STATUSES];

export const VERSION_APPROVAL_LABELS: Record<VersionApprovalStatus, string> = {
  PENDING: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  RETURNED: "Đã trả lại",
  SUPERSEDED_LOCKED: "Đã khóa (có bản mới)",
};

export const REVIEW_STATUSES = {
  PENDING: "PENDING",
  PASSED: "PASSED",
  ISSUES_FOUND: "ISSUES_FOUND",
} as const;

export type ReviewStatus = (typeof REVIEW_STATUSES)[keyof typeof REVIEW_STATUSES];

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  PENDING: "Chưa rà soát",
  PASSED: "Đạt yêu cầu",
  ISSUES_FOUND: "Có điểm cần sửa",
};

export const DISPATCH_STATUSES = {
  CHUA_GUI: "CHUA_GUI",
  DA_GUI: "DA_GUI",
  GUI_THAT_BAI: "GUI_THAT_BAI",
} as const;

export type DispatchStatus =
  (typeof DISPATCH_STATUSES)[keyof typeof DISPATCH_STATUSES];

export const DISPATCH_STATUS_LABELS: Record<DispatchStatus, string> = {
  CHUA_GUI: "Chưa phát hành",
  DA_GUI: "Đã phát hành",
  GUI_THAT_BAI: "Gửi thất bại",
};

export interface NavItem {
  href: string;
  label: string;
  iconName:
    | "LayoutDashboard"
    | "Inbox"
    | "Send"
    | "ClipboardCheck"
    | "CheckSquare"
    | "BookOpen"
    | "Settings";
  requiresBusinessAccess: boolean;
  requiresAdminAccess?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/tong-quan",
    label: "Tổng quan",
    iconName: "LayoutDashboard",
    requiresBusinessAccess: false,
  },
  {
    href: "/cong-van-den",
    label: "Công văn đến",
    iconName: "Inbox",
    requiresBusinessAccess: true,
  },
  {
    href: "/cong-van-di",
    label: "Công văn đi",
    iconName: "Send",
    requiresBusinessAccess: true,
  },
  {
    href: "/ho-so-cho-duyet",
    label: "Hồ sơ chờ duyệt",
    iconName: "ClipboardCheck",
    requiresBusinessAccess: true,
  },
  {
    href: "/viec-duoc-giao",
    label: "Việc được giao",
    iconName: "CheckSquare",
    requiresBusinessAccess: true,
  },
  {
    href: "/so-van-ban",
    label: "Sổ văn bản và báo cáo",
    iconName: "BookOpen",
    requiresBusinessAccess: true,
  },
  {
    href: "/quan-tri",
    label: "Quản trị",
    iconName: "Settings",
    requiresBusinessAccess: false,
    requiresAdminAccess: true,
  },
];
