"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowRightCircle,
  CheckCircle2,
  Eye,
  Flame,
  RotateCcw,
  Send,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { DateInputVN } from "@/components/common/DateInputVN";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  INCOMING_STATUS_LABELS,
  INCOMING_STATUS_TONES,
  INCOMING_STATUSES,
  URGENCY_LABELS,
  URGENCY_LEVELS,
  URGENCY_TONES,
} from "@/constants/statuses";
import type {
  AiDepartmentSuggestion,
  Department,
  IncomingDocument,
} from "@/types/domain.types";
import {
  formatDateVN,
  formatDocSequence,
  formatIsoDatesInTextVN,
  getTodayIsoVN,
} from "@/utils/dateVietnam";
import { resolveInitialApprovalDepartments } from "./approvalDefaults";

export interface ApprovalUserOption {
  id: string;
  full_name: string;
  position_title: string | null;
}

interface DirectiveApprovalCardProps {
  doc: IncomingDocument & {
    directives?: Array<{
      id: string;
      directive_content: string | null;
      submitted_at: string;
    }>;
    latest_extraction?: {
      structured_payload?: {
        suggested_departments?: AiDepartmentSuggestion[];
      };
    } | null;
  };
  departments: Department[];
  users: ApprovalUserOption[];
  currentUserId: string;
  canApprove: boolean;
  canDispatch: boolean;
  onUpdated: () => Promise<void>;
}

