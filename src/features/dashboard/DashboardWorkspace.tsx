"use client";

import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckSquare,
  Inbox,
  Loader2,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ROLE_CODES, type RoleCode } from "@/constants/roles";
import {
  INCOMING_STATUS_LABELS,
  INCOMING_STATUS_TONES,
  TASK_STATUS_LABELS,
  TASK_STATUS_TONES,
  URGENCY_LABELS,
  URGENCY_LEVELS,
  type IncomingWorkflowStatus,
  type OutgoingWorkflowStatus,
  type TaskStatus,
} from "@/constants/statuses";
import type { DashboardPayload } from "@/features/dashboard/dashboardQueryService";
import {
  formatDateVN,
  formatDocSequence,
  isDateOverdueVN,
} from "@/utils/dateVietnam";
import {
  DashboardAdminInfoCards,
  type DashboardCurrentUserSummary,
} from "./DashboardAdminInfoCards";
import { DashboardKpiGrid } from "./DashboardKpiGrid";

interface SearchResultsPayload {
  incoming: Array<{
    id: string;
    incoming_number: number | null;
    official_symbol: string | null;
    issuing_agency: string;
    summary: string;
    workflow_status: IncomingWorkflowStatus;
  }>;
  outgoing: Array<{
    id: string;
    official_symbol: string | null;
    title_summary: string;
    workflow_status: OutgoingWorkflowStatus;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    internal_deadline_date: string;
    status: TaskStatus;
  }>;
}

