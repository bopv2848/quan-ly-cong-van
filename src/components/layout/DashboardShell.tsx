"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  CheckSquare,
  ClipboardCheck,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Send,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ROLE_LABELS } from "@/constants/roles";
import { NAV_ITEMS, type NavItem } from "@/constants/statuses";
import { createSupabaseBrowserClient } from "@/services/supabase/client";
import type { CurrentUserContext } from "@/types/domain.types";
import { cn } from "@/utils/cn";
import { FontSizeSwitcher } from "./FontSizeSwitcher";
import { NotificationBell } from "./NotificationBell";

const ICON_MAP: Record<NavItem["iconName"], typeof LayoutDashboard> = {
  LayoutDashboard,
  Inbox,
  Send,
  ClipboardCheck,
  CheckSquare,
  BookOpen,
  Settings,
};

interface DashboardShellProps {
  userContext: CurrentUserContext;
  schoolName: string;
  children: ReactNode;
}

export function DashboardShell({
  userContext,
  schoolName,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (item.requiresAdminAccess && !userContext.canManageAdmin) return false;
    return true;
  });

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
      toast.success("Đã đăng xuất khỏi hệ thống.");
      router.push("/dang-nhap");
      router.refresh();
    } catch {
      toast.error("Không thể đăng xuất lúc này.");
    } finally {
      setSigningOut(false);
    }
  }

  const primaryRolesText = userContext.roleCodes
    .map((code) => ROLE_LABELS[code])
    .join(" • ");

  const sidebarContent = (
    <div className="flex h-full flex-col bg-brand-navy text-white">
      <div className="flex items-center gap-3 border-b border-white/15 px-4 py-3">
        <Image
          src="/images/logo-thcs-tan-hai.png"
          alt="Logo Trường THCS Tân Hải"
          width={44}
          height={44}
          className="h-11 w-11 shrink-0 rounded-full object-contain ring-1 ring-white/25"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-bold tracking-wide text-white">
            {schoolName}
          </p>
          <p className="truncate text-xs text-sky-200">
            Điều hành công văn NĐ 30
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {visibleItems.map((item) => {
          const Icon = ICON_MAP[item.iconName];
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const isLockedForTech =
            item.requiresBusinessAccess && !userContext.canViewBusinessDocs;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "bg-white text-brand-navy shadow-sm"
                  : "text-slate-100 hover:bg-white/10"
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {isLockedForTech ? (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-xs text-amber-200">
                  Khóa
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/15 p-3">
        <div className="mb-2.5 rounded-lg bg-white/10 p-2.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 text-sky-200" />
            <p className="truncate text-sm font-semibold text-white">
              {userContext.user.full_name}
            </p>
          </div>
          <p className="mt-1 line-clamp-2 text-xs text-sky-100/90">
            {primaryRolesText}
          </p>
          {userContext.activeDelegations.length > 0 ? (
            <p className="mt-1.5 text-xs font-medium text-amber-200">
              Đang có {userContext.activeDelegations.length} ủy quyền hiệu lực
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <FontSizeSwitcher />
          <NotificationBell />
          <Link
            href="/doi-mat-khau"
            onClick={() => setMobileOpen(false)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-xs font-medium text-sky-100 transition-colors hover:bg-white/10 hover:text-white"
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Đổi mật khẩu</span>
          </Link>

          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/25 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:opacity-60"
          >
            <LogOut className="h-4 w-4" />
            <span>{signingOut ? "Đang thoát..." : "Đăng xuất"}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-surface print:block print:bg-white">
      <aside className="no-print hidden w-72 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 shrink-0">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Đóng thanh điều hướng"
            className="flex-1 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col print:block">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex items-center gap-2.5">
            <Image
              src="/images/logo-thcs-tan-hai.png"
              alt="Logo Trường THCS Tân Hải"
              width={32}
              height={32}
              className="h-8 w-8 rounded-full object-contain ring-1 ring-slate-200"
            />
            <span className="text-sm font-bold text-brand-navy">
              {schoolName}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <NotificationBell compact />
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="rounded-lg border border-slate-200 p-2 text-slate-700"
              aria-label="Mở menu"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8 print:m-0 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
