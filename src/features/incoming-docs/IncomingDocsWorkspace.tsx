"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Calendar,
  FileText,
  Flame,
  Inbox,
  Lock,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { DateInputVN } from "@/components/common/DateInputVN";
import { EmptyState } from "@/components/common/EmptyState";
import {
  PaginationBar,
  type PaginationMeta,
} from "@/components/common/PaginationBar";
import { StatusBadge } from "@/components/common/StatusBadge";
import { WorkspaceSkeleton } from "@/components/common/WorkspaceSkeleton";
import {
  CONFIDENTIALITY_LEVELS,
  INCOMING_STATUS_LABELS,
  INCOMING_STATUS_TONES,
  INCOMING_STATUSES,
  URGENCY_LABELS,
  URGENCY_LEVELS,
  URGENCY_TONES,
} from "@/constants/statuses";
import type {
  IncomingListItem,
  IncomingListPayload,
  IncomingQuickFilter,
  IncomingStats,
} from "./incomingQueryService";
import {
  formatDateTimeVN,
  formatDateVN,
  formatDocSequence,
} from "@/utils/dateVietnam";
import { IncomingKpiGrid, type IncomingKpiKey } from "./IncomingKpiGrid";
import { IncomingQueueModal } from "./IncomingQueueModal";

interface IncomingDocsWorkspaceProps {
  canRegister: boolean;
  initialData?: IncomingListPayload | null;
}

