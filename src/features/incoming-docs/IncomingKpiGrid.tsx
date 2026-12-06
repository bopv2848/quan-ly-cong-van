import { AlertTriangle, Clock, Flame, Inbox } from "lucide-react";
import type { IncomingStats } from "./incomingQueryService";

export type IncomingKpiKey =
  | "ALL"
  | "URGENT_PENDING"
  | "WAITING_APPROVAL"
  | "OVERDUE_PRESENT";

interface IncomingKpiGridProps {
  stats: IncomingStats;
  activeKey: IncomingKpiKey;
  onSelect: (key: IncomingKpiKey) => void;
}

function formatStatNumber(value: number): string {
  return value > 0 && value < 10 ? `0${value}` : String(value);
}

export function IncomingKpiGrid({
  stats,
  activeKey,
  onSelect,
}: IncomingKpiGridProps) {
  const cards: Array<{
    key: IncomingKpiKey;
    label: string;
    value: number;
    subtitle: string;
    accentBar: string;
    iconWrap: string;
    valueColor: string;
    Icon: typeof Inbox;
  }> = [
    {
      key: "ALL",
      label: "Tổng công văn năm nay",
      value: stats.total,
      subtitle: "Bấm để xem toàn bộ danh sách",
      accentBar: "bg-brand-navy",
      iconWrap: "bg-blue-50 text-brand-navy",
      valueColor: "text-brand-navy",
      Icon: Inbox,
    },
    {
      key: "URGENT_PENDING",
      label: "Khẩn / Hỏa tốc đang xử lý",
      value: stats.urgentPending,
      subtitle:
        stats.urgentPending > 0
          ? "Bấm để lọc ngay hồ sơ khẩn"
          : "Không có hồ sơ khẩn tồn đọng",
      accentBar: "bg-brand-crimson",
      iconWrap: "bg-red-50 text-brand-crimson",
      valueColor:
        stats.urgentPending > 0 ? "text-brand-crimson" : "text-ink-primary",
      Icon: Flame,
    },
    {
      key: "WAITING_APPROVAL",
      label: "Chờ Hiệu trưởng duyệt",
      value: stats.waitingApproval,
      subtitle: "Bấm để lọc hồ sơ chờ chỉ đạo",
      accentBar: "bg-brand-amber",
      iconWrap: "bg-amber-50 text-brand-amber",
      valueColor:
        stats.waitingApproval > 0 ? "text-amber-700" : "text-ink-primary",
      Icon: Clock,
    },
    {
      key: "OVERDUE_PRESENT",
      label: "Cảnh báo chậm trình (Điều 23)",
      value: stats.overduePresent,
      subtitle:
        stats.overduePresent > 0
          ? "Bấm để lọc hồ sơ vượt mốc trình"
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
      {cards.map((card) => {
        const isActive = activeKey === card.key;
        return (
          <button
            key={card.key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelect(card.key)}
            className={`relative overflow-hidden rounded-2xl border bg-white p-5 text-left transition-all duration-150 ${
              isActive
                ? "border-brand-navy shadow-md ring-2 ring-brand-navy/15"
                : "border-slate-200/90 shadow-xs hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
            }`}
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
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <p
                className={`text-3xl font-bold tracking-tight tabular-nums ${card.valueColor}`}
              >
                {formatStatNumber(card.value)}
              </p>
              {isActive ? (
                <span className="rounded-full bg-brand-navy px-2 py-0.5 text-[10px] font-semibold text-white">
                  {card.key === "ALL" ? "Tất cả" : "Đang lọc"}
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-xs text-ink-muted">{card.subtitle}</p>
          </button>
        );
      })}
    </div>
  );
}
