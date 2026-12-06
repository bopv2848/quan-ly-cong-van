"use client";

import {
  AlertTriangle,
  ArrowRightCircle,
  ArrowUpRight,
  CalendarClock,
  ClipboardCheck,
  Send,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/common/EmptyState";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  buildOutgoingLifecycleSteps,
  buildTaskLifecycleSteps,
  WorkflowProgressStepper,
} from "@/components/common/WorkflowProgressStepper";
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
import {
  formatDateVN,
  formatIsoDatesInTextVN,
  isDateDueSoonVN,
  isDateOverdueVN,
} from "@/utils/dateVietnam";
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

type ApprovalTabKey =
  | "CHO_DUYET"
  | "CHO_CHUYEN_GIAO"
  | "GIA_HAN"
  | "CHO_DUYET_DI";

function formatStatNumber(value: number): string {
  return value > 0 && value < 10 ? `0${value}` : String(value);
}

export function ApprovalsWorkspace({
  currentUserId,
  canApprove,
  canDispatch,
  initialData = null,
}: ApprovalsWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<ApprovalTabKey>("CHO_DUYET");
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

  const queueTabs: Array<{
    key: ApprovalTabKey;
    label: string;
    subtitle: string;
    count: number;
    accentBar: string;
    iconWrap: string;
    valueColor: string;
    Icon: typeof ClipboardCheck;
  }> = [
    {
      key: "CHO_DUYET",
      label: "Chờ duyệt chỉ đạo",
      subtitle: "Phiếu trình công văn đến cần BGH duyệt",
      count: waitingDocs.length,
      accentBar: "bg-brand-amber",
      iconWrap: "bg-amber-50 text-brand-amber",
      valueColor:
        waitingDocs.length > 0 ? "text-amber-700" : "text-ink-primary",
      Icon: ClipboardCheck,
    },
    {
      key: "CHO_CHUYEN_GIAO",
      label: "Chờ chuyển giao",
      subtitle: "Đã duyệt chỉ đạo, chờ mở cho bộ phận",
      count: approvedWaitingDispatch.length,
      accentBar: "bg-brand-sky",
      iconWrap: "bg-sky-50 text-brand-sky",
      valueColor:
        approvedWaitingDispatch.length > 0
          ? "text-brand-sky"
          : "text-ink-primary",
      Icon: ArrowRightCircle,
    },
    {
      key: "GIA_HAN",
      label: "Đề nghị gia hạn",
      subtitle: "Yêu cầu điều chỉnh hạn nội bộ từ bộ phận",
      count: extensionTasks.length,
      accentBar:
        extensionTasks.length > 0 ? "bg-brand-crimson" : "bg-slate-300",
      iconWrap:
        extensionTasks.length > 0
          ? "bg-red-50 text-brand-crimson"
          : "bg-slate-100 text-ink-muted",
      valueColor:
        extensionTasks.length > 0 ? "text-brand-crimson" : "text-ink-primary",
      Icon: CalendarClock,
    },
    {
      key: "CHO_DUYET_DI",
      label: "Công văn đi chờ duyệt",
      subtitle: "Dự thảo văn bản đi chờ kiểm tra & ký",
      count: outgoingDocs.length,
      accentBar: "bg-brand-navy",
      iconWrap: "bg-blue-50 text-brand-navy",
      valueColor:
        outgoingDocs.length > 0 ? "text-brand-navy" : "text-ink-primary",
      Icon: Send,
    },
  ];

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Hàng chờ phê duyệt theo phân loại"
        className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4"
      >
        {queueTabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`group relative overflow-hidden rounded-2xl border bg-white p-4 text-left transition-all duration-150 ${
                isActive
                  ? "border-brand-navy shadow-md ring-2 ring-brand-navy/15"
                  : "border-slate-200/90 shadow-xs hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
              }`}
            >
              <div className={`absolute inset-x-0 top-0 h-1 ${tab.accentBar}`} />
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-semibold leading-snug text-ink-muted">
                  {tab.label}
                </p>
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${tab.iconWrap}`}
                >
                  <tab.Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <p
                  className={`text-2xl font-bold tracking-tight tabular-nums ${tab.valueColor}`}
                >
                  {formatStatNumber(tab.count)}
                </p>
                {isActive ? (
                  <span className="rounded-full bg-brand-navy px-2 py-0.5 text-[10px] font-semibold text-white">
                    Đang xem
                  </span>
                ) : null}
              </div>
              <p className="mt-1 line-clamp-1 text-xs text-ink-muted">
                {tab.subtitle}
              </p>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white p-10 text-center text-sm text-ink-muted shadow-xs">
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
          <div className="space-y-4">
            {outgoingDocs.map((outDoc) => (
              <div
                key={outDoc.id}
                className="space-y-3.5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs transition-all hover:shadow-md"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        label={OUTGOING_DOC_TYPE_LABELS[outDoc.doc_type]}
                        tone="sky"
                      />
                      <StatusBadge
                        label={OUTGOING_STATUS_LABELS[outDoc.workflow_status]}
                        tone={OUTGOING_STATUS_TONES[outDoc.workflow_status]}
                      />
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-ink-muted">
                        Phiên bản v{outDoc.current_version?.version_number ?? 1}
                      </span>
                    </div>
                    <p
                      title={outDoc.title_summary}
                      className="text-base font-bold text-ink-primary"
                    >
                      {outDoc.title_summary}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Người soạn:{" "}
                      <strong className="text-ink-primary">
                        {outDoc.creator?.full_name ?? "Cán bộ"}
                      </strong>{" "}
                      • Cập nhật: {formatDateVN(outDoc.updated_at)}
                    </p>
                  </div>
                  <Link
                    href={`/cong-van-di/${outDoc.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-brand-navy px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-navy-hover"
                  >
                    <span>Xem bản A4 & Duyệt</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <WorkflowProgressStepper
                  steps={buildOutgoingLifecycleSteps(outDoc.workflow_status)}
                  compact
                />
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
        <div className="space-y-4">
          {extensionTasks.map((task) => {
            const lastReq = task.submissions?.find(
              (s) => s.action_type === "DE_NGHI_GIA_HAN"
            );
            const isOverdue = isDateOverdueVN(task.internal_deadline_date);
            const isDueSoon = isDateDueSoonVN(task.internal_deadline_date, 2);

            return (
              <div
                key={task.id}
                className={`space-y-3.5 rounded-2xl border bg-white p-5 shadow-xs ${
                  isOverdue
                    ? "border-red-300 border-l-4 border-l-brand-crimson bg-red-50/15"
                    : "border-amber-200 border-l-4 border-l-brand-amber"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge label="Đề nghị gia hạn" tone="amber" />
                      {isOverdue ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-crimson px-2.5 py-0.5 text-xs font-bold text-white">
                          <AlertTriangle className="h-3 w-3" />
                          <span>Đã quá hạn nội bộ</span>
                        </span>
                      ) : isDueSoon ? (
                        <StatusBadge label="Sắp đến hạn" tone="amber" />
                      ) : null}
                      <span className="text-xs font-semibold text-brand-navy">
                        {task.lead_department?.name ?? "Bộ phận"}
                      </span>
                    </div>
                    <p className="text-base font-bold text-ink-primary">
                      {task.title}
                    </p>
                    <p className="text-xs text-ink-muted">
                      Hạn hiện tại:{" "}
                      <strong
                        className={
                          isOverdue ? "text-brand-crimson" : "text-ink-primary"
                        }
                      >
                        {formatDateVN(task.internal_deadline_date)}
                      </strong>{" "}
                      → Đề xuất mới:{" "}
                      <strong className="text-brand-navy">
                        {formatDateVN(lastReq?.requested_new_deadline)}
                      </strong>
                    </p>
                    {lastReq?.note ? (
                      <p className="rounded-xl bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                        <strong>Lý do:</strong>{" "}
                        {formatIsoDatesInTextVN(lastReq.note)}
                      </p>
                    ) : null}
                  </div>
                  {canApprove || task.verifier_user_id === currentUserId ? (
                    <div className="flex shrink-0 gap-2">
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
                        className="rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-brand-crimson transition-colors hover:bg-red-50 disabled:opacity-50"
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
                        className="rounded-xl bg-brand-emerald px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 disabled:opacity-50"
                      >
                        Duyệt gia hạn
                      </button>
                    </div>
                  ) : null}
                </div>

                <WorkflowProgressStepper
                  steps={buildTaskLifecycleSteps(task.status, {
                    isOverdue,
                    isDueSoon,
                  })}
                  compact
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
