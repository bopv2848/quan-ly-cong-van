"use client";

import {
  AlertTriangle,
  FilePlus2,
  FileText,
  Lock,
  Paperclip,
  Send,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import { DateInputVN } from "@/components/common/DateInputVN";
import { UploadProgressBar } from "@/components/common/UploadProgressBar";
import {
  CONFIDENTIALITY_LABELS,
  CONFIDENTIALITY_LEVELS,
  DOC_TYPE_LABELS,
  RECEIVE_CHANNEL_LABELS,
  URGENCY_LABELS,
  URGENCY_LEVELS,
  type ConfidentialityLevel,
  type IncomingDocType,
  type ReceiveChannel,
  type UrgencyLevel,
} from "@/constants/statuses";
import {
  uploadDocumentFileClient,
  type UploadProgressInfo,
} from "@/services/files/clientUploadService";
import type { DocumentFile } from "@/types/domain.types";

interface DuplicateSuspectedInfo {
  id: string;
  incoming_number: number | null;
  official_symbol: string | null;
  issuing_agency: string;
  summary: string;
  reason: string;
}

interface IncomingQueueModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (createdId: string) => void;
}

export function IncomingQueueModal({
  open,
  onClose,
  onCreated,
}: IncomingQueueModalProps) {
  const [issuingAgency, setIssuingAgency] = useState("");
  const [officialSymbol, setOfficialSymbol] = useState("");
  const [issuedDate, setIssuedDate] = useState("");
  const [docType, setDocType] = useState<IncomingDocType>("CONG_VAN");
  const [summary, setSummary] = useState("");
  const [urgencyLevel, setUrgencyLevel] = useState<UrgencyLevel>(
    URGENCY_LEVELS.THUONG
  );
  const [confidentialityLevel, setConfidentialityLevel] =
    useState<ConfidentialityLevel>(CONFIDENTIALITY_LEVELS.THUONG);
  const [receiveChannel, setReceiveChannel] = useState<ReceiveChannel>("GIAY");
  const [sourceDeadlineText, setSourceDeadlineText] = useState("");
  const [sourceDeadlineDate, setSourceDeadlineDate] = useState("");
  const [missingAppendixFlag, setMissingAppendixFlag] = useState(false);
  const [proposedDirective, setProposedDirective] = useState("");

  const [primaryFile, setPrimaryFile] = useState<DocumentFile | null>(null);
  const [appendixFiles, setAppendixFiles] = useState<DocumentFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] =
    useState<UploadProgressInfo | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [aiBlockedWarning, setAiBlockedWarning] = useState(false);

  const [duplicateSuspected, setDuplicateSuspected] =
    useState<DuplicateSuspectedInfo | null>(null);
  const [duplicateReason, setDuplicateReason] = useState("");

  if (!open) return null;

  async function uploadSingleFile(file: File): Promise<DocumentFile | null> {
    const result = await uploadDocumentFileClient({
      file,
      confidentialityLevel,
      onProgress: setUploadProgress,
    });
    if (!result.ok) {
      toast.error(result.error);
      return null;
    }
    if (result.scan?.isAiBlocked) {
      setAiBlockedWarning(true);
    }
    return result.file;
  }

  async function handleFilesChange(
    e: ChangeEvent<HTMLInputElement>,
    target: "primary" | "appendix"
  ) {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;

    setUploading(true);
    try {
      if (target === "primary") {
        const uploaded = await uploadSingleFile(selected[0]);
        if (uploaded) {
          setPrimaryFile(uploaded);
          toast.success(`Đã tải tệp chính: ${uploaded.original_filename}`);
        }
        if (selected.length > 1) {
          const extra: DocumentFile[] = [];
          for (const extraFile of selected.slice(1)) {
            const up = await uploadSingleFile(extraFile);
            if (up) extra.push(up);
          }
          if (extra.length > 0) {
            setAppendixFiles((prev) => [...prev, ...extra]);
            toast.success(`Đã tải thêm ${extra.length} tệp phụ lục.`);
          }
        }
      } else {
        const uploadedList: DocumentFile[] = [];
        for (const f of selected) {
          const up = await uploadSingleFile(f);
          if (up) uploadedList.push(up);
        }
        if (uploadedList.length > 0) {
          setAppendixFiles((prev) => [...prev, ...uploadedList]);
          toast.success(`Đã đính kèm ${uploadedList.length} phụ lục.`);
        }
      }
    } catch {
      toast.error("Lỗi kết nối khi tải tệp lên kho riêng tư.");
    } finally {
      setUploading(false);
      setUploadProgress(null);
      e.target.value = "";
    }
  }

  async function submitDocument(presentImmediately: boolean) {
    if (!issuingAgency.trim() || !summary.trim()) {
      toast.error("Cần nhập Cơ quan ban hành và Trích yếu văn bản.");
      return;
    }
    if (duplicateSuspected && !duplicateReason.trim()) {
      toast.error("Cần nhập lý do tiếp nhận hồ sơ nghi trùng.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/incoming-docs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          issuing_agency: issuingAgency.trim(),
          official_symbol: officialSymbol.trim() || null,
          issued_date: issuedDate || null,
          doc_type: docType,
          summary: summary.trim(),
          urgency_level: urgencyLevel,
          confidentiality_level: confidentialityLevel,
          receive_channel: receiveChannel,
          source_deadline_text: sourceDeadlineText.trim() || null,
          source_deadline_date: sourceDeadlineDate || null,
          missing_appendix_flag: missingAppendixFlag,
          primary_file_id: primaryFile?.id ?? null,
          appendix_file_ids: appendixFiles.map((f) => f.id),
          duplicate_resolution_reason: duplicateReason.trim() || null,
          present_immediately: presentImmediately,
          proposed_directive_content: proposedDirective.trim() || null,
        }),
      });
      const json = await res.json();

      if (res.status === 409 && json.details?.duplicate_suspected) {
        setDuplicateSuspected(
          json.details.duplicate_suspected as DuplicateSuspectedInfo
        );
        toast.warning(
          "Phát hiện văn bản nghi trùng. Vui lòng xem cảnh báo và nhập lý do nếu vẫn tiếp nhận."
        );
        return;
      }

      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tiếp nhận được công văn đến.");
        return;
      }

      toast.success(
        presentImmediately
          ? "Đã đăng ký và trình Hiệu trưởng duyệt ngay (không chờ AI)."
          : "Đã tiếp nhận công văn vào Sổ đến."
      );
      onCreated(json.data.document.id as string);
      onClose();
    } catch {
      toast.error("Lỗi kết nối khi lưu hồ sơ công văn đến.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitDocument(false);
  }

  const isUrgent = urgencyLevel !== URGENCY_LEVELS.THUONG;
  const isConfidential =
    confidentialityLevel !== CONFIDENTIALITY_LEVELS.THUONG || aiBlockedWarning;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-navy/10 text-brand-navy">
              <FilePlus2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-brand-navy">
                Tiếp nhận Công văn đến (Hàng đợi nhiều tệp)
              </h2>
              <p className="text-xs text-slate-500">
                Kiểm tra trùng SHA-256 tự động, chốt chặn độ Mật 2 lớp và ưu tiên luồng Khẩn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng hộp thoại"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4 p-6">
          {isConfidential ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-900">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand-crimson" />
              <div>
                <p className="font-semibold">
                  Chốt chặn độ Mật đang kích hoạt:
                </p>
                <p className="mt-0.5">
                  Văn bản này sẽ được đánh dấu khóa cổng gửi dữ liệu qua AI đám
                  mây. Văn thư vẫn đăng ký và lập Phiếu trình thủ công bình thường.
                </p>
              </div>
            </div>
          ) : null}

          {duplicateSuspected ? (
            <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-amber" />
                <div>
                  <p className="font-bold">
                    Cảnh báo nghi trùng hồ sơ: {duplicateSuspected.reason}
                  </p>
                  <p className="mt-1">
                    Hồ sơ cũ: Số đến{" "}
                    <strong>{duplicateSuspected.incoming_number ?? "Chưa cấp"}</strong>{" "}
                    • Ký hiệu{" "}
                    <strong>{duplicateSuspected.official_symbol ?? "—"}</strong> •{" "}
                    {duplicateSuspected.issuing_agency} — &ldquo;
                    {duplicateSuspected.summary}&rdquo;
                  </p>
                </div>
              </div>
              <div>
                <label className="mb-1 block font-semibold">
                  Lý do vẫn tiếp nhận (bắt buộc để ghi nhật ký đối chiếu):
                </label>
                <input
                  type="text"
                  value={duplicateReason}
                  onChange={(e) => setDuplicateReason(e.target.value)}
                  placeholder="Ví dụ: Bản dấu đỏ thay thế bản fax / Bản đính chính phụ lục..."
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs focus:border-brand-navy focus:outline-none"
                />
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Cơ quan ban hành *
              </label>
              <input
                type="text"
                required
                value={issuingAgency}
                onChange={(e) => setIssuingAgency(e.target.value)}
                placeholder="VD: Phòng GD&ĐT / Sở GD&ĐT Lâm Đồng / UBND Xã Tân Hải"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-navy focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Số / Ký hiệu gốc
                </label>
                <input
                  type="text"
                  value={officialSymbol}
                  onChange={(e) => setOfficialSymbol(e.target.value)}
                  placeholder="VD: 145/PGDĐT"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-navy focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ngày văn bản
                </label>
                <DateInputVN
                  value={issuedDate}
                  onChange={setIssuedDate}
                  className="py-2"
                  ariaLabel="Ngày văn bản"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Trích yếu nội dung văn bản *
            </label>
            <textarea
              required
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="VD: V/v hướng dẫn tổ chức Hội khỏe Phù Đổng và tổng hợp báo cáo chuyên môn học kỳ II..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-navy focus:outline-none"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Loại văn bản
              </label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as IncomingDocType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              >
                {Object.entries(DOC_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Độ khẩn
              </label>
              <select
                value={urgencyLevel}
                onChange={(e) => setUrgencyLevel(e.target.value as UrgencyLevel)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              >
                {Object.entries(URGENCY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Độ mật
              </label>
              <select
                value={confidentialityLevel}
                onChange={(e) =>
                  setConfidentialityLevel(e.target.value as ConfidentialityLevel)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              >
                {Object.entries(CONFIDENTIALITY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kênh tiếp nhận
              </label>
              <select
                value={receiveChannel}
                onChange={(e) =>
                  setReceiveChannel(e.target.value as ReceiveChannel)
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
              >
                {Object.entries(RECEIVE_CHANNEL_LABELS).map(([k, label]) => (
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
                Hạn xử lý theo văn bản gốc (ngày)
              </label>
              <DateInputVN
                value={sourceDeadlineDate}
                onChange={setSourceDeadlineDate}
                className="py-2"
                ariaLabel="Hạn xử lý theo văn bản gốc"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ghi chú mốc hạn nguyên văn (nếu văn bản ghi chữ)
              </label>
              <input
                type="text"
                value={sourceDeadlineText}
                onChange={(e) => setSourceDeadlineText(e.target.value)}
                placeholder="VD: Trước 16h00 thứ Sáu tuần này"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700">
                Tệp văn bản chính (PDF / DOCX / PNG / JPG • tối đa 50MB)
              </p>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-brand-navy/40 bg-white px-3 py-2.5 text-xs font-medium text-brand-navy hover:bg-brand-navy/5">
                <UploadCloud className="h-4 w-4" />
                <span>
                  {uploading
                    ? uploadProgress
                      ? `Đang tải lên (${uploadProgress.percent}%)...`
                      : "Đang tải lên..."
                    : "Chọn tệp chính (hoặc nhiều tệp)"}
                </span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.docx,.png,.jpg,.jpeg"
                  onChange={(e) => void handleFilesChange(e, "primary")}
                  className="hidden"
                />
              </label>
              {primaryFile ? (
                <div className="mt-2 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs">
                  <span className="flex items-center gap-1.5 truncate font-medium text-slate-800">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-brand-sky" />
                    <span className="truncate">{primaryFile.original_filename}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPrimaryFile(null)}
                    className="ml-2 text-slate-400 hover:text-brand-crimson"
                    title="Gỡ tệp"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : null}
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-slate-700">
                Phụ lục đính kèm ({appendixFiles.length})
              </p>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                <Paperclip className="h-4 w-4" />
                <span>Thêm các tệp phụ lục</span>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.docx,.png,.jpg,.jpeg"
                  onChange={(e) => void handleFilesChange(e, "appendix")}
                  className="hidden"
                />
              </label>
              {appendixFiles.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {appendixFiles.map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center justify-between rounded border border-slate-200 bg-white px-2.5 py-1 text-xs"
                    >
                      <span className="truncate">{f.original_filename}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAppendixFiles((prev) =>
                            prev.filter((item) => item.id !== f.id)
                          )
                        }
                        className="ml-2 text-slate-400 hover:text-brand-crimson"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>

          <UploadProgressBar progress={uploadProgress} />

          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={missingAppendixFlag}
              onChange={(e) => setMissingAppendixFlag(e.target.checked)}
            />
            <span>Đánh dấu hồ sơ hiện còn thiếu phụ lục (cần nhắc bổ sung)</span>
          </label>

          {isUrgent ? (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3.5">
              <p className="mb-1.5 text-xs font-bold text-brand-crimson">
                Luồng ưu tiên Khẩn / Hỏa tốc — Ghi nhanh đề xuất trình Hiệu trưởng (tùy chọn):
              </p>
              <input
                type="text"
                value={proposedDirective}
                onChange={(e) => setProposedDirective(e.target.value)}
                placeholder="VD: Kính trình Hiệu trưởng giao Phó Hiệu trưởng và Tổ chuyên môn xử lý gấp trong ngày..."
                className="w-full rounded-lg border border-red-200 bg-white px-3 py-2 text-xs focus:border-brand-crimson focus:outline-none"
              />
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="rounded-lg border border-brand-navy bg-white px-4 py-2 text-sm font-semibold text-brand-navy hover:bg-brand-navy/5 disabled:opacity-50"
            >
              {submitting ? "Đang lưu..." : "Đăng ký sổ đến & Rà soát"}
            </button>
            <button
              type="button"
              disabled={submitting || uploading}
              onClick={() => void submitDocument(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-crimson px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>
                {isUrgent
                  ? "Trình Khẩn ngay (không chờ AI)"
                  : "Đăng ký & Trình duyệt ngay"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
