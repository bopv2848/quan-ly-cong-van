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

  const fieldClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-sm text-ink-primary transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100";

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs"
      >
        <h2 className="text-base font-bold text-ink-primary">
          Thông tin đơn vị & Quy tắc văn thư
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
              Tên trường
            </label>
            <input
              type="text"
              required
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
              Cơ quan chủ quản (góc trên bên trái công văn)
            </label>
            <input
              type="text"
              required
              value={governingBody}
              onChange={(e) => setGoverningBody(e.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
              Địa danh trên văn bản đi
            </label>
            <input
              type="text"
              required
              value={localityName}
              onChange={(e) => setLocalityName(e.target.value)}
              className={fieldClass}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
              Mã ký hiệu trường
            </label>
            <input
              type="text"
              required
              value={symbolCode}
              onChange={(e) => setSymbolCode(e.target.value.toUpperCase())}
              className={`${fieldClass} uppercase`}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
              Chế độ đánh số công văn đi
            </label>
            <select
              value={numberingMode}
              onChange={(e) => setNumberingMode(e.target.value as NumberingMode)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-ink-primary transition-colors focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              {Object.entries(NUMBERING_MODE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink-muted">
              Nhắc hạn trước (số ngày)
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={warningDays}
              onChange={(e) => setWarningDays(Number(e.target.value))}
              className={fieldClass}
            />
          </div>
        </div>

        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold text-ink-muted">
            Lịch làm việc trong tuần (tính hạn trình Điều 23 NĐ 30)
          </p>
          <div className="flex flex-wrap gap-2">
            {WEEK_DAYS.map((day) => {
              const checked = workingDays.includes(day.value);
              return (
                <label
                  key={day.value}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    checked
                      ? "border-brand-navy/30 bg-blue-50/70 text-brand-navy"
                      : "border-slate-200 bg-white text-ink-muted hover:bg-slate-50"
                  }`}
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

        <div className="mt-5 rounded-xl border border-blue-200/80 bg-blue-50/40 p-4">
          <p className="text-sm font-bold text-brand-navy">
            Cấu hình Trợ lý AI (Google Gemini)
          </p>
          <label className="mt-2.5 flex cursor-pointer items-center gap-2 text-sm text-ink-primary">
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
              <label className="mb-1 block text-xs font-semibold text-ink-muted">
                Model AI ưu tiên
              </label>
              <select
                value={aiGeminiModel}
                onChange={(e) =>
                  setAiGeminiModel(e.target.value as AllowedGeminiModel)
                }
                disabled={!allowAiInternal}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-ink-primary focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
              >
                {GEMINI_MODEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-ink-muted">
                {
                  GEMINI_MODEL_OPTIONS.find((opt) => opt.value === aiGeminiModel)
                    ?.description
                }
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink-muted">
                Mức độ suy luận (Thinking Level — Gemini 4 & 3.8 Flash)
              </label>
              <select
                value={aiThinkingLevel}
                onChange={(e) =>
                  setAiThinkingLevel(e.target.value as AdminThinkingLevel)
                }
                disabled={!allowAiInternal || !supportsThinkingLevelModel(aiGeminiModel)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-ink-primary focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100 disabled:text-slate-500"
              >
                {GEMINI_THINKING_LEVEL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-ink-muted">
                {supportsThinkingLevelModel(aiGeminiModel)
                  ? GEMINI_THINKING_LEVEL_OPTIONS.find(
                      (opt) => opt.value === aiThinkingLevel
                    )?.description
                  : "Chỉ áp dụng cho model hỗ trợ suy luận (Gemini 4 Hydrogen, Gemini 3.8 Flash)."}
              </p>
            </div>
          </div>

          <p className="mt-2.5 text-xs text-ink-muted">
            Khi model ưu tiên hết hạn mức (HTTP 429) hoặc phản hồi quá thời gian chờ, hệ thống tự động chuyển sang model dự phòng tốc độ cao hơn trong danh sách.
          </p>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="rounded-xl bg-brand-navy px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-navy-hover disabled:opacity-50"
          >
            {savingSettings ? "Đang lưu..." : "Lưu cấu hình trường"}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-ink-primary">
          Bộ đếm số văn bản đi năm {new Date().getFullYear()} (đệm 01–09 chuẩn NĐ 30)
        </h2>
        <p className="mt-1 text-xs text-ink-muted">
          Nếu đưa hệ thống vào dùng giữa năm, thầy nhập số đã phát hành gần nhất vào cột &ldquo;Số hiện tại&rdquo; để phần mềm cấp nối tiếp không bị trùng.
        </p>

        {/* Thẻ xếp dọc cho điện thoại (< 768px) */}
        <div className="mt-4 space-y-3 md:hidden">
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
                <div
                  key={counter.id}
                  className="space-y-3 rounded-xl border border-slate-200/90 bg-slate-50/40 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold text-ink-primary">
                      {counter.doc_type_label}
                    </p>
                    <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-brand-navy">
                      {preview}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-ink-muted">
                        Mẫu ký hiệu
                      </label>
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
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-ink-muted">
                        Số hiện tại
                      </label>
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
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSaveCounter(counter)}
                    disabled={savingCounterId === counter.id}
                    className="w-full rounded-xl bg-brand-navy py-2 text-xs font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-50"
                  >
                    {savingCounterId === counter.id ? "Đang lưu..." : "Lưu số"}
                  </button>
                </div>
              );
            })}
        </div>

        {/* Bảng máy tính (>= 768px) */}
        <div className="mt-4 hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-y border-slate-200 bg-slate-50/90 text-[11px] font-bold tracking-wider text-ink-muted uppercase">
              <tr>
                <th className="px-3.5 py-3">Loại văn bản</th>
                <th className="px-3.5 py-3">Mẫu ký hiệu</th>
                <th className="px-3.5 py-3">Số hiện tại</th>
                <th className="px-3.5 py-3">Số kế tiếp dự kiến</th>
                <th className="px-3.5 py-3 text-right">Thao tác</th>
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
                    <tr
                      key={counter.id}
                      className="transition-colors hover:bg-blue-50/35"
                    >
                      <td className="px-3.5 py-3 font-semibold text-ink-primary">
                        {counter.doc_type_label}
                      </td>
                      <td className="px-3.5 py-3">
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
                          className="w-44 rounded-xl border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 text-xs focus:border-brand-sky focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="px-3.5 py-3">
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
                          className="w-24 rounded-xl border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 text-xs tabular-nums focus:border-brand-sky focus:bg-white focus:outline-none"
                        />
                      </td>
                      <td className="px-3.5 py-3 font-mono text-xs font-bold text-brand-navy">
                        {preview}
                      </td>
                      <td className="px-3.5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleSaveCounter(counter)}
                          disabled={savingCounterId === counter.id}
                          className="rounded-xl border border-brand-navy/25 bg-white px-3 py-1.5 text-xs font-semibold text-brand-navy transition-colors hover:border-brand-navy hover:bg-brand-navy hover:text-white disabled:opacity-50"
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
          <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 text-xs text-ink-primary">
            <span className="font-bold text-brand-navy">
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