export function DashboardWorkspace({
  roleCodes,
  canViewBusinessDocs,
  initialData = null,
  currentUser,
}: {
  roleCodes: RoleCode[];
  canViewBusinessDocs: boolean;
  initialData?: DashboardPayload | null;
  currentUser?: DashboardCurrentUserSummary;
}) {
  const [data, setData] = useState<DashboardPayload | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const skipInitialFetchRef = useRef(Boolean(initialData));

  const [searchText, setSearchText] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] =
    useState<SearchResultsPayload | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/dashboard");
      const json = await res.json();
      if (res.ok && json.success) {
        setData(json.data as DashboardPayload);
      } else {
        toast.error(json.error ?? "Không tải được dữ liệu tổng quan.");
      }
    } catch {
      toast.error("Lỗi kết nối khi tải trang Tổng quan.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    void loadDashboard();
  }, [loadDashboard]);

  // Trì hoãn 300ms (debounce) để không bắn quá nhiều request khi đang gõ tìm kiếm
  useEffect(() => {
    const trimmed = searchText.trim();
    if (trimmed.length < 2) {
      setSearchResults(null);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        const json = await res.json();
        if (res.ok && json.success) {
          setSearchResults(json.data as SearchResultsPayload);
        }
      } catch {
        // Bỏ qua khi hủy request cũ
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchText]);

  if (loading || !data) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-14 rounded-2xl border border-slate-200 bg-white" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-32 rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
          <div className="h-64 rounded-2xl border border-slate-200 bg-white" />
        </div>
      </div>
    );
  }

  const isLeaderOrClerk =
    roleCodes.includes(ROLE_CODES.HIEU_TRUONG) ||
    roleCodes.includes(ROLE_CODES.PHO_HIEU_TRUONG) ||
    roleCodes.includes(ROLE_CODES.VAN_THU);

  return (
    <div className="space-y-6">
      {canViewBusinessDocs ? (
        <section
          aria-label="Tìm kiếm nhanh toàn hệ thống"
          className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs"
        >
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-4.5 w-4.5 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Tìm kiếm công văn đến, công văn đi, số ký hiệu, trích yếu hoặc đầu việc..."
              aria-label="Tìm kiếm công văn và đầu việc"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-10 pl-10 text-sm text-ink-primary transition-colors placeholder:text-slate-400 focus:border-brand-sky focus:bg-white focus:outline-none"
            />
            {searching ? (
              <Loader2 className="absolute right-3.5 h-4 w-4 animate-spin text-brand-sky" />
            ) : searchText ? (
              <button
                type="button"
                onClick={() => {
                  setSearchText("");
                  setSearchResults(null);
                }}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-3 rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          {searchResults ? (
            <div className="mt-3.5 grid gap-4 border-t border-slate-100 pt-3.5 md:grid-cols-3">
              <div>
                <p className="mb-2 text-xs font-bold text-brand-navy">
                  Công văn đến ({searchResults.incoming.length})
                </p>
                {searchResults.incoming.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Không có kết quả phù hợp.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {searchResults.incoming.map((inc) => (
                      <li key={inc.id}>
                        <Link
                          href={`/cong-van-den/${inc.id}`}
                          className="block rounded-xl border border-slate-100 p-2.5 transition-colors hover:border-brand-sky/30 hover:bg-blue-50/40"
                        >
                          <p className="font-semibold text-brand-navy">
                            {inc.official_symbol ??
                              (inc.incoming_number
                                ? `Số đến ${formatDocSequence(inc.incoming_number)}`
                                : "Hồ sơ mới")}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-ink-muted">
                            {inc.summary}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="mb-2 text-xs font-bold text-brand-navy">
                  Công văn đi ({searchResults.outgoing.length})
                </p>
                {searchResults.outgoing.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Không có kết quả phù hợp.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {searchResults.outgoing.map((out) => (
                      <li key={out.id}>
                        <Link
                          href={`/cong-van-di/${out.id}`}
                          className="block rounded-xl border border-slate-100 p-2.5 transition-colors hover:border-brand-sky/30 hover:bg-blue-50/40"
                        >
                          <p className="font-semibold text-brand-navy">
                            {out.official_symbol ?? "Dự thảo chưa cấp số"}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-ink-muted">
                            {out.title_summary}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <p className="mb-2 text-xs font-bold text-brand-navy">
                  Việc được giao ({searchResults.tasks.length})
                </p>
                {searchResults.tasks.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Không có kết quả phù hợp.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {searchResults.tasks.map((task) => (
                      <li key={task.id}>
                        <Link
                          href="/viec-duoc-giao"
                          className="block rounded-xl border border-slate-100 p-2.5 transition-colors hover:border-brand-sky/30 hover:bg-blue-50/40"
                        >
                          <p className="line-clamp-2 font-semibold text-ink-primary">
                            {task.title}
                          </p>
                          <p className="mt-0.5 text-ink-muted">
                            Hạn: {formatDateVN(task.internal_deadline_date)}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      <DashboardKpiGrid
        data={data}
        canViewBusinessDocs={canViewBusinessDocs}
        isLeaderOrClerk={isLeaderOrClerk}
      />

      {canViewBusinessDocs ? (
        <section
          aria-label="Công văn và đầu việc ưu tiên"
          className="grid gap-5 lg:grid-cols-2"
        >
          <div className="flex min-w-0 flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-brand-sky">
                  <Inbox className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-brand-navy uppercase">
                    Công văn đến cần lưu ý
                  </h2>
                  <p className="text-[11px] text-ink-muted">
                    Ưu tiên văn bản Khẩn và hồ sơ đang mở
                  </p>
                </div>
              </div>
              <Link
                href="/cong-van-den"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-brand-sky transition-colors hover:bg-blue-50"
              >
                <span>Xem tất cả</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {(data.priorityIncoming ?? []).length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
                <Inbox className="h-7 w-7 text-slate-300" />
                <p className="mt-2 text-xs font-medium text-ink-muted">
                  Hiện chưa có công văn đến nào cần lưu ý.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(data.priorityIncoming ?? []).map((doc) => {
                  const isUrgent = doc.urgency_level !== URGENCY_LEVELS.THUONG;
                  const deadlineOverdue = doc.source_deadline_date
                    ? isDateOverdueVN(doc.source_deadline_date)
                    : false;

                  return (
                    <Link
                      key={doc.id}
                      href={`/cong-van-den/${doc.id}`}
                      title={doc.summary}
                      className={`group block rounded-xl border p-3.5 transition-all hover:shadow-xs ${
                        isUrgent
                          ? "border-red-200/80 bg-red-50/20 hover:border-red-300"
                          : "border-slate-200/80 bg-white hover:border-brand-sky/40 hover:bg-blue-50/20"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isUrgent ? (
                            <StatusBadge
                              label={URGENCY_LABELS[doc.urgency_level]}
                              tone="crimson"
                            />
                          ) : null}
                          <StatusBadge
                            label={INCOMING_STATUS_LABELS[doc.workflow_status]}
                            tone={INCOMING_STATUS_TONES[doc.workflow_status]}
                          />
                        </div>
                        <span className="font-mono text-[11px] font-semibold text-brand-navy">
                          {doc.official_symbol ||
                            (doc.incoming_number
                              ? `Số đến ${formatDocSequence(doc.incoming_number)}`
                              : "Chưa cấp số")}
                        </span>
                      </div>

                      <p className="mt-2 line-clamp-2 text-sm leading-snug font-semibold text-ink-primary transition-colors group-hover:text-brand-navy">
                        {doc.summary}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5 text-slate-400" />
                          <span>{doc.issuing_agency}</span>
                        </span>
                        {doc.received_at ? (
                          <span>Nhận: {formatDateVN(doc.received_at)}</span>
                        ) : null}
                        {doc.source_deadline_date ? (
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              deadlineOverdue
                                ? "text-brand-crimson"
                                : "text-amber-700"
                            }`}
                          >
                            <CalendarClock className="h-3.5 w-3.5" />
                            <span>
                              Hạn: {formatDateVN(doc.source_deadline_date)}
                            </span>
                          </span>
                        ) : null}
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-navy/10 text-brand-navy">
                  <CheckSquare className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-brand-navy uppercase">
                    Đầu việc theo hạn xử lý
                  </h2>
                  <p className="text-[11px] text-ink-muted">
                    Đẩy việc quá hạn và sắp đến hạn lên đầu
                  </p>
                </div>
              </div>
              <Link
                href="/viec-duoc-giao"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-semibold whitespace-nowrap text-brand-sky transition-colors hover:bg-blue-50"
              >
                <span>Xem tất cả</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {(data.priorityTasks ?? []).length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
                <CheckSquare className="h-7 w-7 text-slate-300" />
                <p className="mt-2 text-xs font-medium text-ink-muted">
                  Chưa có đầu việc nào đang mở.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(data.priorityTasks ?? []).map((task) => (
                  <Link
                    key={task.id}
                    href="/viec-duoc-giao"
                    title={task.title}
                    className={`group block rounded-xl border p-3.5 transition-all hover:shadow-xs ${
                      task.is_overdue
                        ? "border-red-200 bg-red-50/35 hover:border-red-300"
                        : task.is_due_soon
                          ? "border-amber-200 bg-amber-50/30 hover:border-amber-300"
                          : "border-slate-200/80 bg-white hover:border-brand-sky/40 hover:bg-blue-50/20"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <p className="line-clamp-2 text-sm leading-snug font-semibold text-ink-primary transition-colors group-hover:text-brand-navy">
                        {task.title}
                      </p>
                      <div className="flex shrink-0 flex-wrap justify-end gap-1">
                        {task.is_overdue ? (
                          <StatusBadge label="Quá hạn" tone="crimson" />
                        ) : task.is_due_soon ? (
                          <StatusBadge label="Sắp đến hạn" tone="amber" />
                        ) : null}
                        <StatusBadge
                          label={TASK_STATUS_LABELS[task.status]}
                          tone={TASK_STATUS_TONES[task.status]}
                        />
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                      {task.lead_department_name ? (
                        <span className="inline-flex items-center gap-1 font-medium text-ink-primary">
                          <Building2 className="h-3.5 w-3.5 text-slate-400" />
                          <span>{task.lead_department_name}</span>
                        </span>
                      ) : null}
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          task.is_overdue
                            ? "text-brand-crimson"
                            : task.is_due_soon
                              ? "text-amber-700"
                              : "text-ink-muted"
                        }`}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        <span>
                          Hạn nội bộ: {formatDateVN(task.internal_deadline_date)}
                        </span>
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : null}

      <DashboardAdminInfoCards
        data={data}
        roleCodes={roleCodes}
        currentUser={currentUser}
      />
    </div>
  );
}
