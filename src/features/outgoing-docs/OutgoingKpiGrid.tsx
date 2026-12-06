import { CheckCircle2, Clock, FileEdit, Send } from "lucide-react";
import type { OutgoingStats } from "./outgoingQueryService";

interface OutgoingKpiGridProps {
  stats: OutgoingStats;
}

function formatStatNumber(value: number): string {
  return value > 0 && value < 10 ? `0${value}` : String(value);
}

export function OutgoingKpiGrid({ stats }: OutgoingKpiGridProps) {
  const cards = [
    {
      label: "Tổng hồ sơ công văn đi",
      value: stats.total,
      subtitle: "Trong phạm vi quản lý của tài khoản",
      accentBar: "bg-brand-navy",
      iconWrap: "bg-blue-50 text-brand-navy",
      valueColor: "text-brand-navy",
      Icon: Send,
    },
    {
      label: "Bản nháp / Cần chỉnh sửa",
      value: stats.draftOrReturned,
      subtitle: "Đang soạn thảo hoặc trả lại hoàn thiện",
      accentBar: "bg-brand-sky",
      iconWrap: "bg-sky-50 text-brand-sky",
      valueColor:
        stats.draftOrReturned > 0 ? "text-brand-sky" : "text-ink-primary",
      Icon: FileEdit,
    },
    {
      label: "Chờ rà soát / Duyệt ký",
      value: stats.waitingReviewOrApprove,
      subtitle: "Đang trong quy trình duyệt NĐ 30",
      accentBar: "bg-brand-amber",
      iconWrap: "bg-amber-50 text-brand-amber",
      valueColor:
        stats.waitingReviewOrApprove > 0
          ? "text-amber-700"
          : "text-ink-primary",
      Icon: Clock,
    },
    {
      label: "Đã cấp số & Phát hành",
      value: stats.issued,
      subtitle: "Hoàn tất ban hành và lưu sổ văn bản đi",
      accentBar: "bg-brand-emerald",
      iconWrap: "bg-emerald-50 text-brand-emerald",
      valueColor:
        stats.issued > 0 ? "text-brand-emerald" : "text-ink-primary",
      Icon: CheckCircle2,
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
