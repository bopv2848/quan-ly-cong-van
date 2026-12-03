import assert from "node:assert/strict";
import test from "node:test";
import { ROLE_CODES, type RoleCode } from "@/constants/roles";
import { filterScopedSearchResults } from "@/features/dashboard/searchScopeHelper";
import { generateExcelBookBuffer } from "@/services/export/excelBookService";
import type { CurrentUserContext } from "@/types/domain.types";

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
    departmentIds: overrides.departmentIds ?? ["dept-toan-tin"],
    roleCodes,
    canViewBusinessDocs: overrides.canViewBusinessDocs ?? true,
    canManageAdmin: overrides.canManageAdmin ?? false,
    isTechAdminOnly: overrides.isTechAdminOnly ?? false,
    mustChangePassword: overrides.mustChangePassword ?? false,
  };
}

test("Tìm kiếm phân quyền: Tổ Toán - Tin không thấy hồ sơ Liên đội hoặc hồ sơ chưa chuyển giao", () => {
  const toanTinCtx = makeCtx({
    roleCodes: [ROLE_CODES.TO_TRUONG],
    departmentIds: ["dept-toan-tin"],
  });
  const hieuTruongCtx = makeCtx({
    roleCodes: [ROLE_CODES.HIEU_TRUONG],
    departmentIds: ["dept-bgh"],
  });
  const itAdminCtx = makeCtx({
    roleCodes: [ROLE_CODES.ADMIN_KY_THUAT],
    canViewBusinessDocs: false,
    isTechAdminOnly: true,
    departmentIds: [],
  });

  const incomingDocs = [
    {
      id: "inc-lien-doi",
      incoming_number: 1,
      official_symbol: "10/HD-HĐĐ",
      issuing_agency: "Hội đồng Đội",
      summary: "Kế hoạch Đại hội Liên đội",
      workflow_status: "DA_CHUYEN_GIAO",
      urgency_level: "THUONG",
    },
    {
      id: "inc-chua-giao",
      incoming_number: 2,
      official_symbol: "11/CV-PGD",
      issuing_agency: "Phòng GD&ĐT",
      summary: "Kế hoạch thi Toán cấp huyện",
      workflow_status: "CHO_DUYET",
      urgency_level: "KHAN",
    },
    {
      id: "inc-toan-tin",
      incoming_number: 3,
      official_symbol: "12/CV-PGD",
      issuing_agency: "Phòng GD&ĐT",
      summary: "Kế hoạch bồi dưỡng học sinh giỏi Toán",
      workflow_status: "DA_CHUYEN_GIAO",
      urgency_level: "THUONG",
    },
  ];

  const tasks = [
    {
      id: "task-lien-doi",
      incoming_document_id: "inc-lien-doi",
      title: "Tổ chức Đại hội Liên đội",
      description: "Liên đội thực hiện",
      lead_department_id: "dept-lien-doi",
      coordinating_department_ids: [],
      cc_user_ids: [],
      verifier_user_id: "ht-1",
      internal_deadline_date: "2026-12-20",
      status: "DA_CHUYEN",
      dispatched_at: "2026-12-01T08:00:00Z",
    },
    {
      id: "task-toan-tin",
      incoming_document_id: "inc-toan-tin",
      title: "Kế hoạch ôn tập đội tuyển Toán",
      description: "Tổ Toán - Tin thực hiện",
      lead_department_id: "dept-toan-tin",
      coordinating_department_ids: [],
      cc_user_ids: [],
      verifier_user_id: "ht-1",
      internal_deadline_date: "2026-12-22",
      status: "DA_CHUYEN",
      dispatched_at: "2026-12-01T08:00:00Z",
    },
  ];

  const toanTinRes = filterScopedSearchResults({
    ctx: toanTinCtx,
    query: "Kế hoạch",
    incomingDocs,
    outgoingDocs: [],
    tasks,
  });

  assert.equal(toanTinRes.incoming.length, 1);
  assert.equal(toanTinRes.incoming[0].id, "inc-toan-tin");
  assert.equal(toanTinRes.tasks.length, 1);
  assert.equal(toanTinRes.tasks[0].id, "task-toan-tin");

  const htRes = filterScopedSearchResults({
    ctx: hieuTruongCtx,
    query: "Kế hoạch",
    incomingDocs,
    outgoingDocs: [],
    tasks,
  });
  assert.equal(htRes.incoming.length, 3);

  const itRes = filterScopedSearchResults({
    ctx: itAdminCtx,
    query: "Kế hoạch",
    incomingDocs,
    outgoingDocs: [],
    tasks,
  });
  assert.equal(itRes.incoming.length, 0);
  assert.equal(itRes.tasks.length, 0);
});

test("Xuất Excel (.xlsx) tạo đủ 3 sổ chuẩn Phụ lục IV NĐ 30 hợp lệ", async () => {
  const soDen = await generateExcelBookBuffer({
    bookType: "SO_DEN",
    year: 2026,
    governingBody: "UBND XÃ TÂN HẢI",
    schoolName: "Trường THCS Tân Hải",
    localityName: "Tân Hải",
    rows: [
      {
        stt: 1,
        receivedAt: "03/12/2026",
        incomingNumber: "01",
        issuingAgency: "Phòng GD&ĐT",
        officialSymbol: "45/KH-PGDĐT",
        issuedDate: "02/12/2026",
        docTypeLabel: "Kế hoạch",
        summary: "Tổ chức Hội thi Tin học trẻ",
        assignedTarget: "Tổ Toán - Tin",
        deadlineDate: "15/12/2026",
        statusLabel: "Đã chuyển giao",
      },
    ],
  });

  const soDi = await generateExcelBookBuffer({
    bookType: "SO_DI",
    year: 2026,
    governingBody: "UBND XÃ TÂN HẢI",
    schoolName: "Trường THCS Tân Hải",
    localityName: "Tân Hải",
    rows: [
      {
        stt: 1,
        officialSymbol: "01/THCSTH",
        issuedDate: "03/12/2026",
        docTypeLabel: "Công văn",
        titleSummary: "V/v báo cáo sơ kết học kỳ I",
        signerName: "Nguyễn Văn An",
        recipients: "Phòng GD&ĐT; Lưu: VT.",
        deliveryAndChannel: "Bản giấy",
        statusLabel: "Đã phát hành",
      },
    ],
  });

  const nhiemVu = await generateExcelBookBuffer({
    bookType: "THEO_DOI_NHIEM_VU",
    year: 2026,
    governingBody: "UBND XÃ TÂN HẢI",
    schoolName: "Trường THCS Tân Hải",
    localityName: "Tân Hải",
    rows: [
      {
        stt: 1,
        title: "Nộp danh sách đội tuyển",
        sourceDoc: "45/KH-PGDĐT",
        leadDepartment: "Tổ Toán - Tin",
        coordinatingDepartments: "Liên đội",
        externalDeadline: "15/12/2026",
        internalDeadline: "12/12/2026",
        statusLabel: "Hoàn thành",
        timelinessLabel: "Hoàn thành đúng hạn",
      },
    ],
  });

  for (const buf of [soDen, soDi, nhiemVu]) {
    assert.ok(buf.byteLength > 3000);
    assert.equal(buf[0], 0x50);
    assert.equal(buf[1], 0x4b);
    assert.equal(buf[2], 0x03);
    assert.equal(buf[3], 0x04);
    assert.ok(buf.includes("xl/workbook.xml"));
  }
});
