"use client";

import type { UploadProgressInfo } from "@/services/files/clientUploadService";

const STAGE_LABELS: Record<UploadProgressInfo["stage"], string> = {
  PREPARING: "Đang cấp phiên tải bảo mật...",
  UPLOADING: "Đang tải tệp lên kho riêng tư...",
  VERIFYING: "Đang kiểm tra SHA-256 & quét độ Mật...",
};

export function UploadProgressBar({
  progress,
}: {
  progress: UploadProgressInfo | null;
}) {
  if (!progress) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-semibold text-brand-navy">
          {STAGE_LABELS[progress.stage]} ({progress.filename})
        </span>
        <span className="shrink-0 rounded-full bg-white px-2 py-0.5 font-mono font-bold text-brand-navy ring-1 ring-sky-200">
          {progress.percent}%
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white">
        <div
          className="h-full rounded-full bg-brand-sky transition-all duration-200"
          style={{ width: `${progress.percent}%` }}
        />
      </div>
    </div>
  );
}
