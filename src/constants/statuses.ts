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
