export const ALLOWED_GEMINI_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
] as const;

export type AllowedGeminiModel = (typeof ALLOWED_GEMINI_MODELS)[number];

export const ALLOWED_THINKING_LEVELS = ["low", "medium", "high"] as const;

export type AdminThinkingLevel = (typeof ALLOWED_THINKING_LEVELS)[number];

export interface GeminiModelOption {
  value: AllowedGeminiModel;
  label: string;
  shortName: string;
  description: string;
  supportsThinkingLevel: boolean;
}

export const GEMINI_MODEL_OPTIONS: GeminiModelOption[] = [
  {
    value: "gemini-4-hydrogen",
    label: "Gemini 4 Hydrogen — Mới nhất (Chính xác cao)",
    shortName: "Gemini 4 Hydrogen",
    description:
      "Đọc PDF scan, bảng biểu và hạn xử lý chính xác nhất; hỗ trợ chọn mức suy luận.",
    supportsThinkingLevel: true,
  },
  {
    value: "gemini-3.8-flash",
    label: "Gemini 3.8 Flash — Cân bằng (Nhanh)",
    shortName: "Gemini 3.8 Flash",
    description:
      "Tốc độ phản hồi nhanh, hỗ trợ chọn mức suy luận; tự động dùng mức Low khi làm model dự phòng.",
    supportsThinkingLevel: true,
  },
  {
    value: "gemini-3.5-flash-lite",
    label: "Gemini 3.5 Flash-Lite — Siêu nhanh (Tiết kiệm)",
    shortName: "Gemini 3.5 Flash-Lite",
    description:
      "Nhẹ nhất, hạn mức gọi miễn phí rộng rãi nhất cho văn bản ngắn.",
    supportsThinkingLevel: false,
  },
];

export const GEMINI_THINKING_LEVEL_OPTIONS: Array<{
  value: AdminThinkingLevel;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: "low",
    label: "Thấp (Low) — Phản hồi nhanh nhất",
    shortLabel: "Thấp (Low)",
    description: "Ít bước suy luận hơn, phù hợp văn bản ngắn hoặc rà soát nhanh.",
  },
  {
    value: "medium",
    label: "Trung bình (Medium) — Khuyên dùng",
    shortLabel: "Trung bình (Medium)",
    description: "Cân bằng tốt nhất giữa độ chính xác công văn và thời gian chờ.",
  },
  {
    value: "high",
    label: "Cao (High) — Suy luận sâu",
    shortLabel: "Cao (High)",
    description:
      "Đọc kỹ văn bản dài, nhiều điều khoản/bảng biểu phức tạp (thời gian chờ lâu hơn).",
  },
];

export function isGemini4ModelId(model: string): boolean {
  return /^gemini-4(?:\b|-)/i.test(model.trim());
}

export function isGemini38FlashModelId(model: string): boolean {
  return /^gemini-3\.8-flash(?:\b|-)/i.test(model.trim());
}

export function supportsThinkingLevelModel(model: string): boolean {
  return isGemini4ModelId(model) || isGemini38FlashModelId(model);
}

export function getGeminiModelDisplayName(model: string): string {
  const found = GEMINI_MODEL_OPTIONS.find((item) => item.value === model);
  if (found) return found.shortName;
  if (model === "gemini-3.5-flash") return "Gemini 3.5 Flash";
  return model;
}

export function getThinkingLevelShortLabel(level: string): string {
  const found = GEMINI_THINKING_LEVEL_OPTIONS.find((item) => item.value === level);
  return found ? found.shortLabel : level;
}
