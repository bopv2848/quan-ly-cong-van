export const URGENCY_LEVELS = {
  THUONG: "THUONG",
  KHAN: "KHAN",
  THUONG_KHAN: "THUONG_KHAN",
  HOA_TOC: "HOA_TOC",
} as const;

export type UrgencyLevel = (typeof URGENCY_LEVELS)[keyof typeof URGENCY_LEVELS];

export const CONFIDENTIALITY_LEVELS = {
  THUONG: "THUONG",
  MAT: "MAT",
  TOI_MAT: "TOI_MAT",
  TUYET_MAT: "TUYET_MAT",
} as const;

export type ConfidentialityLevel =
  (typeof CONFIDENTIALITY_LEVELS)[keyof typeof CONFIDENTIALITY_LEVELS];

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
