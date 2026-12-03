"use client";

import { Trash2 } from "lucide-react";
import { DateInputVN } from "@/components/common/DateInputVN";
import type { Department } from "@/types/domain.types";

export interface ApprovalTaskDraft {
  key: string;
  title: string;
  description: string;
  leadDepartmentId: string;
  coordinatingIds: string[];
  verifierUserId: string;
  internalDeadline: string;
  requiredDeliverable: string;
  fromAi: boolean;
}

export interface ApprovalVerifierOption {
  id: string;
  full_name: string;
  position_title: string | null;
}

interface ApprovalTaskRowEditorProps {
  draft: ApprovalTaskDraft;
  index: number;
  totalCount: number;
  departments: Department[];
  users: ApprovalVerifierOption[];
  onChange: (patch: Partial<ApprovalTaskDraft>) => void;
  onRemove: () => void;
}

export function ApprovalTaskRowEditor({
  draft,
  index,
  totalCount,
  departments,
  users,
  onChange,
  onRemove,
}: ApprovalTaskRowEditorProps) {
  function toggleCoordinating(deptId: string) {
    const nextIds = draft.coordinatingIds.includes(deptId)
      ? draft.coordinatingIds.filter((id) => id !== deptId)
      : [...draft.coordinatingIds, deptId];
    onChange({ coordinatingIds: nextIds });
  }

  return (
    <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
      <div className="flex items-center justify-between border-b border-slate-200/80 pb-2 sm:col-span-2">
        <span className="text-xs font-bold text-brand-navy">
          Đầu việc #{index + 1}
        </span>
        {totalCount > 1 ? (
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-brand-crimson hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Xóa đầu việc</span>
          </button>
        ) : null}
      </div>

      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Tên đầu việc giao *
        </label>
        <input
          type="text"
          value={draft.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder="VD: Triển khai hạ tầng CNTT / Rà soát trang thiết bị..."
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Bộ phận chủ trì (1 đầu mối) *
        </label>
        <select
          value={draft.leadDepartmentId}
          onChange={(e) => {
            const nextId = e.target.value;
            onChange({
              leadDepartmentId: nextId,
              coordinatingIds: draft.coordinatingIds.filter(
                (id) => id !== nextId
              ),
            });
          }}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">— Chọn bộ phận chủ trì —</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Người nhận kết quả / nghiệm thu *
        </label>
        <select
          value={draft.verifierUserId}
          onChange={(e) => onChange({ verifierUserId: e.target.value })}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name}
              {u.position_title ? ` (${u.position_title})` : ""}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Hạn nội bộ hoàn thành *
        </label>
        <DateInputVN
          value={draft.internalDeadline}
          onChange={(nextIso) => onChange({ internalDeadline: nextIso })}
          ariaLabel={`Hạn nội bộ đầu việc ${index + 1}`}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Sản phẩm / Kết quả yêu cầu *
        </label>
        <input
          type="text"
          value={draft.requiredDeliverable}
          onChange={(e) => onChange({ requiredDeliverable: e.target.value })}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        />
      </div>

      <div className="sm:col-span-2">
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Mô tả chi tiết giao việc
        </label>
        <textarea
          rows={2}
          value={draft.description}
          onChange={(e) => onChange({ description: e.target.value })}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
        />
      </div>

      <div className="sm:col-span-2">
        <p className="mb-1.5 text-xs font-semibold text-slate-700">
          Bộ phận phối hợp (nếu có):
          {draft.fromAi ? (
            <span className="ml-2 font-normal text-brand-sky">
              (Đã tích sẵn theo gợi ý AI — có thể điều chỉnh)
            </span>
          ) : null}
        </p>
        <div className="flex flex-wrap gap-2">
          {departments.map((d) => {
            const isCurrentLead = d.id === draft.leadDepartmentId;
            if (isCurrentLead) {
              return (
                <label
                  key={d.id}
                  title="Bộ phận này đang được chọn làm Chủ trì"
                  className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs text-slate-500"
                >
                  <input type="checkbox" checked={false} disabled />
                  <span>{d.name}</span>
                  <span className="text-xs font-medium text-brand-sky">
                    (Đang là Chủ trì)
                  </span>
                </label>
              );
            }
            return (
              <label
                key={d.id}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
              >
                <input
                  type="checkbox"
                  checked={draft.coordinatingIds.includes(d.id)}
                  onChange={() => toggleCoordinating(d.id)}
                />
                <span>{d.name}</span>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
