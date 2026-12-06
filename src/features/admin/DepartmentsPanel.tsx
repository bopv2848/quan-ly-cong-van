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
    <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
      <div className="mb-4">
        <h2 className="text-base font-bold text-ink-primary">
          Cơ cấu bộ phận & 6 Tổ chuyên môn/văn phòng
        </h2>
        <p className="mt-1 text-xs text-ink-muted">
          Có thể bật/tắt (ví dụ bật Đoàn Thanh niên khi kiểm thử hoặc áp dụng Chi đoàn giáo viên), đổi tên và chỉnh phạm vi môn học để Trợ lý AI gợi ý đúng tổ.
        </p>
      </div>

      {/* Thẻ xếp dọc cho điện thoại (< 768px) */}
      <div className="space-y-3 md:hidden">
        {departments.map((dept) => {
          const draft = drafts[dept.id] ?? {
            name: dept.name,
            subject_scope: dept.subject_scope ?? "",
          };

          return (
            <div
              key={dept.id}
              className="space-y-3 rounded-xl border border-slate-200/90 bg-slate-50/40 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-brand-navy">
                  {dept.code}
                </span>
                <StatusBadge
                  label={dept.is_active ? "Đang bật" : "Đang ẩn"}
                  tone={dept.is_active ? "emerald" : "slate"}
                />
              </div>
              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-ink-muted">
                    Tên bộ phận
                  </label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [dept.id]: { ...draft, name: e.target.value },
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-ink-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-ink-muted">
                    Phạm vi môn / nghiệp vụ
                  </label>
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
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-ink-primary"
                  />
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busyId === dept.id}
                  onClick={() =>
                    updateDepartment(dept.id, { is_active: !dept.is_active })
                  }
                  className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-ink-primary hover:bg-slate-50 disabled:opacity-50"
                >
                  {dept.is_active ? "Ẩn bộ phận" : "Bật bộ phận"}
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
                  className="flex-1 rounded-xl bg-brand-navy py-2 text-xs font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-50"
                >
                  Lưu thay đổi
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bảng máy tính (>= 768px) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-y border-slate-200 bg-slate-50/90 text-[11px] font-bold tracking-wider text-ink-muted uppercase">
            <tr>
              <th className="px-3.5 py-3">Mã</th>
              <th className="px-3.5 py-3">Tên bộ phận</th>
              <th className="px-3.5 py-3">Phạm vi môn / nghiệp vụ</th>
              <th className="px-3.5 py-3">Trạng thái</th>
              <th className="px-3.5 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {departments.map((dept) => {
              const draft = drafts[dept.id] ?? {
                name: dept.name,
                subject_scope: dept.subject_scope ?? "",
              };

              return (
                <tr
                  key={dept.id}
                  className="transition-colors hover:bg-blue-50/35"
                >
                  <td className="px-3.5 py-3 font-mono text-xs font-semibold text-ink-muted">
                    {dept.code}
                  </td>
                  <td className="px-3.5 py-3">
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [dept.id]: { ...draft, name: e.target.value },
                        }))
                      }
                      className="w-48 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-sm text-ink-primary focus:border-brand-sky focus:bg-white focus:outline-none"
                    />
                  </td>
                  <td className="px-3.5 py-3">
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
                      className="w-full min-w-56 rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-1.5 text-sm text-ink-primary focus:border-brand-sky focus:bg-white focus:outline-none"
                    />
                  </td>
                  <td className="px-3.5 py-3">
                    <StatusBadge
                      label={dept.is_active ? "Đang bật" : "Đang ẩn"}
                      tone={dept.is_active ? "emerald" : "slate"}
                    />
                  </td>
                  <td className="px-3.5 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={busyId === dept.id}
                        onClick={() =>
                          updateDepartment(dept.id, {
                            is_active: !dept.is_active,
                          })
                        }
                        className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-slate-50 disabled:opacity-50"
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
                        className="rounded-xl bg-brand-navy px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-navy-hover disabled:opacity-50"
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
