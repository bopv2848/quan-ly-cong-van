import { z } from "zod";
import {
  extractRequestIp,
  writeAuditLog,
} from "@/services/security/auditLogService";
import { getCurrentUserContext } from "@/services/security/policyGuard";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/services/supabase/config";
import { createSupabaseServerClient } from "@/services/supabase/server";
import { apiError, apiOk } from "@/utils/apiResponse";

const changePasswordSchema = z
  .object({
    newPassword: z
      .string()
      .min(8, "Mật khẩu mới cần tối thiểu 8 ký tự.")
      .max(128, "Mật khẩu mới không được vượt quá 128 ký tự.")
      .refine(
        (val) => /[A-Za-z]/.test(val) && /\d/.test(val),
        "Mật khẩu mới cần có ít nhất 1 chữ cái và 1 chữ số."
      ),
    confirmPassword: z.string(),
    mode: z
      .enum(["first-login", "recovery", "voluntary"])
      .optional()
      .default("voluntary"),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Xác nhận mật khẩu chưa khớp.",
    path: ["confirmPassword"],
  });

const ACTION_CODE_BY_MODE = {
  "first-login": "FIRST_LOGIN_PASSWORD_CHANGED",
  recovery: "PASSWORD_RESET_COMPLETED",
  voluntary: "USER_PASSWORD_CHANGED",
} as const;

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return apiError("Chưa cấu hình kết nối Supabase (.env.local).", 503);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return apiError("Dữ liệu gửi lên không đúng định dạng JSON.", 400);
  }

  const parsed = changePasswordSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Dữ liệu đổi mật khẩu không hợp lệ.";
    return apiError(firstIssue, 400, parsed.error.flatten());
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error: authErr,
  } = await supabase.auth.getUser();

  if (authErr || !authUser) {
    return apiError(
      "Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.",
      401
    );
  }

  const { error: updateErr } = await supabase.auth.updateUser({
    password: parsed.data.newPassword,
  });

  if (updateErr) {
    const msg = updateErr.message ?? "";
    const friendlyMessage = msg.toLowerCase().includes("different from the old password")
      ? "Mật khẩu mới phải khác mật khẩu hiện tại."
      : `Không thể cập nhật mật khẩu: ${msg || "Lỗi không xác định"}`;
    return apiError(friendlyMessage, 400);
  }

  const nowIso = new Date().toISOString();

  if (isServiceRoleConfigured()) {
    const admin = createSupabaseAdminClient();
    const { error: metaErr } = await admin.auth.admin.updateUserById(
      authUser.id,
      {
        app_metadata: {
          ...(authUser.app_metadata ?? {}),
          must_change_password: false,
        },
      }
    );
    if (metaErr) {
      return apiError(
        `Đã đổi mật khẩu nhưng chưa cập nhật được trạng thái tài khoản: ${metaErr.message}`,
        500
      );
    }

    const { error: profileUpdateErr } = await admin
      .from("users")
      .update({
        must_change_password: false,
        password_changed_at: nowIso,
      })
      .eq("id", authUser.id);

    if (
      profileUpdateErr &&
      profileUpdateErr.code !== "42703" &&
      profileUpdateErr.code !== "PGRST204" &&
      !profileUpdateErr.message.includes("must_change_password")
    ) {
      return apiError(
        `Không thể cập nhật hồ sơ người dùng: ${profileUpdateErr.message}`,
        500
      );
    }
  } else {
    await supabase
      .from("users")
      .update({
        must_change_password: false,
        password_changed_at: nowIso,
      })
      .eq("id", authUser.id);
  }

  const ctx = await getCurrentUserContext();
  await writeAuditLog({
    actorId: authUser.id,
    actorRoleSnapshot: ctx?.roleCodes.join(",") || "USER",
    actionCode: ACTION_CODE_BY_MODE[parsed.data.mode],
    entityType: "users",
    entityId: authUser.id,
    metadata: { mode: parsed.data.mode },
    ipAddress: extractRequestIp(request.headers),
  });

  return apiOk({ updated: true });
}
