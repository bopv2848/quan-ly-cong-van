import { CONFIDENTIALITY_LEVELS } from "@/constants/statuses";
import { writeAuditLog } from "@/services/security/auditLogService";
import {
  extractDocumentTextSnippet,
  scanConfidentialityLocally,
} from "@/services/security/confidentialityScanner";
import { createSupabaseAdminClient } from "@/services/supabase/admin";
import { downloadPrivateDocumentBuffer } from "@/services/supabase/storageService";
import type {
  AiExtractionPayload,
  CurrentUserContext,
  Department,
  DocumentExtraction,
  DocumentFile,
  IncomingDocument,
} from "@/types/domain.types";
import { runGeminiIncomingExtraction } from "./geminiAdapter";
import { GeminiApiError, type GeminiThinkingLevel } from "./geminiClient";
import {
  runMockIncomingExtraction,
  type ExtractionContextInput,
} from "./mockAiAdapter";

export type ExtractionMode = "AUTO" | "MOCK" | "MANUAL";

export type ExecuteExtractionResult =
  | {
      blocked: true;
      reason: string;
      indicators: string[];
    }
  | {
      blocked: false;
      extraction: DocumentExtraction;
      fallbackNotice?: string;
    };

export async function executeIncomingExtraction(params: {
  doc: IncomingDocument;
  primaryFile: DocumentFile | null;
  mode: ExtractionMode;
  manualPayload?: AiExtractionPayload;
  ctx: CurrentUserContext;
  ipAddress: string | null;
}): Promise<ExecuteExtractionResult> {
  const admin = createSupabaseAdminClient();
  const { doc, primaryFile, mode, ctx, ipAddress } = params;

  let fileBuffer: Buffer | null = null;
  let snippet = doc.summary;

  if (primaryFile) {
    try {
      fileBuffer = await downloadPrivateDocumentBuffer(primaryFile.bucket_path);
      snippet = `${doc.summary}\n${extractDocumentTextSnippet(fileBuffer, primaryFile.mime_type)}`;
    } catch {
      fileBuffer = null;
    }
  }

  // Chốt chặn độ Mật 2 lớp trước khi gửi bất kỳ dữ liệu nào qua AI
  const scan = scanConfidentialityLocally({
    selectedLevel: doc.confidentiality_level,
    filename: primaryFile?.original_filename ?? doc.summary,
    rawTextSnippet: snippet,
  });

  if (
    mode !== "MANUAL" &&
    (doc.is_ai_blocked ||
      doc.confidentiality_level !== CONFIDENTIALITY_LEVELS.THUONG ||
      scan.isAiBlocked)
  ) {
    if (!doc.is_ai_blocked) {
      await admin
        .from("incoming_documents")
        .update({ is_ai_blocked: true })
        .eq("id", doc.id);
    }

    await writeAuditLog({
      actorId: ctx.user.id,
      actorRoleSnapshot: ctx.roleCodes.join(","),
      actionCode: "AI_BLOCKED_CONFIDENTIAL",
      entityType: "incoming_documents",
      entityId: doc.id,
      metadata: {
        confidentiality_level: doc.confidentiality_level,
        matched_indicators: scan.matchedIndicators,
      },
      ipAddress,
    });

    return {
      blocked: true,
      reason:
        "Văn bản thuộc diện Mật / có dấu hiệu từ khóa nhạy cảm. Hệ thống đã khóa cổng AI đám mây; Văn thư vui lòng lập Phiếu trình thủ công và xử lý theo quy trình văn thư mật chuyên trách.",
      indicators: scan.matchedIndicators,
    };
  }

  let provider: "GEMINI" | "MOCK" | "MANUAL" = "MOCK";
  let payload: AiExtractionPayload;
  let fallbackNotice: string | undefined;

  if (mode === "MANUAL") {
    if (!params.manualPayload) {
      throw new Error("Thiếu dữ liệu Phiếu trình thủ công.");
    }
    provider = "MANUAL";
    payload = params.manualPayload;
  } else {
    const [{ data: activeDepartments }, { data: settings }] = await Promise.all(
      [
        admin
          .from("departments")
          .select("id, code, name, type, subject_scope")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        admin
          .from("school_settings")
          .select("*")
          .limit(1)
          .maybeSingle(),
      ]
    );

    const contextInput: ExtractionContextInput = {
      summary: doc.summary,
      issuingAgency: doc.issuing_agency,
      officialSymbol: doc.official_symbol,
      docType: doc.doc_type,
      sourceDeadlineText: doc.source_deadline_text,
      sourceDeadlineDate: doc.source_deadline_date,
      hasAppendixFiles: (doc.appendix_file_ids ?? []).length > 0,
      missingAppendixFlag: doc.missing_appendix_flag,
      isScanned: Boolean(primaryFile?.is_scanned),
      filename: primaryFile?.original_filename ?? null,
      activeDepartments: (activeDepartments ?? []) as Pick<
        Department,
        "id" | "code" | "name" | "type" | "subject_scope"
      >[],
    };

    const canUseGemini =
      mode === "AUTO" &&
      Boolean(process.env.GEMINI_API_KEY?.trim()) &&
      Boolean(settings?.allow_ai_for_internal_docs);

    if (canUseGemini) {
      try {
        const geminiResult = await runGeminiIncomingExtraction({
          ...contextInput,
          fileBuffer,
          fileMimeType: primaryFile?.mime_type ?? null,
          preferredModel:
            typeof settings?.ai_gemini_model === "string"
              ? settings.ai_gemini_model
              : undefined,
          thinkingLevel:
            typeof settings?.ai_thinking_level === "string"
              ? (settings.ai_thinking_level as GeminiThinkingLevel)
              : undefined,
        });
        payload = geminiResult.payload;
        fallbackNotice = geminiResult.fallbackNotice;
        provider = "GEMINI";
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : "Lỗi không xác định";
        console.error("[Gemini incoming extraction fallback]", errMsg);
        payload = runMockIncomingExtraction(contextInput);
        provider = "MOCK";

        if (err instanceof GeminiApiError && (err.status === 401 || err.status === 403)) {
          fallbackNotice =
            "GEMINI_API_KEY không hợp lệ hoặc chưa được cấp quyền; hệ thống đã chuyển sang Mock AI.";
        } else if (err instanceof GeminiApiError && err.status === 404) {
          fallbackNotice =
            "Model Gemini hiện không khả dụng (404); hệ thống đã tạm chuyển sang Mock AI.";
        } else if (err instanceof GeminiApiError && err.status === 429) {
          fallbackNotice =
            "Gemini API tạm thời vượt hạn mức gọi miễn phí (429); hệ thống đã tự động chuyển sang Mock AI.";
        } else if (err instanceof GeminiApiError && err.isTimeout) {
          fallbackNotice =
            "Gemini đọc tệp quá thời gian chờ (kể cả model dự phòng); hệ thống đã chuyển sang Mock AI để không gián đoạn xử lý.";
        } else {
          fallbackNotice =
            "Kết nối Gemini AI tạm thời gián đoạn; hệ thống đã tự động chuyển sang Mock AI (Cần đối chiếu).";
        }
      }
    } else {
      payload = runMockIncomingExtraction(contextInput);
      provider = "MOCK";
      if (mode === "AUTO" && !process.env.GEMINI_API_KEY?.trim()) {
        fallbackNotice =
          "Chưa cấu hình GEMINI_API_KEY; đang chạy ở chế độ Mock AI hỗ trợ thử nghiệm.";
      } else if (mode === "AUTO" && !settings?.allow_ai_for_internal_docs) {
        fallbackNotice =
          "Cấu hình trường hiện đang tắt gửi văn bản nội bộ ra AI ngoài; hệ thống đã dùng Mock AI cục bộ.";
      }
    }
  }

  const hasUnverifiedFlags =
    provider !== "MANUAL" &&
    (payload.warning_flags.length > 0 ||
      payload.missing_appendix_suspected ||
      payload.requirements.some((r) => r.needs_verification));

  const { data: inserted, error: insertError } = await admin
    .from("document_extractions")
    .insert({
      incoming_document_id: doc.id,
      provider,
      raw_text_by_page: [],
      structured_payload: payload,
      has_unverified_flags: hasUnverifiedFlags,
      is_confirmed_by_clerk: provider === "MANUAL",
      created_by: ctx.user.id,
    })
    .select("*")
    .single();

  if (insertError || !inserted) {
    throw new Error(
      `Không lưu được kết quả trích xuất: ${insertError?.message ?? "Lỗi DB"}`
    );
  }

  if (payload.missing_appendix_suspected && !doc.missing_appendix_flag) {
    await admin
      .from("incoming_documents")
      .update({ missing_appendix_flag: true })
      .eq("id", doc.id);
  }

  await writeAuditLog({
    actorId: ctx.user.id,
    actorRoleSnapshot: ctx.roleCodes.join(","),
    actionCode: `INCOMING_EXTRACTION_${provider}`,
    entityType: "incoming_documents",
    entityId: doc.id,
    metadata: {
      extraction_id: inserted.id,
      provider,
      model_used: payload.model_used ?? null,
      has_unverified_flags: hasUnverifiedFlags,
    },
    ipAddress,
  });

  return {
    blocked: false,
    extraction: inserted as DocumentExtraction,
    fallbackNotice,
  };
}
