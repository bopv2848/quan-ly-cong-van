import {
  OUTGOING_DOC_TYPE_LABELS,
  OUTGOING_DOC_TYPES,
  type OutgoingDocType,
} from "@/constants/statuses";
import type {
  OutgoingContentJson,
  OutgoingReviewFinding,
} from "@/types/domain.types";

export interface Nd30CheckInput {
  docType: OutgoingDocType;
  titleSummary: string;
  content: OutgoingContentJson;
  recipients: string[];
}

export function buildDefaultContentJson(params: {
  docType: OutgoingDocType;
  governingBody: string;
  schoolName: string;
  localityName: string;
  titleSummary?: string;
  bodyTemplate?: string;
}): OutgoingContentJson {
  const defaultTitle =
    params.docType === OUTGOING_DOC_TYPES.CONG_VAN
      ? params.titleSummary?.startsWith("V/v ")
        ? params.titleSummary
        : `V/v ${params.titleSummary || "..."}`
      : params.titleSummary || "Về việc ...";

  const normalizedTemplate = (params.bodyTemplate ?? "")
    .replace(/\\r\\n/g, "\n")
    .replace(/\\n/g, "\n");

  const paragraphs = normalizedTemplate
    .split(/\r?\n\r?\n/)
    .map((p) => p.trim())
    .filter((p) => {
      if (!p) return false;
      if (params.docType === OUTGOING_DOC_TYPES.CONG_VAN) {
        return !/^V\/v\b/i.test(p) && !/^Kính gửi\s*:/i.test(p);
      }
      return true;
    });

  return {
    governing_body: params.governingBody || "UBND XÃ TÂN HẢI",
    school_name: params.schoolName || "Trường THCS Tân Hải",
    locality_name: params.localityName || "Tân Hải",
    doc_title: defaultTitle,
    kinh_gui:
      params.docType === OUTGOING_DOC_TYPES.CONG_VAN ||
      params.docType === OUTGOING_DOC_TYPES.BAO_CAO ||
      params.docType === OUTGOING_DOC_TYPES.TO_TRINH
        ? "Phòng Giáo dục và Đào tạo / UBND xã Tân Hải"
        : "",
    legal_bases:
      params.docType === OUTGOING_DOC_TYPES.QUYET_DINH
        ? "Căn cứ Luật Giáo dục ngày 14 tháng 6 năm 2019;\nCăn cứ Nghị định số 30/2020/NĐ-CP ngày 05 tháng 3 năm 2020 của Chính phủ về công tác văn thư;"
        : "",
    body_paragraphs:
      paragraphs.length > 0
        ? paragraphs
        : params.docType === OUTGOING_DOC_TYPES.QUYET_DINH
          ? [
              "Điều 1. ...",
              "Điều 2. Quyết định này có hiệu lực kể từ ngày ký.",
              "Điều 3. Văn phòng nhà trường, các tổ chuyên môn và cá nhân có liên quan chịu trách nhiệm thi hành Quyết định này.",
            ]
          : ["Thực hiện chỉ đạo của cấp trên, Trường THCS Tân Hải báo cáo/triển khai nội dung sau:"],
    signer_title: "HIỆU TRƯỞNG",
    signer_name: "",
  };
}

