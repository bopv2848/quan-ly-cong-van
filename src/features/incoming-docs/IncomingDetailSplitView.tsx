"use client";

import Link from "next/link";
import { AlertTriangle, ArrowLeft, Clock } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  buildIncomingLifecycleSteps,
  WorkflowProgressStepper,
} from "@/components/common/WorkflowProgressStepper";
import { WorkspaceSkeleton } from "@/components/common/WorkspaceSkeleton";
import {
  CONFIDENTIALITY_LABELS,
  CONFIDENTIALITY_LEVELS,
  INCOMING_STATUS_LABELS,
  INCOMING_STATUS_TONES,
  INCOMING_STATUSES,
  URGENCY_LABELS,
  URGENCY_TONES,
  type UrgencyLevel,
} from "@/constants/statuses";
import {
  calculateDuePresentAt,
  formatDateTimeVN,
  formatDocSequence,
} from "@/utils/dateVietnam";
import { DocumentFilePreview } from "./DocumentFilePreview";
import { IncomingDirectivesHistory } from "./IncomingDirectivesHistory";
import { IncomingExtractionPanel } from "./IncomingExtractionPanel";
import { IncomingMetaEditor } from "./IncomingMetaEditor";
import { IncomingPresentModal } from "./IncomingPresentModal";
import { useIncomingDocDetail } from "./useIncomingDocDetail";

interface IncomingDetailSplitViewProps {
  docId: string;
  canEditAndPresent: boolean;
  canApprove: boolean;
}

