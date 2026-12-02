import { isServiceRoleConfigured } from "@/services/supabase/config";
import { createSupabaseAdminClient } from "@/services/supabase/admin";

export interface AuditLogInput {
  actorId: string | null;
  actorRoleSnapshot: string;
  actionCode: string;
  entityType: string;
  entityId?: string | null;
  versionNumber?: number | null;
  reason?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

export async function writeAuditLog(input: AuditLogInput): Promise<void> {
  if (!isServiceRoleConfigured()) return;

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.from("audit_logs").insert({
      actor_id: input.actorId,
      actor_role_snapshot: input.actorRoleSnapshot,
      action_code: input.actionCode,
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      version_number: input.versionNumber ?? null,
      reason: input.reason ?? null,
      metadata: input.metadata ?? {},
      ip_address: input.ipAddress ?? null,
    });

    if (error) {
      console.error("[auditLogService] Không ghi được nhật ký:", error.message);
    }
  } catch (err) {
    console.error("[auditLogService] Lỗi ngoại lệ khi ghi nhật ký:", err);
  }
}

export function extractRequestIp(headers: Headers): string | null {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? null;
  }
  return headers.get("x-real-ip");
}
