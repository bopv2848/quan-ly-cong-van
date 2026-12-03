import assert from "node:assert/strict";
import test from "node:test";
import { ROLE_CODES, type RoleCode } from "@/constants/roles";
import { OUTGOING_DOC_TYPES } from "@/constants/statuses";
import { generateNd30DocxBuffer } from "@/services/export/docxExportService";
import {
  canAccessDocumentFile,
  canAccessOutgoingDocument,
  getOutgoingSigningAuthority,
  type DocumentAccessQueryClient,
} from "@/services/security/policyGuard";
import type {
  CurrentUserContext,
  DocumentFile,
  OutgoingContentJson,
} from "@/types/domain.types";
import {
  buildDefaultContentJson,
  checkNd30Format,
  detectMaterialDraftChange,
  hasBlockingNd30Errors,
} from "@/utils/nd30FormatRules";

function makeCtx(
  overrides: Partial<CurrentUserContext> & { roleCodes?: RoleCode[] }
): CurrentUserContext {
  const roleCodes = overrides.roleCodes ?? [ROLE_CODES.TO_TRUONG];
  const userId = overrides.user?.id ?? "11111111-1111-4111-8111-111111111111";
  return {
    user: {
      id: userId,
      full_name: "Cán bộ thử nghiệm",
      email: "test@thcstanhai.edu.vn",
      phone: null,
      position_title: null,
      is_active: true,
      must_change_password: false,
      password_changed_at: null,
      created_at: "2026-01-01T00:00:00.000Z",
      ...overrides.user,
    },
    roles: overrides.roles ?? [],
    activeDelegations: overrides.activeDelegations ?? [],
    departmentIds: overrides.departmentIds ?? ["dept-1"],
    roleCodes,
    canViewBusinessDocs: overrides.canViewBusinessDocs ?? true,
    canManageAdmin: overrides.canManageAdmin ?? false,
    isTechAdminOnly: overrides.isTechAdminOnly ?? false,
    mustChangePassword: overrides.mustChangePassword ?? false,
  };
}

function makeMockClient(tables: Record<string, unknown>): DocumentAccessQueryClient {
  return {
    from: ((table: string) => {
      const value = tables[table];
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({
          data: Array.isArray(value) ? value[0] ?? null : value ?? null,
          error: null,
        }),
        then: (resolve: (res: { data: unknown; error: null }) => unknown) =>
          Promise.resolve({ data: value, error: null }).then(resolve),
      };
      return chain;
    }) as unknown as DocumentAccessQueryClient["from"],
  };
}

test("Luật cứng NĐ 30: Công văn thiếu 'V/v ' hoặc 'Kính gửi' bị chặn kèm vị trí và cách sửa", () => {
  const baseContent = buildDefaultContentJson({
    docType: OUTGOING_DOC_TYPES.CONG_VAN,
    governingBody: "UBND XÃ TÂN HẢI",
    schoolName: "Trường THCS Tân Hải",
    localityName: "Tân Hải",
    titleSummary: "Báo cáo tổng kết",
  });
  const invalidContent: OutgoingContentJson = {
    ...baseContent,
    doc_title: "Báo cáo tổng kết năm học",
    kinh_gui: "",
    signer_name: "Nguyễn Văn Hiệu Trưởng",
  };

  const findings = checkNd30Format({
    docType: OUTGOING_DOC_TYPES.CONG_VAN,
    titleSummary: "Báo cáo tổng kết",
    content: invalidContent,
    recipients: ["Như trên;", "Lưu: VT."],
  });

  assert.equal(hasBlockingNd30Errors(findings), true);
  assert.ok(findings.some((f) => f.id === "nd30-cv-vv" && f.location && f.suggestion));
  assert.ok(findings.some((f) => f.id === "nd30-cv-kinh-gui"));

  const validFindings = checkNd30Format({
    docType: OUTGOING_DOC_TYPES.CONG_VAN,
    titleSummary: "V/v báo cáo tổng kết năm học",
    content: {
      ...invalidContent,
      doc_title: "V/v báo cáo tổng kết năm học",
      kinh_gui: "Phòng GD&ĐT",
    },
    recipients: ["Như trên;", "Lưu: VT."],
  });
  assert.equal(hasBlockingNd30Errors(validFindings), false);
});

