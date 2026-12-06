"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Clock,
  FileText,
  Flame,
  Inbox,
  Lock,
  Plus,
  Search,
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
  IncomingStats,
} from "./incomingQueryService";
import { formatDateTimeVN, formatDateVN, formatDocSequence } from "@/utils/dateVietnam";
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
  const [search, setSearch] = useState("");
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
      if (search.trim()) qs.set("search", search.trim());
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
  }, [statusFilter, urgencyFilter, search, fromDate, toDate, page, pageSize]);

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    void loadDocs();
  }, [loadDocs]);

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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Tổng công văn năm nay</p>
          <p className="mt-1 text-2xl font-bold text-brand-navy">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-red-800">
              Hồ sơ Khẩn / Hỏa tốc đang xử lý
            </p>
            <Flame className="h-4 w-4 text-brand-crimson" />
          </div>
          <p className="mt-1 text-2xl font-bold text-brand-crimson">
            {stats.urgentPending}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-amber-900">
              Chờ Hiệu trưởng duyệt
            </p>
            <Clock className="h-4 w-4 text-brand-amber" />
          </div>
          <p className="mt-1 text-2xl font-bold text-brand-amber">
            {stats.waitingApproval}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-700">
              Cảnh báo chậm trình (Điều 23)
            </p>
            <AlertTriangle className="h-4 w-4 text-brand-amber" />
          </div>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {stats.overduePresent}
          </p>
        </div>
      </div>

      {urgentItems.length > 0 ? (
        <section className="rounded-xl border border-red-200 bg-red-50/60 p-4">
          <div className="mb-3 flex items-center gap-2">
            <Flame className="h-4 w-4 text-brand-crimson" />
            <h2 className="text-sm font-bold text-brand-crimson">
              Khu vực ưu tiên Khẩn / Hỏa tốc ({urgentItems.length})
            </h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {urgentItems.slice(0, 4).map((doc) => (
              <Link
                key={doc.id}
                href={`/cong-van-den/${doc.id}`}
                className="flex flex-col justify-between rounded-lg border border-red-200 bg-white p-3.5 transition-shadow hover:shadow-sm"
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
                  <span className="text-xs font-semibold text-slate-500">
                    {doc.incoming_number
                      ? `Số đến ${formatDocSequence(doc.incoming_number)}`
                      : "Chưa cấp số"}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-semibold text-slate-900">
                  {doc.summary}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {doc.issuing_agency} • Nhận lúc {formatDateTimeVN(doc.received_at)}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-60 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm số đến, ký hiệu, cơ quan, trích yếu..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm focus:border-brand-navy focus:outline-none"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
              setUrgencyFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Tất cả độ khẩn</option>
            {Object.entries(URGENCY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-44">
              <DateInputVN
                value={fromDate}
                onChange={(val) => {
                  setFromDate(val);
                  setPage(1);
                }}
                placeholder="Từ dd/mm/yyyy"
                ariaLabel="Lọc từ ngày nhận"
                className="py-2 text-xs"
              />
            </div>
            <span className="text-xs text-slate-400">–</span>
            <div className="w-44">
              <DateInputVN
                value={toDate}
                onChange={(val) => {
                  setToDate(val);
                  setPage(1);
                }}
                placeholder="Đến dd/mm/yyyy"
                ariaLabel="Lọc đến ngày nhận"
                className="py-2 text-xs"
              />
            </div>
            {fromDate || toDate ? (
              <button
                type="button"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                  setPage(1);
                }}
                className="rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Xóa ngày
              </button>
            ) : null}
          </div>
        </div>

        {canRegister ? (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-navy-hover"
          >
            <Plus className="h-4 w-4" />
            <span>Tiếp nhận công văn đến</span>
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải danh sách công văn đến...
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-6 w-6" />}
          title="Chưa có công văn đến phù hợp"
          description={
            canRegister
              ? "Thầy/Cô bấm nút 'Tiếp nhận công văn đến' để tải lên tệp PDF/DOCX/ảnh và lập Phiếu trình."
              : "Các hồ sơ chỉ hiển thị với bộ phận sau khi Hiệu trưởng duyệt và bấm lệnh Chuyển giao."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                <tr>
                  <th className="px-3 py-3">Số đến</th>
                  <th className="px-3 py-3">Số ký hiệu & Cơ quan</th>
                  <th className="px-3 py-3">Trích yếu</th>
                  <th className="px-3 py-3">Độ khẩn / Mật</th>
                  <th className="px-3 py-3">Hạn nguồn</th>
                  <th className="px-3 py-3">Trạng thái</th>
                  <th className="px-3 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-3 font-semibold text-brand-navy whitespace-nowrap">
                      {doc.incoming_number
                        ? formatDocSequence(doc.incoming_number)
                        : "Hàng đợi"}
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-slate-900">
                        {doc.official_symbol || "Chưa có ký hiệu"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {doc.issuing_agency}
                      </p>
                    </td>
                    <td className="max-w-md px-3 py-3">
                      <p className="line-clamp-2 font-medium text-slate-900">
                        {doc.summary}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {doc.primary_file ? (
                          <span className="inline-flex items-center gap-1 text-brand-sky">
                            <FileText className="h-3.5 w-3.5" />
                            <span>{doc.primary_file.original_filename}</span>
                          </span>
                        ) : null}
                        {doc.missing_appendix_flag ? (
                          <StatusBadge label="Thiếu phụ lục" tone="amber" />
                        ) : null}
                        {doc.duplicate_suspected_of_id ? (
                          <StatusBadge label="Đã xử lý nghi trùng" tone="slate" />
                        ) : null}
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="flex flex-col gap-1">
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
                    <td className="px-3 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {doc.source_deadline_date
                        ? formatDateVN(doc.source_deadline_date)
                        : doc.source_deadline_text || "Chưa nêu hạn"}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <StatusBadge
                        label={INCOMING_STATUS_LABELS[doc.workflow_status]}
                        tone={INCOMING_STATUS_TONES[doc.workflow_status]}
                      />
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <Link
                        href={`/cong-van-den/${doc.id}`}
                        className="inline-flex items-center rounded-lg border border-brand-navy/30 px-3 py-1.5 text-xs font-semibold text-brand-navy hover:bg-brand-navy hover:text-white"
                      >
                        Mở rà soát
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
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
