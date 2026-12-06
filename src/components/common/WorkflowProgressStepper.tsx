import { AlertTriangle, Check } from "lucide-react";
import {
  INCOMING_STATUSES,
  OUTGOING_STATUSES,
  TASK_STATUSES,
  type IncomingWorkflowStatus,
  type OutgoingWorkflowStatus,
  type TaskStatus,
} from "@/constants/statuses";

export type StepVisualState = "done" | "active" | "warning" | "danger" | "pending";

export interface WorkflowProgressStep {
  label: string;
  state: StepVisualState;
  hint?: string;
}

interface WorkflowProgressStepperProps {
  steps: WorkflowProgressStep[];
  title?: string;
  compact?: boolean;
}

export function buildIncomingLifecycleSteps(
  status: IncomingWorkflowStatus
): WorkflowProgressStep[] {
  switch (status) {
    case INCOMING_STATUSES.HANG_DOI:
    case INCOMING_STATUSES.DA_DANG_KY:
      return [
        { label: "Tiếp nhận", state: "active" },
        { label: "Duyệt chỉ đạo", state: "pending" },
        { label: "Chuyển giao", state: "pending" },
        { label: "Nộp minh chứng", state: "pending" },
        { label: "Hoàn thành", state: "pending" },
      ];
    case INCOMING_STATUSES.YEU_CAU_BO_SUNG:
      return [
        { label: "Tiếp nhận", state: "warning", hint: "Cần bổ sung" },
        { label: "Duyệt chỉ đạo", state: "pending" },
        { label: "Chuyển giao", state: "pending" },
        { label: "Nộp minh chứng", state: "pending" },
        { label: "Hoàn thành", state: "pending" },
      ];
    case INCOMING_STATUSES.CHO_DUYET:
      return [
        { label: "Tiếp nhận", state: "done" },
        { label: "Duyệt chỉ đạo", state: "active" },
        { label: "Chuyển giao", state: "pending" },
        { label: "Nộp minh chứng", state: "pending" },
        { label: "Hoàn thành", state: "pending" },
      ];
    case INCOMING_STATUSES.DA_DUYET:
      return [
        { label: "Tiếp nhận", state: "done" },
        { label: "Duyệt chỉ đạo", state: "done" },
        { label: "Chuyển giao", state: "active" },
        { label: "Nộp minh chứng", state: "pending" },
        { label: "Hoàn thành", state: "pending" },
      ];
    case INCOMING_STATUSES.DA_CHUYEN_GIAO:
    case INCOMING_STATUSES.DANG_THUC_HIEN:
      return [
        { label: "Tiếp nhận", state: "done" },
        { label: "Duyệt chỉ đạo", state: "done" },
        { label: "Chuyển giao", state: "done" },
        { label: "Nộp minh chứng", state: "active" },
        { label: "Hoàn thành", state: "pending" },
      ];
    case INCOMING_STATUSES.HOAN_THANH:
    case INCOMING_STATUSES.CHI_DE_BIET_KET_THUC:
      return [
        { label: "Tiếp nhận", state: "done" },
        { label: "Duyệt chỉ đạo", state: "done" },
        { label: "Chuyển giao", state: "done" },
        { label: "Nộp minh chứng", state: "done" },
        { label: "Hoàn thành", state: "done" },
      ];
  }
}

