import assert from "node:assert/strict";
import test from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { validateAttachableDocumentFiles } from "@/services/security/fileOwnership";
import {
  buildPrivateUploadBucketPath,
  signUploadTicket,
  verifyUploadTicket,
} from "@/services/security/uploadTicketService";
import { hasValidFileMagicBytes, isValidUuid } from "@/utils/validators";

interface MockDocFileRow {
  id: string;
  uploaded_by: string;
  owner_entity_type: string | null;
  owner_entity_id: string | null;
}

function makeAdminMock(rows: MockDocFileRow[]): SupabaseClient {
  return {
    from: () => ({
      select: () => ({
        in: async (_col: string, ids: string[]) => ({
          data: rows.filter((r) => ids.includes(r.id)),
          error: null,
        }),
      }),
    }),
  } as unknown as SupabaseClient;
}

test("403 chống IDOR gắn tệp: chặn gắn tệp của người khác hoặc tệp đã thuộc hồ sơ khác", async () => {
  const actorId = "11111111-1111-4111-8111-111111111111";
  const otherUserId = "22222222-2222-4222-8222-222222222222";
  const fileOwnedUnattached = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
  const fileOtherUser = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
  const fileBoundToOtherDoc = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3";
  const fileBoundToSameTask = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4";
  const missingFileId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9";

  const admin = makeAdminMock([
    {
      id: fileOwnedUnattached,
      uploaded_by: actorId,
      owner_entity_type: null,
      owner_entity_id: null,
    },
    {
      id: fileOtherUser,
      uploaded_by: otherUserId,
      owner_entity_type: null,
      owner_entity_id: null,
    },
    {
      id: fileBoundToOtherDoc,
      uploaded_by: actorId,
      owner_entity_type: "incoming_documents",
      owner_entity_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
    },
    {
      id: fileBoundToSameTask,
      uploaded_by: otherUserId,
      owner_entity_type: "tasks",
      owner_entity_id: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
    },
  ]);

  // Chặn tệp của người khác tải lên chưa gán
  const resOtherUser = await validateAttachableDocumentFiles({
    admin,
    fileIds: [fileOtherUser],
    actorId,
    targetEntityType: "tasks",
    targetEntityId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
  });
  assert.equal(resOtherUser.ok, false);
  if (!resOtherUser.ok) assert.equal(resOtherUser.status, 403);

  // Chặn tệp đã gắn vào hồ sơ khác
  const resBoundOther = await validateAttachableDocumentFiles({
    admin,
    fileIds: [fileBoundToOtherDoc],
    actorId,
    targetEntityType: "tasks",
    targetEntityId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
  });
  assert.equal(resBoundOther.ok, false);
  if (!resBoundOther.ok) assert.equal(resBoundOther.status, 403);

  // Báo 404 nếu tệp không tồn tại
  const resMissing = await validateAttachableDocumentFiles({
    admin,
    fileIds: [missingFileId],
    actorId,
    targetEntityType: "incoming_documents",
    targetEntityId: null,
  });
  assert.equal(resMissing.ok, false);
  if (!resMissing.ok) assert.equal(resMissing.status, 404);

  // Cho phép tệp của chính mình chưa gán hoặc đã gắn đúng đối tượng
  const resValid = await validateAttachableDocumentFiles({
    admin,
    fileIds: [fileOwnedUnattached, fileBoundToSameTask],
    actorId,
    targetEntityType: "tasks",
    targetEntityId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1",
  });
  assert.equal(resValid.ok, true);
  if (resValid.ok) {
    assert.deepEqual(resValid.unattachedIds, [fileOwnedUnattached]);
  }
});

test("400 kiểm tra magic bytes ngăn giả mạo Content-Type và xác thực UUID", () => {
  const fakeHtmlAsPdf = Buffer.from("<script>alert(1)</script>", "utf8");
  assert.equal(hasValidFileMagicBytes(fakeHtmlAsPdf, "application/pdf"), false);
  assert.equal(hasValidFileMagicBytes(fakeHtmlAsPdf, "image/png"), false);
  assert.equal(hasValidFileMagicBytes(fakeHtmlAsPdf, "image/jpeg"), false);
  assert.equal(
    hasValidFileMagicBytes(
      fakeHtmlAsPdf,
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ),
    false
  );

  assert.equal(
    hasValidFileMagicBytes(Buffer.from("%PDF-1.7\n...", "ascii"), "application/pdf"),
    true
  );
  assert.equal(
    hasValidFileMagicBytes(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      "image/png"
    ),
    true
  );
  assert.equal(
    hasValidFileMagicBytes(Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"),
    true
  );
  assert.equal(
    hasValidFileMagicBytes(
      Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]),
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ),
    true
  );

  assert.equal(isValidUuid("11111111-1111-4111-8111-111111111111"), true);
  assert.equal(isValidUuid("not-a-uuid"), false);
  assert.equal(isValidUuid("11111111-1111-4111-8111-111111111111' OR 1=1--"), false);
});

test("Direct Signed Upload HMAC ticket chống giả mạo đường dẫn, đánh tráo người dùng và hết hạn", () => {
  const secret = "test-service-role-secret-for-hmac-verification";
  const userA = "11111111-1111-4111-8111-111111111111";
  const userB = "22222222-2222-4222-8222-222222222222";
  const bucketPath = buildPrivateUploadBucketPath("ke-hoach-lon-35mb.pdf");

  const validTicket = signUploadTicket(
    {
      userId: userA,
      bucketPath,
      originalFilename: "ke-hoach-lon-35mb.pdf",
      mimeType: "application/pdf",
      declaredSize: 35 * 1024 * 1024,
      confidentialityLevel: "THUONG",
      ownerEntityType: null,
      ownerEntityId: null,
      exp: Date.now() + 60_000,
    },
    secret
  );

  const verifiedOk = verifyUploadTicket(validTicket, userA, secret);
  assert.equal(verifiedOk.ok, true);
  if (verifiedOk.ok) {
    assert.equal(verifiedOk.payload.bucketPath, bucketPath);
  }

  // Chặn người dùng khác sử dụng phiếu tải của userA
  const wrongUser = verifyUploadTicket(validTicket, userB, secret);
  assert.equal(wrongUser.ok, false);

  // Chặn phiếu bị sửa chữ ký / nội dung
  const tampered = `${validTicket.slice(0, -4)}AAAA`;
  assert.equal(verifyUploadTicket(tampered, userA, secret).ok, false);

  // Chặn phiếu đã hết hạn
  const expiredTicket = signUploadTicket(
    {
      userId: userA,
      bucketPath,
      originalFilename: "old.pdf",
      mimeType: "application/pdf",
      declaredSize: 5_000_000,
      confidentialityLevel: "THUONG",
      ownerEntityType: null,
      ownerEntityId: null,
      exp: Date.now() - 1_000,
    },
    secret
  );
  assert.equal(verifyUploadTicket(expiredTicket, userA, secret).ok, false);

  // Chặn đường dẫn traversal '..'
  const badPathTicket = signUploadTicket(
    {
      userId: userA,
      bucketPath: "2026/12/../../secret.pdf",
      originalFilename: "secret.pdf",
      mimeType: "application/pdf",
      declaredSize: 1000,
      confidentialityLevel: "THUONG",
      ownerEntityType: null,
      ownerEntityId: null,
      exp: Date.now() + 60_000,
    },
    secret
  );
  assert.equal(verifyUploadTicket(badPathTicket, userA, secret).ok, false);
});
