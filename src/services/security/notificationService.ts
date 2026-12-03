import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { isServiceRoleConfigured } from "@/services/supabase/config";

export type NotificationType =
  | "HO_SO_KHAN"
  | "VIEC_MOI"
  | "SAP_DEN_HAN"
  | "QUA_HAN"
  | "BI_TRA_LAI";

export interface NotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  targetUrl?: string;
}

export async function createInAppNotifications(
  entries: NotificationInput[]
): Promise<void> {
  if (!isServiceRoleConfigured() || entries.length === 0) return;

  const uniqueMap = new Map<string, NotificationInput>();
  for (const item of entries) {
    if (!item.userId) continue;
    uniqueMap.set(`${item.userId}::${item.type}::${item.title}`, item);
  }

  const rows = Array.from(uniqueMap.values()).map((item) => ({
    user_id: item.userId,
    type: item.type,
    title: item.title,
    body: item.body,
    target_url: item.targetUrl ?? null,
    is_read: false,
    channel_adapter: "IN_APP",
  }));

  if (rows.length === 0) return;

  try {
    const admin = createSupabaseAdminClient();
    await admin.from("notifications").insert(rows);
  } catch {
    // Notification failure must not break primary workflow transactions
  }
}