export function DirectiveApprovalCard({
  doc,
  departments,
  users,
  currentUserId,
  canApprove,
  canDispatch,
  onUpdated,
}: DirectiveApprovalCardProps) {
  const latestProposed = formatIsoDatesInTextVN(
    doc.directives?.[0]?.directive_content ?? ""
  );
  const initialAssignments = resolveInitialApprovalDepartments(
    departments,
    latestProposed,
    doc.latest_extraction?.structured_payload?.suggested_departments
  );
  const [directiveContent, setDirectiveContent] = useState(
    latestProposed || `Giao bộ phận chuyên môn rà soát và triển khai thực hiện: ${doc.summary}`
  );
  const [taskTitle, setTaskTitle] = useState(
    doc.summary.length > 90 ? `${doc.summary.slice(0, 90)}...` : doc.summary
  );
  const [taskDescription, setTaskDescription] = useState(doc.summary);
  const [leadDepartmentId, setLeadDepartmentId] = useState(
    initialAssignments.leadDepartmentId
  );
  const [coordinatingIds, setCoordinatingIds] = useState<string[]>(
    initialAssignments.coordinatingIds
  );
  const [verifierUserId, setVerifierUserId] = useState(currentUserId);
  const [internalDeadline, setInternalDeadline] = useState(
    doc.source_deadline_date ?? getTodayIsoVN()
  );
  const [requiredDeliverable, setRequiredDeliverable] = useState(
    "Báo cáo kết quả thực hiện / Dự thảo văn bản trả lời (nếu có)"
  );
  const [allowLateOverride, setAllowLateOverride] = useState(false);

  const [returnMode, setReturnMode] = useState(false);
  const [returnReason, setReturnReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isUrgent = doc.urgency_level !== URGENCY_LEVELS.THUONG;
  const isInternalAfterExternal =
    Boolean(doc.source_deadline_date) &&
    internalDeadline > (doc.source_deadline_date ?? "");

  function toggleCoordinating(deptId: string) {
    setCoordinatingIds((prev) =>
      prev.includes(deptId)
        ? prev.filter((id) => id !== deptId)
        : [...prev, deptId]
    );
  }

  async function handleApprove(dispatchNow: boolean) {
    if (!leadDepartmentId) {
      toast.error("Vui lòng chọn Bộ phận chủ trì.");
      return;
    }
    if (isInternalAfterExternal && !allowLateOverride) {
      toast.error(
        "Hạn nội bộ đang muộn hơn hạn văn bản nguồn. Vui lòng điều chỉnh hoặc tích xác nhận ngoại lệ."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/incoming-docs/${doc.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "APPROVE",
          directive_content: directiveContent,
          dispatch_now: dispatchNow,
          allow_internal_after_external: allowLateOverride,
          tasks: [
            {
              title: taskTitle,
              description: taskDescription,
              lead_department_id: leadDepartmentId,
              coordinating_department_ids: coordinatingIds.filter(
                (id) => id !== leadDepartmentId
              ),
              verifier_user_id: verifierUserId,
              internal_deadline_date: internalDeadline,
              required_deliverable: requiredDeliverable,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không thể phê duyệt chỉ đạo.");
        return;
      }
      toast.success(
        dispatchNow
          ? "Đã duyệt chỉ đạo và chuyển giao việc cho bộ phận."
          : "Đã duyệt chỉ đạo (chưa chuyển giao — bộ phận chưa nhìn thấy hồ sơ)."
      );
      await onUpdated();
    } catch {
      toast.error("Lỗi kết nối khi duyệt chỉ đạo.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDispatch() {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/incoming-docs/${doc.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DISPATCH" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không chuyển giao được hồ sơ.");
        return;
      }
      toast.success("Đã Chuyển giao hồ sơ và mở quyền xem tệp cho bộ phận.");
      await onUpdated();
    } catch {
      toast.error("Lỗi kết nối khi chuyển giao.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForInfoOnly() {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/incoming-docs/${doc.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "FOR_INFO_ONLY",
          directive_content: directiveContent,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không cập nhật được trạng thái.");
        return;
      }
      toast.success("Đã lưu hồ sơ ở trạng thái Chỉ để biết (Kết thúc).");
      await onUpdated();
    } catch {
      toast.error("Lỗi kết nối.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReturn() {
    if (returnReason.trim().length < 5) {
      toast.error("Cần nhập lý do trả lại (tối thiểu 5 ký tự).");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/incoming-docs/${doc.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RETURN",
          return_reason: returnReason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không trả lại được hồ sơ.");
        return;
      }
      toast.success("Đã trả lại hồ sơ cho Văn thư bổ sung.");
      await onUpdated();
    } catch {
      toast.error("Lỗi kết nối khi trả lại hồ sơ.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className={`rounded-xl border bg-white p-5 shadow-xs ${
        isUrgent ? "border-red-300 ring-1 ring-red-100" : "border-slate-200"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {isUrgent ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-crimson px-2.5 py-0.5 text-xs font-bold text-white">
                <Flame className="h-3 w-3" />
                <span>{URGENCY_LABELS[doc.urgency_level]}</span>
              </span>
            ) : (
              <StatusBadge
                label={URGENCY_LABELS[doc.urgency_level]}
                tone={URGENCY_TONES[doc.urgency_level]}
              />
            )}
            <StatusBadge
              label={INCOMING_STATUS_LABELS[doc.workflow_status]}
              tone={INCOMING_STATUS_TONES[doc.workflow_status]}
            />
            <span className="text-xs font-semibold text-brand-navy">
              Số đến:{" "}
              {doc.incoming_number
                ? formatDocSequence(doc.incoming_number)
                : "Chưa cấp"}
            </span>
          </div>
          <h3 className="mt-2 text-base font-bold text-slate-900">
            {doc.summary}
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            {doc.issuing_agency} • Ký hiệu:{" "}
            {doc.official_symbol || "Chưa có"} • Hạn nguồn:{" "}
            <strong>
              {doc.source_deadline_date
                ? formatDateVN(doc.source_deadline_date)
                : formatIsoDatesInTextVN(doc.source_deadline_text) || "Chưa nêu hạn"}
            </strong>
          </p>
        </div>

        <Link
          href={`/cong-van-den/${doc.id}`}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Eye className="h-3.5 w-3.5" />
          <span>Xem bản gốc</span>
        </Link>
      </div>

      {doc.workflow_status === INCOMING_STATUSES.DA_DUYET ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sky-200 bg-sky-50 p-4">
          <div className="text-xs text-sky-950">
            <p className="font-bold">
              Hồ sơ đã được Hiệu trưởng duyệt chỉ đạo, đang chờ lệnh Chuyển giao.
            </p>
            <p className="mt-0.5 text-sky-800">
              Theo quy định bảo mật, bộ phận nhận chỉ thấy nhiệm vụ và tệp đính
              kèm sau khi bấm nút Chuyển giao.
            </p>
          </div>
          {canDispatch ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleDispatch()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-4 py-2 text-sm font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-50"
            >
              <ArrowRightCircle className="h-4 w-4" />
              <span>{submitting ? "Đang chuyển..." : "Chuyển giao ngay"}</span>
            </button>
          ) : null}
        </div>
      ) : canApprove ? (
        <div className="mt-4 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nội dung chỉ đạo *
            </label>
            <textarea
              rows={2}
              value={directiveContent}
              onChange={(e) => setDirectiveContent(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-navy focus:outline-none"
            />
          </div>

          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tên đầu việc giao *
              </label>
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Bộ phận chủ trì (1 đầu mối) *
              </label>
              <select
                value={leadDepartmentId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setLeadDepartmentId(nextId);
                  setCoordinatingIds((prev) =>
                    prev.filter((id) => id !== nextId)
                  );
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">— Chọn bộ phận chủ trì —</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Người nhận kết quả / nghiệm thu *
              </label>
              <select
                value={verifierUserId}
                onChange={(e) => setVerifierUserId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                    {u.position_title ? ` (${u.position_title})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Hạn nội bộ hoàn thành *
              </label>
              <DateInputVN
                value={internalDeadline}
                onChange={setInternalDeadline}
                ariaLabel="Hạn nội bộ hoàn thành"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Sản phẩm / Kết quả yêu cầu *
              </label>
              <input
                type="text"
                value={requiredDeliverable}
                onChange={(e) => setRequiredDeliverable(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Mô tả chi tiết giao việc
              </label>
              <input
                type="text"
                value={taskDescription}
                onChange={(e) => setTaskDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <p className="mb-1.5 text-xs font-semibold text-slate-700">
                Bộ phận phối hợp (nếu có):
                {initialAssignments.fromAi ? (
                  <span className="ml-2 font-normal text-brand-sky">
                    (Đã tích sẵn theo gợi ý AI — có thể điều chỉnh)
                  </span>
                ) : null}
              </p>
              <div className="flex flex-wrap gap-2">
                {departments.map((d) => {
                  const isCurrentLead = d.id === leadDepartmentId;
                  if (isCurrentLead) {
                    return (
                      <label
                        key={d.id}
                        title="Bộ phận này đang được chọn làm Chủ trì"
                        className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs text-slate-500"
                      >
                        <input type="checkbox" checked={false} disabled />
                        <span>{d.name}</span>
                        <span className="text-[11px] font-medium text-brand-sky">
                          (Đang là Chủ trì)
                        </span>
                      </label>
                    );
                  }
                  return (
                    <label
                      key={d.id}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={coordinatingIds.includes(d.id)}
                        onChange={() => toggleCoordinating(d.id)}
                      />
                      <span>{d.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {isInternalAfterExternal ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              <p className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-brand-crimson" />
                <span>
                  Hạn nội bộ ({formatDateVN(internalDeadline)}) đang muộn hơn hạn
                  văn bản nguồn ({formatDateVN(doc.source_deadline_date)})!
                </span>
              </p>
              <label className="mt-2 flex items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  checked={allowLateOverride}
                  onChange={(e) => setAllowLateOverride(e.target.checked)}
                />
                <span>Tôi xác nhận ngoại lệ và giữ hạn nội bộ này</span>
              </label>
            </div>
          ) : null}

          {returnMode ? (
            <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <label className="block text-xs font-semibold text-amber-950">
                Lý do trả lại yêu cầu Văn thư bổ sung *
              </label>
              <textarea
                rows={2}
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="VD: Thiếu phụ lục số 02 / Chưa xác minh hạn nộp..."
                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleReturn()}
                  className="rounded-lg bg-brand-crimson px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Xác nhận trả lại
                </button>
                <button
                  type="button"
                  onClick={() => setReturnMode(false)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  Hủy
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setReturnMode((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-brand-crimson hover:bg-red-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Trả lại bổ sung</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleForInfoOnly()}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Chỉ để biết (Kết thúc)
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleApprove(false)}
              className="inline-flex items-center gap-1 rounded-lg border border-brand-navy px-3.5 py-2 text-xs font-semibold text-brand-navy hover:bg-brand-navy/5 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Duyệt (Chưa chuyển giao)</span>
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleApprove(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy-hover disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Duyệt & Chuyển giao ngay</span>
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          Tài khoản của bạn không có quyền Hiệu trưởng hoặc chưa được ủy quyền duyệt chỉ đạo.
        </p>
      )}
    </div>
  );
}
