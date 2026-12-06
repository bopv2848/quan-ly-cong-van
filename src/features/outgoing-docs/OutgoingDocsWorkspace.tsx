"use client";

import {
  FilePlus2,
  Link2,
  Search,
  Send,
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
import type { OutgoingListPagePayload } from "./outgoingQueryService";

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
  const [loading, setLoading] = useState(initialData === null);
  const skipInitialFetchRef = useRef(initialData !== null);
  const [statusFilter, setStatusFilter] = useState("");
  const [docTypeFilter, setDocTypeFilter] = useState("");
  const [searchText, setSearchText] = useState("");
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

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set("status", statusFilter);
      if (docTypeFilter) qs.set("doc_type", docTypeFilter);
      if (searchText.trim()) qs.set("q", searchText.trim());
      qs.set("page", String(page));
      qs.set("pageSize", String(pageSize));

      const res = await fetch(`/api/outgoing-docs?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tải được danh sách công văn đi.");
        return;
      }
      setDocs((json.data.documents ?? []) as OutgoingDocument[]);
      if (json.data.pagination) {
        setPagination(json.data.pagination as PaginationMeta);
      }
    } catch {
      toast.error("Lỗi kết nối khi tải danh sách công văn đi.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, docTypeFilter, searchText, page, pageSize]);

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

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => {
                setSearchText(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo số ký hiệu hoặc trích yếu công văn đi..."
              className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm"
            />
          </div>

          <select
            value={docTypeFilter}
            onChange={(e) => {
              setDocTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Tất cả trạng thái</option>
            {Object.entries(OUTGOING_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => void handleOpenCreate()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:bg-brand-navy-hover"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>Soạn công văn đi mới</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải danh sách công văn đi...
        </div>
      ) : docs.length === 0 ? (
        <EmptyState
          icon={<Send className="h-6 w-6" />}
          title="Chưa có hồ sơ công văn đi nào"
          description='Bấm "Soạn công văn đi mới" hoặc tạo trực tiếp từ nút "Tạo công văn / báo cáo trả lời" trong Việc được giao.'
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Số / Ký hiệu</th>
                <th className="px-4 py-3">Loại & Trích yếu</th>
                <th className="px-4 py-3">Phiên bản & Luồng</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {docs.map((doc) => (
                <tr key={doc.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 align-top">
                    <p className="font-mono text-xs font-bold text-brand-navy">
                      {doc.official_symbol ?? "Chưa cấp số"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {doc.issued_date
                        ? `Ngày BH: ${formatDateVN(doc.issued_date)}`
                        : `Tạo: ${formatDateVN(doc.created_at)}`}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="mb-1 flex flex-wrap items-center gap-1.5">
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
                      className="font-semibold text-slate-900 hover:text-brand-navy hover:underline"
                    >
                      {doc.title_summary}
                    </Link>
                    {doc.linked_incoming ? (
                      <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-500">
                        <Link2 className="h-3 w-3" />
                        <span>
                          Trả lời CV đến:{" "}
                          {doc.linked_incoming.official_symbol ??
                            doc.linked_incoming.summary}
                        </span>
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 align-top text-xs text-slate-600">
                    <p className="font-semibold text-slate-800">
                      Phiên bản v{doc.current_version?.version_number ?? 1}
                    </p>
                    <p className="mt-0.5">
                      {doc.delivery_mode === DELIVERY_MODES.GIAY
                        ? "Bản giấy"
                        : "Bản điện tử"}
                    </p>
                    <p className="mt-0.5 text-slate-500">
                      Soạn: {doc.creator?.full_name ?? "Cán bộ"}
                    </p>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <StatusBadge
                      label={OUTGOING_STATUS_LABELS[doc.workflow_status]}
                      tone={OUTGOING_STATUS_TONES[doc.workflow_status]}
                    />
                  </td>
                  <td className="px-4 py-3 text-right align-top">
                    <Link
                      href={`/cong-van-di/${doc.id}`}
                      className="inline-flex rounded-lg border border-brand-navy/30 px-3 py-1.5 text-xs font-semibold text-brand-navy hover:bg-brand-navy/5"
                    >
                      Mở xử lý
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
