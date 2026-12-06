"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { createSupabaseBrowserClient } from "@/services/supabase/client";

interface LoginFormProps {
  supabaseReady: boolean;
}

export function LoginForm({ supabaseReady }: LoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/tong-quan";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabaseReady) {
      toast.error("Chưa cấu hình kết nối Supabase trong .env.local.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        toast.error("Email hoặc mật khẩu không đúng, hoặc tài khoản chưa được kích hoạt.");
        return;
      }

      if (data.user?.app_metadata?.must_change_password === true) {
        toast.info("Đây là lần đăng nhập đầu tiên. Vui lòng đổi mật khẩu cá nhân.");
        router.push("/doi-mat-khau?mode=first-login");
        router.refresh();
        return;
      }

      toast.success("Đăng nhập thành công.");
      router.push(nextPath);
      router.refresh();
    } catch {
      toast.error("Có lỗi kết nối khi đăng nhập.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-7 shadow-xl shadow-slate-900/5 sm:p-8">
      <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-brand-navy via-brand-sky to-brand-navy" />

      <div className="mb-6 flex flex-col items-center text-center">
        <div className="mb-3.5 h-24 w-24 overflow-hidden rounded-full bg-white p-1.5 shadow-sm ring-4 ring-blue-50">
          <Image
            src="/images/logo-thcs-tan-hai.png"
            alt="Logo Trường THCS Tân Hải"
            width={96}
            height={96}
            priority
            className="h-full w-full object-contain"
          />
        </div>
        <span className="inline-flex items-center rounded-full bg-blue-50 px-3 py-0.5 text-[11px] font-bold tracking-wider text-brand-navy uppercase">
          UBND Xã Tân Hải • Tỉnh Lâm Đồng
        </span>
        <h1 className="mt-2.5 text-xl font-bold tracking-tight text-brand-navy sm:text-2xl">
          TRƯỜNG THCS TÂN HẢI
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Hệ thống Điều hành Công văn nội bộ
        </p>
      </div>

      {!supabaseReady ? (
        <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-900">
          <strong>Chưa cấu hình Supabase:</strong> Thầy vui lòng sao chép{" "}
          <code className="rounded bg-amber-100 px-1">.env.example</code> thành{" "}
          <code className="rounded bg-amber-100 px-1">.env.local</code>, điền thông tin kết nối Supabase và chạy 5 file SQL trong{" "}
          <code className="rounded bg-amber-100 px-1">supabase/migrations/</code>.
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-sm font-semibold text-ink-primary"
          >
            Email tài khoản cá nhân
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-email"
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

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-sm font-semibold text-ink-primary"
            >
              Mật khẩu
            </label>
            <Link
              href="/quen-mat-khau"
              className="text-xs font-semibold text-brand-sky transition-colors hover:text-brand-navy hover:underline"
            >
              Quên mật khẩu?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-11 pl-10 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              aria-pressed={showPassword}
              title={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-400 transition-colors hover:text-ink-primary focus:outline-none focus-visible:text-brand-navy"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || !supabaseReady}
          className="w-full rounded-xl bg-brand-navy py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-navy-hover disabled:opacity-50"
        >
          {loading ? "Đang xác thực..." : "Đăng nhập hệ thống"}
        </button>
      </form>

      <div className="mt-5 rounded-xl bg-slate-50/80 px-3.5 py-2.5 text-center text-xs text-ink-muted">
        Tài khoản cá nhân được cấp bởi Quản trị trường để truy vết thao tác theo Nghị định 30/2020/NĐ-CP.
      </div>
    </div>
  );
}
