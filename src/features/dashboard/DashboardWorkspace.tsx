"use client";

import {
  AlertTriangle,
  Building2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  Inbox,
  Search,
  Send,
  ShieldAlert,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ROLE_CODES, ROLE_LABELS, type RoleCode } from "@/constants/roles";
import {
  INCOMING_STATUS_LABELS,
  INCOMING_STATUS_TONES,
  NUMBERING_MODE_LABELS,
  TASK_STATUS_LABELS,
  TASK_STATUS_TONES,
  URGENCY_LABELS,
  URGENCY_LEVELS,
  type IncomingWorkflowStatus,
  type NumberingMode,
  type OutgoingWorkflowStatus,
  type TaskStatus,
  type UrgencyLevel,
} from "@/constants/statuses";
import { formatDateVN, formatDocSequence } from "@/utils/dateVietnam";

interface DashboardPayload {
  mode: "TECH_ADMIN_ONLY" | "SCHOOL_WIDE" | "DEPARTMENT";
  settings: {
    school_name?: string;
    governing_body?: string;
    school_symbol_code?: string;
    outgoing_numbering_mode?: string;
    deadline_warning_days?: number;
  } | null;
  departments: Array<{
    id: string;
    code: string;
    name: string;
    is_active: boolean;
  }>;
  adminStats?: {
    activeUsersCount: number;
    activeDepartmentsCount: number;
    activeDelegationsCount: number;
    auditLogsCount: number;
  };
  stats?: {
    urgentIncomingCount: number;
    pendingDirectiveCount: number;
    pendingDispatchCount: number;
    incomingQueueCount: number;
    pendingOutgoingApprovalCount: number;
    outgoingReadyToNumberCount: number;
    outgoingFailedCount: number;
    newTasksCount: number;
    activeTasksCount: number;
    needSupplementTasksCount: number;
    extensionPendingCount: number;
    overdueTasksCount: number;
    dueSoonTasksCount: number;
    completedTasksCount: number;
  };
  priorityIncoming?: Array<{
    id: string;
    incoming_number: number | null;
    official_symbol: string | null;
    issuing_agency: string;
    summary: string;
    urgency_level: UrgencyLevel;
    workflow_status: IncomingWorkflowStatus;
  }>;
  priorityTasks?: Array<{
    id: string;
    title: string;
    internal_deadline_date: string;
    status: TaskStatus;
  }>;
}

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
}: {
  roleCodes: RoleCode[];
  canViewBusinessDocs: boolean;
}) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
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
    void loadDashboard();
  }, [loadDashboard]);

  async function handleSearch(q: string) {
    setSearchText(q);
    if (q.trim().length < 2) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(
        `/api/search?q=${encodeURIComponent(q.trim())}`
      );
      const json = await res.json();
      if (res.ok && json.success) {
        setSearchResults(json.data as SearchResultsPayload);
      }
    } catch {
      // Giữ trạng thái hiện tại
    } finally {
      setSearching(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Đang tổng hợp số liệu điều hành theo vai trò...
      </div>
    );
  }

  const activeDepts = data.departments.filter((d) => d.is_active);
  const hiddenDepts = data.departments.filter((d) => !d.is_active);
  const isLeaderOrClerk =
    roleCodes.includes(ROLE_CODES.HIEU_TRUONG) ||
    roleCodes.includes(ROLE_CODES.PHO_HIEU_TRUONG) ||
    roleCodes.includes(ROLE_CODES.VAN_THU);

  return (
    <div className="space-y-6">
      {!canViewBusinessDocs ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand-amber" />
            <div>
              <p className="font-semibold">
                Chế độ tách quyền Quản trị kỹ thuật đang bật
              </p>
              <p className="mt-0.5 text-xs leading-relaxed">
                Tài khoản Quản trị kỹ thuật chỉ quản trị người dùng, cơ cấu và sao lưu; nội dung công văn đến/đi được khóa theo Nghiệm thu 1.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Tài khoản đang bật</p>
              <p className="mt-1 text-2xl font-bold text-brand-navy">
                {data.adminStats?.activeUsersCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Bộ phận đang hoạt động</p>
              <p className="mt-1 text-2xl font-bold text-brand-emerald">
                {data.adminStats?.activeDepartmentsCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Ủy quyền còn hiệu lực</p>
              <p className="mt-1 text-2xl font-bold text-brand-sky">
                {data.adminStats?.activeDelegationsCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Bản ghi nhật ký truy vết</p>
              <p className="mt-1 text-2xl font-bold text-slate-800">
                {data.adminStats?.auditLogsCount ?? 0}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Thanh tìm kiếm toàn văn phân quyền */}
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="relative">
              <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => void handleSearch(e.target.value)}
                placeholder="Tìm kiếm nhanh công văn đến, công văn đi hoặc đầu việc thuộc thẩm quyền của bạn..."
                className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm"
              />
            </div>

            {searching ? (
              <p className="mt-2 text-xs text-slate-500">Đang tìm kiếm theo quyền...</p>
            ) : searchResults ? (
              <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 md:grid-cols-3">
                <div>
                  <p className="mb-1.5 text-xs font-bold text-brand-navy">
                    Công văn đến ({searchResults.incoming.length})
                  </p>
                  {searchResults.incoming.length === 0 ? (
                    <p className="text-xs text-slate-400">Không có kết quả phù hợp.</p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {searchResults.incoming.map((inc) => (
                        <li key={inc.id}>
                          <Link
                            href={`/cong-van-den/${inc.id}`}
                            className="block rounded border border-slate-100 p-2 hover:bg-slate-50"
                          >
                            <p className="font-semibold text-slate-900">
                              {inc.official_symbol ??
                                (inc.incoming_number
                                  ? `Số đến ${formatDocSequence(inc.incoming_number)}`
                                  : "Hồ sơ mới")}
                            </p>
                            <p className="line-clamp-1 text-slate-600">{inc.summary}</p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-bold text-brand-navy">
                    Công văn đi ({searchResults.outgoing.length})
                  </p>
                  {searchResults.outgoing.length === 0 ? (
                    <p className="text-xs text-slate-400">Không có kết quả phù hợp.</p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {searchResults.outgoing.map((out) => (
                        <li key={out.id}>
                          <Link
                            href={`/cong-van-di/${out.id}`}
                            className="block rounded border border-slate-100 p-2 hover:bg-slate-50"
                          >
                            <p className="font-semibold text-slate-900">
                              {out.official_symbol ?? "Dự thảo chưa số"}
                            </p>
                            <p className="line-clamp-1 text-slate-600">
                              {out.title_summary}
                            </p>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-bold text-brand-navy">
                    Việc được giao ({searchResults.tasks.length})
                  </p>
                  {searchResults.tasks.length === 0 ? (
                    <p className="text-xs text-slate-400">Không có kết quả phù hợp.</p>
                  ) : (
                    <ul className="space-y-1.5 text-xs">
                      {searchResults.tasks.map((task) => (
                        <li key={task.id}>
                          <Link
                            href="/viec-duoc-giao"
                            className="block rounded border border-slate-100 p-2 hover:bg-slate-50"
                          >
                            <p className="line-clamp-1 font-semibold text-slate-900">
                              {task.title}
                            </p>
                            <p className="text-slate-500">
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
          </div>

          {/* Thẻ thống kê điều hành theo vai trò */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {isLeaderOrClerk ? (
              <>
                <Link
                  href="/cong-van-den"
                  className="rounded-xl border border-red-200 bg-white p-4 shadow-xs hover:border-red-300"
                >
                  <div className="flex items-center justify-between text-brand-crimson">
                    <span className="text-xs font-semibold">Văn bản Khẩn đang xử lý</span>
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {data.stats?.urgentIncomingCount ?? 0}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Hàng đợi & chưa trình: {data.stats?.incomingQueueCount ?? 0}
                  </p>
                </Link>

                <Link
                  href="/ho-so-cho-duyet"
                  className="rounded-xl border border-amber-200 bg-white p-4 shadow-xs hover:border-amber-300"
                >
                  <div className="flex items-center justify-between text-brand-amber">
                    <span className="text-xs font-semibold">Hồ sơ chờ duyệt chỉ đạo</span>
                    <ClipboardCheck className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {(data.stats?.pendingDirectiveCount ?? 0) +
                      (data.stats?.pendingOutgoingApprovalCount ?? 0)}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Đến: {data.stats?.pendingDirectiveCount ?? 0} • Đi:{" "}
                    {data.stats?.pendingOutgoingApprovalCount ?? 0}
                  </p>
                </Link>

                <Link
                  href="/cong-van-di"
                  className="rounded-xl border border-sky-200 bg-white p-4 shadow-xs hover:border-sky-300"
                >
                  <div className="flex items-center justify-between text-brand-sky">
                    <span className="text-xs font-semibold">Công văn đi chờ cấp số/gửi</span>
                    <Send className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {data.stats?.outgoingReadyToNumberCount ?? 0}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Gửi thất bại cần xử lý: {data.stats?.outgoingFailedCount ?? 0}
                  </p>
                </Link>

                <Link
                  href="/viec-duoc-giao"
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs hover:border-slate-300"
                >
                  <div className="flex items-center justify-between text-brand-navy">
                    <span className="text-xs font-semibold">Nhiệm vụ quá hạn / Sắp hạn</span>
                    <Clock className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {data.stats?.overdueTasksCount ?? 0} /{" "}
                    {data.stats?.dueSoonTasksCount ?? 0}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Chờ duyệt gia hạn: {data.stats?.extensionPendingCount ?? 0}
                  </p>
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/viec-duoc-giao"
                  className="rounded-xl border border-sky-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between text-brand-sky">
                    <span className="text-xs font-semibold">Việc mới cần nhận</span>
                    <CheckSquare className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {data.stats?.newTasksCount ?? 0}
                  </p>
                </Link>

                <Link
                  href="/viec-duoc-giao"
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between text-brand-navy">
                    <span className="text-xs font-semibold">Đang thực hiện</span>
                    <Clock className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {data.stats?.activeTasksCount ?? 0}
                  </p>
                </Link>

                <Link
                  href="/viec-duoc-giao"
                  className="rounded-xl border border-red-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between text-brand-crimson">
                    <span className="text-xs font-semibold">Yêu cầu bổ sung / Quá hạn</span>
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {(data.stats?.needSupplementTasksCount ?? 0) +
                      (data.stats?.overdueTasksCount ?? 0)}
                  </p>
                </Link>

                <Link
                  href="/cong-van-di"
                  className="rounded-xl border border-emerald-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between text-brand-emerald">
                    <span className="text-xs font-semibold">Việc đã hoàn thành</span>
                    <Send className="h-4 w-4" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-slate-900">
                    {data.stats?.completedTasksCount ?? 0}
                  </p>
                </Link>
              </>
            )}
          </div>

          {/* Danh sách việc cần xử lý ưu tiên */}
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-brand-navy">
                  <Inbox className="h-4 w-4" />
                  <span>Công văn đến cần lưu ý</span>
                </h2>
                <Link
                  href="/cong-van-den"
                  className="text-xs font-semibold text-brand-sky hover:underline"
                >
                  Xem tất cả
                </Link>
              </div>
              {(data.priorityIncoming ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  Không có công văn đến nào đang chờ xử lý.
                </p>
              ) : (
                <div className="space-y-2">
                  {(data.priorityIncoming ?? []).map((doc) => (
                    <Link
                      key={doc.id}
                      href={`/cong-van-den/${doc.id}`}
                      className="flex items-start justify-between gap-3 rounded-lg border border-slate-100 p-3 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {doc.urgency_level !== URGENCY_LEVELS.THUONG ? (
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
                        <p className="mt-1 truncate text-xs font-semibold text-slate-900">
                          {doc.summary}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {doc.issuing_agency}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-bold text-brand-navy">
                  <CheckSquare className="h-4 w-4" />
                  <span>Đầu việc theo hạn xử lý</span>
                </h2>
                <Link
                  href="/viec-duoc-giao"
                  className="text-xs font-semibold text-brand-sky hover:underline"
                >
                  Xem tất cả
                </Link>
              </div>
              {(data.priorityTasks ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  Chưa có đầu việc nào đang mở.
                </p>
              ) : (
                <div className="space-y-2">
                  {(data.priorityTasks ?? []).map((task) => (
                    <Link
                      key={task.id}
                      href="/viec-duoc-giao"
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 p-3 hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {task.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Hạn nội bộ: {formatDateVN(task.internal_deadline_date)}
                        </p>
                      </div>
                      <StatusBadge
                        label={TASK_STATUS_LABELS[task.status]}
                        tone={TASK_STATUS_TONES[task.status]}
                      />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Thông tin định chuẩn đơn vị Trường THCS Tân Hải */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-brand-navy">
            <Building2 className="h-5 w-5" />
            <h2 className="text-sm font-bold">Đơn vị & Quy tắc NĐ 30</h2>
          </div>
          <p className="mt-2 text-sm font-semibold text-slate-900">
            {data.settings?.governing_body ?? "UBND XÃ TÂN HẢI"}
          </p>
          <p className="text-xs text-slate-700">
            {data.settings?.school_name ?? "Trường THCS Tân Hải"} (
            {data.settings?.school_symbol_code ?? "THCSTH"})
          </p>
          <p className="mt-2 text-xs text-slate-500">
            {data.settings?.outgoing_numbering_mode
              ? NUMBERING_MODE_LABELS[
                  data.settings.outgoing_numbering_mode as NumberingMode
                ]
              : "Mỗi loại văn bản 1 dãy số riêng từ 01"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-brand-emerald">
            <Users className="h-5 w-5" />
            <h2 className="text-sm font-bold">
              Cơ cấu bộ phận ({activeDepts.length} đang bật)
            </h2>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {activeDepts.map((dept) => (
              <StatusBadge key={dept.id} label={dept.name} tone="sky" />
            ))}
          </div>
          {hiddenDepts.length > 0 ? (
            <p className="mt-2 text-xs text-slate-500">
              Đang ẩn: {hiddenDepts.map((d) => d.name).join(", ")}
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <p className="text-sm font-bold text-brand-navy">
            Vai trò tài khoản hiện tại
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {roleCodes.map((code) => (
              <StatusBadge key={code} label={ROLE_LABELS[code]} tone="navy" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