export function buildTaskLifecycleSteps(
  status: TaskStatus,
  options?: { isOverdue?: boolean; isDueSoon?: boolean }
): WorkflowProgressStep[] {
  const overdueOrSoon: StepVisualState = options?.isOverdue
    ? "danger"
    : options?.isDueSoon
      ? "warning"
      : "active";

  switch (status) {
    case TASK_STATUSES.DA_CHUYEN:
      return [
        { label: "Tiếp nhận & Duyệt", state: "done" },
        { label: "Chuyển giao", state: overdueOrSoon, hint: "Chờ nhận việc" },
        { label: "Đang thực hiện", state: "pending" },
        { label: "Nộp minh chứng", state: "pending" },
        { label: "Hoàn thành", state: "pending" },
      ];
    case TASK_STATUSES.DA_XAC_NHAN_NHAN:
    case TASK_STATUSES.DANG_LAM:
      return [
        { label: "Tiếp nhận & Duyệt", state: "done" },
        { label: "Chuyển giao", state: "done" },
        {
          label: "Đang thực hiện",
          state: overdueOrSoon,
          hint: options?.isOverdue
            ? "Quá hạn"
            : options?.isDueSoon
              ? "Sắp hạn"
              : undefined,
        },
        { label: "Nộp minh chứng", state: "pending" },
        { label: "Hoàn thành", state: "pending" },
      ];
    case TASK_STATUSES.DE_NGHI_GIA_HAN:
      return [
        { label: "Tiếp nhận & Duyệt", state: "done" },
        { label: "Chuyển giao", state: "done" },
        { label: "Xin gia hạn", state: "warning", hint: "Chờ duyệt" },
        { label: "Nộp minh chứng", state: "pending" },
        { label: "Hoàn thành", state: "pending" },
      ];
    case TASK_STATUSES.YEU_CAU_BO_SUNG:
      return [
        { label: "Tiếp nhận & Duyệt", state: "done" },
        { label: "Chuyển giao", state: "done" },
        { label: "Cần bổ sung", state: "danger", hint: "Làm lại" },
        { label: "Nộp minh chứng", state: "pending" },
        { label: "Hoàn thành", state: "pending" },
      ];
    case TASK_STATUSES.DA_NOP:
      return [
        { label: "Tiếp nhận & Duyệt", state: "done" },
        { label: "Chuyển giao", state: "done" },
        { label: "Đang thực hiện", state: "done" },
        { label: "Nộp minh chứng", state: "active", hint: "Chờ nghiệm thu" },
        { label: "Hoàn thành", state: "pending" },
      ];
    case TASK_STATUSES.HOAN_THANH:
      return [
        { label: "Tiếp nhận & Duyệt", state: "done" },
        { label: "Chuyển giao", state: "done" },
        { label: "Đang thực hiện", state: "done" },
        { label: "Nộp minh chứng", state: "done" },
        { label: "Hoàn thành", state: "done" },
      ];
  }
}

export function buildOutgoingLifecycleSteps(
  status: OutgoingWorkflowStatus
): WorkflowProgressStep[] {
  switch (status) {
    case OUTGOING_STATUSES.NHAP:
      return [
        { label: "Soạn thảo", state: "active" },
        { label: "Rà soát", state: "pending" },
        { label: "Duyệt bản thảo", state: "pending" },
        { label: "Ký & Cấp số", state: "pending" },
        { label: "Phát hành", state: "pending" },
      ];
    case OUTGOING_STATUSES.TRA_LAI:
      return [
        { label: "Soạn thảo", state: "danger", hint: "Trả lại sửa" },
        { label: "Rà soát", state: "pending" },
        { label: "Duyệt bản thảo", state: "pending" },
        { label: "Ký & Cấp số", state: "pending" },
        { label: "Phát hành", state: "pending" },
      ];
    case OUTGOING_STATUSES.CHO_RA_SOAT:
      return [
        { label: "Soạn thảo", state: "done" },
        { label: "Rà soát", state: "active" },
        { label: "Duyệt bản thảo", state: "pending" },
        { label: "Ký & Cấp số", state: "pending" },
        { label: "Phát hành", state: "pending" },
      ];
    case OUTGOING_STATUSES.CHO_DUYET:
      return [
        { label: "Soạn thảo", state: "done" },
        { label: "Rà soát", state: "done" },
        { label: "Duyệt bản thảo", state: "active" },
        { label: "Ký & Cấp số", state: "pending" },
        { label: "Phát hành", state: "pending" },
      ];
    case OUTGOING_STATUSES.DA_DUYET_BAN_THAO:
    case OUTGOING_STATUSES.DA_KY:
      return [
        { label: "Soạn thảo", state: "done" },
        { label: "Rà soát", state: "done" },
        { label: "Duyệt bản thảo", state: "done" },
        { label: "Ký & Cấp số", state: "active" },
        { label: "Phát hành", state: "pending" },
      ];
    case OUTGOING_STATUSES.DA_CAP_SO:
      return [
        { label: "Soạn thảo", state: "done" },
        { label: "Rà soát", state: "done" },
        { label: "Duyệt bản thảo", state: "done" },
        { label: "Ký & Cấp số", state: "done" },
        { label: "Phát hành", state: "active" },
      ];
    case OUTGOING_STATUSES.GUI_THAT_BAI:
      return [
        { label: "Soạn thảo", state: "done" },
        { label: "Rà soát", state: "done" },
        { label: "Duyệt bản thảo", state: "done" },
        { label: "Ký & Cấp số", state: "done" },
        { label: "Phát hành", state: "danger", hint: "Gửi lỗi" },
      ];
    case OUTGOING_STATUSES.DA_PHAT_HANH:
    case OUTGOING_STATUSES.DA_LUU:
      return [
        { label: "Soạn thảo", state: "done" },
        { label: "Rà soát", state: "done" },
        { label: "Duyệt bản thảo", state: "done" },
        { label: "Ký & Cấp số", state: "done" },
        { label: "Phát hành", state: "done" },
      ];
  }
}