export function IncomingDocsWorkspace({
  canRegister,
  initialData = null,
}: IncomingDocsWorkspaceProps) {
  const router = useRouter();
  const [items, setItems] = useState<IncomingListItem[]>(
    initialData?.items ?? []
  );
  const [stats, setStats] = useState<IncomingStats>(
    initialData?.stats ?? {
      urgentPending: 0,
      waitingApproval: 0,
      overduePresent: 0,
      total: 0,
    }
  );
  const [loading, setLoading] = useState(!initialData);
  const skipInitialFetchRef = useRef(Boolean(initialData));
  const [statusFilter, setStatusFilter] = useState("");
  const [urgencyFilter, setUrgencyFilter] = useState("");
  const [quickFilter, setQuickFilter] = useState<IncomingQuickFilter>("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(initialData?.pagination.page ?? 1);
  const [pageSize, setPageSize] = useState(
    initialData?.pagination.pageSize ?? 25
  );
  const [pagination, setPagination] = useState<PaginationMeta>(
    initialData?.pagination ?? {
      page: 1,
      pageSize: 25,
      totalItems: initialData?.items.length ?? 0,
      totalPages: 1,
    }
  );
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (search === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, debouncedSearch]);

  const loadDocs = useCallback(async () => {
    if (fromDate && toDate && fromDate > toDate) {
      toast.error("Từ ngày không được lớn hơn Đến ngày.");
      return;
    }
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set("status", statusFilter);
      if (urgencyFilter) qs.set("urgency", urgencyFilter);
      if (quickFilter) qs.set("quickFilter", quickFilter);
      if (debouncedSearch.trim()) qs.set("search", debouncedSearch.trim());
      if (fromDate) qs.set("fromDate", fromDate);
      if (toDate) qs.set("toDate", toDate);
      qs.set("page", String(page));
      qs.set("pageSize", String(pageSize));

      const res = await fetch(`/api/incoming-docs?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tải được danh sách công văn đến.");
        return;
      }
      setItems((json.data.items ?? []) as IncomingListItem[]);
      setStats(json.data.stats as IncomingStats);
      if (json.data.pagination) {
        setPagination(json.data.pagination as PaginationMeta);
      }
    } catch {
      toast.error("Lỗi kết nối khi tải công văn đến.");
    } finally {
      setLoading(false);
    }
  }, [
    statusFilter,
    urgencyFilter,
    quickFilter,
    debouncedSearch,
    fromDate,
    toDate,
    page,
    pageSize,
  ]);

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    void loadDocs();
  }, [loadDocs]);

  const activeKpiKey: IncomingKpiKey =
    quickFilter === "URGENT_PENDING"
      ? "URGENT_PENDING"
      : quickFilter === "OVERDUE_PRESENT"
        ? "OVERDUE_PRESENT"
        : statusFilter === INCOMING_STATUSES.CHO_DUYET && !urgencyFilter
          ? "WAITING_APPROVAL"
          : !statusFilter && !urgencyFilter && !quickFilter
            ? "ALL"
            : "ALL";

  function handleSelectKpi(key: IncomingKpiKey) {
    if (key === "ALL") {
      setQuickFilter("");
      setStatusFilter("");
      setUrgencyFilter("");
      setPage(1);
      return;
    }
    if (key === "URGENT_PENDING") {
      const next = quickFilter === "URGENT_PENDING" ? "" : "URGENT_PENDING";
      setQuickFilter(next);
      setStatusFilter("");
      setUrgencyFilter("");
      setPage(1);
      return;
    }
    if (key === "WAITING_APPROVAL") {
      const nextStatus =
        statusFilter === INCOMING_STATUSES.CHO_DUYET
          ? ""
          : INCOMING_STATUSES.CHO_DUYET;
      setQuickFilter("");
      setUrgencyFilter("");
      setStatusFilter(nextStatus);
      setPage(1);
      return;
    }
    if (key === "OVERDUE_PRESENT") {
      const next = quickFilter === "OVERDUE_PRESENT" ? "" : "OVERDUE_PRESENT";
      setQuickFilter(next);
      setStatusFilter("");
      setUrgencyFilter("");
      setPage(1);
    }
  }

  const hasActiveFilters = Boolean(
    search.trim() ||
      statusFilter ||
      urgencyFilter ||
      quickFilter ||
      fromDate ||
      toDate
  );

  function handleResetFilters() {
    setSearch("");
    setDebouncedSearch("");
    setStatusFilter("");
    setUrgencyFilter("");
    setQuickFilter("");
    setFromDate("");
    setToDate("");
    setPage(1);
  }

  const urgentItems = items.filter(
    (d) =>
      d.urgency_level !== URGENCY_LEVELS.THUONG &&
      ![
        INCOMING_STATUSES.HOAN_THANH,
        INCOMING_STATUSES.CHI_DE_BIET_KET_THUC,
      ].includes(d.workflow_status as never)
  );

  return (
    <div className="space-y-6">
      <IncomingKpiGrid
        stats={stats}
        activeKey={activeKpiKey}
        onSelect={handleSelectKpi}
      />

      {urgentItems.length > 0 ? (
        <section className="rounded-2xl border border-red-200/90 bg-red-50/50 p-5 shadow-xs">
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-crimson text-white">
                <Flame className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-bold text-brand-crimson">
                Khu vực ưu tiên Khẩn / Hỏa tốc ({urgentItems.length})
              </h2>
            </div>
            <span className="text-xs font-medium text-red-700/80">
              Cần trình duyệt và xử lý ngay trong ngày
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {urgentItems.slice(0, 4).map((doc) => (
              <Link
                key={doc.id}
                href={`/cong-van-den/${doc.id}`}
                className="group flex flex-col justify-between rounded-xl border border-red-200/80 border-l-4 border-l-brand-crimson bg-white p-4 transition-all hover:border-red-300 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                      label={URGENCY_LABELS[doc.urgency_level]}
                      tone="crimson"
                    />
                    <StatusBadge
                      label={INCOMING_STATUS_LABELS[doc.workflow_status]}
                      tone={INCOMING_STATUS_TONES[doc.workflow_status]}
                    />
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-ink-muted tabular-nums">
                    {doc.incoming_number
                      ? `Số đến ${formatDocSequence(doc.incoming_number)}`
                      : "Chưa cấp số"}
                  </span>
                </div>
                <p
                  title={doc.summary}
                  className="mt-2.5 line-clamp-2 text-sm font-semibold text-ink-primary transition-colors group-hover:text-brand-navy"
                >
                  {doc.summary}
                </p>
                <p className="mt-1.5 text-xs text-ink-muted">
                  {doc.issuing_agency} • Nhận lúc{" "}
                  {formatDateTimeVN(doc.received_at)}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-60 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm số đến, ký hiệu, cơ quan, trích yếu..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-9 pl-10 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setDebouncedSearch("");
                    setPage(1);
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
              onChange={(e) => {
                setQuickFilter("");
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo trạng thái xử lý"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-ink-primary transition-colors focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(INCOMING_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={urgencyFilter}
              onChange={(e) => {
                setQuickFilter("");
                setUrgencyFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo độ khẩn"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-ink-primary transition-colors focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Tất cả độ khẩn</option>
              {Object.entries(URGENCY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-2">
              <div className="w-40">
                <DateInputVN
                  value={fromDate}
                  onChange={(val) => {
                    setFromDate(val);
                    setPage(1);
                  }}
                  placeholder="Từ dd/mm/yyyy"
                  ariaLabel="Lọc từ ngày nhận"
                  className="rounded-xl border-slate-200 py-2 text-xs"
                />
              </div>
              <span className="text-xs text-slate-400">–</span>
              <div className="w-40">
                <DateInputVN
                  value={toDate}
                  onChange={(val) => {
                    setToDate(val);
                    setPage(1);
                  }}
                  placeholder="Đến dd/mm/yyyy"
                  ariaLabel="Lọc đến ngày nhận"
                  className="rounded-xl border-slate-200 py-2 text-xs"
                />
              </div>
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

          {canRegister ? (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-brand-navy px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-navy-hover"
            >
              <Plus className="h-4 w-4" />
              <span>Tiếp nhận công văn đến</span>
            </button>
          ) : null}
        </div>
      </div>

      {loading ? (
        <WorkspaceSkeleton variant="table" count={5} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" />}
          title="Chưa có công văn đến phù hợp"
          description={
            hasActiveFilters
              ? "Không có hồ sơ nào khớp bộ lọc hiện tại. Thầy/Cô bấm 'Xóa lọc' để xem toàn bộ."
              : canRegister
                ? "Thầy/Cô bấm nút 'Tiếp nhận công văn đến' để tải lên tệp PDF/DOCX/ảnh và lập Phiếu trình."
                : "Các hồ sơ chỉ hiển thị với bộ phận sau khi Hiệu trưởng duyệt và bấm lệnh Chuyển giao."
          }
        />
      ) : (
        <>
          {/* Bảng máy tính & máy tính bảng (>= 768px) */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold tracking-wider text-ink-muted uppercase">
                  <tr>
                    <th className="px-4 py-3.5">Số đến</th>
                    <th className="px-4 py-3.5">Số ký hiệu & Cơ quan</th>
                    <th className="px-4 py-3.5">Trích yếu nội dung</th>
                    <th className="px-4 py-3.5">Độ khẩn / Mật</th>
                    <th className="px-4 py-3.5">Hạn nguồn</th>
                    <th className="px-4 py-3.5">Trạng thái</th>
                    <th className="px-4 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((doc) => {
                    const isUrgentRow =
                      doc.urgency_level !== URGENCY_LEVELS.THUONG &&
                      ![
                        INCOMING_STATUSES.HOAN_THANH,
                        INCOMING_STATUSES.CHI_DE_BIET_KET_THUC,
                      ].includes(doc.workflow_status as never);

                    return (
                      <tr
                        key={doc.id}
                        className={`transition-colors hover:bg-blue-50/35 ${
                          isUrgentRow ? "bg-red-50/25" : ""
                        }`}
                      >
                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-lg px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                              doc.incoming_number
                                ? "bg-blue-50 text-brand-navy"
                                : "bg-slate-100 text-ink-muted"
                            }`}
                          >
                            {doc.incoming_number
                              ? formatDocSequence(doc.incoming_number)
                              : "Hàng đợi"}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <p className="font-semibold text-ink-primary">
                            {doc.official_symbol || "Chưa có ký hiệu"}
                          </p>
                          <p className="mt-0.5 text-xs text-ink-muted">
                            {doc.issuing_agency}
                          </p>
                        </td>
                        <td className="max-w-md px-4 py-3.5 align-top">
                          <Link
                            href={`/cong-van-den/${doc.id}`}
                            title={doc.summary}
                            className="line-clamp-2 font-medium text-ink-primary transition-colors hover:text-brand-navy hover:underline"
                          >
                            {doc.summary}
                          </Link>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                            {doc.primary_file ? (
                              <span
                                title={doc.primary_file.original_filename}
                                className="inline-flex max-w-[240px] items-center gap-1 truncate text-brand-sky"
                              >
                                <FileText className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">
                                  {doc.primary_file.original_filename}
                                </span>
                              </span>
                            ) : null}
                            {doc.missing_appendix_flag ? (
                              <StatusBadge label="Thiếu phụ lục" tone="amber" />
                            ) : null}
                            {doc.duplicate_suspected_of_id ? (
                              <StatusBadge
                                label="Đã xử lý nghi trùng"
                                tone="slate"
                              />
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge
                              label={URGENCY_LABELS[doc.urgency_level]}
                              tone={URGENCY_TONES[doc.urgency_level]}
                            />
                            {doc.confidentiality_level !==
                            CONFIDENTIALITY_LEVELS.THUONG ? (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-crimson">
                                <Lock className="h-3.5 w-3.5" />
                                <span>Khóa AI (Mật)</span>
                              </span>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top text-xs text-ink-muted whitespace-nowrap tabular-nums">
                          {doc.source_deadline_date
                            ? formatDateVN(doc.source_deadline_date)
                            : doc.source_deadline_text || "Chưa nêu hạn"}
                        </td>
                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <StatusBadge
                            label={INCOMING_STATUS_LABELS[doc.workflow_status]}
                            tone={INCOMING_STATUS_TONES[doc.workflow_status]}
                          />
                        </td>
                        <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                          <Link
                            href={`/cong-van-den/${doc.id}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-brand-navy/25 bg-white px-3 py-1.5 text-xs font-semibold text-brand-navy transition-colors hover:border-brand-navy hover:bg-brand-navy hover:text-white"
                          >
                            <span>Mở rà soát</span>
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Thẻ xếp dọc cho điện thoại (< 768px) — không cần kéo ngang */}
          <div className="space-y-3 md:hidden">
            {items.map((doc) => {
              const isUrgentRow =
                doc.urgency_level !== URGENCY_LEVELS.THUONG &&
                ![
                  INCOMING_STATUSES.HOAN_THANH,
                  INCOMING_STATUSES.CHI_DE_BIET_KET_THUC,
                ].includes(doc.workflow_status as never);

              return (
                <div
                  key={doc.id}
                  className={`rounded-2xl border bg-white p-4 shadow-xs ${
                    isUrgentRow
                      ? "border-red-200 border-l-4 border-l-brand-crimson bg-red-50/15"
                      : "border-slate-200/90"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-lg bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-brand-navy tabular-nums">
                        {doc.incoming_number
                          ? `Số đến ${formatDocSequence(doc.incoming_number)}`
                          : "Hàng đợi"}
                      </span>
                      <StatusBadge
                        label={URGENCY_LABELS[doc.urgency_level]}
                        tone={URGENCY_TONES[doc.urgency_level]}
                      />
                    </div>
                    <StatusBadge
                      label={INCOMING_STATUS_LABELS[doc.workflow_status]}
                      tone={INCOMING_STATUS_TONES[doc.workflow_status]}
                    />
                  </div>

                  <Link
                    href={`/cong-van-den/${doc.id}`}
                    className="mt-2.5 block text-sm font-bold text-ink-primary hover:text-brand-navy"
                  >
                    {doc.summary}
                  </Link>

                  <p className="mt-1 text-xs text-ink-muted">
                    <strong className="text-ink-primary">
                      {doc.official_symbol || "Chưa có ký hiệu"}
                    </strong>{" "}
                    • {doc.issuing_agency}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    {doc.primary_file ? (
                      <span className="inline-flex max-w-full items-center gap-1 text-brand-sky">
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {doc.primary_file.original_filename}
                        </span>
                      </span>
                    ) : null}
                    {doc.confidentiality_level !==
                    CONFIDENTIALITY_LEVELS.THUONG ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-brand-crimson">
                        <Lock className="h-3.5 w-3.5" />
                        <span>Mật</span>
                      </span>
                    ) : null}
                    {doc.missing_appendix_flag ? (
                      <StatusBadge label="Thiếu phụ lục" tone="amber" />
                    ) : null}
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <span className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>
                        Hạn:{" "}
                        {doc.source_deadline_date
                          ? formatDateVN(doc.source_deadline_date)
                          : doc.source_deadline_text || "Chưa nêu"}
                      </span>
                    </span>
                    <Link
                      href={`/cong-van-den/${doc.id}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-brand-navy px-3.5 py-2 text-xs font-semibold text-white"
                    >
                      <span>Mở rà soát</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {!loading ? (
        <PaginationBar
          pagination={pagination}
          onPageChange={setPage}
          onPageSizeChange={(nextSize) => {
            setPageSize(nextSize);
            setPage(1);
          }}
          itemLabel="công văn đến"
        />
      ) : null}

      <IncomingQueueModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={(id) => router.push(`/cong-van-den/${id}`)}
      />
    </div>
  );
}
