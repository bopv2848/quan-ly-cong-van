"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Inbox,
  LayoutDashboard,
  Send,
  Settings,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ROLE_LABELS } from "@/constants/roles";
import { NAV_ITEMS, type NavItem } from "@/constants/statuses";
import { createSupabaseBrowserClient } from "@/services/supabase/client";
import type { CurrentUserContext } from "@/types/domain.types";
import { cn } from "@/utils/cn";
import { TopHeaderBar } from "./TopHeaderBar";

const SIDEBAR_STORAGE_KEY = "thcs-tan-hai-sidebar-collapsed";

const ICON_MAP: Record<NavItem["iconName"], typeof LayoutDashboard> = {
  LayoutDashboard,
  Inbox,
  Send,
  ClipboardCheck,
  CheckSquare,
  BookOpen,
  Settings,
};

function getInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "CB";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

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
  const [collapsed, setCollapsed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") setCollapsed(true);
    } catch {
      // Bỏ qua khi bị chặn localStorage
    }
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    document.addEventListener("keydown", handleEsc);
    return () => document.removeEventListener("keydown", handleEsc);
  }, [mobileOpen]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // Bỏ qua
      }
      return next;
    });
  }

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
  const initials = getInitials(userContext.user.full_name);

  function renderSidebarBody(isCompact: boolean, isMobileDrawer: boolean) {
    return (
      <div className="flex h-full flex-col bg-brand-navy text-white shadow-lg">
        <div
          className={cn(
            "flex items-center border-b border-white/12 px-4 py-4",
            isCompact ? "justify-center px-2" : "justify-between gap-2.5"
          )}
        >
          <Link
            href="/tong-quan"
            onClick={() => setMobileOpen(false)}
            className="flex min-w-0 items-center gap-3"
            title={`${schoolName} — Điều hành công văn`}
          >
            <Image
              src="/images/logo-thcs-tan-hai.png"
              alt={`Logo ${schoolName}`}
              width={42}
              height={42}
              className="h-10 w-10 shrink-0 rounded-full bg-white object-contain p-0.5 ring-2 ring-white/25"
            />
            {!isCompact ? (
              <div className="min-w-0">
                <p className="truncate text-xs font-extrabold tracking-wide text-white uppercase">
                  {schoolName}
                </p>
                <p className="truncate text-[11px] font-medium tracking-wider text-blue-200 uppercase">
                  Điều hành công văn
                </p>
              </div>
            ) : null}
          </Link>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-blue-100 hover:bg-white/10 hover:text-white"
              aria-label="Đóng thanh điều hướng"
            >
              <X className="h-5 w-5" />
            </button>
          ) : !isCompact ? (
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Thu gọn thanh điều hướng"
              aria-label="Thu gọn thanh điều hướng"
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-blue-100 transition-colors hover:bg-white/15 hover:text-white lg:inline-flex"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {isCompact && !isMobileDrawer ? (
          <div className="flex justify-center border-b border-white/10 py-2">
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Mở rộng thanh điều hướng"
              aria-label="Mở rộng thanh điều hướng"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-blue-100 transition-colors hover:bg-white/15 hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <nav
          aria-label="Điều hướng chính"
          className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3"
        >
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
                title={isCompact ? item.label : undefined}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "group relative flex items-center rounded-xl text-sm font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-300",
                  isCompact
                    ? "justify-center px-2 py-2.5"
                    : "justify-between px-3 py-2.5",
                  isActive
                    ? "bg-white font-semibold text-brand-navy shadow-sm"
                    : "text-blue-100/95 hover:bg-white/10 hover:text-white"
                )}
              >
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 bottom-2 left-0 w-1 rounded-r-full bg-brand-sky"
                  />
                ) : null}
                <span className="flex min-w-0 items-center gap-3">
                  <Icon
                    className={cn(
                      "h-[18px] w-[18px] shrink-0 transition-colors",
                      isActive
                        ? "text-brand-sky"
                        : "text-blue-200 group-hover:text-white"
                    )}
                  />
                  {!isCompact ? (
                    <span className="leading-snug">{item.label}</span>
                  ) : null}
                </span>
                {!isCompact && isLockedForTech ? (
                  <span className="ml-2 shrink-0 rounded-md bg-amber-400/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200">
                    Khóa
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-white/12 p-3">
          {isCompact ? (
            <div
              title={`${userContext.user.full_name} — ${primaryRolesText}`}
              className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-xs font-bold text-white ring-1 ring-white/20"
            >
              {initials}
            </div>
          ) : (
            <div className="rounded-xl bg-white/10 p-3 ring-1 ring-white/12">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-sky text-xs font-bold text-white shadow-xs">
                  {initials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs leading-snug font-bold text-white">
                    {userContext.user.full_name}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-blue-100/90">
                    {primaryRolesText}
                  </p>
                </div>
              </div>
              {userContext.activeDelegations.length > 0 ? (
                <p className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-400/15 px-2 py-1 text-[11px] font-medium text-amber-200">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {userContext.activeDelegations.length} ủy quyền hiệu lực
                  </span>
                </p>
              ) : null}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-surface print:block print:bg-white">
      <aside
        className={cn(
          "no-print hidden shrink-0 transition-[width] duration-200 lg:sticky lg:top-0 lg:block lg:h-screen",
          collapsed ? "w-[76px]" : "w-[264px]"
        )}
      >
        {renderSidebarBody(collapsed, false)}
      </aside>

      {mobileOpen ? (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[272px] max-w-[85vw] shrink-0">
            {renderSidebarBody(false, true)}
          </div>
          <button
            type="button"
            aria-label="Đóng thanh điều hướng"
            className="flex-1 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col print:block">
        <TopHeaderBar
          userContext={userContext}
          schoolName={schoolName}
          signingOut={signingOut}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onSignOut={() => void handleSignOut()}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8 print:m-0 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
