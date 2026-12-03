"use client";

import { ArrowLeft, History, Link2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  AMENDMENT_TYPE_LABELS,
  AMENDMENT_TYPES,
  OUTGOING_DOC_TYPE_LABELS,
  OUTGOING_STATUS_LABELS,
  OUTGOING_STATUS_TONES,
  VERSION_APPROVAL_LABELS,
  VERSION_APPROVAL_STATUSES,
} from "@/constants/statuses";
import type {
  DocumentFile,
  OutgoingDispatch,
  OutgoingDocument,
  OutgoingVersion,
} from "@/types/domain.types";
import { Nd30DocumentPreview } from "./Nd30DocumentPreview";
import { OutgoingDispatchPanel } from "./OutgoingDispatchPanel";
import { OutgoingDraftEditor } from "./OutgoingDraftEditor";
import { OutgoingReviewPanel } from "./OutgoingReviewPanel";

interface OutgoingDetailPayload {
  document: OutgoingDocument;
  versions: OutgoingVersion[];
  dispatches: OutgoingDispatch[];
  files: DocumentFile[];
  amendments: Array<{
    id: string;
    official_symbol: string | null;
    title_summary: string;
    amendment_type: keyof typeof AMENDMENT_TYPE_LABELS;
    workflow_status: keyof typeof OUTGOING_STATUS_LABELS;
  }>;
  settings: {
    school_symbol_code: string;
    outgoing_numbering_mode: string;
  } | null;
}

interface OutgoingDetailWorkspaceProps {
  docId: string;
  currentUserId: string;
  isSchoolWideUser: boolean;
  canApproveDraft: boolean;
  canDispatch: boolean;
}

