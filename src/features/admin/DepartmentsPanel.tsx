"use client";

import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/common/StatusBadge";
import type { Department } from "@/types/domain.types";

interface DepartmentsPanelProps {
  departments: Department[];
  onRefresh: () => Promise<void>;
}

export function DepartmentsPanel({
  departments,
  onRefresh,
}: DepartmentsPanelProps) {
  const [drafts, setDrafts] = useState<
    Record<string, { name: string; subject_scope: string }>
  >(() => {
    const map: Record<string, { name: string; subject_scope: string }> = {};
    for (const d of departments) {
      map[d.id] = {
        name: d.name,
        subject_scope: d.subject_scope ?? "",
      };
    }
    return map;
  });
  const [busyId, setBusyId] = useState<string | null>(null);

  async function updateDepartment(
    id: string,
    payload: Partial<Pick<Department, "name" | "subject_scope" | "is_active">>
  ) {
    setBusyId(id);
    try {
      const res = await fetch("/api/admin/departments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Cập nhật bộ phận thất bại.");
        return;
      }
      toast.success("Đã cập nhật thông tin bộ phận.");
      await onRefresh();
    } catch {
      toast.error("Lỗi kết nối khi cập nhật bộ phận.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="mb-4">
        <h2 className="text-base font-bold text-brand-navy">
          Cơ cấu bộ phận & 6 Tổ chuyên môn/văn phòng
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          Có thể bật/tắt (ví dụ bật Đoàn Thanh niên khi kiểm thử hoặc áp dụng Chi đoàn giáo viên), đổi tên và chỉnh phạm vi môn học để Trợ lý AI gợi ý đúng tổ.
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-3 py-2.5">Mã</th>
              <th className="px-3 py-2.5">Tên bộ phận</th>
              <th className="px-3 py-2.5">Phạm vi môn / nghiệp vụ</th>
              <th className="px-3 py-2.5">Trạng thái</th>
              <th className="px-3 py-2.5 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {departments.map((dept) => {
              const draft = drafts[dept.id] ?? {
                name: dept.name,
                subject_scope: dept.subject_scope ?? "",
              };

              return (
                <tr key={dept.id}>
                  <td className="px-3 py-2.5 font-mono text-xs text-slate-600">
                    {dept.code}
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [dept.id]: { ...draft, name: e.target.value },
                        }))
                      }
                      className="w-48 rounded border border-slate-300 px-2.5 py-1 text-sm"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <input
                      type="text"
                      value={draft.subject_scope}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [dept.id]: {
                            ...draft,
                            subject_scope: e.target.value,
                          },
                        }))
                      }
                      className="w-full min-w-56 rounded border border-slate-300 px-2.5 py-1 text-sm"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge
                      label={dept.is_active ? "Đang bật" : "Đang ẩn"}
                      tone={dept.is_active ? "emerald" : "slate"}
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={busyId === dept.id}
                        onClick={() =>
                          updateDepartment(dept.id, {
                            is_active: !dept.is_active,
                          })
                        }
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {dept.is_active ? "Ẩn" : "Bật"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === dept.id}
                        onClick={() =>
                          updateDepartment(dept.id, {
                            name: draft.name,
                            subject_scope: draft.subject_scope || null,
                          })
                        }
                        className="rounded bg-brand-navy px-2.5 py-1 text-xs font-medium text-white hover:bg-brand-navy-hover disabled:opacity-50"
                      >
                        Lưu
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