export function checkNd30Format(input: Nd30CheckInput): OutgoingReviewFinding[] {
  const findings: OutgoingReviewFinding[] = [];
  const { docType, content, recipients } = input;
  const fullBody = content.body_paragraphs.join("\n").trim();

  if (!content.governing_body.trim()) {
    findings.push({
      id: "nd30-governing-body",
      source: "ND30_RULE",
      category: "FORMAT",
      severity: "ERROR",
      location: "Tiêu đề cơ quan ban hành (góc trên trái)",
      reason: "Thiếu tên cơ quan chủ quản trực tiếp (mặc định: UBND XÃ TÂN HẢI).",
      suggestion: "Nhập đầy đủ tên cơ quan chủ quản theo Phụ lục I NĐ 30/2020/NĐ-CP.",
    });
  }

  if (!content.school_name.trim()) {
    findings.push({
      id: "nd30-school-name",
      source: "ND30_RULE",
      category: "FORMAT",
      severity: "ERROR",
      location: "Tên cơ quan ban hành",
      reason: "Thiếu tên trường ban hành văn bản.",
      suggestion: "Điền tên đơn vị (ví dụ: Trường THCS Tân Hải).",
    });
  }

  if (!content.locality_name.trim()) {
    findings.push({
      id: "nd30-locality",
      source: "ND30_RULE",
      category: "FORMAT",
      severity: "ERROR",
      location: "Địa danh và thời gian ban hành (góc trên phải)",
      reason: "Thiếu địa danh ban hành văn bản.",
      suggestion: "Điền địa danh chuẩn của trường (ví dụ: Tân Hải).",
    });
  }

  if (docType === OUTGOING_DOC_TYPES.CONG_VAN) {
    const vvText = content.doc_title.trim();
    if (!vvText.startsWith("V/v ") || vvText.length < 7) {
      findings.push({
        id: "nd30-cv-vv",
        source: "ND30_RULE",
        category: "FORMAT",
        severity: "ERROR",
        location: "Trích yếu nội dung công văn (dưới Số và ký hiệu)",
        reason: "Công văn bắt buộc ghi trích yếu bắt đầu bằng cụm \"V/v \" theo Phụ lục I NĐ 30.",
        suggestion: "Sửa dòng trích yếu theo dạng \"V/v Báo cáo tình hình thực hiện nhiệm vụ...\".",
      });
    }
    if (!content.kinh_gui.trim()) {
      findings.push({
        id: "nd30-cv-kinh-gui",
        source: "ND30_RULE",
        category: "FORMAT",
        severity: "ERROR",
        location: "Mục Kính gửi",
        reason: "Công văn bắt buộc phải có mục \"Kính gửi:\" ghi rõ cơ quan, đơn vị nhận văn bản.",
        suggestion: "Điền tên cơ quan/đơn vị nhận vào ô Kính gửi.",
      });
    }
  } else if (docType === OUTGOING_DOC_TYPES.QUYET_DINH) {
    if (content.doc_title.trim().length < 4) {
      findings.push({
        id: "nd30-qd-title",
        source: "ND30_RULE",
        category: "FORMAT",
        severity: "ERROR",
        location: "Trích yếu Quyết định",
        reason: "Quyết định chưa có trích yếu ngắn gọn nội dung ban hành.",
        suggestion: "Nhập trích yếu dạng \"Về việc thành lập Ban chỉ đạo...\".",
      });
    }
    if (!/căn cứ/i.test(content.legal_bases)) {
      findings.push({
        id: "nd30-qd-bases",
        source: "ND30_RULE",
        category: "FORMAT",
        severity: "ERROR",
        location: "Phần Căn cứ ban hành",
        reason: "Quyết định bắt buộc có phần \"Căn cứ ...\" nêu thẩm quyền và cơ sở pháp lý.",
        suggestion: "Bổ sung các dòng \"Căn cứ ...;\" kết thúc bằng dấu chấm phẩy.",
      });
    }
    if (!/điều\s+1[\.\:]/i.test(fullBody)) {
      findings.push({
        id: "nd30-qd-article1",
        source: "ND30_RULE",
        category: "FORMAT",
        severity: "ERROR",
        location: "Nội dung Điều khoản Quyết định",
        reason: "Quyết định hành chính phải thể hiện theo Điều (tối thiểu có \"Điều 1.\").",
        suggestion: "Trình bày nội dung quyết định thành Điều 1., Điều 2., Điều 3.",
      });
    }
  } else {
    if (content.doc_title.trim().length < 4) {
      findings.push({
        id: "nd30-title",
        source: "ND30_RULE",
        category: "FORMAT",
        severity: "ERROR",
        location: `Tiêu đề ${OUTGOING_DOC_TYPE_LABELS[docType]}`,
        reason: `${OUTGOING_DOC_TYPE_LABELS[docType]} chưa có trích yếu / tên gọi cụ thể.`,
        suggestion: "Nhập rõ trích yếu nội dung văn bản.",
      });
    }
    if (
      (docType === OUTGOING_DOC_TYPES.BAO_CAO ||
        docType === OUTGOING_DOC_TYPES.TO_TRINH) &&
      !content.kinh_gui.trim()
    ) {
      findings.push({
        id: "nd30-kinh-gui-report",
        source: "ND30_RULE",
        category: "FORMAT",
        severity: "ERROR",
        location: "Mục Kính gửi",
        reason: `${OUTGOING_DOC_TYPE_LABELS[docType]} cần nêu rõ cơ quan nhận ở mục Kính gửi.`,
        suggestion: "Bổ sung cơ quan nhận trực tiếp vào ô Kính gửi.",
      });
    }
  }

  if (fullBody.length < 15) {
    findings.push({
      id: "nd30-body-empty",
      source: "ND30_RULE",
      category: "CONTENT",
      severity: "ERROR",
      location: "Nội dung chính văn bản",
      reason: "Nội dung văn bản quá ngắn hoặc chưa được soạn thảo.",
      suggestion: "Nhập đầy đủ nội dung triển khai / báo cáo / đề xuất trước khi trình.",
    });
  }

  const cleanedRecipients = recipients.map((r) => r.trim()).filter(Boolean);
  if (cleanedRecipients.length === 0) {
    findings.push({
      id: "nd30-recipients-empty",
      source: "ND30_RULE",
      category: "FORMAT",
      severity: "ERROR",
      location: "Mục Nơi nhận (góc dưới trái)",
      reason: "Văn bản đi bắt buộc có danh sách Nơi nhận.",
      suggestion: "Thêm ít nhất 1 nơi nhận (ví dụ: Như trên; Lưu: VT).",
    });
  } else if (!cleanedRecipients.some((r) => /lưu\s*:/i.test(r))) {
    findings.push({
      id: "nd30-recipients-luu",
      source: "ND30_RULE",
      category: "FORMAT",
      severity: "WARNING",
      location: "Mục Nơi nhận (dòng cuối)",
      reason: "Chưa thấy dòng lưu văn bản chuẩn NĐ 30 (ví dụ: \"Lưu: VT, CM.\").",
      suggestion: "Bổ sung dòng \"Lưu: VT.\" ở cuối danh sách Nơi nhận.",
    });
  }

  if (!content.signer_title.trim() || !content.signer_name.trim()) {
    findings.push({
      id: "nd30-signer",
      source: "ND30_RULE",
      category: "FORMAT",
      severity: "ERROR",
      location: "Khối chức danh và họ tên người ký (góc dưới phải)",
      reason: "Thiếu chức danh hoặc họ tên người có thẩm quyền ký ban hành.",
      suggestion: "Điền đầy đủ chức danh (ví dụ: HIỆU TRƯỞNG) và họ tên người ký.",
    });
  } else if (
    /^KT\./i.test(content.signer_title.trim()) &&
    !/PHÓ/i.test(content.signer_title)
  ) {
    findings.push({
      id: "nd30-signer-kt",
      source: "ND30_RULE",
      category: "FORMAT",
      severity: "WARNING",
      location: "Chức danh ký thay (KT.)",
      reason: "Ký thay (KT. HIỆU TRƯỞNG) cần ghi rõ chức danh cấp phó ký bên dưới.",
      suggestion: "Ghi 2 dòng: \"KT. HIỆU TRƯỞNG\" và \"PHÓ HIỆU TRƯỞNG\".",
    });
  }

  return findings;
}

