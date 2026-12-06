import { CheckCircle2, Clock, FileEdit, Send } from "lucide-react";
import type { OutgoingQuickGroup, OutgoingStats } from "./outgoingQueryService";

export type OutgoingKpiKey = "ALL" | Exclude<OutgoingQuickGroup, "">;

interface OutgoingKpiGridProps {
  stats: OutgoingStats;
  activeKey: OutgoingKpiKey;
  onSelect: (key: OutgoingKpiKey) => void;
}

function formatStatNumber(value: number): string {
  return value > 0 && value < 10 ? `0${value}` : String(value);
}

export function OutgoingKpiGrid({
  stats,
  activeKey,
  onSelect,
}: OutgoingKpiGridProps) {
  const cards: Array<{
    key: OutgoingKpiKey;
    label: string;
    value: number;
    subtitle: string;
    accentBar: string;
    iconWrap: string;
    valueColor: string;
    Icon: typeof Send;
  }> = [
    {
      key: "ALL",
      label: "Tổng hồ sơ công văn đi",
      value: stats.total,
      subtitle: "Bấm để xem toàn bộ danh sách",
      accentBar: "bg-brand-navy",
      iconWrap: "bg-blue-50 text-brand-navy",
      valueColor: "text-brand-navy",
      Icon: Send,
    },
    {
      key: "DRAFT_RETURNED",
      label: "Bản nháp / Cần chỉnh sửa",
      value: stats.draftOrReturned,
      subtitle: "Bấm để lọc bản đang soạn & trả lại",
      accentBar: "bg-brand-sky",
      iconWrap: "bg-sky-50 text-brand-sky",
      valueColor:
        stats.draftOrReturned > 0 ? "text-brand-sky" : "text-ink-primary",
      Icon: FileEdit,
    },
    {
      key: "WAITING_REVIEW",
      label: "Chờ rà soát / Duyệt ký",
      value: stats.waitingReviewOrApprove,
      subtitle: "Bấm để lọc hồ sơ chờ duyệt NĐ 30",
      accentBar: "bg-brand-amber",
      iconWrap: "bg-amber-50 text-brand-amber",
      valueColor:
        stats.waitingReviewOrApprove > 0
          ? "text-amber-700"
          : "text-ink-primary",
      Icon: Clock,
    },
    {
      key: "ISSUED",
      label: "Đã cấp số & Phát hành",
      value: stats.issued,
      subtitle: "Bấm để lọc văn bản đã ban hành",
      accentBar: "bg-brand-emerald",
      iconWrap: "bg-emerald-50 text-brand-emerald",
      valueColor:
        stats.issued > 0 ? "text-brand-emerald" : "text-ink-primary",
      Icon: CheckCircle2,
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