test("Luật cứng NĐ 30: Quyết định thiếu 'Căn cứ' hoặc 'Điều 1.' bị chặn", () => {
  const content: OutgoingContentJson = {
    governing_body: "UBND XÃ TÂN HẢI",
    school_name: "Trường THCS Tân Hải",
    locality_name: "Tân Hải",
    doc_title: "Về việc thành lập tổ kiểm tra",
    kinh_gui: "",
    legal_bases: "",
    body_paragraphs: ["Thành lập tổ kiểm tra năm học 2026-2027."],
    signer_title: "HIỆU TRƯỞNG",
    signer_name: "Nguyễn Văn A",
  };

  const findings = checkNd30Format({
    docType: OUTGOING_DOC_TYPES.QUYET_DINH,
    titleSummary: "Quyết định thành lập tổ kiểm tra",
    content,
    recipients: ["Như Điều 3;", "Lưu: VT."],
  });

  assert.equal(hasBlockingNd30Errors(findings), true);
  assert.ok(findings.some((f) => f.id === "nd30-qd-bases"));
  assert.ok(findings.some((f) => f.id === "nd30-qd-article1"));
});

test("Khóa phiên bản Nghiệm thu 3: detectMaterialDraftChange phát hiện thay đổi nội dung, nơi nhận hoặc phụ lục", () => {
  const content = buildDefaultContentJson({
    docType: OUTGOING_DOC_TYPES.BAO_CAO,
    governingBody: "UBND XÃ TÂN HẢI",
    schoolName: "Trường THCS Tân Hải",
    localityName: "Tân Hải",
    titleSummary: "Báo cáo tháng 12",
  });

  const snapshot = {
    titleSummary: "Báo cáo tháng 12",
    content,
    draftFileId: "file-1",
    appendixFileIds: ["app-1"],
    recipients: ["UBND Xã Tân Hải;", "Lưu: VT."],
  };

  assert.equal(detectMaterialDraftChange(snapshot, { ...snapshot }), false);
  assert.equal(
    detectMaterialDraftChange(snapshot, {
      ...snapshot,
      recipients: ["UBND Xã Tân Hải;", "Phòng GD&ĐT;", "Lưu: VT."],
    }),
    true
  );
  assert.equal(
    detectMaterialDraftChange(snapshot, {
      ...snapshot,
      appendixFileIds: ["app-1", "app-2"],
    }),
    true
  );
});

test("Phân quyền Giai đoạn 3: PHT cần ủy quyền KY_THAY_VAN_BAN và tệp công văn đi chặn người ngoài cuộc", async () => {
  const phtWithoutDelegation = makeCtx({
    roleCodes: [ROLE_CODES.PHO_HIEU_TRUONG],
  });
  assert.equal(getOutgoingSigningAuthority(phtWithoutDelegation).allowed, false);

  const phtWithDelegation = makeCtx({
    roleCodes: [ROLE_CODES.PHO_HIEU_TRUONG],
    activeDelegations: [
      {
        id: "del-ky-thay",
        grantor_id: "ht-1",
        grantee_id: "11111111-1111-4111-8111-111111111111",
        scope_type: "KY_THAY_VAN_BAN",
        domain_filter: null,
        basis_document_number: "05/QĐ-THCSTH",
        valid_from: "2026-01-01T00:00:00Z",
        valid_until: "2027-01-01T00:00:00Z",
        is_revoked: false,
        created_at: "2026-01-01T00:00:00Z",
      },
    ],
  });
  assert.equal(getOutgoingSigningAuthority(phtWithDelegation).allowed, true);
  assert.equal(
    getOutgoingSigningAuthority(phtWithDelegation).delegationId,
    "del-ky-thay"
  );

  const outDoc = {
    created_by: "creator-1",
    content_reviewer_id: "reviewer-1",
    format_reviewer_id: null,
    approver_id: null,
  };
  const outsider = makeCtx({
    user: {
      id: "outsider-1",
      full_name: "Tổ trưởng khác",
      email: "other@thcstanhai.edu.vn",
      phone: null,
      position_title: null,
      is_active: true,
      created_at: "2026-01-01T00:00:00Z",
    },
    roleCodes: [ROLE_CODES.TO_TRUONG],
  });
  const reviewer = makeCtx({
    user: {
      id: "reviewer-1",
      full_name: "Người rà soát",
      email: "rev@thcstanhai.edu.vn",
      phone: null,
      position_title: null,
      is_active: true,
      created_at: "2026-01-01T00:00:00Z",
    },
    roleCodes: [ROLE_CODES.TO_TRUONG],
  });

  assert.equal(canAccessOutgoingDocument(outsider, outDoc), false);
  assert.equal(canAccessOutgoingDocument(reviewer, outDoc), true);

  const file: DocumentFile = {
    id: "file-out-1",
    bucket_path: "2026/12/out.docx",
    original_filename: "du-thao.docx",
    mime_type:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    file_size: 2048,
    sha256_hash: "xyz",
    page_count: null,
    confidentiality_level: "THUONG",
    is_scanned: false,
    scan_quality_flag: null,
    owner_entity_type: "outgoing_documents",
    owner_entity_id: "out-doc-1",
    uploaded_by: "creator-1",
    created_at: "2026-01-01T00:00:00Z",
  };
  const mockClient = makeMockClient({ outgoing_documents: [outDoc] });

  assert.equal(await canAccessDocumentFile(outsider, file, mockClient), false);
  assert.equal(await canAccessDocumentFile(reviewer, file, mockClient), true);
});

