"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileOutput,
  Paperclip,
  Play,
  RotateCcw,
  Send,
  UploadCloud,
} from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import {
  uploadDocumentFileClient,
  type UploadProgressInfo,
} from "@/services/files/clientUploadService";
import { DateInputVN } from "@/components/common/DateInputVN";
import { StatusBadge } from "@/components/common/StatusBadge";
import { UploadProgressBar } from "@/components/common/UploadProgressBar";
import {
  buildTaskLifecycleSteps,
  WorkflowProgressStepper,
} from "@/components/common/WorkflowProgressStepper";
import {
  TASK_STATUS_LABELS,
  TASK_STATUS_TONES,
  TASK_STATUSES,
  TASK_SUBMISSION_ACTION_LABELS,
  URGENCY_LABELS,
  URGENCY_LEVELS,
} from "@/constants/statuses";
import type { DocumentFile, TaskItem } from "@/types/domain.types";
import {
  formatDateTimeVN,
  formatDateVN,
  formatDocSequence,
  formatIsoDatesInTextVN,
  isDateDueSoonVN,
  isDateOverdueVN,
} from "@/utils/dateVietnam";

interface TaskActionPanelProps {
  task: TaskItem;
  currentUserId: string;
  userDepartmentIds: string[];
  isApprovalAuthority: boolean;
  isClerkOrBgh: boolean;
  onUpdated: () => Promise<void>;
}

