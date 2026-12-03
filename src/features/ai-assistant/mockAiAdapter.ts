import type {
  AiDepartmentSuggestion,
  AiExtractedRequirement,
  AiExtractionPayload,
  Department,
} from "@/types/domain.types";
import { formatDateVN } from "@/utils/dateVietnam";

export interface ExtractionContextInput {
  summary: string;
  issuingAgency: string;
  officialSymbol: string | null;
  docType: string;
  sourceDeadlineText: string | null;
  sourceDeadlineDate: string | null;
  hasAppendixFiles: boolean;
  missingAppendixFlag: boolean;
  isScanned: boolean;
  filename: string | null;
  activeDepartments: Pick<
    Department,
    "id" | "code" | "name" | "type" | "subject_scope"
  >[];
}

const DEPARTMENT_KEYWORD_RULES: Array<{
  code: string;
  keywords: string[];
  reason: string;
}> = [
  {
    code: "TO_TOAN_TIN",
    keywords: ["toán", "tin học", "cntt", "chuyển đổi số", "olympic toán", "stem"],
    reason: "Liên quan phạm vi Toán học / Tin học / Chuyển đổi số.",
  },
  {
    code: "TO_KHTN_CN",
    keywords: ["khtn", "vật lý", "hóa học", "sinh học", "công nghệ", "thí nghiệm"],
    reason: "Liên quan phạm vi Khoa học Tự nhiên / Công nghệ.",
  },
  {
    code: "TO_NGU_VAN",
    keywords: ["ngữ văn", "gdcd", "giáo dục công dân", "báo tường", "văn học"],
    reason: "Liên quan phạm vi Ngữ văn / GDCD.",
  },
  {
    code: "TO_SU_DIA_NT",
    keywords: ["lịch sử", "địa lý", "âm nhạc", "mỹ thuật", "nghệ thuật", "văn nghệ"],
    reason: "Liên quan phạm vi Lịch sử - Địa lý / Nghệ thuật.",
  },
  {
    code: "TO_TA_TD",
    keywords: ["tiếng anh", "ngoại ngữ", "thể dục", "thể thao", "hội khỏe", "bơi lội"],
    reason: "Liên quan phạm vi Tiếng Anh / Giáo dục thể chất.",
  },
  {
    code: "TO_VAN_PHONG",
    keywords: [
      "tài chính",
      "kế toán",
      "y tế",
      "thư viện",
      "thiết bị",
      "cơ sở vật chất",
      "hành chính",
      "bảo vệ",
    ],
    reason: "Liên quan công tác hành chính, tài vụ, thiết bị, thư viện hoặc y tế.",
  },
  {
    code: "DOI_TNTP",
    keywords: ["đội", "thiếu nhi", "liên đội", "dưới cờ", "sao nhi đồng", "cháu ngoan"],
    reason: "Liên quan công tác Đội TNTP và phong trào thiếu nhi.",
  },
  {
    code: "DOAN_TN",
    keywords: ["đoàn thanh niên", "chi đoàn", "đoàn viên", "thanh niên"],
    reason: "Liên quan công tác Đoàn Thanh niên và Chi đoàn giáo viên.",
  },
];

function inferSuggestedDepartments(
  text: string,
  activeDepartments: ExtractionContextInput["activeDepartments"]
): AiDepartmentSuggestion[] {
  const normalized = text.toLowerCase();
  const activeByCode = new Map(activeDepartments.map((d) => [d.code, d]));
  const suggestions: AiDepartmentSuggestion[] = [];

  for (const rule of DEPARTMENT_KEYWORD_RULES) {
    const dept = activeByCode.get(rule.code);
    if (!dept) continue;
    if (rule.keywords.some((kw) => normalized.includes(kw))) {
      suggestions.push({
        department_code: dept.code,
        department_name: dept.name,
        role: suggestions.length === 0 ? "CHU_TRI" : "PHOI_HOP",
        reason: rule.reason,
      });
    }
  }

  if (suggestions.length === 0) {
    const fallback =
      activeByCode.get("TO_VAN_PHONG") ??
      activeDepartments.find((d) => d.type !== "BGH" && d.type !== "VAN_THU") ??
      activeDepartments[0];
    if (fallback) {
      suggestions.push({
        department_code: fallback.code,
        department_name: fallback.name,
        role: "CHU_TRI",
        reason:
          "Đề xuất đầu mối tổng hợp mặc định dựa trên cơ cấu bộ phận đang hoạt động (Cần đối chiếu).",
      });
    }
  }

  return suggestions;
}

