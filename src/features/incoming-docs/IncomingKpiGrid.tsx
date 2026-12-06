import { AlertTriangle, Clock, Flame, Inbox } from "lucide-react";
import type { IncomingStats } from "./incomingQueryService";

interface IncomingKpiGridProps {
  stats: IncomingStats;
}

function formatStatNumber(value: number): string {
  return value > 0 && value < 10 ? `0${value}` : String(value);
}

export function IncomingKpiGrid({ stats }: IncomingKpiGridProps) {
  const cards = [
    {
      label: "Tổng công văn năm nay",
      value: stats.total,
      subtitle: "Hồ sơ đã vào hệ thống trong năm",
      accentBar: "bg-brand-navy",
      iconWrap: "bg-blue-50 text-brand-navy",
      valueColor: "text-brand-navy",
      Icon: Inbox,
    },
    {
      label: "Khẩn / Hỏa tốc đang xử lý",
      value: stats.urgentPending,
      subtitle:
        stats.urgentPending > 0
          ? "Ưu tiên giải quyết ngay trong ngày"
          : "Không có hồ sơ khẩn tồn đọng",
      accentBar: "bg-brand-crimson",
      iconWrap: "bg-red-50 text-brand-crimson",
      valueColor:
        stats.urgentPending > 0 ? "text-brand-crimson" : "text-ink-primary",
      Icon: Flame,
    },
    {
      label: "Chờ Hiệu trưởng duyệt",
      value: stats.waitingApproval,
      subtitle: "Đã lập Phiếu trình chờ chỉ đạo",
      accentBar: "bg-brand-amber",
      iconWrap: "bg-amber-50 text-brand-amber",
      valueColor:
        stats.waitingApproval > 0 ? "text-amber-700" : "text-ink-primary",
      Icon: Clock,
    },
    {
      label: "Cảnh báo chậm trình (Điều 23)",
      value: stats.overduePresent,
      subtitle:
        stats.overduePresent > 0
          ? "Vượt mốc trình ký theo NĐ 30"
          : "Đúng tiến độ tiếp nhận — trình ký",
      accentBar:
        stats.overduePresent > 0 ? "bg-brand-crimson" : "bg-brand-emerald",
      iconWrap:
        stats.overduePresent > 0
          ? "bg-red-50 text-brand-crimson"
          : "bg-emerald-50 text-brand-emerald",
      valueColor:
        stats.overduePresent > 0 ? "text-brand-crimson" : "text-brand-emerald",
      Icon: AlertTriangle,
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
        >
          <div className={`absolute inset-x-0 top-0 h-1 ${card.accentBar}`} />
          <div className="flex items-start justify-between gap-3">
            <p className="text-xs font-semibold leading-snug text-ink-muted">
              {card.label}
            </p>
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.iconWrap}`}
            >
              <card.Icon className="h-4 w-4" />
            </div>
          </div>
          <p
            className={`mt-2.5 text-3xl font-bold tracking-tight tabular-nums ${card.valueColor}`}
          >
            {formatStatNumber(card.value)}
          </p>
          <p className="mt-1.5 text-xs text-ink-muted">{card.subtitle}</p>
        </div>
      ))}
    </div>
  );
}