export function TaskActionPanel({
  task,
  currentUserId,
  userDepartmentIds,
  isApprovalAuthority,
  isClerkOrBgh,
  onUpdated,
}: TaskActionPanelProps) {
  const [submitting, setSubmitting] = useState(false);
  const [activeForm, setActiveForm] = useState<
    "NONE" | "EXTEND" | "SUBMIT" | "RETURN"
  >("NONE");

  const [extDate, setExtDate] = useState(task.internal_deadline_date);
  const [extReason, setExtReason] = useState("");
  const [submitNote, setSubmitNote] = useState("");
  const [uploadedFiles, setUploadedFiles] = useState<DocumentFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] =
    useState<UploadProgressInfo | null>(null);
  const [returnNote, setReturnNote] = useState("");

  const isLeadMember = userDepartmentIds.includes(task.lead_department_id);
  const canActAsAssignee = isLeadMember || isClerkOrBgh;
  const canActAsVerifier =
    task.verifier_user_id === currentUserId || isApprovalAuthority;

  const isOverdue =
    task.status !== TASK_STATUSES.HOAN_THANH &&
    isDateOverdueVN(task.internal_deadline_date);
  const isDueSoon =
    task.status !== TASK_STATUSES.HOAN_THANH &&
    isDateDueSoonVN(task.internal_deadline_date, 2);

  async function triggerAction(payload: Record<string, unknown>, msg: string) {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không thực hiện được thao tác.");
        return;
      }
      toast.success(msg);
      setActiveForm("NONE");
      setExtReason("");
      setSubmitNote("");
      setUploadedFiles([]);
      setReturnNote("");
      await onUpdated();
    } catch {
      toast.error("Lỗi kết nối khi cập nhật nhiệm vụ.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUploadEvidence(e: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    if (selected.length === 0) return;

    setUploading(true);
    try {
      const uploaded: DocumentFile[] = [];
      for (const file of selected) {
        const result = await uploadDocumentFileClient({
          file,
          confidentialityLevel: "THUONG",
          ownerEntityType: "tasks",
          ownerEntityId: task.id,
          onProgress: setUploadProgress,
        });
        if (!result.ok) {
          toast.error(result.error);
        } else {
          uploaded.push(result.file);
        }
      }
      if (uploaded.length > 0) {
        setUploadedFiles((prev) => [...prev, ...uploaded]);
        toast.success(`Đã đính kèm ${uploaded.length} tệp minh chứng.`);
      }
    } catch {
      toast.error("Lỗi kết nối khi tải tệp minh chứng.");
    } finally {
      setUploading(false);
      setUploadProgress(null);
      e.target.value = "";
    }
  }

  async function handleOpenAttachment(fileId: string) {
    try {
      const res = await fetch(`/api/files/${fileId}/signed-url?download=1`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không mở được tệp minh chứng.");
        return;
      }
      window.open(json.data.signedUrl as string, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Lỗi kết nối khi mở tệp.");
    }
  }

  const lastExtensionReq = task.submissions?.find(
    (s) => s.action_type === "DE_NGHI_GIA_HAN"
  );

  return (
    <div
      className={`rounded-2xl border bg-white p-5 shadow-xs transition-all ${
        isOverdue
          ? "border-red-300 border-l-4 border-l-brand-crimson bg-red-50/15"
          : isDueSoon
            ? "border-amber-300 border-l-4 border-l-brand-amber bg-amber-50/15"
            : task.status === TASK_STATUSES.HOAN_THANH
              ? "border-emerald-200/90 border-l-4 border-l-brand-emerald"
              : "border-slate-200/90"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={TASK_STATUS_LABELS[task.status]}
              tone={TASK_STATUS_TONES[task.status]}
            />
            {task.incoming_document?.urgency_level &&
            task.incoming_document.urgency_level !== URGENCY_LEVELS.THUONG ? (
              <StatusBadge
                label={URGENCY_LABELS[task.incoming_document.urgency_level]}
                tone="crimson"
              />
            ) : null}
            {isOverdue ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-crimson px-2.5 py-0.5 text-xs font-bold text-white">
                <AlertTriangle className="h-3 w-3" />
                <span>Quá hạn nội bộ</span>
              </span>
            ) : isDueSoon ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                <Clock className="h-3 w-3" />
                <span>Sắp đến hạn</span>
              </span>
            ) : null}
            <span className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-semibold text-brand-navy">
              Chủ trì: {task.lead_department?.name ?? "—"}
            </span>
          </div>

          <h3 className="text-base font-bold text-ink-primary">{task.title}</h3>
          <p className="text-xs text-ink-muted">{task.description}</p>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
            <span>
              Hạn nội bộ:{" "}
              <strong
                className={
                  isOverdue
                    ? "text-brand-crimson"
                    : isDueSoon
                      ? "text-amber-700"
                      : "text-ink-primary"
                }
              >
                {formatDateVN(task.internal_deadline_date)}
              </strong>
            </span>
            {task.external_deadline_date ? (
              <span>
                Hạn nguồn: {formatDateVN(task.external_deadline_date)}
              </span>
            ) : null}
            <span>
              Nghiệm thu:{" "}
              <strong className="text-ink-primary">
                {task.verifier?.full_name ?? "Ban Giám hiệu"}
              </strong>
            </span>
            {task.coordinating_departments &&
            task.coordinating_departments.length > 0 ? (
              <span>
                Phối hợp:{" "}
                {task.coordinating_departments.map((d) => d.name).join(", ")}
              </span>
            ) : null}
          </div>
          <p className="text-xs text-ink-primary">
            <strong>Sản phẩm yêu cầu:</strong> {task.required_deliverable}
          </p>
        </div>

        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {task.incoming_document ? (
            <Link
              href={`/cong-van-den/${task.incoming_document.id}`}
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-ink-primary transition-colors hover:border-brand-navy/30 hover:bg-slate-50"
            >
              Công văn{" "}
              {task.incoming_document.incoming_number
                ? `số ${formatDocSequence(task.incoming_document.incoming_number)}`
                : "gốc"}
            </Link>
          ) : null}
          <Link
            href={`/cong-van-di?fromIncoming=${task.incoming_document_id}&taskId=${task.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-sky/30 bg-sky-50 px-3 py-2 text-xs font-semibold text-brand-sky transition-colors hover:bg-sky-100"
          >
            <FileOutput className="h-3.5 w-3.5 shrink-0" />
            <span>Tạo công văn / báo cáo trả lời</span>
          </Link>
        </div>
      </div>

      <div className="mt-3.5">
        <WorkflowProgressStepper
          steps={buildTaskLifecycleSteps(task.status, {
            isOverdue,
            isDueSoon,
          })}
          compact
        />
      </div>

      {task.directive?.directive_content ? (
        <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
          <strong>Chỉ đạo của Hiệu trưởng:</strong>{" "}
          {formatIsoDatesInTextVN(task.directive.directive_content)}
        </div>
      ) : null}

      {/* Nút hành động theo vòng đời */}
      {task.status !== TASK_STATUSES.HOAN_THANH ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {canActAsAssignee && task.status === TASK_STATUSES.DA_CHUYEN ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void triggerAction(
                  { action: "XAC_NHAN_NHAN" },
                  "Đã xác nhận tiếp nhận nhiệm vụ."
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-navy-hover"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Xác nhận nhận việc</span>
            </button>
          ) : null}

          {canActAsAssignee &&
          [
            TASK_STATUSES.DA_XAC_NHAN_NHAN,
            TASK_STATUSES.YEU_CAU_BO_SUNG,
          ].includes(task.status as never) ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void triggerAction(
                  { action: "BAT_DAU_LAM" },
                  "Đã chuyển trạng thái Đang thực hiện."
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-sky px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Bắt đầu thực hiện</span>
            </button>
          ) : null}

          {canActAsAssignee &&
          [
            TASK_STATUSES.DA_XAC_NHAN_NHAN,
            TASK_STATUSES.DANG_LAM,
            TASK_STATUSES.YEU_CAU_BO_SUNG,
          ].includes(task.status as never) ? (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveForm(activeForm === "SUBMIT" ? "NONE" : "SUBMIT")
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-emerald px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Nộp kết quả / Minh chứng</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveForm(activeForm === "EXTEND" ? "NONE" : "EXTEND")
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                <span>Đề nghị gia hạn</span>
              </button>
            </>
          ) : null}

          {canActAsVerifier &&
          task.status === TASK_STATUSES.DE_NGHI_GIA_HAN ? (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  void triggerAction(
                    {
                      action: "DUYET_GIA_HAN",
                      approved_new_deadline:
                        lastExtensionReq?.requested_new_deadline ?? undefined,
                    },
                    "Đã duyệt gia hạn và cập nhật ngày hạn mới."
                  )
                }
                className="rounded-lg bg-brand-emerald px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Duyệt gia hạn (
                {formatDateVN(lastExtensionReq?.requested_new_deadline)})
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  void triggerAction(
                    {
                      action: "TU_CHOI_GIA_HAN",
                      note: "Không chấp thuận gia hạn, giữ nguyên hạn đã giao.",
                    },
                    "Đã từ chối đề nghị gia hạn."
                  )
                }
                className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-brand-crimson hover:bg-red-50"
              >
                Từ chối gia hạn
              </button>
            </>
          ) : null}

          {canActAsVerifier && task.status === TASK_STATUSES.DA_NOP ? (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() =>
                  void triggerAction(
                    { action: "XAC_NHAN_HOAN_THANH" },
                    "Đã xác nhận hoàn thành nhiệm vụ."
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-emerald px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Xác nhận hoàn thành</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveForm(activeForm === "RETURN" ? "NONE" : "RETURN")
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-brand-crimson hover:bg-red-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Yêu cầu bổ sung</span>
              </button>
            </>
          ) : null}
        </div>
      ) : null}

      {activeForm === "EXTEND" ? (
        <div className="mt-4 space-y-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs">
          <p className="font-bold text-amber-950">
            Đề nghị gia hạn (hạn chỉ thay đổi sau khi Hiệu trưởng / Người giao duyệt)
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                Ngày đề xuất gia hạn mới *
              </label>
              <DateInputVN
                value={extDate}
                onChange={setExtDate}
                className="border-amber-300"
                ariaLabel="Ngày đề xuất gia hạn mới"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-700">
                Lý do đề nghị gia hạn *
              </label>
              <input
                type="text"
                value={extReason}
                onChange={(e) => setExtReason(e.target.value)}
                placeholder="VD: Chờ số liệu tổng hợp từ giáo viên bộ môn..."
                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void triggerAction(
                  {
                    action: "DE_NGHI_GIA_HAN",
                    requested_new_deadline: extDate,
                    note: extReason,
                  },
                  "Đã gửi đề nghị gia hạn chờ duyệt."
                )
              }
              className="rounded-lg bg-brand-amber px-3.5 py-1.5 font-semibold text-white hover:bg-amber-700"
            >
              Gửi đề nghị gia hạn
            </button>
            <button
              type="button"
              onClick={() => setActiveForm("NONE")}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700"
            >
              Hủy
            </button>
          </div>
        </div>
      ) : null}

      {activeForm === "SUBMIT" ? (
        <div className="mt-4 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 text-xs">
          <p className="font-bold text-emerald-950">Nộp kết quả & Minh chứng</p>
          <textarea
            rows={2}
            value={submitNote}
            onChange={(e) => setSubmitNote(e.target.value)}
            placeholder="Tóm tắt kết quả đã thực hiện, số liệu chính hoặc đường dẫn báo cáo..."
            className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm"
          />
          <div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-emerald-400 bg-white px-3 py-2 font-medium text-emerald-900 hover:bg-emerald-50">
              <UploadCloud className="h-4 w-4" />
              <span>
                {uploading
                  ? uploadProgress
                    ? `Đang tải tệp (${uploadProgress.percent}%)...`
                    : "Đang tải tệp..."
                  : "Đính kèm tệp minh chứng (PDF/DOCX/PNG/JPG • tối đa 50MB)"}
              </span>
              <input
                type="file"
                multiple
                accept=".pdf,.docx,.png,.jpg,.jpeg"
                onChange={(e) => void handleUploadEvidence(e)}
                className="hidden"
              />
            </label>
            {uploadProgress ? (
              <div className="mt-2">
                <UploadProgressBar progress={uploadProgress} />
              </div>
            ) : null}
            {uploadedFiles.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {uploadedFiles.map((f) => (
                  <li
                    key={f.id}
                    className="flex items-center gap-1.5 text-emerald-900"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    <span>{f.original_filename}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={submitting || uploading}
              onClick={() =>
                void triggerAction(
                  {
                    action: "NOP_KET_QUA",
                    note: submitNote,
                    attachment_file_ids: uploadedFiles.map((f) => f.id),
                  },
                  "Đã nộp kết quả thực hiện."
                )
              }
              className="rounded-lg bg-brand-emerald px-4 py-1.5 font-semibold text-white hover:bg-emerald-800"
            >
              Xác nhận nộp bài
            </button>
            <button
              type="button"
              onClick={() => setActiveForm("NONE")}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700"
            >
              Hủy
            </button>
          </div>
        </div>
      ) : null}

      {activeForm === "RETURN" ? (
        <div className="mt-4 space-y-2 rounded-xl border border-red-200 bg-red-50 p-4 text-xs">
          <label className="block font-bold text-red-950">
            Nội dung yêu cầu bộ phận bổ sung *
          </label>
          <textarea
            rows={2}
            value={returnNote}
            onChange={(e) => setReturnNote(e.target.value)}
            placeholder="Nêu rõ điểm còn thiếu cần chỉnh sửa / bổ sung..."
            className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() =>
                void triggerAction(
                  { action: "YEU_CAU_BO_SUNG", note: returnNote },
                  "Đã gửi yêu cầu bổ sung kết quả."
                )
              }
              className="rounded-lg bg-brand-crimson px-3.5 py-1.5 font-semibold text-white hover:bg-red-700"
            >
              Gửi yêu cầu bổ sung
            </button>
            <button
              type="button"
              onClick={() => setActiveForm("NONE")}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700"
            >
              Hủy
            </button>
          </div>
        </div>
      ) : null}

      {task.submissions && task.submissions.length > 0 ? (
        <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
          <p className="text-xs font-bold text-slate-700">
            Lịch sử xử lý & Minh chứng ({task.submissions.length}):
          </p>
          {task.submissions.map((sub) => (
            <div
              key={sub.id}
              className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  {TASK_SUBMISSION_ACTION_LABELS[sub.action_type]} —{" "}
                  {sub.actor?.full_name ?? "Cán bộ"}
                </span>
                <span className="text-slate-500">
                  {formatDateTimeVN(sub.created_at)}
                </span>
              </div>
              {sub.note ? (
                <p className="mt-1 text-slate-700">
                  {formatIsoDatesInTextVN(sub.note)}
                </p>
              ) : null}
              {sub.attachments && sub.attachments.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {sub.attachments.map((att) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => void handleOpenAttachment(att.id)}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-brand-sky hover:underline"
                    >
                      <Download className="h-3 w-3" />
                      <span>{att.original_filename}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
