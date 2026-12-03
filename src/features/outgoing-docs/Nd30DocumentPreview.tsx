"use client";

import { Download, Printer } from "lucide-react";
import {
  OUTGOING_DOC_TYPE_LABELS,
  OUTGOING_DOC_TYPES,
  type OutgoingDocType,
} from "@/constants/statuses";
import type { OutgoingContentJson } from "@/types/domain.types";
import { getDefaultSymbolSuffix } from "@/utils/nd30FormatRules";

interface Nd30DocumentPreviewProps {
  docId: string;
  versionId: string;
  versionNumber: number;
  docType: OutgoingDocType;
  officialSymbol: string | null;
  issuedDate: string | null;
  schoolSymbolCode: string;
  content: OutgoingContentJson;
  recipients: string[];
  isLockedVersion?: boolean;
}

function formatDateLine(locality: string, issuedDate: string | null): string {
  const loc = locality.trim() || "Tân Hải";
  if (!issuedDate || !/^\d{4}-\d{2}-\d{2}$/.test(issuedDate)) {
    return `${loc}, ngày ... tháng ... năm ...`;
  }
  const [year, month, day] = issuedDate.split("-");
  return `${loc}, ngày ${day} tháng ${month} năm ${year}`;
}

export function Nd30DocumentPreview({
  docId,
  versionId,
  versionNumber,
  docType,
  officialSymbol,
  issuedDate,
  schoolSymbolCode,
  content,
  recipients,
  isLockedVersion = false,
}: Nd30DocumentPreviewProps) {
  const symbolDisplay =
    officialSymbol?.trim() ||
    `.../${getDefaultSymbolSuffix(docType, schoolSymbolCode)}`;
  const dateLine = formatDateLine(content.locality_name, issuedDate);
  const cleanedRecipients = recipients.map((r) => r.trim()).filter(Boolean);
  const signerLines = content.signer_title
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="nd30-print-root flex flex-col rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
        <div>
          <p className="text-sm font-bold text-brand-navy">
            Xem trước bản in chuẩn NĐ 30 (Khổ A4 • v{versionNumber})
          </p>
          <p className="text-xs text-slate-500">
            Lề chuẩn: Trên 20mm • Dưới 20mm • Trái 30mm • Phải 15mm (Times New Roman)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/outgoing-docs/${docId}/export/docx?versionId=${versionId}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-navy/30 bg-white px-3 py-1.5 text-xs font-semibold text-brand-navy hover:bg-brand-navy/5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Tải Word (.docx)</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-navy-hover"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>In / Lưu PDF</span>
          </button>
        </div>
      </div>

      <div className="overflow-auto bg-slate-100 p-3 sm:p-5 print:overflow-visible print:bg-white print:p-0">
        <div
          className="nd30-a4-sheet relative mx-auto w-full max-w-[210mm] rounded border border-slate-300 bg-white p-6 text-[13pt] leading-[1.45] text-black shadow-sm sm:px-[22mm] sm:py-[16mm]"
          style={{ fontFamily: '"Times New Roman", Times, serif' }}
        >
          {isLockedVersion ? (
            <div className="no-print mb-3 rounded border border-red-300 bg-red-50 px-3 py-1.5 text-center font-sans text-xs font-semibold text-red-800">
              PHIÊN BẢN ĐÃ KHÓA (v{versionNumber}) — Không còn hiệu lực phát hành
            </div>
          ) : null}

          <div className="grid grid-cols-12 gap-3 text-center">
            <div className="col-span-5">
              <p className="text-[11.5pt] uppercase leading-snug">
                {content.governing_body || "UBND XÃ TÂN HẢI"}
              </p>
              <p className="text-[11.5pt] font-bold uppercase leading-snug">
                {content.school_name || "TRƯỜNG THCS TÂN HẢI"}
              </p>
              <div className="mx-auto my-1 h-[1px] w-24 bg-black" />
              <p className="mt-1.5 text-[12pt]">Số: {symbolDisplay}</p>
            </div>

            <div className="col-span-7">
              <p className="text-[11.5pt] font-bold uppercase leading-snug">
                CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM
              </p>
              <p className="text-[12.5pt] font-bold leading-snug">
                Độc lập - Tự do - Hạnh phúc
              </p>
              <div className="mx-auto my-1 h-[1px] w-40 bg-black" />
              <p className="mt-1.5 text-[12.5pt] italic">{dateLine}</p>
            </div>
          </div>

          <div className="mt-5">
            {docType === OUTGOING_DOC_TYPES.CONG_VAN ? (
              <p className="text-[12.5pt] leading-snug">
                {content.doc_title || "V/v ..."}
              </p>
            ) : (
              <div className="text-center">
                <p className="text-[13.5pt] font-bold uppercase">
                  {OUTGOING_DOC_TYPE_LABELS[docType]}
                </p>
                <p className="mt-1 text-[13pt] font-bold">
                  {content.doc_title || "Về việc ..."}
                </p>
              </div>
            )}
          </div>

          {content.kinh_gui.trim() ? (
            <p className="mt-3 text-center text-[13pt]">
              Kính gửi: {content.kinh_gui}
            </p>
          ) : null}

          {content.legal_bases.trim() ? (
            <div className="mt-3 space-y-1.5 text-justify text-[13pt] italic">
              {content.legal_bases
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter(Boolean)
                .map((line, i) => (
                  <p key={i} className="indent-[12.7mm]">
                    {line}
                  </p>
                ))}
              {docType === OUTGOING_DOC_TYPES.QUYET_DINH ? (
                <p className="pt-1 text-center font-bold not-italic uppercase">
                  QUYẾT ĐỊNH:
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-3 space-y-2 text-justify text-[13pt]">
            {content.body_paragraphs
              .map((p) => p.trim())
              .filter(Boolean)
              .map((para, idx) => (
                <p key={idx} className="whitespace-pre-line indent-[12.7mm]">
                  {para}
                </p>
              ))}
          </div>

          <div className="mt-6 grid grid-cols-12 gap-4">
            <div className="col-span-6 text-[11pt]">
              <p className="text-[11.5pt] font-bold italic">Nơi nhận:</p>
              <ul className="mt-1 space-y-0.5">
                {(cleanedRecipients.length > 0
                  ? cleanedRecipients
                  : ["Lưu: VT."]
                ).map((item, idx) => (
                  <li key={idx}>
                    {item.startsWith("-") ? item : `- ${item}`}
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-span-6 text-center text-[12.5pt]">
              {(signerLines.length > 0 ? signerLines : ["HIỆU TRƯỞNG"]).map(
                (line, idx) => (
                  <p key={idx} className="font-bold uppercase leading-snug">
                    {line}
                  </p>
                )
              )}
              <div className="h-16" />
              <p className="font-bold">
                {content.signer_name.trim() || "(Chờ ký ban hành)"}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
