"use client";

import Link from "next/link";
import { FileCheck2, Send } from "lucide-react";
import type { ApprovalDirective, TaskItem } from "@/types/domain.types";
import { formatDateTimeVN, formatDateVN, formatIsoDatesInTextVN } from "@/utils/dateVietnam";

interface IncomingDirectivesHistoryProps {
  canPresentNow: boolean;
  proposedDirective: string;
  onProposedDirectiveChange: (value: string) => void;
  presenting: boolean;
  onRequestPresent: () => void;
  directives: ApprovalDirective[];
  tasks: TaskItem[];
}

export function IncomingDirectivesHistory({
  canPresentNow,
  proposedDirective,
  onProposedDirectiveChange,
  presenting,
  onRequestPresent,
  directives,
  tasks,
}: IncomingDirectivesHistoryProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="mb-3 text-sm font-bold text-brand-navy">
        3. Phiếu trình & Lịch sử chỉ đạo / Giao việc
      </h2>

      {canPresentNow ? (
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Đề xuất nội dung trình Hiệu trưởng
            </label>
            <textarea
              rows={3}
              value={proposedDirective}
              onChange={(e) => onProposedDirectiveChange(e.target.value)}
              placeholder="VD: Kính trình Hiệu trưởng xem xét giao Tổ chuyên môn chủ trì thực hiện và nộp báo cáo trước hạn..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-navy focus:outline-none"
            />
          </div>
          <button
            type="button"
            disabled={presenting}
            onClick={onRequestPresent}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-navy py-2.5 text-sm font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            <span>
              {presenting
                ? "Đang gửi Phiếu trình..."
                : "Gửi Phiếu trình lên Hiệu trưởng duyệt"}
            </span>
          </button>
        </div>
      ) : null}

      {directives.length > 0 ? (
        <div className="mt-4 space-y-2">
          {directives.map((dir) => (
            <div
              key={dir.id}
              className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
            >
              <p className="font-semibold text-slate-900">
                Trình lúc {formatDateTimeVN(dir.submitted_at)} bởi{" "}
                {dir.submitter?.full_name ?? "Văn thư"}
              </p>
              {dir.directive_content ? (
                <p className="mt-1 text-slate-700">
                  {formatIsoDatesInTextVN(dir.directive_content)}
                </p>
              ) : null}
              {dir.approved_at ? (
                <p className="mt-1 font-medium text-brand-emerald">
                  Đã duyệt lúc {formatDateTimeVN(dir.approved_at)} bởi{" "}
                  {dir.approver?.full_name ?? "Lãnh đạo"}
                  {dir.dispatched_at
                    ? ` • Đã chuyển giao lúc ${formatDateTimeVN(dir.dispatched_at)}`
                    : " • Chờ bấm Chuyển giao"}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {tasks.length > 0 ? (
        <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
          <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <FileCheck2 className="h-4 w-4 text-brand-emerald" />
            <span>Đầu việc đã giao ({tasks.length}):</span>
          </p>
          {tasks.map((t) => (
            <div
              key={t.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900">{t.title}</p>
                <p className="text-slate-500">
                  Chủ trì: {t.lead_department?.name ?? "—"} • Hạn:{" "}
                  {formatDateVN(t.internal_deadline_date)}
                </p>
              </div>
              <Link
                href="/viec-duoc-giao"
                className="shrink-0 font-semibold text-brand-sky hover:underline"
              >
                Mở việc
              </Link>
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
