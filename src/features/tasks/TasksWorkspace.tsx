"use client";

import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  CheckSquare,
  Clock,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

type UrgencyQuickFilter = "ALL" | "OVERDUE" | "DUE_SOON";

function formatStatNumber(value: number): string {
  return value > 0 && value < 10 ? `0${value}` : String(value);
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
  const [urgencyQuickFilter, setUrgencyQuickFilter] =
    useState<UrgencyQuickFilter>("ALL");
  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    if (searchText === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(searchText);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText, debouncedSearch]);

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

  const filteredTasks = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const list = tasks.filter((task) => {
      const isDone = task.status === TASK_STATUSES.HOAN_THANH;
      const isOverdue = !isDone && isDateOverdueVN(task.internal_deadline_date);
      const isDueSoon =
        !isDone && isDateDueSoonVN(task.internal_deadline_date, 2);

      if (urgencyQuickFilter === "OVERDUE" && !isOverdue) return false;
      if (urgencyQuickFilter === "DUE_SOON" && !isDueSoon) return false;

      if (q) {
        const haystack = [
          task.title,
          task.description,
          task.lead_department?.name,
          task.verifier?.full_name,
          task.incoming_document?.official_symbol,
          task.required_deliverable,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const rank = (t: TaskItem) => {
        if (t.status === TASK_STATUSES.HOAN_THANH) return 4;
        if (isDateOverdueVN(t.internal_deadline_date)) return 0;
        if (isDateDueSoonVN(t.internal_deadline_date, 2)) return 1;
        if (t.status === TASK_STATUSES.DA_CHUYEN) return 2;
        return 3;
      };
      const diff = rank(a) - rank(b);
      if (diff !== 0) return diff;
      return a.internal_deadline_date.localeCompare(b.internal_deadline_date);
    });
  }, [tasks, debouncedSearch, urgencyQuickFilter]);

  const hasActiveFilters = Boolean(
    searchText.trim() || statusFilter || urgencyQuickFilter !== "ALL"
  );

  function handleResetFilters() {
    setSearchText("");
    setDebouncedSearch("");
    setStatusFilter("");
    setUrgencyQuickFilter("ALL");
  }

  const kpiCards = [
    {
      label: "Việc mới chưa nhận",
      value: newTasksCount,
      subtitle: "Cần bấm Xác nhận nhận việc để triển khai",
      accentBar: "bg-brand-sky",
      iconWrap: "bg-sky-50 text-brand-sky",
      valueColor: newTasksCount > 0 ? "text-brand-sky" : "text-ink-primary",
      Icon: BellRing,
    },
    {
      label: "Sắp đến hạn (≤ 2 ngày)",
      value: dueSoonCount,
      subtitle: "Cần ưu tiên hoàn tất & nộp minh chứng",
      accentBar: "bg-brand-amber",
      iconWrap: "bg-amber-50 text-brand-amber",
      valueColor: dueSoonCount > 0 ? "text-amber-700" : "text-ink-primary",
      Icon: Clock,
    },
    {
      label: "Quá hạn nội bộ",
      value: overdueCount,
      subtitle:
        overdueCount > 0
          ? "Cần xử lý khẩn hoặc đề nghị gia hạn"
          : "Không có đầu việc quá hạn nội bộ",
      accentBar: overdueCount > 0 ? "bg-brand-crimson" : "bg-brand-emerald",
      iconWrap:
        overdueCount > 0
          ? "bg-red-50 text-brand-crimson"
          : "bg-emerald-50 text-brand-emerald",
      valueColor:
        overdueCount > 0 ? "text-brand-crimson" : "text-brand-emerald",
      Icon: AlertTriangle,
    },
    {
      label: "Đã nộp — Chờ nghiệm thu",
      value: waitingVerifyCount,
      subtitle: "Bộ phận đã nộp báo cáo / minh chứng",
      accentBar: "bg-brand-navy",
      iconWrap: "bg-blue-50 text-brand-navy",
      valueColor:
        waitingVerifyCount > 0 ? "text-brand-navy" : "text-ink-primary",
      Icon: CheckCircle2,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((card) => (
          <div
            key={card.label}
            className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
          >
            <div className={`absolute inset-x-0 top-0 h-1 ${card.accentBar}`} />
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-semibold leading-snug text-ink-muted">
                {card.label}
              </p>
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${card.iconWrap}`}
              >
                <card.Icon className="h-4 w-4" />
              </div>
            </div>
            <p
              className={`mt-2.5 text-3xl font-bold tracking-tight tabular-nums ${card.valueColor}`}
            >
              {formatStatNumber(card.value)}
            </p>
            <p className="mt-1.5 text-xs text-ink-muted">{card.subtitle}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm tên việc, bộ phận chủ trì, số ký hiệu văn bản..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-9 pl-10 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              {searchText ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText("");
                    setDebouncedSearch("");
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Lọc theo trạng thái nhiệm vụ"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-ink-primary transition-colors focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Tất cả trạng thái ({tasks.length})</option>
              {Object.entries(TASK_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setUrgencyQuickFilter("ALL")}
                className={`rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  urgencyQuickFilter === "ALL"
                    ? "bg-brand-navy text-white"
                    : "border border-slate-200 bg-white text-ink-muted hover:bg-slate-50"
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() =>
                  setUrgencyQuickFilter(
                    urgencyQuickFilter === "OVERDUE" ? "ALL" : "OVERDUE"
                  )
                }
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  urgencyQuickFilter === "OVERDUE"
                    ? "bg-brand-crimson text-white"
                    : overdueCount > 0
                      ? "border border-red-200 bg-red-50/80 text-brand-crimson hover:bg-red-100"
                      : "border border-slate-200 bg-white text-ink-muted hover:bg-slate-50"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Quá hạn ({overdueCount})</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setUrgencyQuickFilter(
                    urgencyQuickFilter === "DUE_SOON" ? "ALL" : "DUE_SOON"
                  )
                }
                className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                  urgencyQuickFilter === "DUE_SOON"
                    ? "bg-brand-amber text-white"
                    : dueSoonCount > 0
                      ? "border border-amber-200 bg-amber-50/80 text-amber-800 hover:bg-amber-100"
                      : "border border-slate-200 bg-white text-ink-muted hover:bg-slate-50"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                <span>Sắp hạn ({dueSoonCount})</span>
              </button>
            </div>

            {hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-ink-muted transition-colors hover:bg-slate-100 hover:text-ink-primary"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Xóa lọc</span>
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center text-sm text-ink-muted shadow-xs">
          Đang tải danh sách việc được giao...
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-6 w-6" />}
          title={
            hasActiveFilters
              ? "Không tìm thấy việc phù hợp bộ lọc"
              : "Chưa có việc được giao nào"
          }
          description={
            hasActiveFilters
              ? "Thầy/Cô bấm nút 'Xóa lọc' để xem lại toàn bộ danh sách nhiệm vụ."
              : "Các nhiệm vụ chỉ hiển thị cho Tổ chuyên môn / Liên đội / Đoàn TN sau khi Hiệu trưởng duyệt chỉ đạo và bấm lệnh Chuyển giao."
          }
        />
      ) : (
        <div className="space-y-4">
          {filteredTasks.map((task) => (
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
