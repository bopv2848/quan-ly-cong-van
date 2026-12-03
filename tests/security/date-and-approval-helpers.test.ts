import assert from "node:assert/strict";
import test from "node:test";
import {
  pickInitialLeadDepartmentId,
  resolveInitialApprovalDepartments,
} from "@/features/approvals/approvalDefaults";
import { getBookDatePresets } from "@/features/reports-books/bookDatePresets";
import { runMockIncomingExtraction } from "@/features/ai-assistant/mockAiAdapter";
import type { Department } from "@/types/domain.types";
import {
  applyDateVNInputMask,
  formatDateVN,
  formatIsoDatesInTextVN,
  isIsoDateInRange,
  parseDateVNToIso,
  toVietnamIsoDate,
} from "@/utils/dateVietnam";

const SAMPLE_DEPARTMENTS: Department[] = [
  {
    id: "dept-bgh",
    code: "BGH",
    name: "Ban Giám hiệu",
    type: "BGH",
    subject_scope: null,
    is_active: true,
    sort_order: 1,
  },
  {
    id: "dept-vt",
    code: "VAN_THU",
    name: "Văn thư",
    type: "VAN_THU",
    subject_scope: null,
    is_active: true,
    sort_order: 2,
  },
  {
    id: "dept-ld",
    code: "DOI_TNTP",
    name: "Liên đội (Đội TNTP)",
    type: "DOI_TNTP",
    subject_scope: null,
    is_active: true,
    sort_order: 3,
  },
  {
    id: "dept-toan",
    code: "TO_TOAN_TIN",
    name: "Tổ Toán - Tin",
    type: "TO_CHUYEN_MON",
    subject_scope: "Toán, Tin học",
    is_active: true,
    sort_order: 5,
  },
  {
    id: "dept-vp",
    code: "VAN_PHONG",
    name: "Tổ Văn Phòng",
    type: "VAN_PHONG",
    subject_scope: "Hành chính, thiết bị",
    is_active: true,
    sort_order: 9,
  },
];

test("formatDateVN và parseDateVNToIso chuyển đổi chuẩn ngày-tháng-năm (gồm chuỗi 8 số)", () => {
  assert.equal(formatDateVN("2026-10-30"), "30/10/2026");
  assert.equal(formatDateVN("2026-12-02"), "02/12/2026");

  assert.equal(parseDateVNToIso("30/10/2026"), "2026-10-30");
  assert.equal(parseDateVNToIso("30102026"), "2026-10-30");
  assert.equal(parseDateVNToIso("2/12/2026"), "2026-12-02");
  assert.equal(parseDateVNToIso("02-12-2026"), "2026-12-02");
  assert.equal(parseDateVNToIso("31/02/2026"), null);
  assert.equal(parseDateVNToIso("32/13/2026"), null);
  assert.equal(parseDateVNToIso(""), null);
});

test("applyDateVNInputMask tự chèn dấu /, hỗ trợ dán 8 số và xóa lùi không kẹt", () => {
  // Gõ từng phím 3-0-1-0-2-0-2-6
  let val = "";
  for (const ch of "30102026") {
    val = applyDateVNInputMask(val + ch, val);
  }
  assert.equal(val, "30/10/2026");

  // Dán 8 số
  assert.equal(applyDateVNInputMask("30102026", ""), "30/10/2026");

  // Xóa lùi Backspace qua dấu / không bị ép chèn lại dấu /
  assert.equal(applyDateVNInputMask("30/10/", "30/10/2"), "30/10/");
  assert.equal(applyDateVNInputMask("30/10", "30/10/"), "30/10");

  // Gõ thủ công có dấu / kiểu 2/12/2026
  assert.equal(applyDateVNInputMask("2/12/2026", "2/12/202"), "2/12/2026");
});

test("toVietnamIsoDate và isIsoDateInRange xử lý đúng múi giờ UTC+7", () => {
  // 18:00 UTC ngày 30/10 là 01:00 sáng 31/10 ở Việt Nam
  assert.equal(toVietnamIsoDate("2026-10-30T18:00:00.000Z"), "2026-10-31");
  assert.equal(isIsoDateInRange("2026-10-31", "2026-10-01", "2026-10-31"), true);
  assert.equal(isIsoDateInRange("2026-11-01", "2026-10-01", "2026-10-31"), false);
  assert.equal(isIsoDateInRange(null, "2026-10-01", "2026-10-31"), false);
});

