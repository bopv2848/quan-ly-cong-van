"use client";

import { AlertTriangle, Send, X } from "lucide-react";
import { formatDocSequence } from "@/utils/dateVietnam";

interface IncomingPresentModalProps {
  open: boolean;
  incomingNumber: number | null;
  registryYear: number;
  summary: string;
  proposedDirective: string;
  hasUnverifiedExtraction: boolean;
  submitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function IncomingPresentModal({
  open,
  incomingNumber,
  registryYear,
  summary,
  proposedDirective,
  hasUnverifiedExtraction,
  submitting,
  onClose,
  onConfirm,
}: IncomingPresentModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-brand-navy">
              Xác nhận gửi Phiếu trình lên Hiệu trưởng
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              {incomingNumber
                ? `Số đến: ${formatDocSequence(incomingNumber)}/${registryYear}`
                : "Hệ thống sẽ tự động cấp Số đến khi trình."}
            </p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng hộp thoại"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="font-semibold text-slate-700">Trích yếu hồ sơ:</p>
            <p className="mt-1 text-slate-900">{summary}</p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="font-semibold text-slate-700">Đề xuất nội dung trình:</p>
            <p className="mt-1 text-slate-900">
              {proposedDirective.trim() || "(Chưa nhập nội dung đề xuất cụ thể)"}
            </p>
          </div>

          {hasUnverifiedExtraction ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-amber" />
              <p>
                Bản trích xuất AI mới nhất vẫn còn cờ <strong>Cần đối chiếu</strong>.
                Khi bấm xác nhận, hệ thống sẽ đánh dấu Văn thư đã đối chiếu và khóa
                thông tin trình lên Hiệu trưởng.
              </p>
            </div>
          ) : null}
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Hủy kiểm tra lại
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{submitting ? "Đang gửi..." : "Xác nhận gửi Phiếu trình"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
