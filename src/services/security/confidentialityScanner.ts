import { CONFIDENTIALITY_LEVELS, type ConfidentialityLevel } from "@/constants/statuses";
import { extractDocumentTextFromBuffer } from "./documentTextExtractor";

const CONFIDENTIAL_KEYWORDS = [
  "TUYET MAT",
  "TOI MAT",
  "BI MAT NHA NUOC",
  "DO MAT",
  "TAI LIEU MAT",
  "VAN BAN MAT",
  "BAN MAT",
] as const;

export interface ConfidentialityScanResult {
  isAiBlocked: boolean;
  isConfidentialSuspected: boolean;
  matchedIndicators: string[];
}

export function normalizeVietnameseForScan(input: string): string {
  return input
    .replace(/Đ/g, "D")
    .replace(/đ/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function scanConfidentialityLocally(params: {
  selectedLevel: ConfidentialityLevel;
  filename: string;
  rawTextSnippet?: string;
}): ConfidentialityScanResult {
  const matched: string[] = [];
  const normalizedTarget = normalizeVietnameseForScan(
    `${params.filename} ${params.rawTextSnippet ?? ""}`
  );

  for (const keyword of CONFIDENTIAL_KEYWORDS) {
    const pattern = new RegExp(`(^| )${keyword}( |$)`);
    if (pattern.test(normalizedTarget)) {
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

/**
 * Trích xuất văn bản thật từ PDF/DOCX/buffer cục bộ để quét từ khóa Mật lớp 2
 * trước khi cho phép gửi dữ liệu tới cổng AI đám mây.
 */
export function extractDocumentTextSnippet(
  buffer: Buffer,
  mimeType?: string | null,
  maxChars = 32000
): string {
  return extractDocumentTextFromBuffer(buffer, mimeType, maxChars).text;
}

/**
 * Giữ tương thích ngược cho các điểm gọi cũ chưa truyền mimeType.
 */
export function extractPrintableSnippetFromBuffer(
  buffer: Buffer,
  maxChars = 16000
): string {
  return extractDocumentTextSnippet(buffer, null, maxChars);
}