test("formatIsoDatesInTextVN chuẩn hóa ngày ISO trong lời văn mà không hỏng UUID", () => {
  const input =
    "Kính trình Hiệu trưởng giao Tổ Văn Phòng chủ trì, hoàn thành trước ngày 2026-12-02. Mã hồ sơ: 6b7f4162-c68b-4736-b656-320aa405e041.";
  const expected =
    "Kính trình Hiệu trưởng giao Tổ Văn Phòng chủ trì, hoàn thành trước ngày 02/12/2026. Mã hồ sơ: 6b7f4162-c68b-4736-b656-320aa405e041.";
  assert.equal(formatIsoDatesInTextVN(input), expected);
});

test("pickInitialLeadDepartmentId không chọn nhầm Liên đội khi không được nêu tên", () => {
  assert.equal(
    pickInitialLeadDepartmentId(
      SAMPLE_DEPARTMENTS,
      "Kính trình Hiệu trưởng giao Tổ Văn Phòng chủ trì rà soát và phối hợp Liên đội."
    ),
    "dept-vp"
  );
  assert.equal(
    pickInitialLeadDepartmentId(
      SAMPLE_DEPARTMENTS,
      "Giao Tổ Toán - Tin làm đầu mối chủ trì triển khai."
    ),
    "dept-toan"
  );
  assert.equal(
    pickInitialLeadDepartmentId(
      SAMPLE_DEPARTMENTS,
      "Hiệu trưởng chỉ đạo các bộ phận nghiêm túc triển khai."
    ),
    ""
  );
});

test("resolveInitialApprovalDepartments tự điền Chủ trì và Phối hợp từ gợi ý AI (bỏ qua bộ phận đang tắt)", () => {
  const resolved = resolveInitialApprovalDepartments(
    SAMPLE_DEPARTMENTS,
    "Giao Tổ Toán - Tin làm nòng cốt triển khai.",
    [
      {
        department_code: "BGH",
        department_name: "Ban Giám hiệu",
        role: "CHU_TRI",
        reason: "Chỉ đạo chung",
      },
      {
        department_code: "TO_TOAN_TIN",
        department_name: "Tổ Toán - Tin",
        role: "PHOI_HOP",
        reason: "Chuyên môn CNTT",
      },
      {
        department_code: "DOAN_TN",
        department_name: "Đoàn Thanh niên",
        role: "PHOI_HOP",
        reason: "Đang tắt trong danh sách mẫu",
      },
      {
        department_code: "DOI_TNTP",
        department_name: "Liên đội (Đội TNTP)",
        role: "PHOI_HOP",
        reason: "Tuyên truyền học sinh",
      },
      {
        department_code: "VAN_PHONG",
        department_name: "Tổ Văn Phòng",
        role: "PHOI_HOP",
        reason: "Rà soát thiết bị",
      },
    ]
  );

  assert.equal(resolved.leadDepartmentId, "dept-toan");
  assert.deepEqual(resolved.coordinatingIds, ["dept-ld", "dept-vp"]);
  assert.equal(resolved.fromAi, true);
});

test("Mock AI sinh lời văn sử dụng định dạng dd/mm/yyyy", () => {
  const result = runMockIncomingExtraction({
    summary: "Triển khai nền tảng số",
    issuingAgency: "Sở GD&ĐT",
    officialSymbol: "123/SGDĐT",
    docType: "CONG_VAN",
    sourceDeadlineText: null,
    sourceDeadlineDate: "2026-12-02",
    hasAppendixFiles: true,
    missingAppendixFlag: false,
    isScanned: false,
    filename: "test.pdf",
    activeDepartments: SAMPLE_DEPARTMENTS,
  });

  assert.match(result.suggested_directive, /01\/12\/2026/);
  assert.doesNotMatch(result.suggested_directive, /2026-12-01/);
  assert.match(result.requirements[1]?.detail ?? "", /02\/12\/2026/);
});

test("getBookDatePresets tính đúng Tháng này, Quý hiện tại, Học kỳ I và Học kỳ II", () => {
  const decPresets = getBookDatePresets("2026-12-03");
  assert.equal(decPresets.length, 4);
  assert.deepEqual(
    decPresets.map((p) => [p.id, p.fromDate, p.toDate]),
    [
      ["THANG_NAY", "2026-12-01", "2026-12-31"],
      ["QUY_HIEN_TAI", "2026-10-01", "2026-12-31"],
      ["HOC_KY_1", "2026-09-05", "2027-01-15"],
      ["HOC_KY_2", "2027-01-16", "2027-05-31"],
    ]
  );

  const marPresets = getBookDatePresets("2026-03-15");
  assert.deepEqual(
    marPresets.map((p) => [p.id, p.fromDate, p.toDate]),
    [
      ["THANG_NAY", "2026-03-01", "2026-03-31"],
      ["QUY_HIEN_TAI", "2026-01-01", "2026-03-31"],
      ["HOC_KY_1", "2025-09-05", "2026-01-15"],
      ["HOC_KY_2", "2026-01-16", "2026-05-31"],
    ]
  );
});
