"use client";

import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FileWarning,
  Hash,
  PenTool,
  RefreshCw,
  Send,
  Stamp,
  UploadCloud,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  DELIVERY_MODES,
  DISPATCH_STATUSES,
  OUTGOING_STATUSES,
  VERSION_APPROVAL_STATUSES,
} from "@/constants/statuses";
import type {
  DocumentFile,
  OutgoingDispatch,
  OutgoingDocument,
  OutgoingVersion,
} from "@/types/domain.types";
import { formatDateTimeVN, formatDateVN } from "@/utils/dateVietnam";

interface OutgoingDispatchPanelProps {
  doc: OutgoingDocument;
  version: OutgoingVersion;
  dispatches: OutgoingDispatch[];
  numberingMode: string;
  canSign: boolean;
  canDispatch: boolean;
  onUpdated: () => Promise<void>;
}

export function OutgoingDispatchPanel({
  doc,
  version,
  dispatches,
  numberingMode,
  canSign,
  canDispatch,
  onUpdated,
}: OutgoingDispatchPanelProps) {
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [evidenceFiles, setEvidenceFiles] = useState<DocumentFile[]>([]);
  const [externalSigConfirmed, setExternalSigConfirmed] = useState(false);
  const [manualNumber, setManualNumber] = useState("");
  const [manualSymbol, setManualSymbol] = useState("");
  const [channel, setChannel] = useState("Trục liên thông / Email nhà trường");
  const [failureReason, setFailureReason] = useState("");

  // Khóa idempotency cố định theo phiên bản duyệt trong phiên làm việc để bấm đúp không cấp 2 số
  const numberingIdempotencyKey = useMemo(
    () => `issue-${doc.id}-${version.id}`,
    [doc.id, version.id]
  );

  const isApprovedCurrent =
    doc.approved_version_id === version.id &&
    version.approval_status === VERSION_APPROVAL_STATUSES.APPROVED;

  const activeDispatch = dispatches.find(
    (d) => d.approved_version_id === version.id
  );
  const isExternalNumbering = numberingMode === "HE_THONG_NGOAI";

  async function uploadEvidence(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("confidentiality_level", "THUONG");
      fd.append("owner_entity_type", "outgoing_documents");
      fd.append("owner_entity_id", doc.id);
      const res = await fetch("/api/files/upload", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tải lên được tệp bằng chứng.");
        return;
      }
      setEvidenceFiles((prev) => [...prev, json.data.file as DocumentFile]);
      toast.success("Đã tải tệp bằng chứng ký/đóng dấu/gửi.");
    } catch {
      toast.error("Lỗi kết nối khi tải tệp.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function callDispatch(payload: Record<string, unknown>, okMsg: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/outgoing-docs/${doc.id}/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, version_id: version.id }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Thao tác phát hành thất bại.");
        return;
      }
      toast.success(okMsg);
      setFailureReason("");
      await onUpdated();
    } catch {
      toast.error("Lỗi kết nối khi thao tác phát hành.");
    } finally {
      setBusy(false);
    }
  }

  if (!isApprovedCurrent) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              Phiên bản v{version.version_number} chưa đủ điều kiện ký & phát hành
            </p>
            <p className="mt-1 text-xs">
              {version.approval_status === VERSION_APPROVAL_STATUSES.SUPERSEDED_LOCKED
                ? "Phiên bản này đã bị khóa cứng do có bản chỉnh sửa mới hơn. Mọi lệnh ký/cấp số/phát hành trên phiên bản này đều bị từ chối."
                : "Vui lòng hoàn tất rà soát và được Hiệu trưởng/người được ủy quyền duyệt bản thảo trước khi thực hiện ký, cấp số và phát hành."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const isSigned = Boolean(activeDispatch?.signed_at);
  const isNumbered = doc.official_number !== null;
  const isSealed = Boolean(activeDispatch?.sealed_at);
  const isSent = doc.workflow_status === OUTGOING_STATUSES.DA_PHAT_HANH;
  const isFailed = doc.workflow_status === OUTGOING_STATUSES.GUI_THAT_BAI;
  const isArchived = doc.workflow_status === OUTGOING_STATUSES.DA_LUU;

  return (
    <div className="space-y-4 text-sm">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="font-bold text-brand-navy">
              Quy trình Ký – Cấp số – Đóng dấu – Phát hành (v{version.version_number})
            </h3>
            <p className="text-xs text-slate-500">
              Luồng:{" "}
              <strong>
                {doc.delivery_mode === DELIVERY_MODES.GIAY
                  ? "Bản giấy (Ký tay -> Cấp số -> Đóng dấu -> Gửi)"
                  : "Bản điện tử (Đối chiếu ký số -> Cấp số -> Phát hành)"}
              </strong>
            </p>
          </div>
          {doc.official_symbol ? (
            <StatusBadge label={`Số: ${doc.official_symbol}`} tone="emerald" />
          ) : null}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100">
            <UploadCloud className="h-3.5 w-3.5" />
            <span>
              {uploading ? "Đang tải..." : "Đính kèm tệp scan/ký số/bằng chứng gửi"}
            </span>
            <input
              type="file"
              accept=".pdf,.docx,.png,.jpg,.jpeg"
              className="hidden"
              onChange={(e) => void uploadEvidence(e)}
            />
          </label>
          <span className="text-slate-600">
            Đã tải trong phiên: {evidenceFiles.length} tệp • Đã lưu hồ sơ:{" "}
            {activeDispatch?.evidence_file_ids?.length ?? 0} tệp
          </span>
        </div>

        <div className="mt-4 space-y-3">
          {/* Bước 1: Ký ban hành */}
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-slate-900">
                Bước 1. Xác nhận Ký ban hành
              </p>
              {isSigned ? (
                <StatusBadge
                  label={`Đã ký (${formatDateTimeVN(activeDispatch?.signed_at)})`}
                  tone="emerald"
                />
              ) : (
                <StatusBadge label="Chưa ký" tone="amber" />
              )}
            </div>
            {!isSigned && (canSign || canDispatch) ? (
              <div className="mt-3 space-y-2 text-xs">
                {doc.delivery_mode === DELIVERY_MODES.DIEN_TU ? (
                  <label className="flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={externalSigConfirmed}
                      onChange={(e) => setExternalSigConfirmed(e.target.checked)}
                      className="accent-brand-navy"
                    />
                    <span>
                      Xác nhận đã đối chiếu chữ ký số hợp lệ trên kênh trường / bản PDF ký số đính kèm
                    </span>
                  </label>
                ) : (
                  <p className="text-slate-600">
                    Theo Điều 15 NĐ 30, văn bản giấy phải có chữ ký trực tiếp của người có thẩm quyền trước khi cấp số.
                  </p>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void callDispatch(
                      {
                        action: "CONFIRM_SIGN",
                        signing_method:
                          doc.delivery_mode === DELIVERY_MODES.GIAY
                            ? "KY_GIAY"
                            : "KY_SO_NGOAI_HE_THONG",
                        evidence_file_ids: evidenceFiles.map((f) => f.id),
                        has_external_signature_confirmation: externalSigConfirmed,
                      },
                      "Đã ghi nhận xác nhận ký ban hành."
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-3.5 py-2 font-semibold text-white hover:bg-brand-navy-hover"
                >
                  <PenTool className="h-3.5 w-3.5" />
                  <span>
                    {doc.delivery_mode === DELIVERY_MODES.GIAY
                      ? "Xác nhận đã ký giấy"
                      : "Xác nhận đã ký số"}
                  </span>
                </button>
              </div>
            ) : null}
          </div>

          {/* Bước 2: Cấp số nguyên tử */}
          <div className="rounded-lg border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-slate-900">
                Bước 2. Cấp số & Ngày ban hành (Chống trùng lặp 01–09)
              </p>
              {isNumbered ? (
                <StatusBadge
                  label={`${doc.official_symbol} • ${formatDateVN(doc.issued_date)}`}
                  tone="emerald"
                />
              ) : (
                <StatusBadge label="Chưa cấp số" tone="slate" />
              )}
            </div>

            {!isNumbered && canDispatch ? (
              <div className="mt-3 space-y-2.5 text-xs">
                {isExternalNumbering ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="number"
                      min={1}
                      value={manualNumber}
                      onChange={(e) => setManualNumber(e.target.value)}
                      placeholder="Số lấy từ hệ thống ngoài *"
                      className="rounded-lg border border-slate-300 px-3 py-1.5"
                    />
                    <input
                      type="text"
                      value={manualSymbol}
                      onChange={(e) => setManualSymbol(e.target.value)}
                      placeholder="Ký hiệu đầy đủ (tùy chọn)"
                      className="rounded-lg border border-slate-300 px-3 py-1.5"
                    />
                  </div>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void callDispatch(
                      {
                        action: "ISSUE_NUMBER",
                        idempotency_key: numberingIdempotencyKey,
                        manual_number: manualNumber ? Number(manualNumber) : null,
                        manual_symbol: manualSymbol.trim() || null,
                      },
                      "Đã cấp số & ngày ban hành thành công."
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-sky px-3.5 py-2 font-semibold text-white hover:bg-sky-700"
                >
                  <Hash className="h-3.5 w-3.5" />
                  <span>Cấp số văn bản đi</span>
                </button>
              </div>
            ) : null}
          </div>

          {/* Bước 3: Đóng dấu (bản giấy) */}
          {doc.delivery_mode === DELIVERY_MODES.GIAY && isNumbered ? (
            <div className="rounded-lg border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">
                  Bước 3. Đóng dấu cơ quan
                </p>
                {isSealed ? (
                  <StatusBadge
                    label={`Đã đóng dấu (${formatDateTimeVN(activeDispatch?.sealed_at)})`}
                    tone="emerald"
                  />
                ) : (
                  <StatusBadge label="Chờ đóng dấu" tone="amber" />
                )}
              </div>
              {!isSealed && canDispatch ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void callDispatch(
                      {
                        action: "MARK_SEALED",
                        evidence_file_ids: evidenceFiles.map((f) => f.id),
                      },
                      "Đã ghi nhận đóng dấu ban hành."
                    )
                  }
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-brand-navy/30 px-3.5 py-2 text-xs font-semibold text-brand-navy hover:bg-brand-navy/5"
                >
                  <Stamp className="h-3.5 w-3.5" />
                  <span>Xác nhận đã đóng dấu</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {/* Bước 4: Phát hành / Gửi thất bại / Lưu */}
          {isNumbered ? (
            <div className="rounded-lg border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">
                  Bước {doc.delivery_mode === DELIVERY_MODES.GIAY ? "4" : "3"}. Phát hành & Lưu hồ sơ
                </p>
                {isArchived ? (
                  <StatusBadge label="Đã lưu hồ sơ" tone="emerald" />
                ) : isSent ? (
                  <StatusBadge label="Đã phát hành" tone="emerald" />
                ) : isFailed ||
                  activeDispatch?.dispatch_status ===
                    DISPATCH_STATUSES.GUI_THAT_BAI ? (
                  <StatusBadge label="Gửi thất bại" tone="crimson" />
                ) : (
                  <StatusBadge label="Chưa gửi" tone="slate" />
                )}
              </div>

              {isFailed && activeDispatch?.failure_reason ? (
                <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  <p className="font-bold">
                    Lần gửi trước thất bại: {activeDispatch.failure_reason}
                  </p>
                  <p className="mt-0.5">
                    Số văn bản <strong>{doc.official_symbol}</strong> vẫn được giữ nguyên; bấm &ldquo;Gửi lại&rdquo; bên dưới sau khi khắc phục.
                  </p>
                </div>
              ) : null}

              {!isArchived && canDispatch ? (
                <div className="mt-3 space-y-3 text-xs">
                  {!isSent ? (
                    <>
                      <input
                        type="text"
                        value={channel}
                        onChange={(e) => setChannel(e.target.value)}
                        placeholder="Kênh phát hành (Email, Trục liên thông, Bưu điện...)"
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void callDispatch(
                              {
                                action: isFailed ? "RETRY_DISPATCH" : "DISPATCH_SEND",
                                dispatch_channel: channel,
                                evidence_file_ids: evidenceFiles.map((f) => f.id),
                              },
                              isFailed
                                ? "Đã gửi lại văn bản (giữ nguyên số cũ)."
                                : "Đã ghi nhận phát hành văn bản đi."
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-brand-emerald px-3.5 py-2 font-semibold text-white hover:bg-emerald-800"
                        >
                          {isFailed ? (
                            <RefreshCw className="h-3.5 w-3.5" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {isFailed
                              ? "Gửi lại (giữ nguyên số)"
                              : "Xác nhận đã phát hành"}
                          </span>
                        </button>
                      </div>

                      <div className="flex flex-col gap-2 border-t border-slate-100 pt-2.5 sm:flex-row">
                        <input
                          type="text"
                          value={failureReason}
                          onChange={(e) => setFailureReason(e.target.value)}
                          placeholder="Nếu gửi lỗi, nhập lý do (VD: sai địa chỉ email nhận)..."
                          className="flex-1 rounded-lg border border-red-200 px-3 py-1.5"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void callDispatch(
                              {
                                action: "MARK_SEND_FAILED",
                                dispatch_channel: channel,
                                failure_reason: failureReason,
                              },
                              "Đã ghi nhận trạng thái Gửi thất bại."
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 px-3 py-1.5 font-semibold text-brand-crimson hover:bg-red-50"
                        >
                          <FileWarning className="h-3.5 w-3.5" />
                          <span>Ghi nhận gửi thất bại</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void callDispatch(
                          { action: "ARCHIVE" },
                          "Đã đưa văn bản vào mục Đã lưu hồ sơ."
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-3.5 py-2 font-semibold text-white hover:bg-brand-navy-hover"
                    >
                      <Archive className="h-3.5 w-3.5" />
                      <span>Hoàn tất & Lưu hồ sơ</span>
                    </button>
                  )}
                </div>
              ) : isArchived ? (
                <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Hồ sơ đã phát hành qua kênh: {activeDispatch?.dispatch_channel ?? "—"}</span>
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      {isNumbered ? (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
          <p className="font-bold text-slate-800">
            Xử lý sau ban hành (Điều 18–19 NĐ 30):
          </p>
          <p className="mt-0.5 text-slate-500">
            Nếu phát hiện sai sót sau khi đã cấp số/phát hành, tạo văn bản liên kết mới thay vì sửa đè bản gốc:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href={`/cong-van-di?amend=DINH_CHINH&relatedId=${doc.id}`}
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100"
            >
              + Tạo văn bản Đính chính
            </Link>
            <Link
              href={`/cong-van-di?amend=THAY_THE&relatedId=${doc.id}`}
              className="rounded-lg border border-sky-300 bg-sky-50 px-3 py-1.5 font-semibold text-sky-900 hover:bg-sky-100"
            >
              + Tạo văn bản Thay thế
            </Link>
            <Link
              href={`/cong-van-di?amend=THU_HOI&relatedId=${doc.id}`}
              className="rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 font-semibold text-red-900 hover:bg-red-100"
            >
              + Tạo văn bản Thu hồi
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
