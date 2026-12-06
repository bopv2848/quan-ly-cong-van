"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  GEMINI_MODEL_OPTIONS,
  GEMINI_THINKING_LEVEL_OPTIONS,
  supportsThinkingLevelModel,
  type AdminThinkingLevel,
  type AllowedGeminiModel,
} from "@/constants/aiModels";
import { NUMBERING_MODE_LABELS, NUMBERING_MODES, type NumberingMode } from "@/constants/statuses";
import type { DocumentCounter, SchoolSettings } from "@/types/domain.types";
import { formatDocSequence } from "@/utils/dateVietnam";

interface SchoolSettingsPanelProps {
  initialSettings: SchoolSettings | null;
  initialCounters: DocumentCounter[];
  onRefresh: () => Promise<void>;
}

const WEEK_DAYS = [
  { value: 1, label: "Thứ 2" },
  { value: 2, label: "Thứ 3" },
  { value: 3, label: "Thứ 4" },
  { value: 4, label: "Thứ 5" },
  { value: 5, label: "Thứ 6" },
  { value: 6, label: "Thứ 7" },
  { value: 0, label: "Chủ nhật" },
];

export function SchoolSettingsPanel({
  initialSettings,
  initialCounters,
  onRefresh,
}: SchoolSettingsPanelProps) {
  const [schoolName, setSchoolName] = useState(
    initialSettings?.school_name ?? "Trường THCS Tân Hải"
  );
  const [governingBody, setGoverningBody] = useState(
    initialSettings?.governing_body ?? "UBND XÃ TÂN HẢI"
  );
  const [localityName, setLocalityName] = useState(
    initialSettings?.locality_name ?? "Tân Hải"
  );
  const [symbolCode, setSymbolCode] = useState(
    initialSettings?.school_symbol_code ?? "THCSTH"
  );
  const [numberingMode, setNumberingMode] = useState<NumberingMode>(
    initialSettings?.outgoing_numbering_mode ?? NUMBERING_MODES.RIENG_THEO_LOAI
  );
  const [warningDays, setWarningDays] = useState(
    initialSettings?.deadline_warning_days ?? 2
  );
  const [workingDays, setWorkingDays] = useState<number[]>(
    initialSettings?.working_days ?? [1, 2, 3, 4, 5]
  );
  const [allowAiInternal, setAllowAiInternal] = useState(
    initialSettings?.allow_ai_for_internal_docs ?? false
  );
  const [aiGeminiModel, setAiGeminiModel] = useState<AllowedGeminiModel>(
    (initialSettings?.ai_gemini_model as AllowedGeminiModel | undefined) ??
      "gemini-4-hydrogen"
  );
  const [aiThinkingLevel, setAiThinkingLevel] = useState<AdminThinkingLevel>(
    initialSettings?.ai_thinking_level ?? "medium"
  );
  const [savingSettings, setSavingSettings] = useState(false);

  const [counterDrafts, setCounterDrafts] = useState<
    Record<string, { last_number: number; symbol_pattern: string }>
  >(() => {
    const map: Record<string, { last_number: number; symbol_pattern: string }> =
      {};
    for (const c of initialCounters) {
      map[c.id] = {
        last_number: c.last_number,
        symbol_pattern: c.symbol_pattern,
      };
    }
    return map;
  });
  const [savingCounterId, setSavingCounterId] = useState<string | null>(null);

  function toggleDay(day: number) {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (workingDays.length === 0) {
      toast.error("Cần chọn ít nhất 1 ngày làm việc trong tuần.");
      return;
    }

    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          school_name: schoolName,
          governing_body: governingBody,
          locality_name: localityName,
          school_symbol_code: symbolCode,
          outgoing_numbering_mode: numberingMode,
          working_days: workingDays,
          deadline_warning_days: Number(warningDays),
          allow_ai_for_internal_docs: allowAiInternal,
          ai_gemini_model: aiGeminiModel,
          ai_thinking_level: aiThinkingLevel,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Lưu cấu hình thất bại.");
        return;
      }
      toast.success("Đã lưu cấu hình nhà trường.");
      await onRefresh();
    } catch {
      toast.error("Lỗi kết nối khi lưu cấu hình.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveCounter(counter: DocumentCounter) {
    const draft = counterDrafts[counter.id];
    if (!draft) return;

    setSavingCounterId(counter.id);
    try {
      const res = await fetch("/api/admin/counters", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: counter.id,
          last_number: Number(draft.last_number),
          symbol_pattern: draft.symbol_pattern,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Cập nhật bộ đếm thất bại.");
        return;
      }
      toast.success(`Đã cập nhật bộ đếm ${counter.doc_type_label}.`);
      await onRefresh();
    } catch {
      toast.error("Lỗi kết nối khi cập nhật bộ đếm.");
    } finally {
      setSavingCounterId(null);
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveSettings}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <h2 className="text-base font-bold text-brand-navy">
          Thông tin đơn vị & Quy tắc văn thư
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Tên trường
            </label>
            <input
              type="text"
              required
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-navy focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Cơ quan chủ quản (góc trên bên trái công văn)
            </label>
            <input
              type="text"
              required
              value={governingBody}
              onChange={(e) => setGoverningBody(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-navy focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Địa danh trên văn bản đi
            </label>
            <input
              type="text"
              required
              value={localityName}
              onChange={(e) => setLocalityName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-navy focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Mã ký hiệu trường
            </label>
            <input
              type="text"
              required
              value={symbolCode}
              onChange={(e) => setSymbolCode(e.target.value.toUpperCase())}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-brand-navy focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Chế độ đánh số công văn đi
            </label>
            <select
              value={numberingMode}
              onChange={(e) => setNumberingMode(e.target.value as NumberingMode)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-navy focus:outline-none"
            >
              {Object.entries(NUMBERING_MODE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Nhắc hạn trước (số ngày)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={warningDays}
              onChange={(e) => setWarningDays(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-navy focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-sm font-medium text-slate-700">
            Lịch làm việc trong tuần (tính hạn trình Điều 23 NĐ 30)
          </p>
          <div className="flex flex-wrap gap-2">
            {WEEK_DAYS.map((day) => {
              const checked = workingDays.includes(day.value);
              return (
                <label
                  key={day.value}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleDay(day.value)}
                    className="accent-brand-navy"
                  />
                  <span>{day.label}</span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="mt-5 rounded-lg border border-sky-200 bg-sky-50/40 p-4">
          <p className="text-sm font-bold text-brand-navy">
            Cấu hình Trợ lý AI (Google Gemini)
          </p>
          <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={allowAiInternal}
              onChange={(e) => setAllowAiInternal(e.target.checked)}
              className="accent-brand-navy"
            />
            <span>
              Cho phép Trợ lý AI hỗ trợ đọc tài liệu nội bộ không chứa độ Mật
            </span>
          </label>

          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Model AI ưu tiên
              </label>
              <select
                value={aiGeminiModel}
                onChange={(e) =>
                  setAiGeminiModel(e.target.value as AllowedGeminiModel)
                }
                disabled={!allowAiInternal}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-navy focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
              >
                {GEMINI_MODEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-600">
                {
                  GEMINI_MODEL_OPTIONS.find((opt) => opt.value === aiGeminiModel)
                    ?.description
                }
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mức độ suy luận (Thinking Level — Gemini 4 & 3.8 Flash)
              </label>
              <select
                value={aiThinkingLevel}
                onChange={(e) =>
                  setAiThinkingLevel(e.target.value as AdminThinkingLevel)
                }
                disabled={!allowAiInternal || !supportsThinkingLevelModel(aiGeminiModel)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-navy focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
              >
                {GEMINI_THINKING_LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-600">
                {supportsThinkingLevelModel(aiGeminiModel)
                  ? GEMINI_THINKING_LEVEL_OPTIONS.find(
                      (opt) => opt.value === aiThinkingLevel
                    )?.description
                  : "Chỉ áp dụng cho model hỗ trợ suy luận (Gemini 4 Hydrogen, Gemini 3.8 Flash)."}
              </p>
            </div>
          </div>

          <p className="mt-2.5 text-xs text-slate-500">
            Khi model ưu tiên hết hạn mức (HTTP 429) hoặc phản hồi quá thời gian chờ, hệ thống tự động chuyển sang model dự phòng tốc độ cao hơn trong danh sách.
          </p>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="rounded-lg bg-brand-navy px-5 py-2 text-sm font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-50"
          >
            {savingSettings ? "Đang lưu..." : "Lưu cấu hình trường"}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-brand-navy">
          Bộ đếm số văn bản đi năm {new Date().getFullYear()} (đệm 01–09 chuẩn NĐ 30)
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Nếu đưa hệ thống vào dùng giữa năm, thầy nhập số đã phát hành gần nhất vào cột &ldquo;Số hiện tại&rdquo; để phần mềm cấp nối tiếp không bị trùng.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-3 py-2.5">Loại văn bản</th>
                <th className="px-3 py-2.5">Mẫu ký hiệu</th>
                <th className="px-3 py-2.5">Số hiện tại</th>
                <th className="px-3 py-2.5">Số kế tiếp dự kiến</th>
                <th className="px-3 py-2.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {initialCounters
                .filter((c) => c.counter_group_key !== "SO_DEN")
                .map((counter) => {
                  const draft = counterDrafts[counter.id] ?? {
                    last_number: counter.last_number,
                    symbol_pattern: counter.symbol_pattern,
                  };
                  const nextSeq = formatDocSequence(draft.last_number + 1);
                  const preview = draft.symbol_pattern
                    .replace("{num}", nextSeq)
                    .replace("{school}", symbolCode || "THCSTH");

                  return (
                    <tr key={counter.id}>
                      <td className="px-3 py-2.5 font-medium text-slate-900">
                        {counter.doc_type_label}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          value={draft.symbol_pattern}
                          onChange={(e) =>
                            setCounterDrafts((prev) => ({
                              ...prev,
                              [counter.id]: {
                                ...draft,
                                symbol_pattern: e.target.value,
                              },
                            }))
                          }
                          className="w-40 rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min={0}
                          value={draft.last_number}
                          onChange={(e) =>
                            setCounterDrafts((prev) => ({
                              ...prev,
                              [counter.id]: {
                                ...draft,
                                last_number: Number(e.target.value),
                              },
                            }))
                          }
                          className="w-24 rounded border border-slate-300 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs font-semibold text-brand-navy">
                        {preview}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleSaveCounter(counter)}
                          disabled={savingCounterId === counter.id}
                          className="rounded border border-brand-navy/30 px-3 py-1 text-xs font-medium text-brand-navy hover:bg-brand-navy/5 disabled:opacity-50"
                        >
                          {savingCounterId === counter.id ? "Đang lưu" : "Lưu số"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {initialCounters.some((c) => c.counter_group_key === "SO_DEN") ? (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <span className="font-semibold text-brand-navy">
              Bộ đếm Sổ công văn đến:
            </span>{" "}
            {initialCounters
              .filter((c) => c.counter_group_key === "SO_DEN")
              .map(
                (c) =>
                  `Số hiện tại ${formatDocSequence(c.last_number)} (số đến kế tiếp ${formatDocSequence(c.last_number + 1)})`
              )
              .join(", ")}
          </div>
        ) : null}
      </div>
    </div>
  );
}
