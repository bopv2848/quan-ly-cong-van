"use client";

import { Paperclip, Save } from "lucide-react";
import type { ChangeEvent } from "react";
import { DateInputVN } from "@/components/common/DateInputVN";

interface IncomingMetaEditorProps {
  canEditAndPresent: boolean;
  issuingAgency: string;
  onIssuingAgencyChange: (value: string) => void;
  officialSymbol: string;
  onOfficialSymbolChange: (value: string) => void;
  issuedDate: string;
  onIssuedDateChange: (value: string) => void;
  summary: string;
  onSummaryChange: (value: string) => void;
  sourceDeadlineDate: string;
  onSourceDeadlineDateChange: (value: string) => void;
  sourceDeadlineText: string;
  onSourceDeadlineTextChange: (value: string) => void;
  missingAppendixFlag: boolean;
  onMissingAppendixFlagChange: (checked: boolean) => void;
  uploadingAppendix: boolean;
  onUploadAppendix: (e: ChangeEvent<HTMLInputElement>) => void;
  saving: boolean;
  onSave: () => void;
}

export function IncomingMetaEditor({
  canEditAndPresent,
  issuingAgency,
  onIssuingAgencyChange,
  officialSymbol,
  onOfficialSymbolChange,
  issuedDate,
  onIssuedDateChange,
  summary,
  onSummaryChange,
  sourceDeadlineDate,
  onSourceDeadlineDateChange,
  sourceDeadlineText,
  onSourceDeadlineTextChange,
  missingAppendixFlag,
  onMissingAppendixFlagChange,
  uploadingAppendix,
  onUploadAppendix,
  saving,
  onSave,
}: IncomingMetaEditorProps) {
  const fieldClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-ink-primary transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100/80 disabled:text-ink-muted";

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-ink-primary">
          1. Thông tin gốc trên Sổ công văn đến
        </h2>
        {canEditAndPresent ? (
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:border-brand-navy/30 hover:bg-slate-50">
            <Paperclip className="h-3.5 w-3.5 text-brand-navy" />
            <span>
              {uploadingAppendix ? "Đang tải..." : "Bổ sung phụ lục"}
            </span>
            <input
              type="file"
              accept=".pdf,.docx,.png,.jpg,.jpeg"
              onChange={onUploadAppendix}
              className="hidden"
            />
          </label>
        ) : null}
      </div>

      <div className="space-y-3.5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted">
              Cơ quan ban hành
            </label>
            <input
              type="text"
              disabled={!canEditAndPresent}
              value={issuingAgency}
              onChange={(e) => onIssuingAgencyChange(e.target.value)}
              className={fieldClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-muted">
                Số / Ký hiệu
              </label>
              <input
                type="text"
                disabled={!canEditAndPresent}
                value={officialSymbol}
                onChange={(e) => onOfficialSymbolChange(e.target.value)}
                className={fieldClass}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-muted">
                Ngày văn bản
              </label>
              <DateInputVN
                disabled={!canEditAndPresent}
                value={issuedDate}
                onChange={onIssuedDateChange}
                ariaLabel="Ngày văn bản"
                className="rounded-xl border-slate-200"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-ink-muted">
            Trích yếu
          </label>
          <textarea
            rows={2}
            disabled={!canEditAndPresent}
            value={summary}
            onChange={(e) => onSummaryChange(e.target.value)}
            className={fieldClass}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted">
              Hạn văn bản nguồn
            </label>
            <DateInputVN
              disabled={!canEditAndPresent}
              value={sourceDeadlineDate}
              onChange={onSourceDeadlineDateChange}
              ariaLabel="Hạn văn bản nguồn"
              className="rounded-xl border-slate-200"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted">
              Ghi chú hạn nguyên văn
            </label>
            <input
              type="text"
              disabled={!canEditAndPresent}
              value={sourceDeadlineText}
              onChange={(e) => onSourceDeadlineTextChange(e.target.value)}
              placeholder="VD: Văn bản chưa nêu hạn"
              className={fieldClass}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label className="flex items-center gap-2 text-xs font-medium text-ink-primary">
            <input
              type="checkbox"
              disabled={!canEditAndPresent}
              checked={missingAppendixFlag}
              onChange={(e) => onMissingAppendixFlagChange(e.target.checked)}
              className="accent-brand-navy"
            />
            <span>Cảnh báo thiếu phụ lục kèm theo</span>
          </label>

          {canEditAndPresent ? (
            <button
              type="button"
              disabled={saving}
              onClick={onSave}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-navy/30 bg-white px-3.5 py-2 text-xs font-semibold text-brand-navy transition-colors hover:border-brand-navy hover:bg-brand-navy hover:text-white disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? "Đang lưu..." : "Lưu rà soát gốc"}</span>
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
