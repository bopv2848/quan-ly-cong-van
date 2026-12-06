"use client";

import {
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  OUTGOING_STATUSES,
  REVIEW_STATUS_LABELS,
  REVIEW_STATUSES,
  VERSION_APPROVAL_LABELS,
} from "@/constants/statuses";
import type {
  OutgoingDocument,
  OutgoingReviewFinding,
  OutgoingVersion,
} from "@/types/domain.types";

interface OutgoingReviewPanelProps {
  doc: OutgoingDocument;
  version: OutgoingVersion;
  canReviewContent: boolean;
  canReviewFormat: boolean;
  canApproveDraft: boolean;
  canSubmit: boolean;
  onUpdated: () => Promise<void>;
}

export function OutgoingReviewPanel({
  doc,
  version,
  canReviewContent,
  canReviewFormat,
  canApproveDraft,
  canSubmit,
  onUpdated,
}: OutgoingReviewPanelProps) {
  const [busy, setBusy] = useState(false);
  const [findings, setFindings] = useState<OutgoingReviewFinding[]>(
    version.review_findings ?? []
  );
  const [contentNote, setContentNote] = useState("");
  const [formatNote, setFormatNote] = useState("");
  const [returnReason, setReturnReason] = useState("");
  const [approveNote, setApproveNote] = useState("");

  const isCurrentVersion = version.id === doc.current_version_id;
  const isPostApproval = [
    OUTGOING_STATUSES.DA_CAP_SO,
    OUTGOING_STATUSES.DA_PHAT_HANH,
    OUTGOING_STATUSES.GUI_THAT_BAI,
    OUTGOING_STATUSES.DA_LUU,
  ].includes(doc.workflow_status as never);

  async function postReview(payload: Record<string, unknown>, okMsg: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/outgoing-docs/${doc.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (json.details?.findings) {
        setFindings(json.details.findings as OutgoingReviewFinding[]);
      }
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không thực hiện được bước rà soát.");
        return;
      }
      if (json.data?.findings) {
        setFindings(json.data.findings as OutgoingReviewFinding[]);
      }
      if (json.data?.notice) {
        toast.info(json.data.notice as string);
      } else if (json.data?.aiModel) {
        toast.success(`${okMsg} (${json.data.aiModel as string})`);
      } else {
        toast.success(okMsg);
      }
      await onUpdated();
    } catch {
      toast.error("Lỗi kết nối khi rà soát dự thảo.");
    } finally {
      setBusy(false);
    }
  }

  async function postApprove(action: "APPROVE_DRAFT" | "RETURN_DRAFT") {
    setBusy(true);
    try {
      const res = await fetch(`/api/outgoing-docs/${doc.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "APPROVE_DRAFT"
            ? {
                action: "APPROVE_DRAFT",
                version_id: version.id,
                note: approveNote.trim() || undefined,
              }
            : {
                action: "RETURN_DRAFT",
                version_id: version.id,
                reason: returnReason.trim(),
              }
        ),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không xử lý được phê duyệt bản thảo.");
        return;
      }
      toast.success(
        action === "APPROVE_DRAFT"
          ? `Đã duyệt bản thảo v${version.version_number}.`
          : `Đã trả lại bản thảo v${version.version_number}.`
      );
      setReturnReason("");
      setApproveNote("");
      await onUpdated();
    } catch {
      toast.error("Lỗi kết nối khi duyệt bản thảo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-ink-primary">
              Kiểm tra thể thức NĐ 30 & Gợi ý Trợ lý AI (v{version.version_number})
            </h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              Hệ thống kiểm tra tự động các trường bắt buộc trước khi cho phép gửi rà soát hoặc duyệt ban hành.
            </p>
          </div>
          {isCurrentVersion && !isPostApproval ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void postReview(
                    { action: "RUN_FORMAT_CHECK", use_ai: false },
                    "Đã kiểm tra luật cứng NĐ 30."
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-brand-navy/25 bg-white px-3.5 py-1.5 text-xs font-semibold text-brand-navy transition-colors hover:border-brand-navy hover:bg-brand-navy hover:text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Kiểm tra NĐ 30</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void postReview(
                    { action: "RUN_FORMAT_CHECK", use_ai: true },
                    "Đã hoàn tất kiểm tra NĐ 30 và gợi ý AI."
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-brand-sky/35 bg-sky-50 px-3.5 py-1.5 text-xs font-semibold text-brand-sky transition-colors hover:bg-sky-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Gợi ý sửa bằng AI</span>
              </button>
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          <StatusBadge
            label={`Nội dung: ${REVIEW_STATUS_LABELS[version.content_review_status]}`}
            tone={
              version.content_review_status === REVIEW_STATUSES.PASSED
                ? "emerald"
                : version.content_review_status === REVIEW_STATUSES.ISSUES_FOUND
                  ? "crimson"
                  : "slate"
            }
          />
          <StatusBadge
            label={`Thể thức: ${REVIEW_STATUS_LABELS[version.format_review_status]}`}
            tone={
              version.format_review_status === REVIEW_STATUSES.PASSED
                ? "emerald"
                : version.format_review_status === REVIEW_STATUSES.ISSUES_FOUND
                  ? "crimson"
                  : "slate"
            }
          />
          <StatusBadge
            label={`Duyệt bản thảo: ${VERSION_APPROVAL_LABELS[version.approval_status]}`}
            tone={
              version.approval_status === "APPROVED"
                ? "emerald"
                : version.approval_status === "RETURNED" ||
                    version.approval_status === "SUPERSEDED_LOCKED"
                  ? "crimson"
                  : "amber"
            }
          />
        </div>

        {findings.length > 0 ? (
          <div className="mt-4 space-y-2">
            {findings.map((f) => (
              <div
                key={f.id}
                className={`rounded-lg border p-3 text-xs ${
                  f.severity === "ERROR"
                    ? "border-red-200 bg-red-50 text-red-950"
                    : "border-amber-200 bg-amber-50 text-amber-950"
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    [{f.severity === "ERROR" ? "Lỗi bắt buộc" : "Gợi ý"}] {f.location}
                  </span>
                </div>
                <p className="mt-1">
                  <strong>Lý do:</strong> {f.reason}
                </p>
                <p className="mt-0.5">
                  <strong>Cách sửa:</strong> {f.suggestion}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
            Chưa phát hiện lỗi thể thức NĐ 30 nào trên phiên bản hiện tại.
          </p>
        )}
      </div>

      {isCurrentVersion && !isPostApproval ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {canReviewContent ? (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
              <p className="font-bold text-brand-navy">1. Rà soát nội dung chuyên môn</p>
              <textarea
                rows={2}
                value={contentNote}
                onChange={(e) => setContentNote(e.target.value)}
                placeholder="Ghi chú lỗi nội dung (bắt buộc nếu trả lại)..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void postReview(
                      { action: "CONTENT_REVIEW", decision: "PASSED" },
                      "Đã xác nhận đạt nội dung."
                    )
                  }
                  className="rounded-lg bg-brand-emerald px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                >
                  Đạt nội dung
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void postReview(
                      {
                        action: "CONTENT_REVIEW",
                        decision: "ISSUES_FOUND",
                        note: contentNote,
                      },
                      "Đã ghi nhận lỗi nội dung và trả lại."
                    )
                  }
                  className="rounded-lg border border-red-300 px-3 py-1.5 font-semibold text-brand-crimson hover:bg-red-50"
                >
                  Yêu cầu sửa
                </button>
              </div>
            </div>
          ) : null}

          {canReviewFormat ? (
            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
              <p className="font-bold text-brand-navy">2. Rà soát thể thức NĐ 30</p>
              <textarea
                rows={2}
                value={formatNote}
                onChange={(e) => setFormatNote(e.target.value)}
                placeholder="Ghi chú lỗi thể thức (bắt buộc nếu đánh dấu lỗi)..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void postReview(
                      { action: "FORMAT_REVIEW", decision: "PASSED" },
                      "Đã xác nhận đạt thể thức NĐ 30."
                    )
                  }
                  className="rounded-lg bg-brand-emerald px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                >
                  Đạt thể thức
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void postReview(
                      {
                        action: "FORMAT_REVIEW",
                        decision: "ISSUES_FOUND",
                        note: formatNote,
                      },
                      "Đã ghi nhận lỗi thể thức và trả lại."
                    )
                  }
                  className="rounded-lg border border-red-300 px-3 py-1.5 font-semibold text-brand-crimson hover:bg-red-50"
                >
                  Lỗi thể thức
                </button>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {isCurrentVersion && !isPostApproval && canSubmit ? (
        <div className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void postReview(
                { action: "SUBMIT_FOR_REVIEW" },
                "Đã gửi dự thảo sang bước Rà soát."
              )
            }
            className="rounded-lg border border-brand-sky/40 bg-sky-50 px-4 py-2 text-xs font-semibold text-brand-sky hover:bg-sky-100"
          >
            Gửi rà soát nội dung & thể thức
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void postReview(
                { action: "SUBMIT_FOR_APPROVAL" },
                "Đã trình Hiệu trưởng duyệt bản thảo."
              )
            }
            className="rounded-lg bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy-hover"
          >
            Trình duyệt bản thảo
          </button>
        </div>
      ) : null}

      {isCurrentVersion && !isPostApproval && canApproveDraft ? (
        <div className="space-y-3 rounded-xl border border-brand-navy/30 bg-white p-5 text-xs shadow-xs">
          <p className="text-sm font-bold text-brand-navy">
            3. Phê duyệt bản thảo (Hiệu trưởng / Phó Hiệu trưởng được ủy quyền)
          </p>
          <input
            type="text"
            value={approveNote}
            onChange={(e) => setApproveNote(e.target.value)}
            placeholder="Ý kiến chỉ đạo khi duyệt (tùy chọn)..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void postApprove("APPROVE_DRAFT")}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-emerald px-4 py-2 font-semibold text-white hover:bg-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Duyệt bản thảo v{version.version_number}</span>
            </button>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <label className="mb-1 block font-semibold text-red-900">
              Hoặc trả lại bản thảo (bắt buộc nêu lý do):
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Nhập lý do trả lại để bộ phận chỉnh sửa..."
                className="flex-1 rounded-lg border border-red-200 px-3 py-2 text-xs"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void postApprove("RETURN_DRAFT")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-crimson px-4 py-2 font-semibold text-white hover:bg-red-700"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Trả lại dự thảo</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
