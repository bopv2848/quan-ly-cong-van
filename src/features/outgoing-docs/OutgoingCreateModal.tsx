"use client";

import { FilePlus2, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  AMENDMENT_TYPE_LABELS,
  AMENDMENT_TYPES,
  DELIVERY_MODE_LABELS,
  DELIVERY_MODES,
  OUTGOING_DOC_TYPE_LABELS,
  OUTGOING_DOC_TYPES,
  type AmendmentType,
  type DeliveryMode,
  type OutgoingDocType,
} from "@/constants/statuses";
import type { DocumentTemplate } from "@/types/domain.types";
import { buildDefaultContentJson } from "@/utils/nd30FormatRules";

export interface OutgoingMetadataPayload {
  templates: DocumentTemplate[];
  settings: {
    school_name: string;
    governing_body: string;
    locality_name: string;
    school_symbol_code: string;
  };
  users: Array<{
    id: string;
    full_name: string;
    position_title: string | null;
    roles?: Array<{ role_code: string; is_active: boolean }>;
  }>;
  publishedDocs: Array<{
    id: string;
    official_symbol: string | null;
    title_summary: string;
    doc_type: string;
  }>;
  prefill: {
    linked_incoming_id: string | null;
    linked_task_id: string | null;
    incoming_summary: string | null;
    incoming_symbol: string | null;
    issuing_agency: string | null;
    task_title: string | null;
  } | null;
}

interface OutgoingCreateModalProps {
  open: boolean;
  onClose: () => void;
  metadata: OutgoingMetadataPayload | null;
  initialAmendmentType?: AmendmentType;
  initialRelatedOutgoingId?: string;
  onCreated: (docId: string) => void;
}