export function OutgoingDetailWorkspace({
  docId,
  currentUserId,
  isSchoolWideUser,
  canApproveDraft,
  canDispatch,
}: OutgoingDetailWorkspaceProps) {
  const [data, setData] = useState<OutgoingDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"EDIT" | "REVIEW" | "DISPATCH">(
    "EDIT"
  );

  const loadDetail = useCallback(
    async (selectLatest = false) => {
      setLoading(true);
      try {
        const res = await fetch(`/api/outgoing-docs/${docId}`);
        const json = await res.json();
        if (!res.ok || !json.success) {
          setErrorMsg(json.error ?? "Không tải được hồ sơ công văn đi.");
          return;
        }
        const payload = json.data as OutgoingDetailPayload;
        setData(payload);
        setErrorMsg(null);
        const latestVersionId =
          payload.document.current_version_id ?? payload.versions[0]?.id ?? null;
        setSelectedVersionId((prev) =>
          selectLatest
            ? latestVersionId
            : prev && payload.versions.some((v) => v.id === prev)
              ? prev
              : latestVersionId
        );
      } catch {
        setErrorMsg("Lỗi kết nối khi tải hồ sơ công văn đi.");
      } finally {
        setLoading(false);
      }
    },
    [docId]
  );

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Đang tải chi tiết công văn đi...
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
        <p className="font-bold">{errorMsg ?? "Không tìm thấy hồ sơ."}</p>
        <Link
          href="/cong-van-di"
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-brand-navy hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Quay lại danh sách công văn đi</span>
        </Link>
      </div>
    );
  }

  const { document: doc, versions, dispatches, files, amendments, settings } =
    data;
  const activeVersion =
    versions.find((v) => v.id === selectedVersionId) ??
    versions.find((v) => v.id === doc.current_version_id) ??
    versions[0];

  if (!activeVersion) {
    return null;
  }

  const canEdit = doc.created_by === currentUserId || isSchoolWideUser;
  const canReviewContent =
    doc.content_reviewer_id === currentUserId || canApproveDraft;
  const canReviewFormat =
    doc.format_reviewer_id === currentUserId || canDispatch || canApproveDraft;

  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/cong-van-di"
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-brand-navy"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Danh sách</span>
            </Link>
            <StatusBadge
              label={OUTGOING_DOC_TYPE_LABELS[doc.doc_type]}
              tone="sky"
            />
            <StatusBadge
              label={OUTGOING_STATUS_LABELS[doc.workflow_status]}
              tone={OUTGOING_STATUS_TONES[doc.workflow_status]}
            />
            {doc.amendment_type !== AMENDMENT_TYPES.BINH_THUONG ? (
              <StatusBadge
                label={AMENDMENT_TYPE_LABELS[doc.amendment_type]}
                tone="amber"
              />
            ) : null}
            {doc.official_symbol ? (
              <StatusBadge label={`Số: ${doc.official_symbol}`} tone="emerald" />
            ) : null}
          </div>
          <h2 className="text-base font-bold text-slate-900">
            {doc.title_summary}
          </h2>
          {doc.linked_incoming ? (
            <Link
              href={`/cong-van-den/${doc.linked_incoming.id}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-sky hover:underline"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>
                Trả lời công văn đến:{" "}
                {doc.linked_incoming.official_symbol ??
                  doc.linked_incoming.summary}
              </span>
            </Link>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-slate-400" />
          <select
            value={activeVersion.id}
            onChange={(e) => setSelectedVersionId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                Phiên bản v{v.version_number} —{" "}
                {VERSION_APPROVAL_LABELS[v.approval_status]}
                {v.id === doc.current_version_id ? " (Hiện tại)" : ""}
              </option>
            ))}
          </select>
        </div>
      </div>

      {amendments.length > 0 || doc.related_outgoing ? (
        <div className="no-print rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950">
          {doc.related_outgoing ? (
            <p>
              <strong>Văn bản gốc liên quan:</strong>{" "}
              <Link
                href={`/cong-van-di/${doc.related_outgoing.id}`}
                className="font-semibold text-brand-navy underline"
              >
                {doc.related_outgoing.official_symbol ?? "(Chưa cấp số)"} —{" "}
                {doc.related_outgoing.title_summary}
              </Link>
            </p>
          ) : null}
          {amendments.length > 0 ? (
            <p className="mt-1">
              <strong>Các văn bản đính chính / thay thế / thu hồi liên quan:</strong>{" "}
              {amendments.map((am, i) => (
                <span key={am.id}>
                  {i > 0 ? "; " : ""}
                  <Link
                    href={`/cong-van-di/${am.id}`}
                    className="font-semibold text-brand-navy underline"
                  >
                    [{AMENDMENT_TYPE_LABELS[am.amendment_type]}]{" "}
                    {am.official_symbol ?? am.title_summary}
                  </Link>
                </span>
              ))}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12 print:block">
        <div className="no-print space-y-4 lg:col-span-6">
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab("EDIT")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                activeTab === "EDIT"
                  ? "bg-brand-navy text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              1. Soạn thảo (v{activeVersion.version_number})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("REVIEW")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                activeTab === "REVIEW"
                  ? "bg-brand-navy text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              2. Rà soát & Duyệt bản thảo
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("DISPATCH")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
                activeTab === "DISPATCH"
                  ? "bg-brand-navy text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              3. Ký – Cấp số – Phát hành
            </button>
          </div>

          {activeTab === "EDIT" ? (
            <OutgoingDraftEditor
              key={activeVersion.id}
              doc={doc}
              version={activeVersion}
              files={files}
              canEdit={canEdit}
              onSaved={async (supersededNotice) => {
                await loadDetail(Boolean(supersededNotice));
                if (supersededNotice) {
                  toast.info(
                    "Hãy kiểm tra lại thể thức ở Tab 2 và trình duyệt lại phiên bản mới."
                  );
                }
              }}
            />
          ) : activeTab === "REVIEW" ? (
            <OutgoingReviewPanel
              key={`${activeVersion.id}-${activeVersion.updated_at}`}
              doc={doc}
              version={activeVersion}
              canReviewContent={canReviewContent}
              canReviewFormat={canReviewFormat}
              canApproveDraft={canApproveDraft}
              canSubmit={canEdit}
              onUpdated={loadDetail}
            />
          ) : (
            <OutgoingDispatchPanel
              doc={doc}
              version={activeVersion}
              dispatches={dispatches}
              numberingMode={
                settings?.outgoing_numbering_mode ?? "RIENG_THEO_LOAI"
              }
              canSign={canApproveDraft}
              canDispatch={canDispatch}
              onUpdated={loadDetail}
            />
          )}
        </div>

        <div className="lg:col-span-6 print:w-full">
          <Nd30DocumentPreview
            docId={doc.id}
            versionId={activeVersion.id}
            versionNumber={activeVersion.version_number}
            docType={doc.doc_type}
            officialSymbol={
              activeVersion.id === doc.approved_version_id ||
              activeVersion.id === doc.current_version_id
                ? doc.official_symbol
                : null
            }
            issuedDate={doc.issued_date}
            schoolSymbolCode={settings?.school_symbol_code ?? "THCSTH"}
            content={activeVersion.content_json}
            recipients={activeVersion.recipients_snapshot}
            isLockedVersion={
              activeVersion.approval_status ===
              VERSION_APPROVAL_STATUSES.SUPERSEDED_LOCKED
            }
          />
        </div>
      </div>
    </div>
  );
}