export function hasBlockingNd30Errors(
  findings: OutgoingReviewFinding[]
): boolean {
  return findings.some((f) => f.severity === "ERROR");
}

function normalizeDraftSnapshot(snapshot: {
  titleSummary: string;
  content: OutgoingContentJson;
  draftFileId: string | null;
  appendixFileIds: string[];
  recipients: string[];
}) {
  return JSON.stringify({
    titleSummary: snapshot.titleSummary.trim(),
    content: {
      governing_body: snapshot.content.governing_body.trim(),
      school_name: snapshot.content.school_name.trim(),
      locality_name: snapshot.content.locality_name.trim(),
      doc_title: snapshot.content.doc_title.trim(),
      kinh_gui: snapshot.content.kinh_gui.trim(),
      legal_bases: snapshot.content.legal_bases.trim(),
      body_paragraphs: snapshot.content.body_paragraphs
        .map((p) => p.trim())
        .filter(Boolean),
      signer_title: snapshot.content.signer_title.trim(),
      signer_name: snapshot.content.signer_name.trim(),
    },
    draftFileId: snapshot.draftFileId ?? null,
    appendixFileIds: [...snapshot.appendixFileIds].filter(Boolean),
    recipients: snapshot.recipients.map((r) => r.trim()).filter(Boolean),
  });
}

export function detectMaterialDraftChange(
  prev: {
    titleSummary: string;
    content: OutgoingContentJson;
    draftFileId: string | null;
    appendixFileIds: string[];
    recipients: string[];
  },
  next: {
    titleSummary: string;
    content: OutgoingContentJson;
    draftFileId: string | null;
    appendixFileIds: string[];
    recipients: string[];
  }
): boolean {
  return normalizeDraftSnapshot(prev) !== normalizeDraftSnapshot(next);
}

export function getDefaultSymbolSuffix(
  docType: OutgoingDocType,
  schoolCode: string
): string {
  const code = schoolCode.trim() || "THCSTH";
  switch (docType) {
    case OUTGOING_DOC_TYPES.CONG_VAN:
      return code;
    case OUTGOING_DOC_TYPES.QUYET_DINH:
      return `QĐ-${code}`;
    case OUTGOING_DOC_TYPES.BAO_CAO:
      return `BC-${code}`;
    case OUTGOING_DOC_TYPES.KE_HOACH:
      return `KH-${code}`;
    case OUTGOING_DOC_TYPES.THONG_BAO:
      return `TB-${code}`;
    case OUTGOING_DOC_TYPES.TO_TRINH:
      return `TTr-${code}`;
  }
}
