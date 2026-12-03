import type { SupabaseClient } from "@supabase/supabase-js";

export type DocumentOwnerEntityType =
  | "incoming_documents"
  | "tasks"
  | "outgoing_documents";

export type FileValidationResult =
  | {
      ok: true;
      unattachedIds: string[];
    }
  | {
      ok: false;
      status: 403 | 404;
      error: string;
    };

/**
 * Xác thực danh sách fileIds trước khi gắn vào hồ sơ/nhiệm vụ để chống lỗ hổng IDOR:
 * mỗi tệp phải tồn tại và thuộc người dùng vừa tải lên (chưa gắn hồ sơ nào),
 * hoặc đã gắn đúng vào targetEntity hiện tại.
 */
export async function validateAttachableDocumentFiles(params: {
  admin: SupabaseClient;
  fileIds: string[];
  actorId: string;
  targetEntityType: DocumentOwnerEntityType;
  targetEntityId: string | null;
}): Promise<FileValidationResult> {
  const uniqueIds = Array.from(new Set(params.fileIds.filter(Boolean)));
  if (uniqueIds.length === 0) {
    return { ok: true, unattachedIds: [] };
  }

  const { data: rows, error } = await params.admin
    .from("document_files")
    .select("id, uploaded_by, owner_entity_type, owner_entity_id")
    .in("id", uniqueIds);

  if (error || !rows || rows.length !== uniqueIds.length) {
    return {
      ok: false,
      status: 404,
      error: "Có tệp đính kèm không tồn tại trong hệ thống.",
    };
  }

  const unattachedIds: string[] = [];
  for (const row of rows) {
    const isOwnedUnattached =
      row.owner_entity_id === null && row.uploaded_by === params.actorId;
    const isAlreadyBoundToTarget =
      params.targetEntityId !== null &&
      row.owner_entity_type === params.targetEntityType &&
      row.owner_entity_id === params.targetEntityId;

    if (!isOwnedUnattached && !isAlreadyBoundToTarget) {
      return {
        ok: false,
        status: 403,
        error:
          "Có tệp đính kèm không thuộc quyền sở hữu của bạn hoặc đang gắn với hồ sơ khác.",
      };
    }

    if (row.owner_entity_id === null) {
      unattachedIds.push(row.id);
    }
  }

  return { ok: true, unattachedIds };
}

export async function bindValidatedDocumentFiles(params: {
  admin: SupabaseClient;
  fileIds: string[];
  targetEntityType: DocumentOwnerEntityType;
  targetEntityId: string;
}): Promise<void> {
  if (params.fileIds.length === 0) return;

  await params.admin
    .from("document_files")
    .update({
      owner_entity_type: params.targetEntityType,
      owner_entity_id: params.targetEntityId,
    })
    .in("id", params.fileIds)
    .is("owner_entity_id", null);
}
