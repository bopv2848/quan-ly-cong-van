"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  Lock,
  Sparkles,
} from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  getGeminiModelDisplayName,
  getThinkingLevelShortLabel,
  supportsThinkingLevelModel,
} from "@/constants/aiModels";
import type { DocumentExtraction } from "@/types/domain.types";
import { formatIsoDatesInTextVN } from "@/utils/dateVietnam";
import type { IncomingAiRuntimeConfig } from "./useIncomingDocDetail";

const LARGE_FILE_THRESHOLD_BYTES = 15 * 1024 * 1024;

interface IncomingExtractionPanelProps {
  latestExt: DocumentExtraction | null;
  runningAi: boolean;
  aiRunMode: "AUTO" | "MOCK" | "MANUAL" | null;
  aiConfig?: IncomingAiRuntimeConfig;
  primaryFileSize: number | null;
  aiBlockedBanner: string | null;
  fallbackNotice: string | null;
  manualRequirementsText: string;
  onManualRequirementsChange: (value: string) => void;
  onRunExtraction: (mode: "AUTO" | "MOCK") => void;
  onConfirmExtraction: (extractionId: string) => void;
  onApplyToForm: (extraction: DocumentExtraction) => void;
  onSaveManualExtraction: () => void;
  onJumpToPage: (pageNumber: number) => void;
}

function parsePageNumber(pageRef: string): number {
  const m = pageRef.match(/\d+/);
  return m ? Math.max(1, Number(m[0])) : 1;
}

function getAiProgressStageText(
  elapsedSeconds: number,
  isLargeFile: boolean
): string {
  if (elapsedSeconds < 5) {
    return isLargeFile
      ? "Tệp >15MB — đang tải tạm qua Gemini Files API (sẽ tự xóa sau khi đọc xong)..."
      : "Đang kiểm tra độ Mật cục bộ và gửi tệp tới Google Gemini...";
  }
  if (elapsedSeconds < 19) {
    return "AI đang đọc từng trang PDF, bảng biểu và trích xuất dẫn chiếu chính xác...";
  }
  if (elapsedSeconds < 40) {
    return "Văn bản nhiều trang/chi tiết — AI đang đối chiếu hạn xử lý và gợi ý phân công tổ...";
  }
  return "Đang hoàn tất phản hồi (hoặc tự động chuyển sang model dự phòng tốc độ cao hơn)...";
}

function estimateProgressPercent(elapsedSeconds: number): number {
  if (elapsedSeconds <= 0) return 8;
  return Math.min(92, Math.round(8 + (1 - Math.exp(-elapsedSeconds / 18)) * 84));
}

