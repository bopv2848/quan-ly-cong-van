"use client";

import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { uploadDocumentFileClient } from "@/services/files/clientUploadService";
import type {
  ApprovalDirective,
  DocumentExtraction,
  DocumentFile,
  IncomingDocument,
  TaskItem,
} from "@/types/domain.types";
import { formatIsoDatesInTextVN } from "@/utils/dateVietnam";

export interface IncomingAiRuntimeConfig {
  model: string;
  thinkingLevel: "low" | "medium" | "high";
  allowAi: boolean;
}

export interface IncomingDetailResponse {
  document: IncomingDocument;
  files: DocumentFile[];
  extractions: DocumentExtraction[];
  directives: ApprovalDirective[];
  tasks: TaskItem[];
  aiConfig?: IncomingAiRuntimeConfig;
}

export function useIncomingDocDetail(docId: string) {
  const [data, setData] = useState<IncomingDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [targetPage, setTargetPage] = useState(1);

  const [officialSymbol, setOfficialSymbol] = useState("");
  const [issuingAgency, setIssuingAgency] = useState("");
  const [issuedDate, setIssuedDate] = useState("");
  const [summary, setSummary] = useState("");
  const [sourceDeadlineDate, setSourceDeadlineDate] = useState("");
  const [sourceDeadlineText, setSourceDeadlineText] = useState("");
  const [missingAppendixFlag, setMissingAppendixFlag] = useState(false);
  const [proposedDirective, setProposedDirective] = useState("");
  const [manualRequirementsText, setManualRequirementsText] = useState("");

  const [saving, setSaving] = useState(false);
  const [runningAi, setRunningAi] = useState(false);
  const [aiRunMode, setAiRunMode] = useState<"AUTO" | "MOCK" | "MANUAL" | null>(
    null
  );
  const [presenting, setPresenting] = useState(false);
  const [showPresentModal, setShowPresentModal] = useState(false);
  const [uploadingAppendix, setUploadingAppendix] = useState(false);
  const [aiBlockedBanner, setAiBlockedBanner] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/incoming-docs/${docId}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tải được chi tiết hồ sơ.");
        setData(null);
        return;
      }
      const detail = json.data as IncomingDetailResponse;
      setData(detail);
      setOfficialSymbol(detail.document.official_symbol ?? "");
      setIssuingAgency(detail.document.issuing_agency);
      setIssuedDate(detail.document.issued_date ?? "");
      setSummary(detail.document.summary);
      setSourceDeadlineDate(detail.document.source_deadline_date ?? "");
      setSourceDeadlineText(
        formatIsoDatesInTextVN(detail.document.source_deadline_text)
      );
      setMissingAppendixFlag(detail.document.missing_appendix_flag);

      const latestExt = detail.extractions[0];
      const latestDir = detail.directives[0];
      setProposedDirective(
        formatIsoDatesInTextVN(
          latestDir?.directive_content ??
            latestExt?.structured_payload?.suggested_directive ??
            ""
        )
      );
      if (detail.document.is_ai_blocked) {
        setAiBlockedBanner(
          "Văn bản thuộc diện Mật / có từ khóa nhạy cảm. Cổng AI đám mây đã bị khóa cứng; vui lòng lập Phiếu trình thủ công."
        );
      }
    } catch {
      toast.error("Lỗi kết nối khi tải chi tiết công văn.");
    } finally {
      setLoading(false);
    }
  }, [docId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function saveMetadata(confirmExtId?: string): Promise<boolean> {
    setSaving(true);
    try {
      const res = await fetch(`/api/incoming-docs/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          official_symbol: officialSymbol.trim() || null,
          issuing_agency: issuingAgency.trim(),
          issued_date: issuedDate || null,
          summary: summary.trim(),
          source_deadline_date: sourceDeadlineDate || null,
          source_deadline_text: sourceDeadlineText.trim() || null,
          missing_appendix_flag: missingAppendixFlag,
          assign_incoming_number: true,
          confirm_extraction_id: confirmExtId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không lưu được thông tin rà soát.");
        return false;
      }
      if (!confirmExtId) toast.success("Đã lưu thông tin rà soát vào hồ sơ gốc.");
      return true;
    } catch {
      toast.error("Lỗi kết nối khi cập nhật hồ sơ.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveMetadata(confirmExtId?: string) {
    const ok = await saveMetadata(confirmExtId);
    if (ok) {
      if (confirmExtId) toast.success("Đã xác nhận đối chiếu kết quả trích xuất.");
      await loadDetail();
    }
  }

  async function handleRunExtraction(mode: "AUTO" | "MOCK") {
    setRunningAi(true);
    setAiRunMode(mode);
    setFallbackNotice(null);
    try {
      const res = await fetch(`/api/incoming-docs/${docId}/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        if (res.status === 403 && json.details?.blocked) {
          setAiBlockedBanner(json.error as string);
        }
        toast.error(json.error ?? "Không thể chạy Trợ lý AI.");
        await loadDetail();
        return;
      }
      if (json.data.fallbackNotice) setFallbackNotice(json.data.fallbackNotice as string);
      toast.success("Đã tạo bản phân tích gợi ý từ Trợ lý AI (Cần đối chiếu).");
      await loadDetail();
    } catch {
      toast.error("Lỗi kết nối khi chạy Trợ lý AI.");
    } finally {
      setRunningAi(false);
      setAiRunMode(null);
    }
  }

  async function handleSaveManualExtraction() {
    if (!summary.trim()) {
      toast.error("Cần nhập trích yếu trước khi lưu Phiếu trình thủ công.");
      return;
    }
    setRunningAi(true);
    setAiRunMode("MANUAL");
    try {
      const lines = manualRequirementsText
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const res = await fetch(`/api/incoming-docs/${docId}/extract`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "MANUAL",
          manualPayload: {
            summary: summary.trim(),
            school_scope: "Văn thư nhập thủ công",
            source_deadline_text: sourceDeadlineText.trim() || null,
            source_deadline_date: sourceDeadlineDate || null,
            suggested_internal_deadline_date: sourceDeadlineDate || null,
            requirements: lines.map((line, i) => ({
              title: `Yêu cầu ${i + 1}`,
              detail: line,
              page_ref: "Thủ công",
              section_ref: "Văn thư tổng hợp",
              needs_verification: false,
            })),
            suggested_departments: [],
            suggested_directive: proposedDirective.trim(),
            missing_appendix_suspected: missingAppendixFlag,
            scan_quality_warning: null,
            warning_flags: [],
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không lưu được Phiếu trình thủ công.");
        return;
      }
      toast.success("Đã lưu dữ liệu Phiếu trình thủ công.");
      await loadDetail();
    } catch {
      toast.error("Lỗi kết nối khi lưu Phiếu trình thủ công.");
    } finally {
      setRunningAi(false);
      setAiRunMode(null);
    }
  }

  async function handlePresentToLeader() {
    setPresenting(true);
    try {
      const savedOk = await saveMetadata(data?.extractions[0]?.id);
      if (!savedOk) return;
      const res = await fetch(`/api/incoming-docs/${docId}/present`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          proposed_directive_content: proposedDirective.trim() || null,
          confirm_extraction_id: data?.extractions[0]?.id ?? null,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không trình được hồ sơ.");
        return;
      }
      setShowPresentModal(false);
      toast.success("Đã gửi Phiếu trình lên Hiệu trưởng phê duyệt.");
      await loadDetail();
    } catch {
      toast.error("Lỗi kết nối khi trình hồ sơ.");
    } finally {
      setPresenting(false);
    }
  }

  async function handleUploadExtraAppendix(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !data) return;

    setUploadingAppendix(true);
    try {
      const uploadRes = await uploadDocumentFileClient({
        file,
        confidentialityLevel: data.document.confidentiality_level,
        ownerEntityType: "incoming_documents",
        ownerEntityId: docId,
      });
      if (!uploadRes.ok) {
        toast.error(uploadRes.error);
        return;
      }

      const patchRes = await fetch(`/api/incoming-docs/${docId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          append_appendix_file_ids: [uploadRes.file.id],
          missing_appendix_flag: false,
        }),
      });
      const patchJson = await patchRes.json();
      if (!patchRes.ok || !patchJson.success) {
        toast.error(patchJson.error ?? "Không gắn được phụ lục vào hồ sơ.");
        return;
      }
      toast.success(`Đã bổ sung phụ lục: ${file.name}`);
      await loadDetail();
    } catch {
      toast.error("Lỗi kết nối khi tải phụ lục.");
    } finally {
      setUploadingAppendix(false);
      e.target.value = "";
    }
  }

  function handleApplyExtractionToForm(ext: DocumentExtraction) {
    const p = ext.structured_payload;
    if (p.summary?.trim()) {
      setSummary(p.summary.trim());
    }
    if (p.source_deadline_date) {
      setSourceDeadlineDate(p.source_deadline_date);
    }
    if (p.source_deadline_text) {
      setSourceDeadlineText(p.source_deadline_text);
    }
    if (p.missing_appendix_suspected) {
      setMissingAppendixFlag(true);
    }
    if (p.suggested_directive?.trim()) {
      setProposedDirective(p.suggested_directive.trim());
    }
    toast.success(
      "Đã điền gợi ý từ AI vào biểu mẫu hồ sơ gốc. Vui lòng rà soát lại rồi bấm 'Lưu rà soát gốc'."
    );
  }

  return {
    data,
    loading,
    targetPage,
    setTargetPage,
    officialSymbol,
    setOfficialSymbol,
    issuingAgency,
    setIssuingAgency,
    issuedDate,
    setIssuedDate,
    summary,
    setSummary,
    sourceDeadlineDate,
    setSourceDeadlineDate,
    sourceDeadlineText,
    setSourceDeadlineText,
    missingAppendixFlag,
    setMissingAppendixFlag,
    proposedDirective,
    setProposedDirective,
    manualRequirementsText,
    setManualRequirementsText,
    saving,
    runningAi,
    aiRunMode,
    presenting,
    showPresentModal,
    setShowPresentModal,
    uploadingAppendix,
    aiBlockedBanner,
    fallbackNotice,
    handleSaveMetadata,
    handleRunExtraction,
    handleSaveManualExtraction,
    handleApplyExtractionToForm,
    handlePresentToLeader,
    handleUploadExtraAppendix,
  };
}
