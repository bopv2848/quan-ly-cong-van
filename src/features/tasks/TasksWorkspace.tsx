"use client";

import { CheckSquare } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/EmptyState";
import { TASK_STATUS_LABELS, TASK_STATUSES } from "@/constants/statuses";
import type { TaskItem } from "@/types/domain.types";
import { isDateDueSoonVN, isDateOverdueVN } from "@/utils/dateVietnam";
import { TaskActionPanel } from "./TaskActionPanel";

interface TasksWorkspaceProps {
  currentUserId: string;
  userDepartmentIds: string[];
  isApprovalAuthority: boolean;
  isClerkOrBgh: boolean;
  initialTasks?: TaskItem[] | null;
}

export function TasksWorkspace({
  currentUserId,
  userDepartmentIds,
  isApprovalAuthority,
  isClerkOrBgh,
  initialTasks = null,
}: TasksWorkspaceProps) {
  const [tasks, setTasks] = useState<TaskItem[]>(initialTasks ?? []);
  const [loading, setLoading] = useState(initialTasks === null);
  const skipInitialFetchRef = useRef(initialTasks !== null);
  const [statusFilter, setStatusFilter] = useState("");

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await fetch(`/api/tasks${qs}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tải được danh sách việc được giao.");
        return;
      }
      setTasks((json.data ?? []) as TaskItem[]);
    } catch {
      toast.error("Lỗi kết nối khi tải danh sách nhiệm vụ.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    void loadTasks();
  }, [loadTasks]);

  const newTasksCount = tasks.filter(
    (t) => t.status === TASK_STATUSES.DA_CHUYEN
  ).length;
  const dueSoonCount = tasks.filter(
    (t) =>
      t.status !== TASK_STATUSES.HOAN_THANH &&
      isDateDueSoonVN(t.internal_deadline_date, 2)
  ).length;
  const overdueCount = tasks.filter(
    (t) =>
      t.status !== TASK_STATUSES.HOAN_THANH &&
      isDateOverdueVN(t.internal_deadline_date)
  ).length;
  const waitingVerifyCount = tasks.filter(
    (t) => t.status === TASK_STATUSES.DA_NOP
  ).length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-4 shadow-xs">
          <p className="text-xs font-semibold text-sky-900">Việc mới chưa nhận</p>
          <p className="mt-1 text-2xl font-bold text-brand-sky">{newTasksCount}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 shadow-xs">
          <p className="text-xs font-semibold text-amber-900">Sắp đến hạn (≤ 2 ngày)</p>
          <p className="mt-1 text-2xl font-bold text-brand-amber">{dueSoonCount}</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/60 p-4 shadow-xs">
          <p className="text-xs font-semibold text-red-900">Quá hạn nội bộ</p>
          <p className="mt-1 text-2xl font-bold text-brand-crimson">
            {overdueCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-semibold text-slate-600">
            Đã nộp — Chờ nghiệm thu
          </p>
          <p className="mt-1 text-2xl font-bold text-brand-navy">
            {waitingVerifyCount}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-600">
            Lọc trạng thái:
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">Tất cả nhiệm vụ ({tasks.length})</option>
            {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải danh sách việc được giao...
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-6 w-6" />}
          title="Chưa có việc được giao nào"
          description="Các nhiệm vụ chỉ hiển thị cho Tổ chuyên môn / Liên đội / Đoàn TN sau khi Hiệu trưởng duyệt chỉ đạo và bấm lệnh Chuyển giao."
        />
      ) : (
        <div className="space-y-4">
          {tasks.map((task) => (
            <TaskActionPanel
              key={task.id}
              task={task}
              currentUserId={currentUserId}
              userDepartmentIds={userDepartmentIds}
              isApprovalAuthority={isApprovalAuthority}
              isClerkOrBgh={isClerkOrBgh}
              onUpdated={loadTasks}
            />
          ))}
        </div>
      )}
    </div>
  );
}
