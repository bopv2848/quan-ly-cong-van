import { NextResponse } from "next/server";
import { ADMIN_ROLES, ROLE_CODES } from "@/constants/roles";
import {
  getCurrentUserContext,
  hasAnyRole,
} from "@/services/security/policyGuard";
import {
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/services/supabase/config";
import type { CurrentUserContext } from "@/types/domain.types";
import { apiError } from "@/utils/apiResponse";

export type GuardResult =
  | { ok: true; ctx: CurrentUserContext }
  | { ok: false; response: NextResponse };

export function evaluateAuthenticatedGuard(
  ctx: CurrentUserContext | null,
  options?: { allowPendingPasswordChange?: boolean }
): GuardResult {
  if (!ctx) {
    return {
      ok: false,
      response: apiError("Bạn cần đăng nhập để thực hiện thao tác này.", 401),
    };
  }

  if (!options?.allowPendingPasswordChange && ctx.mustChangePassword) {
    return {
      ok: false,
      response: apiError(
        "Bạn cần đổi mật khẩu lần đầu trước khi sử dụng hệ thống.",
        403
      ),
    };
  }

  return { ok: true, ctx };
}

export function evaluateBusinessGuard(
  ctx: CurrentUserContext | null
): GuardResult {
  const auth = evaluateAuthenticatedGuard(ctx);
  if (!auth.ok) return auth;

  if (!auth.ctx.canViewBusinessDocs) {
    return {
      ok: false,
      response: apiError(
        "Tài khoản Quản trị kỹ thuật chưa được cấp quyền xem dữ liệu công văn nghiệp vụ.",
        403
      ),
    };
  }

  return auth;
}

export async function guardAuthenticated(options?: {
  allowPendingPasswordChange?: boolean;
}): Promise<GuardResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: apiError(
        "Chưa cấu hình kết nối Supabase (.env.local).",
        503
      ),
    };
  }

  const ctx = await getCurrentUserContext();
  return evaluateAuthenticatedGuard(ctx, options);
}

export async function guardAdminAccess(
  requireServiceRole = false
): Promise<GuardResult> {
  const auth = await guardAuthenticated();
  if (!auth.ok) return auth;

  if (!hasAnyRole(auth.ctx, ADMIN_ROLES)) {
    return {
      ok: false,
      response: apiError(
        "Bạn không có quyền truy cập chức năng quản trị.",
        403
      ),
    };
  }

  if (requireServiceRole && !isServiceRoleConfigured()) {
    return {
      ok: false,
      response: apiError(
        "Thiếu khóa SUPABASE_SERVICE_ROLE_KEY để thực hiện thao tác quản trị.",
        503
      ),
    };
  }

  return auth;
}

export async function guardBusinessAccess(): Promise<GuardResult> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      response: apiError(
        "Chưa cấu hình kết nối Supabase (.env.local).",
        503
      ),
    };
  }

  const ctx = await getCurrentUserContext();
  return evaluateBusinessGuard(ctx);
}

export function canEditCounters(ctx: CurrentUserContext): boolean {
  return hasAnyRole(ctx, [
    ROLE_CODES.ADMIN_KY_THUAT,
    ROLE_CODES.QUAN_TRI_NGHIEP_VU,
    ROLE_CODES.HIEU_TRUONG,
    ROLE_CODES.VAN_THU,
  ]);
}
