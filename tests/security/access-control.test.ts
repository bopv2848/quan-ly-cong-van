import assert from "node:assert/strict";
import test from "node:test";
import { ROLE_CODES, type RoleCode } from "@/constants/roles";
import {
  canAccessDocumentFile,
  canAccessSchoolWideDocs,
  canRegisterIncomingDocs,
  getDirectiveApprovalAuthority,
  type DocumentAccessQueryClient,
} from "@/services/security/policyGuard";
import {
  evaluateAuthenticatedGuard,
  evaluateBusinessGuard,
} from "@/services/security/routeAuth";
import type { CurrentUserContext, DocumentFile } from "@/types/domain.types";

function makeUserCtx(overrides: Partial<CurrentUserContext> & { roleCodes?: RoleCode[] }): CurrentUserContext {
  const roleCodes = overrides.roleCodes ?? [ROLE_CODES.TO_TRUONG];
  const userId = overrides.user?.id ?? "11111111-1111-4111-8111-111111111111";
  return {
    user: {
      id: userId,
      full_name: "Người dùng thử nghiệm",
      email: "user@thcstanhai.edu.vn",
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

function makeFile(overrides: Partial<DocumentFile>): DocumentFile {
  return {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    bucket_path: "2026/12/sample.pdf",
    original_filename: "cong-van.pdf",
    mime_type: "application/pdf",
    file_size: 1024,
    sha256_hash: "abc",
    page_count: 1,
    confidentiality_level: "THUONG",
    is_scanned: false,
    scan_quality_flag: null,
    owner_entity_type: "incoming_documents",
    owner_entity_id: "doc-1",
    uploaded_by: "uploader-other",
    created_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeMockQueryClient(tables: Record<string, unknown>): DocumentAccessQueryClient {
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
        then: (
          resolve: (res: { data: unknown; error: null }) => unknown
        ) => Promise.resolve({ data: value, error: null }).then(resolve),
      };
      return chain;
    }) as unknown as DocumentAccessQueryClient["from"],
  };
}

test("403 IT Admin không có quyền nghiệp vụ bị chặn ở toàn bộ guard", async () => {
  const itAdminCtx = makeUserCtx({
    roleCodes: [ROLE_CODES.ADMIN_KY_THUAT],
    canViewBusinessDocs: false,
    canManageAdmin: true,
    isTechAdminOnly: true,
    departmentIds: [],
  });

  const guard = evaluateBusinessGuard(itAdminCtx);
  assert.equal(guard.ok, false);
  if (!guard.ok) {
    assert.equal(guard.response.status, 403);
  }
  assert.equal(canAccessSchoolWideDocs(itAdminCtx), false);
  assert.equal(canRegisterIncomingDocs(itAdminCtx), false);
  assert.equal(
    await canAccessDocumentFile(itAdminCtx, makeFile({ uploaded_by: itAdminCtx.user.id })),
    false
  );
});

test("403 người dùng chưa đổi mật khẩu lần đầu bị chặn ở API nghiệp vụ nhưng được đọc /api/auth/me", () => {
  const pendingCtx = makeUserCtx({
    mustChangePassword: true,
  });

  const blocked = evaluateAuthenticatedGuard(pendingCtx);
  assert.equal(blocked.ok, false);
  if (!blocked.ok) {
    assert.equal(blocked.response.status, 403);
  }

  const allowedForMe = evaluateAuthenticatedGuard(pendingCtx, {
    allowPendingPasswordChange: true,
  });
  assert.equal(allowedForMe.ok, true);

  const unauthenticated = evaluateAuthenticatedGuard(null);
  assert.equal(unauthenticated.ok, false);
  if (!unauthenticated.ok) {
    assert.equal(unauthenticated.response.status, 401);
  }
});

test("403 Nghiệm thu 1: Tổ trưởng không xem được tệp công văn đến khi chưa Chuyển giao", async () => {
  const deptLeadCtx = makeUserCtx({
    roleCodes: [ROLE_CODES.TO_TRUONG],
    departmentIds: ["dept-toan-tin"],
  });

  const clientNotDispatched = makeMockQueryClient({
    incoming_documents: { id: "doc-1", workflow_status: "DA_DUYET" },
    tasks: [
      {
        lead_department_id: "dept-toan-tin",
        coordinating_department_ids: [],
        cc_user_ids: [],
        verifier_user_id: "verifier-1",
      },
    ],
  });

  const allowedBeforeDispatch = await canAccessDocumentFile(
    deptLeadCtx,
    makeFile({ owner_entity_type: "incoming_documents", owner_entity_id: "doc-1" }),
    clientNotDispatched
  );
  assert.equal(allowedBeforeDispatch, false);

  const clientDispatched = makeMockQueryClient({
    incoming_documents: { id: "doc-1", workflow_status: "DA_CHUYEN_GIAO" },
    tasks: [
      {
        lead_department_id: "dept-toan-tin",
        coordinating_department_ids: [],
        cc_user_ids: [],
        verifier_user_id: "verifier-1",
      },
    ],
  });

  const allowedAfterDispatch = await canAccessDocumentFile(
    deptLeadCtx,
    makeFile({ owner_entity_type: "incoming_documents", owner_entity_id: "doc-1" }),
    clientDispatched
  );
  assert.equal(allowedAfterDispatch, true);

  const otherDeptCtx = makeUserCtx({
    user: {
      id: "22222222-2222-4222-8222-222222222222",
      full_name: "Tổ trưởng khác",
      email: "other@thcstanhai.edu.vn",
      phone: null,
      position_title: null,
      is_active: true,
      must_change_password: false,
      password_changed_at: null,
      created_at: "2026-01-01T00:00:00.000Z",
    },
    roleCodes: [ROLE_CODES.TO_TRUONG],
    departmentIds: ["dept-ngu-van"],
  });

  const allowedOtherDept = await canAccessDocumentFile(
    otherDeptCtx,
    makeFile({ owner_entity_type: "incoming_documents", owner_entity_id: "doc-1" }),
    clientDispatched
  );
  assert.equal(allowedOtherDept, false);
});

test("Phân quyền tệp minh chứng nhiệm vụ (tasks) kiểm tra đúng dispatched_at và verifier_user_id", async () => {
  const verifierCtx = makeUserCtx({
    user: {
      id: "33333333-3333-4333-8333-333333333333",
      full_name: "Người kiểm tra",
      email: "verifier@thcstanhai.edu.vn",
      phone: null,
      position_title: null,
      is_active: true,
      must_change_password: false,
      password_changed_at: null,
      created_at: "2026-01-01T00:00:00.000Z",
    },
    roleCodes: [ROLE_CODES.TO_TRUONG],
    departmentIds: ["dept-van-phong"],
  });

  const taskFile = makeFile({
    owner_entity_type: "tasks",
    owner_entity_id: "task-1",
  });

  const undispatchedTaskClient = makeMockQueryClient({
    tasks: {
      lead_department_id: "dept-toan-tin",
      coordinating_department_ids: [],
      cc_user_ids: [],
      verifier_user_id: verifierCtx.user.id,
      directive: { dispatched_at: null },
    },
  });
  assert.equal(
    await canAccessDocumentFile(verifierCtx, taskFile, undispatchedTaskClient),
    false
  );

  const dispatchedTaskClient = makeMockQueryClient({
    tasks: {
      lead_department_id: "dept-toan-tin",
      coordinating_department_ids: [],
      cc_user_ids: [],
      verifier_user_id: verifierCtx.user.id,
      directive: { dispatched_at: "2026-12-03T02:00:00.000Z" },
    },
  });
  assert.equal(
    await canAccessDocumentFile(verifierCtx, taskFile, dispatchedTaskClient),
    true
  );
});

test("Thẩm quyền duyệt chỉ đạo: Phó Hiệu trưởng cần ủy quyền DUYET_CHI_DAO còn hiệu lực", () => {
  const phtNoDelegation = makeUserCtx({
    roleCodes: [ROLE_CODES.PHO_HIEU_TRUONG],
    activeDelegations: [],
  });
  assert.deepEqual(getDirectiveApprovalAuthority(phtNoDelegation), {
    allowed: false,
    delegationId: null,
  });

  const phtWithDelegation = makeUserCtx({
    roleCodes: [ROLE_CODES.PHO_HIEU_TRUONG],
    activeDelegations: [
      {
        id: "del-1",
        grantor_id: "ht-1",
        grantee_id: "pht-1",
        scope_type: "DUYET_CHI_DAO",
        domain_filter: null,
        basis_document_number: "05/QD-THCSTH",
        valid_from: "2026-01-01T00:00:00.000Z",
        valid_until: "2027-01-01T00:00:00.000Z",
        is_revoked: false,
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ],
  });
  assert.deepEqual(getDirectiveApprovalAuthority(phtWithDelegation), {
    allowed: true,
    delegationId: "del-1",
  });
});
