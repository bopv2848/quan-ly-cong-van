"use client";

import { Paperclip, Save } from "lucide-react";
import type { ChangeEvent } from "react";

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
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-brand-navy">
          1. Thông tin gốc trên Sổ công văn đến
        </h2>
        {canEditAndPresent ? (
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Paperclip className="h-3.5 w-3.5" />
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

      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Cơ quan ban hành
            </label>
            <input
              type="text"
              disabled={!canEditAndPresent}
              value={issuingAgency}
              onChange={(e) => onIssuingAgencyChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Số / Ký hiệu
              </label>
              <input
                type="text"
                disabled={!canEditAndPresent}
                value={officialSymbol}
                onChange={(e) => onOfficialSymbolChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">
                Ngày văn bản
              </label>
              <input
                type="date"
                disabled={!canEditAndPresent}
                value={issuedDate}
                onChange={(e) => onIssuedDateChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm disabled:bg-slate-50"
              />
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">
            Trích yếu
          </label>
          <textarea
            rows={2}
            disabled={!canEditAndPresent}
            value={summary}
            onChange={(e) => onSummaryChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Hạn văn bản nguồn
            </label>
            <input
              type="date"
              disabled={!canEditAndPresent}
              value={sourceDeadlineDate}
              onChange={(e) => onSourceDeadlineDateChange(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Ghi chú hạn nguyên văn
            </label>
            <input
              type="text"
              disabled={!canEditAndPresent}
              value={sourceDeadlineText}
              onChange={(e) => onSourceDeadlineTextChange(e.target.value)}
              placeholder="VD: Văn bản chưa nêu hạn"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              disabled={!canEditAndPresent}
              checked={missingAppendixFlag}
              onChange={(e) => onMissingAppendixFlagChange(e.target.checked)}
            />
            <span>Cảnh báo thiếu phụ lục kèm theo</span>
          </label>

          {canEditAndPresent ? (
            <button
              type="button"
              disabled={saving}
              onClick={onSave}
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-navy px-3 py-1.5 text-xs font-semibold text-brand-navy hover:bg-brand-navy/5 disabled:opacity-50"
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
