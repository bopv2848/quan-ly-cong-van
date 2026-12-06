"use client";

import {
  CalendarDays,
  ChevronDown,
  KeyRound,
  LogOut,
  Menu,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ROLE_LABELS } from "@/constants/roles";
import { NAV_ITEMS } from "@/constants/statuses";
import type { CurrentUserContext } from "@/types/domain.types";
import { NotificationBell } from "./NotificationBell";

interface TopHeaderBarProps {
  userContext: CurrentUserContext;
  schoolName: string;
  signingOut: boolean;
  onOpenMobileMenu: () => void;
  onSignOut: () => void;
}

function getInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "CB";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

function resolveRouteHeading(pathname: string): {
  title: string;
  subtitle: string;
} {
  if (pathname.startsWith("/cong-van-den/")) {
    return {
      title: "Chi tiết công văn đến",
      subtitle: "Rà soát 2 cột, đối chiếu AI và lập Phiếu trình Điều 23",
    };
  }
  if (pathname.startsWith("/cong-van-di/")) {
    return {
      title: "Chi tiết công văn đi",
      subtitle: "Biên tập chuẩn NĐ 30, trình ký và phát hành",
    };
  }
  const matched = NAV_ITEMS.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
  );
  if (matched) {
    if (matched.href === "/tong-quan") {
      return {
        title: "Tổng quan hệ thống",
        subtitle: "Theo dõi và điều hành hoạt động văn bản, công việc nhà trường",
      };
    }
    return {
      title: matched.label,
      subtitle: "Hệ thống Điều hành công văn chuẩn NĐ 30/2020/NĐ-CP",
    };
  }
  return {
    title: "Điều hành công văn",
    subtitle: "Hệ thống quản trị hành chính Trường THCS Tân Hải",
  };
}

function formatVietnamTodayLong(): string {
  try {
    const formatted = new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date());
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  } catch {
    return "";
  }
}

export function TopHeaderBar({
  userContext,
  schoolName,
  signingOut,
  onOpenMobileMenu,
  onSignOut,
}: TopHeaderBarProps) {
  const pathname = usePathname();
  const menuRef = useRef<HTMLDivElement>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [todayLabel, setTodayLabel] = useState("");

  useEffect(() => {
    setTodayLabel(formatVietnamTodayLong());
  }, []);

  useEffect(() => {
    if (!accountOpen) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setAccountOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [accountOpen]);

  const heading = resolveRouteHeading(pathname);
  const initials = getInitials(userContext.user.full_name);
  const primaryRole =
    userContext.roleCodes.length > 0
      ? ROLE_LABELS[userContext.roleCodes[0]]
      : "Cán bộ";
  const allRolesText = userContext.roleCodes
    .map((code) => ROLE_LABELS[code])
    .join(" • ");

  return (
    <header className="no-print sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-ink-primary transition-colors hover:bg-slate-50 lg:hidden"
            aria-label="Mở thanh điều hướng"
            title="Mở menu điều hướng"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate text-sm font-bold text-brand-navy sm:text-base">
                {heading.title}
              </p>
              <span className="hidden rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-sky md:inline-block">
                {schoolName}
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-muted">
              <span className="hidden truncate xl:inline">{heading.subtitle}</span>
              {todayLabel ? (
                <span className="inline-flex items-center gap-1 font-medium text-slate-500">
                  <CalendarDays className="h-3.5 w-3.5 text-brand-sky" />
                  <span>{todayLabel}</span>
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          <NotificationBell variant="header" />

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setAccountOpen((prev) => !prev)}
              aria-expanded={accountOpen}
              aria-haspopup="menu"
              title="Tài khoản cá nhân"
              className="inline-flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-2.5 pr-3 text-left shadow-2xs transition-colors hover:border-brand-sky/40 hover:bg-blue-50/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-navy text-xs font-bold text-white">
                {initials}
              </span>
              <span className="hidden max-w-[170px] flex-col sm:flex">
                <span className="truncate text-xs leading-tight font-bold text-ink-primary">
                  {userContext.user.full_name}
                </span>
                <span className="truncate text-[11px] leading-tight text-ink-muted">
                  {primaryRole}
                </span>
              </span>
              <ChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  accountOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {accountOpen ? (
              <div
                role="menu"
                className="absolute right-0 z-50 mt-2 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl ring-1 ring-slate-900/5"
              >
                <div className="border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-navy text-xs font-bold text-white">
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink-primary">
                        {userContext.user.full_name}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                        {allRolesText}
                      </p>
                      {userContext.activeDelegations.length > 0 ? (
                        <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          <ShieldCheck className="h-3 w-3" />
                          <span>
                            {userContext.activeDelegations.length} ủy quyền hiệu lực
                          </span>
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="p-1.5">
                  <Link
                    href="/doi-mat-khau"
                    role="menuitem"
                    onClick={() => setAccountOpen(false)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-slate-100"
                  >
                    <KeyRound className="h-4 w-4 text-brand-sky" />
                    <span>Đổi mật khẩu tài khoản</span>
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={() => {
                      setAccountOpen(false);
                      onSignOut();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-brand-crimson transition-colors hover:bg-red-50 disabled:opacity-60"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>{signingOut ? "Đang đăng xuất..." : "Đăng xuất"}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