export function IncomingDetailSplitView({
  docId,
  canEditAndPresent,
  canApprove,
}: IncomingDetailSplitViewProps) {
  const vm = useIncomingDocDetail(docId);

  if (vm.loading) {
    return <WorkspaceSkeleton variant="detail" />;
  }

  if (!vm.data) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950 shadow-xs">
        Không thể truy cập hồ sơ này hoặc hồ sơ không tồn tại.{" "}
        <Link href="/cong-van-den" className="font-semibold underline">
          Quay lại Công văn đến
        </Link>
      </div>
    );
  }

  const { document: doc, files, extractions, directives, tasks, aiConfig } = vm.data;
  const latestExt = extractions[0] ?? null;
  const latestDir = directives[0] ?? null;
  const primaryFile =
    files.find((f) => f.id === doc.primary_file_id) ?? files[0] ?? null;

  const duePresentAt =
    latestDir?.due_present_at ??
    calculateDuePresentAt(doc.received_at, doc.urgency_level as UrgencyLevel);
  const isPendingPresent = [
    INCOMING_STATUSES.HANG_DOI,
    INCOMING_STATUSES.DA_DANG_KY,
    INCOMING_STATUSES.YEU_CAU_BO_SUNG,
  ].includes(doc.workflow_status as never);
  const canPresentNow = canEditAndPresent && isPendingPresent;
  const isOverduePresent =
    isPendingPresent && new Date(duePresentAt).getTime() < Date.now();

  return (
    <div className="space-y-5">
      <div className="space-y-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/cong-van-den"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:border-brand-navy/30 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Danh sách</span>
            </Link>
            <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-mono text-xs font-bold text-brand-navy tabular-nums">
              {doc.incoming_number
                ? `Số đến: ${formatDocSequence(doc.incoming_number)}/${doc.registry_year}`
                : "Chưa cấp số đến"}
            </span>
            <StatusBadge
              label={INCOMING_STATUS_LABELS[doc.workflow_status]}
              tone={INCOMING_STATUS_TONES[doc.workflow_status]}
            />
            <StatusBadge
              label={URGENCY_LABELS[doc.urgency_level]}
              tone={URGENCY_TONES[doc.urgency_level]}
            />
            <StatusBadge
              label={`Độ mật: ${CONFIDENTIALITY_LABELS[doc.confidentiality_level]}`}
              tone={
                doc.confidentiality_level === CONFIDENTIALITY_LEVELS.THUONG
                  ? "slate"
                  : "crimson"
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-semibold tabular-nums ${
                isOverduePresent || latestDir?.is_late_presentation
                  ? "bg-red-50 text-brand-crimson ring-1 ring-red-200"
                  : "bg-slate-100 text-ink-muted"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>
                Mốc trình Điều 23: {formatDateTimeVN(duePresentAt)}
                {isOverduePresent ? " (Quá hạn trình!)" : ""}
              </span>
            </span>

            {canApprove && doc.workflow_status === INCOMING_STATUSES.CHO_DUYET ? (
              <Link
                href="/ho-so-cho-duyet"
                className="rounded-xl bg-brand-emerald px-3.5 py-1.5 font-semibold text-white transition-colors hover:bg-emerald-700"
              >
                Đi tới Duyệt chỉ đạo
              </Link>
            ) : null}
          </div>
        </div>

        <WorkflowProgressStepper
          steps={buildIncomingLifecycleSteps(doc.workflow_status)}
          title="Tiến trình vòng đời công văn đến"
          compact
        />
      </div>

      {latestDir?.return_reason &&
      doc.workflow_status === INCOMING_STATUSES.YEU_CAU_BO_SUNG ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 border-l-4 border-l-brand-crimson bg-red-50/70 p-4 text-xs text-red-900 shadow-xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-brand-crimson" />
          <div>
            <p className="font-bold">Hồ sơ bị trả lại yêu cầu bổ sung:</p>
            <p className="mt-0.5">{latestDir.return_reason}</p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-6 lg:sticky lg:top-20 lg:self-start">
          <DocumentFilePreview
            files={files}
            primaryFileId={doc.primary_file_id}
            targetPage={vm.targetPage}
          />
        </div>

        <div className="space-y-5 lg:col-span-6">
          <IncomingMetaEditor
            canEditAndPresent={canEditAndPresent}
            issuingAgency={vm.issuingAgency}
            onIssuingAgencyChange={vm.setIssuingAgency}
            officialSymbol={vm.officialSymbol}
            onOfficialSymbolChange={vm.setOfficialSymbol}
            issuedDate={vm.issuedDate}
            onIssuedDateChange={vm.setIssuedDate}
            summary={vm.summary}
            onSummaryChange={vm.setSummary}
            sourceDeadlineDate={vm.sourceDeadlineDate}
            onSourceDeadlineDateChange={vm.setSourceDeadlineDate}
            sourceDeadlineText={vm.sourceDeadlineText}
            onSourceDeadlineTextChange={vm.setSourceDeadlineText}
            missingAppendixFlag={vm.missingAppendixFlag}
            onMissingAppendixFlagChange={vm.setMissingAppendixFlag}
            uploadingAppendix={vm.uploadingAppendix}
            onUploadAppendix={(e) => void vm.handleUploadExtraAppendix(e)}
            saving={vm.saving}
            onSave={() => void vm.handleSaveMetadata()}
          />

          {canEditAndPresent ? (
            <IncomingExtractionPanel
              latestExt={latestExt}
              runningAi={vm.runningAi}
              aiRunMode={vm.aiRunMode}
              aiConfig={aiConfig}
              primaryFileSize={primaryFile?.file_size ?? null}
              aiBlockedBanner={vm.aiBlockedBanner}
              fallbackNotice={vm.fallbackNotice}
              manualRequirementsText={vm.manualRequirementsText}
              onManualRequirementsChange={vm.setManualRequirementsText}
              onRunExtraction={(mode) => void vm.handleRunExtraction(mode)}
              onConfirmExtraction={(extId) => void vm.handleSaveMetadata(extId)}
              onApplyToForm={vm.handleApplyExtractionToForm}
              onSaveManualExtraction={() => void vm.handleSaveManualExtraction()}
              onJumpToPage={vm.setTargetPage}
            />
          ) : null}

          <IncomingDirectivesHistory
            canPresentNow={canPresentNow}
            proposedDirective={vm.proposedDirective}
            onProposedDirectiveChange={vm.setProposedDirective}
            presenting={vm.presenting}
            onRequestPresent={() => vm.setShowPresentModal(true)}
            directives={directives}
            tasks={tasks}
          />
        </div>
      </div>

      <IncomingPresentModal
        open={vm.showPresentModal}
        incomingNumber={doc.incoming_number}
        registryYear={doc.registry_year}
        summary={vm.summary}
        proposedDirective={vm.proposedDirective}
        hasUnverifiedExtraction={Boolean(
          latestExt?.has_unverified_flags && !latestExt?.is_confirmed_by_clerk
        )}
        submitting={vm.presenting}
        onClose={() => vm.setShowPresentModal(false)}
        onConfirm={() => void vm.handlePresentToLeader()}
      />
    </div>
  );
}