export function IncomingExtractionPanel({
  latestExt,
  runningAi,
  aiRunMode,
  aiConfig,
  primaryFileSize,
  aiBlockedBanner,
  fallbackNotice,
  manualRequirementsText,
  onManualRequirementsChange,
  onRunExtraction,
  onConfirmExtraction,
  onApplyToForm,
  onSaveManualExtraction,
  onJumpToPage,
}: IncomingExtractionPanelProps) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!runningAi) {
      setElapsedSeconds(0);
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [runningAi]);

  const activeModelId = aiConfig?.model ?? "gemini-4-hydrogen";
  const activeModelName = getGeminiModelDisplayName(activeModelId);
  const activeThinkingLevel = aiConfig?.thinkingLevel ?? "medium";
  const isLargeFile =
    primaryFileSize !== null && primaryFileSize > LARGE_FILE_THRESHOLD_BYTES;
  const progressPercent = estimateProgressPercent(elapsedSeconds);

  return (
    <section className="rounded-2xl border border-blue-200/80 bg-blue-50/35 p-5 shadow-xs">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-brand-sky" />
          <h2 className="text-sm font-bold text-ink-primary">
            2. Trợ lý AI & Trích xuất dẫn chiếu (Tách biệt với dữ liệu gốc)
          </h2>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={runningAi || Boolean(aiBlockedBanner)}
            onClick={() => onRunExtraction("AUTO")}
            className="inline-flex items-center gap-1 rounded-xl bg-brand-sky px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            {runningAi && aiRunMode === "AUTO" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {runningAi && aiRunMode === "AUTO"
                ? `Đang phân tích (${elapsedSeconds}s)...`
                : "Chạy AI tự động"}
            </span>
          </button>
          <button
            type="button"
            disabled={runningAi || Boolean(aiBlockedBanner)}
            onClick={() => onRunExtraction("MOCK")}
            className="rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-navy transition-colors hover:bg-blue-50 disabled:opacity-50"
          >
            Mock AI
          </button>
        </div>
      </div>

      {runningAi && aiRunMode === "AUTO" ? (
        <div
          role="status"
          aria-live="polite"
          className="mb-3 rounded-lg border border-sky-300 bg-white p-3.5 shadow-2xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-semibold text-brand-navy">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-brand-sky" />
              <span>
                Đang đọc PDF bằng {activeModelName}
                {supportsThinkingLevelModel(activeModelId)
                  ? ` (suy luận: ${getThinkingLevelShortLabel(activeThinkingLevel)})`
                  : ""}
                ...
              </span>
            </div>
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 font-mono text-xs font-bold text-brand-navy">
              {elapsedSeconds}s
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-brand-sky transition-all duration-500"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-600">
            {getAiProgressStageText(elapsedSeconds, isLargeFile)}
          </p>
        </div>
      ) : null}

      {aiBlockedBanner ? (
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand-crimson" />
          <div>
            <p className="font-bold">Đã khóa AI do độ Mật / Từ khóa nhạy cảm</p>
            <p className="mt-0.5">{aiBlockedBanner}</p>
          </div>
        </div>
      ) : null}

      {fallbackNotice ? (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
          {fallbackNotice}
        </div>
      ) : null}

      {latestExt ? (
        <div className="space-y-3 rounded-lg border border-sky-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                label={
                  latestExt.provider === "GEMINI" &&
                  latestExt.structured_payload.model_used
                    ? `Nguồn: GEMINI (${latestExt.structured_payload.model_used})`
                    : `Nguồn: ${latestExt.provider}`
                }
                tone={latestExt.provider === "MANUAL" ? "emerald" : "sky"}
              />
              {latestExt.has_unverified_flags && !latestExt.is_confirmed_by_clerk ? (
                <StatusBadge label="Cần đối chiếu" tone="amber" />
              ) : (
                <StatusBadge label="Văn thư đã đối chiếu" tone="emerald" />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onApplyToForm(latestExt)}
                className="inline-flex items-center gap-1 rounded border border-brand-sky px-2.5 py-1 text-xs font-semibold text-brand-sky hover:bg-sky-50"
              >
                <ClipboardPaste className="h-3.5 w-3.5" />
                <span>Điền nhanh vào Hồ sơ gốc</span>
              </button>
              {!latestExt.is_confirmed_by_clerk ? (
                <button
                  type="button"
                  onClick={() => onConfirmExtraction(latestExt.id)}
                  className="inline-flex items-center gap-1 rounded border border-brand-emerald px-2.5 py-1 text-xs font-semibold text-brand-emerald hover:bg-emerald-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Xác nhận đã đối chiếu</span>
                </button>
              ) : null}
            </div>
          </div>

          {latestExt.structured_payload.warning_flags.length > 0 ? (
            <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-950">
              {latestExt.structured_payload.warning_flags.map((flag, idx) => (
                <p key={idx} className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-brand-amber" />
                  <span>{flag}</span>
                </p>
              ))}
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">
              Các yêu cầu trích xuất kèm dẫn chiếu (bấm trang để nhảy bản gốc):
            </p>
            {latestExt.structured_payload.requirements.map((req, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{req.title}</span>
                  <button
                    type="button"
                    onClick={() => onJumpToPage(parsePageNumber(req.page_ref))}
                    className="rounded bg-brand-navy/10 px-2 py-0.5 font-semibold text-brand-navy hover:bg-brand-navy hover:text-white"
                  >
                    {req.page_ref} • {req.section_ref}
                  </button>
                </div>
                <p className="mt-1 text-slate-700">
                  {formatIsoDatesInTextVN(req.detail)}
                </p>
              </div>
            ))}
          </div>

          {latestExt.structured_payload.suggested_departments.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-slate-700">
                Gợi ý bộ phận thực hiện theo cấu hình Trường THCS Tân Hải:
              </p>
              {latestExt.structured_payload.suggested_departments.map((dept, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-2 rounded border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-brand-navy">
                      {dept.department_name}
                    </span>{" "}
                    <span className="text-slate-600">— {dept.reason}</span>
                  </div>
                  <StatusBadge
                    label={dept.role === "CHU_TRI" ? "Chủ trì" : "Phối hợp"}
                    tone={dept.role === "CHU_TRI" ? "navy" : "slate"}
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-sky-300 bg-white p-4 text-xs text-slate-600">
          Chưa có kết quả trích xuất. Thầy/Cô có thể bấm{" "}
          <strong>Chạy AI tự động</strong>, <strong>Mock AI</strong>, hoặc nhập
          thủ công ở khung bên dưới (đặc biệt khi văn bản Mật).
        </div>
      )}

      <details className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
        <summary className="cursor-pointer text-xs font-semibold text-slate-700">
          Nhập Phiếu trình thủ công (dùng khi mất mạng hoặc văn bản Mật)
        </summary>
        <div className="mt-3 space-y-2">
          <textarea
            rows={3}
            value={manualRequirementsText}
            onChange={(e) => onManualRequirementsChange(e.target.value)}
            placeholder="Mỗi dòng là 1 yêu cầu cần triển khai..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={runningAi}
            onClick={onSaveManualExtraction}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
          >
            Lưu nội dung thủ công
          </button>
        </div>
      </details>
    </section>
  );
}
