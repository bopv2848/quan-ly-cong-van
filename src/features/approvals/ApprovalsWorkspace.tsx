"use client";

import { ClipboardCheck, Send } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  INCOMING_STATUSES,
  OUTGOING_DOC_TYPE_LABELS,
  OUTGOING_STATUS_LABELS,
  OUTGOING_STATUS_TONES,
  TASK_STATUSES,
} from "@/constants/statuses";
import type {
  Department,
  IncomingDocument,
  OutgoingDocument,
  TaskItem,
} from "@/types/domain.types";
import { formatDateVN, formatIsoDatesInTextVN } from "@/utils/dateVietnam";
import type { ApprovalsInitialData } from "./approvalsQueryService";
import {
  DirectiveApprovalCard,
  type ApprovalUserOption,
} from "./DirectiveApprovalCard";

interface ApprovalsWorkspaceProps {
  currentUserId: string;
  canApprove: boolean;
  canDispatch: boolean;
  initialData?: ApprovalsInitialData | null;
}

export function ApprovalsWorkspace({
  currentUserId,
  canApprove,
  canDispatch,
  initialData = null,
}: ApprovalsWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<
    "CHO_DUYET" | "CHO_CHUYEN_GIAO" | "GIA_HAN" | "CHO_DUYET_DI"
  >("CHO_DUYET");
  const [docs, setDocs] = useState<IncomingDocument[]>(
    initialData?.docs ?? []
  );
  const [outgoingDocs, setOutgoingDocs] = useState<OutgoingDocument[]>(
    initialData?.outgoingDocs ?? []
  );
  const [extensionTasks, setExtensionTasks] = useState<TaskItem[]>(
    initialData?.extensionTasks ?? []
  );
  const [departments, setDepartments] = useState<Department[]>(
    initialData?.departments ?? []
  );
  const [users, setUsers] = useState<ApprovalUserOption[]>(
    initialData?.users ?? []
  );
  const [loading, setLoading] = useState(!initialData);
  const skipInitialFetchRef = useRef(Boolean(initialData));
  const [actingTaskId, setActingTaskId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [docsRes, outgoingRes, tasksRes, metaRes] = await Promise.all([
        fetch("/api/incoming-docs"),
        fetch("/api/outgoing-docs?awaiting_approval=1"),
        fetch(`/api/tasks?status=${TASK_STATUSES.DE_NGHI_GIA_HAN}`),
        fetch("/api/metadata/options"),
      ]);
      const [docsJson, outgoingJson, tasksJson, metaJson] = await Promise.all([
        docsRes.json(),
        outgoingRes.json(),
        tasksRes.json(),
        metaRes.json(),
      ]);

      if (docsJson.success) {
        setDocs((docsJson.data.items ?? []) as IncomingDocument[]);
      }
      if (outgoingJson.success) {
        setOutgoingDocs((outgoingJson.data.documents ?? []) as OutgoingDocument[]);
      }
      if (tasksJson.success) {
        setExtensionTasks((tasksJson.data ?? []) as TaskItem[]);
      }
      if (metaJson.success) {
        setDepartments((metaJson.data.departments ?? []) as Department[]);
        setUsers((metaJson.data.users ?? []) as ApprovalUserOption[]);
      }
    } catch {
      toast.error("Không tải được dữ liệu hàng chờ duyệt.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    void loadAll();
  }, [loadAll]);

  const waitingDocs = docs.filter(
    (d) => d.workflow_status === INCOMING_STATUSES.CHO_DUYET
  );
  const approvedWaitingDispatch = docs.filter(
    (d) => d.workflow_status === INCOMING_STATUSES.DA_DUYET
  );

  async function handleExtensionDecision(
    taskId: string,
    approve: boolean,
    requestedDeadline?: string | null
  ) {
    setActingTaskId(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}/action`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          approve
            ? {
                action: "DUYET_GIA_HAN",
                approved_new_deadline: requestedDeadline ?? undefined,
              }
            : {
                action: "TU_CHOI_GIA_HAN",
                note: "Cần hoàn thành đúng hạn đã giao để kịp báo cáo chung.",
              }
        ),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không xử lý được đề nghị gia hạn.");
        return;
      }
      toast.success(
        approve
          ? "Đã duyệt gia hạn và cập nhật hạn mới."
          : "Đã từ chối gia hạn, giữ nguyên hạn cũ."
      );
      await loadAll();
    } catch {
      toast.error("Lỗi kết nối khi xử lý gia hạn.");
    } finally {
      setActingTaskId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("CHO_DUYET")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "CHO_DUYET"
              ? "bg-brand-navy text-white"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Chờ duyệt chỉ đạo ({waitingDocs.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("CHO_CHUYEN_GIAO")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "CHO_CHUYEN_GIAO"
              ? "bg-brand-navy text-white"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Đã duyệt — Chờ chuyển giao ({approvedWaitingDispatch.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("GIA_HAN")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "GIA_HAN"
              ? "bg-brand-navy text-white"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Đề nghị gia hạn chờ duyệt ({extensionTasks.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("CHO_DUYET_DI")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "CHO_DUYET_DI"
              ? "bg-brand-navy text-white"
              : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Công văn đi chờ duyệt ({outgoingDocs.length})
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải danh sách hồ sơ chờ duyệt...
        </div>
      ) : activeTab === "CHO_DUYET" ? (
        waitingDocs.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-6 w-6" />}
            title="Không có hồ sơ chờ duyệt chỉ đạo"
            description="Khi Văn thư gửi Phiếu trình, hồ sơ sẽ xuất hiện tại đây (ưu tiên Khẩn lên đầu)."
          />
        ) : (
          <div className="space-y-4">
            {waitingDocs.map((doc) => (
              <DirectiveApprovalCard
                key={doc.id}
                doc={doc}
                departments={departments}
                users={users}
                currentUserId={currentUserId}
                canApprove={canApprove}
                canDispatch={canDispatch}
                onUpdated={loadAll}
              />
            ))}
          </div>
        )
      ) : activeTab === "CHO_CHUYEN_GIAO" ? (
        approvedWaitingDispatch.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="h-6 w-6" />}
            title="Không có hồ sơ chờ bấm Chuyển giao"
            description="Các hồ sơ đã duyệt nhưng chưa chuyển giao cho bộ phận sẽ nằm ở mục này."
          />
        ) : (
          <div className="space-y-4">
            {approvedWaitingDispatch.map((doc) => (
              <DirectiveApprovalCard
                key={doc.id}
                doc={doc}
                departments={departments}
                users={users}
                currentUserId={currentUserId}
                canApprove={canApprove}
                canDispatch={canDispatch}
                onUpdated={loadAll}
              />
            ))}
          </div>
        )
      ) : activeTab === "CHO_DUYET_DI" ? (
        outgoingDocs.length === 0 ? (
          <EmptyState
            icon={<Send className="h-6 w-6" />}
            title="Không có công văn đi nào đang chờ duyệt"
            description="Khi bộ phận trình dự thảo công văn đi đạt thể thức NĐ 30, hồ sơ sẽ hiển thị tại đây."
          />
        ) : (
          <div className="space-y-3">
            {outgoingDocs.map((outDoc) => (
              <div
                key={outDoc.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge
                      label={OUTGOING_DOC_TYPE_LABELS[outDoc.doc_type]}
                      tone="sky"
                    />
                    <StatusBadge
                      label={OUTGOING_STATUS_LABELS[outDoc.workflow_status]}
                      tone={OUTGOING_STATUS_TONES[outDoc.workflow_status]}
                    />
                    <span className="text-xs font-medium text-slate-500">
                      Phiên bản v{outDoc.current_version?.version_number ?? 1}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900">{outDoc.title_summary}</p>
                  <p className="text-xs text-slate-600">
                    Người soạn: <strong>{outDoc.creator?.full_name ?? "Cán bộ"}</strong>{" "}
                    • Cập nhật: {formatDateVN(outDoc.updated_at)}
                  </p>
                </div>
                <Link
                  href={`/cong-van-di/${outDoc.id}`}
                  className="rounded-lg bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy-hover"
                >
                  Xem bản A4 & Duyệt
                </Link>
              </div>
            ))}
          </div>
        )
      ) : extensionTasks.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title="Không có đề nghị gia hạn nào đang chờ"
          description="Khi bộ phận gửi đề nghị gia hạn trên Việc được giao, yêu cầu sẽ hiển thị tại đây."
        />
      ) : (
        <div className="space-y-3">
          {extensionTasks.map((task) => {
            const lastReq = task.submissions?.find(
              (s) => s.action_type === "DE_NGHI_GIA_HAN"
            );
            return (
              <div
                key={task.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-white p-4 shadow-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge label="Đề nghị gia hạn" tone="amber" />
                    <span className="text-xs font-medium text-slate-500">
                      {task.lead_department?.name ?? "Bộ phận"}
                    </span>
                  </div>
                  <p className="font-bold text-slate-900">{task.title}</p>
                  <p className="text-xs text-slate-600">
                    Hạn hiện tại:{" "}
                    <strong>{formatDateVN(task.internal_deadline_date)}</strong>{" "}
                    → Đề xuất mới:{" "}
                    <strong className="text-brand-navy">
                      {formatDateVN(lastReq?.requested_new_deadline)}
                    </strong>
                  </p>
                  {lastReq?.note ? (
                    <p className="text-xs text-slate-600">
                      Lý do: {formatIsoDatesInTextVN(lastReq.note)}
                    </p>
                  ) : null}
                </div>
                {canApprove || task.verifier_user_id === currentUserId ? (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={actingTaskId === task.id}
                      onClick={() =>
                        void handleExtensionDecision(
                          task.id,
                          false,
                          lastReq?.requested_new_deadline
                        )
                      }
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-brand-crimson hover:bg-red-50"
                    >
                      Từ chối
                    </button>
                    <button
                      type="button"
                      disabled={actingTaskId === task.id}
                      onClick={() =>
                        void handleExtensionDecision(
                          task.id,
                          true,
                          lastReq?.requested_new_deadline
                        )
                      }
                      className="rounded-lg bg-brand-emerald px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      Duyệt gia hạn
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
