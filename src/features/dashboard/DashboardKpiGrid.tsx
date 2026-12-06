"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Send,
  ShieldAlert,
  Users,
} from "lucide-react";
import Link from "next/link";
import type { DashboardPayload } from "./dashboardQueryService";

interface KpiCardDescriptor {
  href: string;
  title: string;
  value: string | number;
  subtitle: string;
  accentTopClass: string;
  iconBgClass: string;
  valueClass: string;
  highlightBorderClass?: string;
  icon: typeof ClipboardCheck;
}

function formatCount(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

interface DashboardKpiGridProps {
  data: DashboardPayload;
  canViewBusinessDocs: boolean;
  isLeaderOrClerk: boolean;
}

export function DashboardKpiGrid({
  data,
  canViewBusinessDocs,
  isLeaderOrClerk,
}: DashboardKpiGridProps) {
  if (!canViewBusinessDocs) {
    const adminCards = [
      {
        title: "Tài khoản đang bật",
        value: formatCount(data.adminStats?.activeUsersCount ?? 0),
        subtitle: "Cán bộ, giáo viên đang hoạt động",
        accentTopClass: "bg-brand-navy",
        iconBgClass: "bg-brand-navy/10 text-brand-navy",
        valueClass: "text-brand-navy",
        icon: Users,
      },
      {
        title: "Bộ phận đang hoạt động",
        value: formatCount(data.adminStats?.activeDepartmentsCount ?? 0),
        subtitle: "Cơ cấu tổ chuyên môn & đoàn thể",
        accentTopClass: "bg-brand-emerald",
        iconBgClass: "bg-green-50 text-brand-emerald",
        valueClass: "text-brand-emerald",
        icon: CheckCircle2,
      },
      {
        title: "Ủy quyền còn hiệu lực",
        value: formatCount(data.adminStats?.activeDelegationsCount ?? 0),
        subtitle: "Ủy quyền duyệt & ký thay NĐ 30",
        accentTopClass: "bg-brand-sky",
        iconBgClass: "bg-blue-50 text-brand-sky",
        valueClass: "text-brand-sky",
        icon: FileCheck2,
      },
      {
        title: "Bản ghi nhật ký truy vết",
        value: data.adminStats?.auditLogsCount ?? 0,
        subtitle: "Nhật ký kiểm toán toàn hệ thống",
        accentTopClass: "bg-slate-600",
        iconBgClass: "bg-slate-100 text-slate-700",
        valueClass: "text-ink-primary",
        icon: Clock,
      },
    ];

    return (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-sm text-amber-950 shadow-2xs">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              Chế độ tách quyền Quản trị kỹ thuật đang bật
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-amber-900">
              Tài khoản Quản trị kỹ thuật chỉ quản trị người dùng, cơ cấu và sao lưu; nội dung công văn đến/đi được khóa theo Nghiệm thu 1.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {adminCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 top-0 h-1 ${card.accentTopClass}`}
                />
                <div className="flex items-start justify-between gap-3">
                  <p className="text-xs font-semibold text-ink-muted">
                    {card.title}
                  </p>
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.iconBgClass}`}
                  >
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                </div>
                <p
                  className={`mt-3 text-3xl font-extrabold tracking-tight tabular-nums ${card.valueClass}`}
                >
                  {card.value}
                </p>
                <p className="mt-1.5 text-xs text-ink-muted">{card.subtitle}</p>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const urgentIncoming = data.stats?.urgentIncomingCount ?? 0;
  const pendingApprovals =
    (data.stats?.pendingDirectiveCount ?? 0) +
    (data.stats?.pendingOutgoingApprovalCount ?? 0);
  const outgoingReady = data.stats?.outgoingReadyToNumberCount ?? 0;
  const overdueTasks = data.stats?.overdueTasksCount ?? 0;
  const dueSoonTasks = data.stats?.dueSoonTasksCount ?? 0;
  const needSupplementOrOverdue =
    (data.stats?.needSupplementTasksCount ?? 0) + overdueTasks;

  const cards: KpiCardDescriptor[] = isLeaderOrClerk
    ? [
        {
          href: "/cong-van-den",
          title: "Văn bản Khẩn đang xử lý",
          value: formatCount(urgentIncoming),
          subtitle: `Hàng đợi & chưa trình: ${data.stats?.incomingQueueCount ?? 0} hồ sơ`,
          accentTopClass: "bg-brand-crimson",
          iconBgClass: "bg-red-50 text-brand-crimson",
          valueClass:
            urgentIncoming > 0 ? "text-brand-crimson" : "text-ink-primary",
          highlightBorderClass:
            urgentIncoming > 0 ? "border-red-200 hover:border-red-300" : undefined,
          icon: AlertTriangle,
        },
        {
          href: "/ho-so-cho-duyet",
          title: "Hồ sơ chờ duyệt chỉ đạo",
          value: formatCount(pendingApprovals),
          subtitle: `CV đến: ${data.stats?.pendingDirectiveCount ?? 0} • CV đi: ${data.stats?.pendingOutgoingApprovalCount ?? 0}`,
          accentTopClass: "bg-brand-amber",
          iconBgClass: "bg-amber-50 text-amber-600",
          valueClass:
            pendingApprovals > 0 ? "text-amber-600" : "text-ink-primary",
          highlightBorderClass:
            pendingApprovals > 0
              ? "border-amber-200 hover:border-amber-300"
              : undefined,
          icon: ClipboardCheck,
        },
        {
          href: "/cong-van-di",
          title: "Công văn đi chờ cấp số / gửi",
          value: formatCount(outgoingReady),
          subtitle: `Gửi thất bại cần xử lý: ${data.stats?.outgoingFailedCount ?? 0}`,
          accentTopClass: "bg-brand-sky",
          iconBgClass: "bg-blue-50 text-brand-sky",
          valueClass: "text-brand-sky",
          icon: Send,
        },
        {
          href: "/viec-duoc-giao",
          title: "Nhiệm vụ quá hạn / Sắp hạn",
          value: `${formatCount(overdueTasks)} / ${formatCount(dueSoonTasks)}`,
          subtitle: `Chờ duyệt gia hạn: ${data.stats?.extensionPendingCount ?? 0}`,
          accentTopClass:
            overdueTasks > 0 ? "bg-brand-crimson" : "bg-brand-navy",
          iconBgClass:
            overdueTasks > 0
              ? "bg-red-50 text-brand-crimson"
              : "bg-brand-navy/10 text-brand-navy",
          valueClass:
            overdueTasks > 0 ? "text-brand-crimson" : "text-brand-navy",
          highlightBorderClass:
            overdueTasks > 0 ? "border-red-200 hover:border-red-300" : undefined,
          icon: Clock,
        },
      ]
    : [
        {
          href: "/viec-duoc-giao",
          title: "Việc mới cần nhận",
          value: formatCount(data.stats?.newTasksCount ?? 0),
          subtitle: "Chờ tiếp nhận và triển khai",
          accentTopClass: "bg-brand-sky",
          iconBgClass: "bg-blue-50 text-brand-sky",
          valueClass: "text-brand-sky",
          icon: ClipboardCheck,
        },
        {
          href: "/viec-duoc-giao",
          title: "Đang thực hiện",
          value: formatCount(data.stats?.activeTasksCount ?? 0),
          subtitle: "Đang trong thời gian xử lý",
          accentTopClass: "bg-brand-navy",
          iconBgClass: "bg-brand-navy/10 text-brand-navy",
          valueClass: "text-brand-navy",
          icon: Clock,
        },
        {
          href: "/viec-duoc-giao",
          title: "Yêu cầu bổ sung / Quá hạn",
          value: formatCount(needSupplementOrOverdue),
          subtitle:
            needSupplementOrOverdue > 0
              ? "Cần ưu tiên xử lý ngay"
              : "Không có việc trễ hạn",
          accentTopClass:
            needSupplementOrOverdue > 0
              ? "bg-brand-crimson"
              : "bg-brand-amber",
          iconBgClass:
            needSupplementOrOverdue > 0
              ? "bg-red-50 text-brand-crimson"
              : "bg-amber-50 text-amber-600",
          valueClass:
            needSupplementOrOverdue > 0
              ? "text-brand-crimson"
              : "text-amber-600",
          highlightBorderClass:
            needSupplementOrOverdue > 0
              ? "border-red-200 bg-red-50/25 hover:border-red-300"
              : undefined,
          icon: AlertTriangle,
        },
        {
          href: "/viec-duoc-giao",
          title: "Việc đã hoàn thành",
          value: formatCount(data.stats?.completedTasksCount ?? 0),
          subtitle: "Đã nghiệm thu và xử lý xong",
          accentTopClass: "bg-brand-emerald",
          iconBgClass: "bg-green-50 text-brand-emerald",
          valueClass: "text-brand-emerald",
          icon: CheckCircle2,
        },
      ];

  return (
    <section aria-label="Thống kê tổng quan">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              href={card.href}
              className={`group relative overflow-hidden rounded-2xl border bg-white p-5 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky ${
                card.highlightBorderClass ??
                "border-slate-200/90 hover:border-brand-sky/40"
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-1 ${card.accentTopClass}`}
              />
              <div className="flex items-start justify-between gap-3">
                <p className="text-xs font-semibold text-ink-muted">
                  {card.title}
                </p>
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105 ${card.iconBgClass}`}
                >
                  <Icon className="h-4.5 w-4.5" />
                </span>
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-2">
                <p
                  className={`text-3xl font-extrabold tracking-tight tabular-nums ${card.valueClass}`}
                >
                  {card.value}
                </p>
                <ArrowUpRight className="h-4 w-4 text-slate-300 transition-colors group-hover:text-brand-sky" />
              </div>

              <p className="mt-1.5 text-xs text-ink-muted">{card.subtitle}</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