export function OutgoingCreateModal({
  open,
  onClose,
  metadata,
  initialAmendmentType,
  initialRelatedOutgoingId,
  onCreated,
}: OutgoingCreateModalProps) {
  const [docType, setDocType] = useState<OutgoingDocType>(
    OUTGOING_DOC_TYPES.BAO_CAO
  );
  const [titleSummary, setTitleSummary] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(
    DELIVERY_MODES.GIAY
  );
  const [amendmentType, setAmendmentType] = useState<AmendmentType>(
    initialAmendmentType ?? AMENDMENT_TYPES.BINH_THUONG
  );
  const [relatedOutgoingId, setRelatedOutgoingId] = useState(
    initialRelatedOutgoingId ?? ""
  );
  const [contentReviewerId, setContentReviewerId] = useState("");
  const [formatReviewerId, setFormatReviewerId] = useState("");
  const [approverId, setApproverId] = useState("");
  const [recipientsText, setRecipientsText] = useState(
    "Như trên;\nLưu: VT."
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !metadata) return;
    if (initialAmendmentType) {
      setAmendmentType(initialAmendmentType);
    }
    if (initialRelatedOutgoingId) {
      setRelatedOutgoingId(initialRelatedOutgoingId);
      const refDoc = metadata.publishedDocs.find(
        (d) => d.id === initialRelatedOutgoingId
      );
      if (refDoc && !titleSummary) {
        const prefix =
          initialAmendmentType === AMENDMENT_TYPES.DINH_CHINH
            ? "Đính chính "
            : initialAmendmentType === AMENDMENT_TYPES.THAY_THE
              ? "Thay thế "
              : initialAmendmentType === AMENDMENT_TYPES.THU_HOI
                ? "Thu hồi "
                : "";
        setTitleSummary(
          `${prefix}văn bản ${refDoc.official_symbol ?? ""}: ${refDoc.title_summary}`
        );
      }
    } else if (metadata.prefill && !titleSummary) {
      setDocType(OUTGOING_DOC_TYPES.BAO_CAO);
      setTitleSummary(
        `Báo cáo kết quả thực hiện ${metadata.prefill.incoming_symbol ? `văn bản ${metadata.prefill.incoming_symbol}` : metadata.prefill.incoming_summary ?? ""}`
      );
      if (metadata.prefill.issuing_agency) {
        setRecipientsText(`${metadata.prefill.issuing_agency};\nLưu: VT.`);
      }
    }

    const clerk = metadata.users.find((u) =>
      u.roles?.some((r) => r.role_code === "VAN_THU" && r.is_active)
    );
    const principal = metadata.users.find((u) =>
      u.roles?.some((r) => r.role_code === "HIEU_TRUONG" && r.is_active)
    );
    if (!formatReviewerId && clerk) setFormatReviewerId(clerk.id);
    if (!approverId && principal) setApproverId(principal.id);
    if (!contentReviewerId && principal) setContentReviewerId(principal.id);
  }, [
    open,
    metadata,
    initialAmendmentType,
    initialRelatedOutgoingId,
    titleSummary,
    formatReviewerId,
    approverId,
    contentReviewerId,
  ]);

  if (!open || !metadata) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!metadata) return;
    if (titleSummary.trim().length < 3) {
      toast.error("Vui lòng nhập trích yếu nội dung dự thảo.");
      return;
    }

    setSubmitting(true);
    try {
      const tpl = metadata.templates.find((t) => t.doc_type === docType);
      const recipients = recipientsText
        .split(/\r?\n/)
        .map((r) => r.trim())
        .filter(Boolean);

      const contentJson = buildDefaultContentJson({
        docType,
        governingBody: metadata.settings.governing_body,
        schoolName: metadata.settings.school_name,
        localityName: metadata.settings.locality_name,
        titleSummary: titleSummary.trim(),
        bodyTemplate: tpl?.body_template,
      });
      if (metadata.prefill?.issuing_agency) {
        contentJson.kinh_gui = metadata.prefill.issuing_agency;
      }
      const approverUser = metadata.users.find((u) => u.id === approverId);
      if (approverUser) {
        contentJson.signer_name = approverUser.full_name;
      }

      const res = await fetch("/api/outgoing-docs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doc_type: docType,
          title_summary: titleSummary.trim(),
          delivery_mode: deliveryMode,
          amendment_type: amendmentType,
          related_outgoing_id: relatedOutgoingId || null,
          linked_incoming_id: metadata.prefill?.linked_incoming_id ?? null,
          linked_task_id: metadata.prefill?.linked_task_id ?? null,
          content_reviewer_id: contentReviewerId || null,
          format_reviewer_id: formatReviewerId || null,
          approver_id: approverId || null,
          intended_recipients:
            recipients.length > 0 ? recipients : ["Như trên;", "Lưu: VT."],
          content_json: contentJson,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tạo được dự thảo công văn đi.");
        return;
      }
      toast.success("Đã khởi tạo dự thảo công văn đi (Phiên bản v1).");
      onCreated(json.data.document.id as string);
    } catch {
      toast.error("Lỗi kết nối khi tạo công văn đi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2 text-brand-navy">
            <FilePlus2 className="h-5 w-5" />
            <h2 className="text-base font-bold">
              Soạn dự thảo công văn đi mới (Chuẩn NĐ 30)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-sm">
          {metadata.prefill ? (
            <div className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-950">
              <strong>Liên kết hồ sơ công văn đến:</strong>{" "}
              {metadata.prefill.incoming_symbol ?? "Văn bản đến"} —{" "}
              {metadata.prefill.incoming_summary}
              {metadata.prefill.task_title ? (
                <p className="mt-0.5 text-sky-800">
                  Nhiệm vụ nguồn: {metadata.prefill.task_title}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mẫu văn bản NĐ 30 *
              </label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as OutgoingDocType)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {Object.entries(OUTGOING_DOC_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Luồng phát hành *
              </label>
              <select
                value={deliveryMode}
                onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {Object.entries(DELIVERY_MODE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tính chất văn bản
              </label>
              <select
                value={amendmentType}
                onChange={(e) =>
                  setAmendmentType(e.target.value as AmendmentType)
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {Object.entries(AMENDMENT_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {amendmentType !== AMENDMENT_TYPES.BINH_THUONG ? (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Văn bản gốc liên quan
                </label>
                <select
                  value={relatedOutgoingId}
                  onChange={(e) => setRelatedOutgoingId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Chọn văn bản đã phát hành --</option>
                  {metadata.publishedDocs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.official_symbol ?? "(Chưa số)"} — {d.title_summary}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Trích yếu nội dung *
            </label>
            <input
              type="text"
              required
              value={titleSummary}
              onChange={(e) => setTitleSummary(e.target.value)}
              placeholder="Ví dụ: V/v báo cáo kết quả tổ chức phong trào..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Người rà nội dung
              </label>
              <select
                value={contentReviewerId}
                onChange={(e) => setContentReviewerId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                <option value="">-- Chọn cán bộ --</option>
                {metadata.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Người rà thể thức
              </label>
              <select
                value={formatReviewerId}
                onChange={(e) => setFormatReviewerId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                <option value="">-- Chọn Văn thư --</option>
                {metadata.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Người duyệt / Ký
              </label>
              <select
                value={approverId}
                onChange={(e) => setApproverId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                <option value="">-- Chọn Hiệu trưởng --</option>
                {metadata.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nơi nhận dự kiến (mỗi dòng 1 nơi nhận)
            </label>
            <textarea
              rows={3}
              value={recipientsText}
              onChange={(e) => setRecipientsText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-brand-navy px-5 py-2 text-xs font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-50"
            >
              {submitting ? "Đang tạo..." : "Khởi tạo dự thảo v1"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