test("Xuất Word (.docx) chuẩn NĐ 30 tạo file DOCX hợp lệ", async () => {
  const content = buildDefaultContentJson({
    docType: OUTGOING_DOC_TYPES.CONG_VAN,
    governingBody: "UBND XÃ TÂN HẢI",
    schoolName: "Trường THCS Tân Hải",
    localityName: "Tân Hải",
    titleSummary: "V/v báo cáo sơ kết học kỳ I",
  });
  content.signer_name = "Nguyễn Văn A";

  const buf = await generateNd30DocxBuffer({
    docType: OUTGOING_DOC_TYPES.CONG_VAN,
    officialSymbol: "01/THCSTH",
    issuedDate: "2026-12-03",
    schoolSymbolCode: "THCSTH",
    content,
    recipients: ["UBND xã Tân Hải;", "Lưu: VT."],
  });

  assert.ok(buf.byteLength > 2000);
  // Magic bytes của file ZIP/DOCX: PK\x03\x04
  assert.equal(buf[0], 0x50);
  assert.equal(buf[1], 0x4b);
  assert.equal(buf[2], 0x03);
  assert.equal(buf[3], 0x04);
  assert.ok(buf.includes("word/document.xml"));
});

test("buildDefaultContentJson chuẩn hóa chuỗi escape \\n\\n từ DB và lọc dòng trùng ở Công văn", () => {
  const cv = buildDefaultContentJson({
    docType: OUTGOING_DOC_TYPES.CONG_VAN,
    governingBody: "UBND XÃ TÂN HẢI",
    schoolName: "Trường THCS Tân Hải",
    localityName: "Tân Hải",
    titleSummary: "V/v triển khai chuyên đề",
    bodyTemplate: String.raw`V/v ...\n\nKính gửi: ...\n\nThực hiện công văn số 12...`,
  });

  assert.deepEqual(cv.body_paragraphs, ["Thực hiện công văn số 12..."]);
  assert.equal(cv.body_paragraphs.some((p) => p.includes("\\n")), false);

  const bc = buildDefaultContentJson({
    docType: OUTGOING_DOC_TYPES.BAO_CAO,
    governingBody: "UBND XÃ TÂN HẢI",
    schoolName: "Trường THCS Tân Hải",
    localityName: "Tân Hải",
    titleSummary: "Báo cáo sơ kết",
    bodyTemplate: String.raw`I. ĐẶC ĐIỂM TÌNH HÌNH\nII. KẾT QUẢ THỰC HIỆN`,
  });

  assert.equal(bc.body_paragraphs.length, 1);
  assert.equal(bc.body_paragraphs[0].includes("\\n"), false);
  assert.ok(bc.body_paragraphs[0].includes("\n"));
});