export function WorkflowProgressStepper({
  steps,
  title,
  compact = false,
}: WorkflowProgressStepperProps) {
  return (
    <div
      className={`rounded-xl border border-slate-200/80 bg-slate-50/80 ${
        compact ? "px-3 py-2" : "px-3.5 py-2.5"
      }`}
      aria-label={title ?? "Tiến trình vòng đời xử lý"}
    >
      {title ? (
        <p className="mb-2 text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
          {title}
        </p>
      ) : null}
      <ol className="grid grid-cols-2 gap-x-2 gap-y-2.5 sm:grid-cols-5 sm:gap-y-0">
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          const nextStep = steps[idx + 1];
          const connectorDone =
            step.state === "done" && nextStep && nextStep.state !== "pending";

          const nodeClass =
            step.state === "done"
              ? "border-brand-emerald bg-brand-emerald text-white"
              : step.state === "active"
                ? "border-brand-sky bg-brand-sky text-white ring-4 ring-blue-100"
                : step.state === "warning"
                  ? "border-brand-amber bg-brand-amber text-white ring-4 ring-amber-100"
                  : step.state === "danger"
                    ? "border-brand-crimson bg-brand-crimson text-white ring-4 ring-red-100"
                    : "border-slate-300 bg-white text-slate-400";

          const labelClass =
            step.state === "done"
              ? "font-semibold text-ink-primary"
              : step.state === "active"
                ? "font-bold text-brand-navy"
                : step.state === "warning"
                  ? "font-bold text-amber-800"
                  : step.state === "danger"
                    ? "font-bold text-brand-crimson"
                    : "font-medium text-slate-400";

          return (
            <li key={`${step.label}-${idx}`} className="relative flex flex-col">
              <div className="flex items-center">
                <span
                  className={`relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold transition-colors ${nodeClass}`}
                >
                  {step.state === "done" ? (
                    <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  ) : step.state === "warning" || step.state === "danger" ? (
                    <AlertTriangle className="h-3 w-3" />
                  ) : (
                    <span>{idx + 1}</span>
                  )}
                </span>
                {!isLast ? (
                  <span
                    aria-hidden="true"
                    className={`hidden h-0.5 flex-1 sm:block ${
                      connectorDone ? "bg-brand-emerald/70" : "bg-slate-200"
                    }`}
                  />
                ) : null}
              </div>
              <div className="mt-1.5 pr-1">
                <p className={`text-[11px] leading-tight ${labelClass}`}>
                  {step.label}
                </p>
                {step.hint ? (
                  <p
                    className={`mt-0.5 text-[10px] font-semibold ${
                      step.state === "danger"
                        ? "text-brand-crimson"
                        : step.state === "warning"
                          ? "text-amber-700"
                          : "text-brand-sky"
                    }`}
                  >
                    {step.hint}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