export function runMockIncomingExtraction(
  input: ExtractionContextInput
): AiExtractionPayload {
  const combinedText = `${input.summary}\n${input.filename ?? ""}\n${input.issuingAgency}`;
  const mentionsAppendix =
    /phụ lục|đính kèm|kèm theo|biểu mẫu|danh sách kèm/i.test(combinedText);
  const missingAppendixSuspected =
    input.missingAppendixFlag || (mentionsAppendix && !input.hasAppendixFiles);

  const warningFlags: string[] = [];
  if (!input.sourceDeadlineDate && !input.sourceDeadlineText) {
    warningFlags.push("Văn bản chưa nêu hạn");
  }
  if (missingAppendixSuspected) {
    warningFlags.push("Văn bản nhắc phụ lục nhưng chưa thấy tệp phụ lục đính kèm");
  }
  if (input.isScanned) {
    warningFlags.push("Cần đối chiếu số liệu từ bản scan/ảnh gốc");
  }

  let suggestedInternalDeadlineDate: string | null = null;
  if (input.sourceDeadlineDate) {
    const dt = new Date(`${input.sourceDeadlineDate}T00:00:00Z`);
    if (!Number.isNaN(dt.getTime())) {
      dt.setUTCDate(dt.getUTCDate() - 1);
      suggestedInternalDeadlineDate = dt.toISOString().slice(0, 10);
    }
  }

  const suggestedDepartments = inferSuggestedDepartments(
    combinedText,
    input.activeDepartments
  );

  const requirements: AiExtractedRequirement[] = [
    {
      title: "Tiếp nhận và triển khai nội dung trọng tâm",
      detail: input.summary,
      page_ref: "Trang 1",
      section_ref: "Mục trích yếu / Nội dung chính",
      needs_verification: true,
    },
  ];

  if (input.sourceDeadlineText || input.sourceDeadlineDate) {
    requirements.push({
      title: "Mốc thời hạn thực hiện / báo cáo",
      detail:
        input.sourceDeadlineText ??
        `Hoàn thành trước ngày ${formatDateVN(input.sourceDeadlineDate)}`,
      page_ref: "Trang 1",
      section_ref: "Phần thời hạn thực hiện",
      needs_verification: true,
    });
  }

  const leadName =
    suggestedDepartments.find((d) => d.role === "CHU_TRI")?.department_name ??
    "bộ phận liên quan";

  return {
    summary: `[Gợi ý Mock AI] ${input.summary} (Cơ quan ban hành: ${input.issuingAgency}).`,
    school_scope:
      "Áp dụng trong phạm vi Trường THCS Tân Hải theo phân công bộ phận đang kích hoạt.",
    source_deadline_text: input.sourceDeadlineText,
    source_deadline_date: input.sourceDeadlineDate,
    suggested_internal_deadline_date: suggestedInternalDeadlineDate,
    requirements,
    suggested_departments: suggestedDepartments,
    suggested_directive: `Kính trình Hiệu trưởng giao ${leadName} chủ trì rà soát, triển khai thực hiện nội dung văn bản${
      suggestedInternalDeadlineDate
        ? ` và hoàn thành trước ngày ${formatDateVN(suggestedInternalDeadlineDate)}`
        : ""
    }.`,
    missing_appendix_suspected: missingAppendixSuspected,
    scan_quality_warning: input.isScanned
      ? "Cần đối chiếu: tệp dạng scan/ảnh có thể sai lệch ký tự số và ngày tháng."
      : null,
    warning_flags: warningFlags,
  };
}
