"use client";

import { AlertTriangle, Paperclip, Save, UploadCloud } from "lucide-react";
import { useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";
import {
  DELIVERY_MODE_LABELS,
  OUTGOING_STATUSES,
  VERSION_APPROVAL_STATUSES,
  type DeliveryMode,
} from "@/constants/statuses";
import type {
  DocumentFile,
  OutgoingContentJson,
  OutgoingDocument,
  OutgoingVersion,
} from "@/types/domain.types";

interface OutgoingDraftEditorProps {
  doc: OutgoingDocument;
  version: OutgoingVersion;
  files: DocumentFile[];
  canEdit: boolean;
  onSaved: (supersededNotice?: string) => Promise<void>;
}

const FINAL_LOCKED_STATUSES: string[] = [
  OUTGOING_STATUSES.DA_CAP_SO,
  OUTGOING_STATUSES.DA_PHAT_HANH,
  OUTGOING_STATUSES.GUI_THAT_BAI,
  OUTGOING_STATUSES.DA_LUU,
];

export function OutgoingDraftEditor({
  doc,
  version,
  files,
  canEdit,
  onSaved,
}: OutgoingDraftEditorProps) {
  const [titleSummary, setTitleSummary] = useState(doc.title_summary);
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>(
    doc.delivery_mode
  );
  const [content, setContent] = useState<OutgoingContentJson>(
    version.content_json
  );
  const [bodyText, setBodyText] = useState(
    (version.content_json.body_paragraphs ?? []).join("\n\n")
  );
  const [recipientsText, setRecipientsText] = useState(
    (version.recipients_snapshot ?? []).join("\n")
  );
  const [draftFileId, setDraftFileId] = useState<string | null>(
    version.draft_file_id
  );
  const [appendixFileIds, setAppendixFileIds] = useState<string[]>(
    version.appendix_file_ids ?? []
  );
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const isApprovedVersion =
    doc.workflow_status === OUTGOING_STATUSES.DA_DUYET_BAN_THAO ||
    doc.workflow_status === OUTGOING_STATUSES.DA_KY ||
    version.approval_status === VERSION_APPROVAL_STATUSES.APPROVED;

  const isReadOnly =
    !canEdit ||
    FINAL_LOCKED_STATUSES.includes(doc.workflow_status) ||
    version.id !== doc.current_version_id;

  async function handleUploadFile(
    e: ChangeEvent<HTMLInputElement>,
    kind: "DRAFT" | "APPENDIX"
  ) {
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
        toast.error(json.error ?? "Không tải được tệp lên.");
        return;
      }
      const uploaded = json.data.file as DocumentFile;
      if (kind === "DRAFT") {
        setDraftFileId(uploaded.id);
      } else {
        setAppendixFileIds((prev) => Array.from(new Set([...prev, uploaded.id])));
      }
      toast.success(`Đã đính kèm tệp ${uploaded.original_filename}. Nhớ bấm Lưu dự thảo.`);
    } catch {
      toast.error("Lỗi kết nối khi tải tệp.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const paragraphs = bodyText
        .split(/\r?\n\r?\n/)
        .map((p) => p.trim())
        .filter(Boolean);
      const recipients = recipientsText
        .split(/\r?\n/)
        .map((r) => r.trim())
        .filter(Boolean);

      const res = await fetch(`/api/outgoing-docs/${doc.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title_summary: titleSummary.trim(),
          delivery_mode: deliveryMode,
          intended_recipients: recipients,
          draft_file_id: draftFileId,
          appendix_file_ids: appendixFileIds,
          content_json: {
            ...content,
            body_paragraphs: paragraphs,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không lưu được bản thảo.");
        return;
      }

      if (json.data.superseded) {
        const notice = `Đã sửa bản đã duyệt v${json.data.lockedVersionNumber}: hệ thống đã khóa cứng bản cũ và tạo phiên bản mới v${json.data.version.version_number} để trình duyệt lại.`;
        toast.warning(notice);
        await onSaved(notice);
      } else {
        toast.success(`Đã lưu dự thảo phiên bản v${version.version_number}.`);
        await onSaved();
      }
    } catch {
      toast.error("Lỗi kết nối khi lưu bản thảo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-sm shadow-xs"
    >
      {isApprovedVersion && !isReadOnly ? (
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">
              Cảnh báo khóa phiên bản (Nghị định 30):
            </p>
            <p className="mt-0.5">
              Phiên bản v{version.version_number} đã được duyệt bản thảo. Nếu thầy chỉnh sửa nội dung, thay tệp, đổi phụ lục hoặc nơi nhận và bấm Lưu, hệ thống sẽ{" "}
              <strong>khóa cứng bản duyệt cũ</strong> và tự sinh phiên bản mới{" "}
              <strong>v{version.version_number + 1}</strong> yêu cầu duyệt lại.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Cơ quan chủ quản
          </label>
          <input
            type="text"
            disabled={isReadOnly}
            value={content.governing_body}
            onChange={(e) =>
              setContent((c) => ({ ...c, governing_body: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Đơn vị ban hành
          </label>
          <input
            type="text"
            disabled={isReadOnly}
            value={content.school_name}
            onChange={(e) =>
              setContent((c) => ({ ...c, school_name: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Địa danh ban hành
          </label>
          <input
            type="text"
            disabled={isReadOnly}
            value={content.locality_name}
            onChange={(e) =>
              setContent((c) => ({ ...c, locality_name: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Luồng ký & phát hành
          </label>
          <select
            disabled={isReadOnly}
            value={deliveryMode}
            onChange={(e) => setDeliveryMode(e.target.value as DeliveryMode)}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
          >
            {Object.entries(DELIVERY_MODE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Trích yếu hồ sơ *
        </label>
        <input
          type="text"
          disabled={isReadOnly}
          value={titleSummary}
          onChange={(e) => setTitleSummary(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Dòng trích yếu / tên văn bản trên bản in (Công văn phải bắt đầu bằng &ldquo;V/v &rdquo;)
        </label>
        <input
          type="text"
          disabled={isReadOnly}
          value={content.doc_title}
          onChange={(e) =>
            setContent((c) => ({ ...c, doc_title: e.target.value }))
          }
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Kính gửi (bắt buộc với Công văn, Báo cáo, Tờ trình)
        </label>
        <input
          type="text"
          disabled={isReadOnly}
          value={content.kinh_gui}
          onChange={(e) =>
            setContent((c) => ({ ...c, kinh_gui: e.target.value }))
          }
          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Căn cứ pháp lý (mỗi căn cứ 1 dòng — bắt buộc với Quyết định)
        </label>
        <textarea
          rows={3}
          disabled={isReadOnly}
          value={content.legal_bases}
          onChange={(e) =>
            setContent((c) => ({ ...c, legal_bases: e.target.value }))
          }
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Nội dung chính văn bản (cách nhau bằng 1 dòng trống để xuống đoạn chuẩn NĐ 30)
        </label>
        <textarea
          rows={7}
          disabled={isReadOnly}
          value={bodyText}
          onChange={(e) => setBodyText(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Chức danh người ký (hỗ trợ xuống dòng khi KT.)
          </label>
          <textarea
            rows={2}
            disabled={isReadOnly}
            value={content.signer_title}
            onChange={(e) =>
              setContent((c) => ({ ...c, signer_title: e.target.value }))
            }
            placeholder="HIỆU TRƯỞNG"
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Họ tên người ký *
          </label>
          <input
            type="text"
            disabled={isReadOnly}
            value={content.signer_name}
            onChange={(e) =>
              setContent((c) => ({ ...c, signer_name: e.target.value }))
            }
            placeholder="Nguyễn Văn A"
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm disabled:bg-slate-50"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Nơi nhận (mỗi dòng 1 nơi nhận)
        </label>
        <textarea
          rows={3}
          disabled={isReadOnly}
          value={recipientsText}
          onChange={(e) => setRecipientsText(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
        />
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
        <p className="mb-2 font-bold text-slate-700">
          Tệp dự thảo đính kèm & Phụ lục của phiên bản v{version.version_number}:
        </p>
        <div className="flex flex-wrap items-center gap-3">
          {!isReadOnly ? (
            <>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100">
                <UploadCloud className="h-3.5 w-3.5" />
                <span>{uploading ? "Đang tải..." : "Thay tệp dự thảo"}</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.png,.jpg,.jpeg"
                  className="hidden"
                  onChange={(e) => void handleUploadFile(e, "DRAFT")}
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-100">
                <Paperclip className="h-3.5 w-3.5" />
                <span>Thêm phụ lục</span>
                <input
                  type="file"
                  accept=".pdf,.docx,.png,.jpg,.jpeg"
                  className="hidden"
                  onChange={(e) => void handleUploadFile(e, "APPENDIX")}
                />
              </label>
            </>
          ) : null}
          <span className="text-slate-600">
            Tệp dự thảo:{" "}
            {files.find((f) => f.id === draftFileId)?.original_filename ??
              "Soạn trực tiếp trên hệ thống"}{" "}
            • Phụ lục: {appendixFileIds.length} tệp
          </span>
        </div>
      </div>

      {!isReadOnly ? (
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-5 py-2 text-xs font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {saving
                ? "Đang lưu..."
                : isApprovedVersion
                  ? `Lưu & Sinh phiên bản mới v${version.version_number + 1}`
                  : `Lưu dự thảo v${version.version_number}`}
            </span>
          </button>
        </div>
      ) : null}
    </form>
  );
}
