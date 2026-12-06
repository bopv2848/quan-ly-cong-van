"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/services/supabase/client";

interface ForgotPasswordFormProps {
  supabaseReady: boolean;
}

export function ForgotPasswordForm({ supabaseReady }: ForgotPasswordFormProps) {
  const searchParams = useSearchParams();
  const isExpired = searchParams.get("error") === "expired";

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabaseReady) {
      toast.error("Chưa cấu hình kết nối Supabase trong .env.local.");
      return;
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) return;

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        "/doi-mat-khau?mode=recovery"
      )}`;
      const { error } = await supabase.auth.resetPasswordForEmail(
        trimmedEmail,
        { redirectTo }
      );

      if (
        error &&
        (error.status === 429 ||
          error.message.toLowerCase().includes("rate limit"))
      ) {
        toast.error(
          "Hệ thống vừa gửi yêu cầu gần đây. Thầy/Cô vui lòng chờ ít phút rồi thử lại."
        );
        return;
      }

      setSubmitted(true);
    } catch {
      toast.error("Có lỗi kết nối khi gửi yêu cầu đặt lại mật khẩu.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-7 shadow-xl shadow-slate-900/5 sm:p-8">
      <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-brand-navy via-brand-sky to-brand-navy" />

      <div className="mb-6 flex flex-col items-center text-center">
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
          Khôi phục mật khẩu
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Nhập email tài khoản trường cấp để nhận liên kết đặt lại mật khẩu
        </p>
      </div>

      {isExpired ? (
        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs leading-relaxed text-amber-900">
          Liên kết đặt lại mật khẩu đã hết hạn hoặc đã được sử dụng. Vui lòng
          nhập email để nhận liên kết mới.
        </div>
      ) : null}

      {submitted ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm text-emerald-900">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-emerald" />
              <div className="space-y-1">
                <p className="font-semibold">Đã ghi nhận yêu cầu</p>
                <p className="text-xs leading-relaxed text-emerald-800">
                  Nếu địa chỉ email{" "}
                  <span className="font-semibold">{email.trim()}</span> tồn tại
                  trong hệ thống, liên kết đặt lại mật khẩu đã được gửi tới hộp
                  thư (hãy kiểm tra thêm mục Thư rác / Spam nếu chưa thấy).
                </p>
              </div>
            </div>
          </div>

          <Link
            href="/dang-nhap"
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-navy py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-navy-hover"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại đăng nhập</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="forgot-email"
              className="mb-1.5 block text-sm font-semibold text-ink-primary"
            >
              Email tài khoản cá nhân
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="forgot-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ten@thcstanhai.edu.vn"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-3.5 pl-10 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || !supabaseReady}
            className="w-full rounded-xl bg-brand-navy py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-navy-hover disabled:opacity-50"
          >
            {loading ? "Đang gửi liên kết..." : "Gửi liên kết đặt lại mật khẩu"}
          </button>

          <div className="pt-1 text-center">
            <Link
              href="/dang-nhap"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-muted transition-colors hover:text-brand-navy hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Quay lại trang đăng nhập</span>
            </Link>
          </div>
        </form>
      )}
    </div>
  );
}
