"use client";

import {
  ArrowUpRight,
  FilePlus2,
  Link2,
  RotateCcw,
  Search,
  Send,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/EmptyState";
import {
  PaginationBar,
  type PaginationMeta,
} from "@/components/common/PaginationBar";
import { StatusBadge } from "@/components/common/StatusBadge";
import { WorkspaceSkeleton } from "@/components/common/WorkspaceSkeleton";
import {
  AMENDMENT_TYPE_LABELS,
  AMENDMENT_TYPES,
  DELIVERY_MODES,
  OUTGOING_DOC_TYPE_LABELS,
  OUTGOING_STATUS_LABELS,
  OUTGOING_STATUS_TONES,
  type AmendmentType,
} from "@/constants/statuses";
import type { OutgoingDocument } from "@/types/domain.types";
import { formatDateVN } from "@/utils/dateVietnam";
import {
  OutgoingCreateModal,
  type OutgoingMetadataPayload,
} from "./OutgoingCreateModal";
import { OutgoingKpiGrid, type OutgoingKpiKey } from "./OutgoingKpiGrid";
import type {
  OutgoingListPagePayload,
  OutgoingQuickGroup,
  OutgoingStats,
} from "./outgoingQueryService";

const EMPTY_OUTGOING_STATS: OutgoingStats = {
  total: 0,
  draftOrReturned: 0,
  waitingReviewOrApprove: 0,
  issued: 0,
};

export function OutgoingDocsWorkspace({
  initialData = null,
}: {
  initialData?: OutgoingListPagePayload | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromIncoming = searchParams.get("fromIncoming");
  const taskId = searchParams.get("taskId");
  const amendParam = searchParams.get("amend") as AmendmentType | null;
  const relatedIdParam = searchParams.get("relatedId");

  const [docs, setDocs] = useState<OutgoingDocument[]>(
    initialData?.documents ?? []
  );
  const [stats, setStats] = useState<OutgoingStats>(
    initialData?.stats ?? EMPTY_OUTGOING_STATS
  );
  const [loading, setLoading] = useState(initialData === null);
  const skipInitialFetchRef = useRef(initialData !== null);
  const [statusFilter, setStatusFilter] = useState("");
  const [quickGroup, setQuickGroup] = useState<OutgoingQuickGroup>("");
  const [docTypeFilter, setDocTypeFilter] = useState("");
  const [searchText, setSearchText] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(initialData?.pagination.page ?? 1);
  const [pageSize, setPageSize] = useState(
    initialData?.pagination.pageSize ?? 25
  );
  const [pagination, setPagination] = useState<PaginationMeta>(
    initialData?.pagination ?? {
      page: 1,
      pageSize: 25,
      totalItems: initialData?.documents.length ?? 0,
      totalPages: 1,
    }
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [metadata, setMetadata] = useState<OutgoingMetadataPayload | null>(null);

  useEffect(() => {
    if (searchText === debouncedSearch) return;
    const timer = setTimeout(() => {
      setDebouncedSearch(searchText);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText, debouncedSearch]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set("status", statusFilter);
      if (quickGroup) qs.set("quickGroup", quickGroup);
      if (docTypeFilter) qs.set("doc_type", docTypeFilter);
      if (debouncedSearch.trim()) qs.set("q", debouncedSearch.trim());
      qs.set("page", String(page));
      qs.set("pageSize", String(pageSize));

      const res = await fetch(`/api/outgoing-docs?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tải được danh sách công văn đi.");
        return;
      }
      setDocs((json.data.documents ?? []) as OutgoingDocument[]);
      if (json.data.stats) {
        setStats(json.data.stats as OutgoingStats);
      }
      if (json.data.pagination) {
        setPagination(json.data.pagination as PaginationMeta);
      }
    } catch {
      toast.error("Lỗi kết nối khi tải danh sách công văn đi.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, quickGroup, docTypeFilter, debouncedSearch, page, pageSize]);

  const loadMetadata = useCallback(
    async (openAfterLoad = false) => {
      try {
        const qs = new URLSearchParams();
        if (fromIncoming) qs.set("fromIncoming", fromIncoming);
        if (taskId) qs.set("taskId", taskId);
        const res = await fetch(`/api/outgoing-docs/templates?${qs.toString()}`);
        const json = await res.json();
        if (res.ok && json.success) {
          setMetadata(json.data as OutgoingMetadataPayload);
          if (openAfterLoad) setModalOpen(true);
        } else {
          toast.error(json.error ?? "Không tải được danh mục mẫu NĐ 30.");
        }
      } catch {
        toast.error("Lỗi kết nối khi tải mẫu văn bản.");
      }
    },
    [fromIncoming, taskId]
  );

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    void loadList();
  }, [loadList]);

  useEffect(() => {
    if (fromIncoming || relatedIdParam) {
      void loadMetadata(true);
    }
  }, [fromIncoming, relatedIdParam, loadMetadata]);

  async function handleOpenCreate() {
    if (!metadata) {
      await loadMetadata(true);
    } else {
      setModalOpen(true);
    }
  }

  const activeKpiKey: OutgoingKpiKey = quickGroup ? quickGroup : "ALL";

  function handleSelectKpi(key: OutgoingKpiKey) {
    if (key === "ALL") {
      setQuickGroup("");
      setStatusFilter("");
      setPage(1);
      return;
    }
    const nextGroup: OutgoingQuickGroup = quickGroup === key ? "" : key;
    setQuickGroup(nextGroup);
    setStatusFilter("");
    setPage(1);
  }

  const hasActiveFilters = Boolean(
    searchText.trim() || statusFilter || quickGroup || docTypeFilter
  );

  function handleResetFilters() {
    setSearchText("");
    setDebouncedSearch("");
    setDocTypeFilter("");
    setStatusFilter("");
    setQuickGroup("");
    setPage(1);
  }

  return (
    <div className="space-y-6">
      <OutgoingKpiGrid
        stats={stats}
        activeKey={activeKpiKey}
        onSelect={handleSelectKpi}
      />

      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Tìm theo số ký hiệu hoặc trích yếu công văn đi..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-9 pl-10 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
              {searchText ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText("");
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
              value={docTypeFilter}
              onChange={(e) => {
                setDocTypeFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo loại văn bản"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-ink-primary transition-colors focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Tất cả loại văn bản</option>
              {Object.entries(OUTGOING_DOC_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setQuickGroup("");
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo trạng thái"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-ink-primary transition-colors focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">Tất cả trạng thái</option>
              {Object.entries(OUTGOING_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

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

          <button
            type="button"
            onClick={() => void handleOpenCreate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-navy px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-navy-hover"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Soạn công văn đi mới</span>
          </button>
        </div>
      </div>

      {loading ? (
        <WorkspaceSkeleton variant="table" count={5} />
      ) : docs.length === 0 ? (
        <EmptyState
          icon={<Send className="h-6 w-6" />}
          title="Chưa có hồ sơ công văn đi nào"
          description={
            hasActiveFilters
              ? "Không có hồ sơ nào khớp bộ lọc hiện tại. Thầy/Cô bấm 'Xóa lọc' để xem toàn bộ."
              : 'Bấm "Soạn công văn đi mới" hoặc tạo trực tiếp từ nút "Tạo công văn / báo cáo trả lời" trong Việc được giao.'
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
                    <th className="px-4 py-3.5">Số / Ký hiệu</th>
                    <th className="px-4 py-3.5">Loại & Trích yếu</th>
                    <th className="px-4 py-3.5">Phiên bản & Luồng</th>
                    <th className="px-4 py-3.5">Trạng thái</th>
                    <th className="px-4 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {docs.map((doc) => (
                    <tr
                      key={doc.id}
                      className="transition-colors hover:bg-blue-50/35"
                    >
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-lg px-2 py-0.5 font-mono text-xs font-bold ${
                            doc.official_symbol
                              ? "bg-blue-50 text-brand-navy"
                              : "bg-slate-100 text-ink-muted"
                          }`}
                        >
                          {doc.official_symbol ?? "Chưa cấp số"}
                        </span>
                        <p className="mt-1 text-xs text-ink-muted tabular-nums">
                          {doc.issued_date
                            ? `Ngày BH: ${formatDateVN(doc.issued_date)}`
                            : `Tạo: ${formatDateVN(doc.created_at)}`}
                        </p>
                      </td>
                      <td className="max-w-lg px-4 py-3.5 align-top">
                        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                          <StatusBadge
                            label={OUTGOING_DOC_TYPE_LABELS[doc.doc_type]}
                            tone="sky"
                          />
                          {doc.amendment_type !== AMENDMENT_TYPES.BINH_THUONG ? (
                            <StatusBadge
                              label={AMENDMENT_TYPE_LABELS[doc.amendment_type]}
                              tone="amber"
                            />
                          ) : null}
                        </div>
                        <Link
                          href={`/cong-van-di/${doc.id}`}
                          title={doc.title_summary}
                          className="line-clamp-2 font-semibold text-ink-primary transition-colors hover:text-brand-navy hover:underline"
                        >
                          {doc.title_summary}
                        </Link>
                        {doc.linked_incoming ? (
                          <p
                            title={
                              doc.linked_incoming.official_symbol ??
                              doc.linked_incoming.summary
                            }
                            className="mt-1 inline-flex max-w-full items-center gap-1 text-xs text-ink-muted"
                          >
                            <Link2 className="h-3 w-3 shrink-0 text-brand-sky" />
                            <span className="truncate">
                              Trả lời CV đến:{" "}
                              {doc.linked_incoming.official_symbol ??
                                doc.linked_incoming.summary}
                            </span>
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3.5 align-top text-xs text-ink-muted whitespace-nowrap">
                        <p className="font-semibold text-ink-primary">
                          Phiên bản v{doc.current_version?.version_number ?? 1}
                        </p>
                        <p className="mt-0.5">
                          {doc.delivery_mode === DELIVERY_MODES.GIAY
                            ? "Bản giấy"
                            : "Bản điện tử"}
                        </p>
                        <p className="mt-0.5 text-ink-muted">
                          Soạn: {doc.creator?.full_name ?? "Cán bộ"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <StatusBadge
                          label={OUTGOING_STATUS_LABELS[doc.workflow_status]}
                          tone={OUTGOING_STATUS_TONES[doc.workflow_status]}
                        />
                      </td>
                      <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                        <Link
                          href={`/cong-van-di/${doc.id}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-brand-navy/25 bg-white px-3 py-1.5 text-xs font-semibold text-brand-navy transition-colors hover:border-brand-navy hover:bg-brand-navy hover:text-white"
                        >
                          <span>Mở xử lý</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Thẻ xếp dọc cho điện thoại (< 768px) — không cần kéo ngang */}
          <div className="space-y-3 md:hidden">
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-lg px-2 py-0.5 font-mono text-xs font-bold ${
                        doc.official_symbol
                          ? "bg-blue-50 text-brand-navy"
                          : "bg-slate-100 text-ink-muted"
                      }`}
                    >
                      {doc.official_symbol ?? "Chưa cấp số"}
                    </span>
                    <StatusBadge
                      label={OUTGOING_DOC_TYPE_LABELS[doc.doc_type]}
                      tone="sky"
                    />
                  </div>
                  <StatusBadge
                    label={OUTGOING_STATUS_LABELS[doc.workflow_status]}
                    tone={OUTGOING_STATUS_TONES[doc.workflow_status]}
                  />
                </div>

                <Link
                  href={`/cong-van-di/${doc.id}`}
                  className="mt-2.5 block text-sm font-bold text-ink-primary hover:text-brand-navy"
                >
                  {doc.title_summary}
                </Link>

                {doc.linked_incoming ? (
                  <p className="mt-1 inline-flex max-w-full items-center gap-1 text-xs text-ink-muted">
                    <Link2 className="h-3 w-3 shrink-0 text-brand-sky" />
                    <span className="truncate">
                      Trả lời:{" "}
                      {doc.linked_incoming.official_symbol ??
                        doc.linked_incoming.summary}
                    </span>
                  </p>
                ) : null}

                <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="text-xs text-ink-muted">
                    <p className="font-semibold text-ink-primary">
                      v{doc.current_version?.version_number ?? 1} •{" "}
                      {doc.delivery_mode === DELIVERY_MODES.GIAY
                        ? "Bản giấy"
                        : "Bản điện tử"}
                    </p>
                    <p>
                      {doc.creator?.full_name ?? "Cán bộ"} •{" "}
                      {doc.issued_date
                        ? formatDateVN(doc.issued_date)
                        : formatDateVN(doc.created_at)}
                    </p>
                  </div>
                  <Link
                    href={`/cong-van-di/${doc.id}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-brand-navy px-3.5 py-2 text-xs font-semibold text-white"
                  >
                    <span>Mở xử lý</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ))}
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
          itemLabel="công văn đi"
        />
      ) : null}

      <OutgoingCreateModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        metadata={metadata}
        initialAmendmentType={amendParam ?? undefined}
        initialRelatedOutgoingId={relatedIdParam ?? undefined}
        onCreated={(docId) => {
          setModalOpen(false);
          router.push(`/cong-van-di/${docId}`);
        }}
      />
    </div>
  );
}
