import { CONFIDENTIALITY_LEVELS, type ConfidentialityLevel } from "@/constants/statuses";

const CONFIDENTIAL_KEYWORDS = [
  "TUYỆT MẬT",
  "TUYET MAT",
  "TỐI MẬT",
  "TOI MAT",
  "BÍ MẬT NHÀ NƯỚC",
  "BI MAT NHA NUOC",
  "ĐỘ MẬT",
  "DO MAT",
];

export interface ConfidentialityScanResult {
  isAiBlocked: boolean;
  isConfidentialSuspected: boolean;
  matchedIndicators: string[];
}

export function scanConfidentialityLocally(params: {
  selectedLevel: ConfidentialityLevel;
  filename: string;
  rawTextSnippet?: string;
}): ConfidentialityScanResult {
  const matched: string[] = [];
  const normalizedTarget = `${params.filename}\n${params.rawTextSnippet ?? ""}`.toUpperCase();

  for (const keyword of CONFIDENTIAL_KEYWORDS) {
    if (normalizedTarget.includes(keyword)) {
      matched.push(keyword);
    }
  }

  const isExplicitConfidential =
    params.selectedLevel !== CONFIDENTIALITY_LEVELS.THUONG;
  const isConfidentialSuspected = isExplicitConfidential || matched.length > 0;

  return {
    isAiBlocked: isConfidentialSuspected,
    isConfidentialSuspected,
    matchedIndicators: matched,
  };
}
