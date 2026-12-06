"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  ShieldAlert,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/services/supabase/client";
import { cn } from "@/utils/cn";

export type PasswordUpdateMode = "first-login" | "recovery" | "voluntary";

interface UpdatePasswordFormProps {
  mode: PasswordUpdateMode;
  userEmail: string;
}

const MODE_COPY: Record<
  PasswordUpdateMode,
  { title: string; subtitle: string; notice: string | null }
> = {
  "first-login": {
    title: "Đổi mật khẩu lần đầu",
    subtitle: "Thiết lập mật khẩu cá nhân trước khi vào hệ thống",
    notice:
      "Tài khoản của bạn đang dùng mật khẩu tạm do Quản trị trường cấp. Vui lòng tạo mật khẩu riêng để đảm bảo an toàn và truy vết thao tác theo Nghị định 30/2020/NĐ-CP.",
  },
  recovery: {
    title: "Đặt lại mật khẩu mới",
    subtitle: "Nhập mật khẩu mới cho tài khoản của bạn",
    notice: null,
  },
  voluntary: {
    title: "Đổi mật khẩu cá nhân",
    subtitle: "Cập nhật mật khẩu đăng nhập hệ thống",
    notice: null,
  },
};

export function UpdatePasswordForm({
  mode,
  userEmail,
}: UpdatePasswordFormProps) {
  const router = useRouter();
  const copy = MODE_COPY[mode];

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const hasMinLength = newPassword.length >= 8;
  const hasLetterAndDigit =
    /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;
  const canSubmit = hasMinLength && hasLetterAndDigit && passwordsMatch;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) {
      toast.error("Vui lòng đáp ứng đủ các yêu cầu mật khẩu mới.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newPassword,
          confirmPassword,
          mode,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không thể cập nhật mật khẩu.");
        return;
      }

      toast.success("Đổi mật khẩu thành công.");
      router.replace("/tong-quan");
      router.refresh();
    } catch {
      toast.error("Có lỗi kết nối khi cập nhật mật khẩu.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.replace("/dang-nhap");
      router.refresh();
    } catch {
      toast.error("Không thể đăng xuất lúc này.");
      setSigningOut(false);
    }
  }

  return (
    <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-7 shadow-xl shadow-slate-900/5 sm:p-8">
      <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-brand-navy via-brand-sky to-brand-navy" />

      <div className="mb-5 flex flex-col items-center text-center">
        <div className="mb-3 h-20 w-20 overflow-hidden rounded-full bg-white p-1.5 shadow-sm ring-4 ring-blue-50">
          <Image
            src="/images/logo-thcs-tan-hai.png"
            alt="Logo Trường THCS Tân Hải"
            width={80}
            height={80}
            priority
            className="h-full w-full object-contain"
          />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-brand-navy">
          {copy.title}
        </h1>
        <p className="mt-1 text-sm text-ink-muted">{copy.subtitle}</p>
        {userEmail ? (
          <p className="mt-2 rounded-full border border-blue-100 bg-blue-50/70 px-3 py-0.5 text-xs font-semibold text-brand-navy">
            {userEmail}
          </p>
        ) : null}
      </div>

      {copy.notice ? (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-relaxed text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-brand-amber" />
          <span>{copy.notice}</span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="new-password"
            className="mb-1.5 block text-sm font-semibold text-ink-primary"
          >
            Mật khẩu mới
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="new-password"
              type={showNew ? "text" : "password"}
              required
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Tối thiểu 8 ký tự (gồm chữ và số)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-11 pl-10 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="button"
              onClick={() => setShowNew((prev) => !prev)}
              aria-label={showNew ? "Ẩn mật khẩu mới" : "Hiện mật khẩu mới"}
              aria-pressed={showNew}
              title={showNew ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400 transition-colors hover:text-ink-primary focus:outline-none focus-visible:text-brand-navy"
            >
              {showNew ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="confirm-password"
            className="mb-1.5 block text-sm font-semibold text-ink-primary"
          >
            Xác nhận mật khẩu mới
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="confirm-password"
              type={showConfirm ? "text" : "password"}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Nhập lại mật khẩu mới"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-11 pl-10 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={
                showConfirm ? "Ẩn xác nhận mật khẩu" : "Hiện xác nhận mật khẩu"
              }
              aria-pressed={showConfirm}
              title={showConfirm ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400 transition-colors hover:text-ink-primary focus:outline-none focus-visible:text-brand-navy"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <ul className="space-y-1.5 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs">
          <li
            className={cn(
              "flex items-center gap-2",
              hasMinLength ? "font-semibold text-brand-emerald" : "text-ink-muted"
            )}
          >
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>Tối thiểu 8 ký tự</span>
          </li>
          <li
            className={cn(
              "flex items-center gap-2",
              hasLetterAndDigit
                ? "font-semibold text-brand-emerald"
                : "text-ink-muted"
            )}
          >
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>Bao gồm cả chữ cái và chữ số</span>
          </li>
          <li
            className={cn(
              "flex items-center gap-2",
              passwordsMatch
                ? "font-semibold text-brand-emerald"
                : "text-ink-muted"
            )}
          >
            <Check className="h-3.5 w-3.5 shrink-0" />
            <span>Xác nhận mật khẩu trùng khớp</span>
          </li>
        </ul>

        <button
          type="submit"
          disabled={loading || !canSubmit}
          className="w-full rounded-xl bg-brand-navy py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-navy-hover disabled:opacity-50"
        >
          {loading ? "Đang lưu mật khẩu..." : "Lưu mật khẩu mới"}
        </button>
      </form>

      <div className="mt-5 text-center">
        {mode === "first-login" ? (
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted transition-colors hover:text-brand-crimson disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{signingOut ? "Đang thoát..." : "Đăng xuất tài khoản"}</span>
          </button>
        ) : (
          <Link
            href={mode === "voluntary" ? "/tong-quan" : "/dang-nhap"}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted transition-colors hover:text-brand-navy hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>
              {mode === "voluntary"
                ? "Quay lại bảng điều khiển"
                : "Về trang đăng nhập"}
            </span>
          </Link>
        )}
      </div>
    </div>
  );
}
