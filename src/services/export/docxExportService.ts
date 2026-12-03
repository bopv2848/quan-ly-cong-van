import {
  AlignmentType,
  BorderStyle,
  convertMillimetersToTwip,
  Document,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import {
  OUTGOING_DOC_TYPE_LABELS,
  OUTGOING_DOC_TYPES,
  type OutgoingDocType,
} from "@/constants/statuses";
import type { OutgoingContentJson } from "@/types/domain.types";
import { getDefaultSymbolSuffix } from "@/utils/nd30FormatRules";

const FONT_NAME = "Times New Roman";

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
} as const;

const CELL_NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
} as const;

function formatIssueDateLine(
  locality: string,
  issuedDate: string | null
): string {
  const loc = locality.trim() || "Tân Hải";
  if (!issuedDate || !/^\d{4}-\d{2}-\d{2}$/.test(issuedDate)) {
    return `${loc}, ngày ... tháng ... năm ...`;
  }
  const [year, month, day] = issuedDate.split("-");
  return `${loc}, ngày ${day} tháng ${month} năm ${year}`;
}

export async function generateNd30DocxBuffer(params: {
  docType: OutgoingDocType;
  officialSymbol: string | null;
  issuedDate: string | null;
  schoolSymbolCode: string;
  content: OutgoingContentJson;
  recipients: string[];
}): Promise<Buffer> {
  const { docType, officialSymbol, issuedDate, schoolSymbolCode, content, recipients } =
    params;

  const symbolDisplay =
    officialSymbol?.trim() ||
    `.../${getDefaultSymbolSuffix(docType, schoolSymbolCode)}`;
  const dateLine = formatIssueDateLine(content.locality_name, issuedDate);
  const cleanedRecipients = recipients.map((r) => r.trim()).filter(Boolean);
  const signerTitleLines = content.signer_title
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  const headerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 42, type: WidthType.PERCENTAGE },
            borders: CELL_NO_BORDER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: content.governing_body.toUpperCase(),
                    font: FONT_NAME,
                    size: 24,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: content.school_name.toUpperCase(),
                    font: FONT_NAME,
                    size: 24,
                    bold: true,
                    underline: {},
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 80, after: 120 },
                children: [
                  new TextRun({
                    text: `Số: ${symbolDisplay}`,
                    font: FONT_NAME,
                    size: 26,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 58, type: WidthType.PERCENTAGE },
            borders: CELL_NO_BORDER,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  new TextRun({
                    text: "CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM",
                    font: FONT_NAME,
                    size: 24,
                    bold: true,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: "Độc lập - Tự do - Hạnh phúc",
                    font: FONT_NAME,
                    size: 26,
                    bold: true,
                    underline: {},
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 80, after: 120 },
                children: [
                  new TextRun({
                    text: dateLine,
                    font: FONT_NAME,
                    size: 26,
                    italics: true,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const bodyChildren: Array<Paragraph | Table> = [headerTable];

  if (docType === OUTGOING_DOC_TYPES.CONG_VAN) {
    bodyChildren.push(
      new Paragraph({
        spacing: { before: 120, after: 160 },
        children: [
          new TextRun({
            text: content.doc_title.trim(),
            font: FONT_NAME,
            size: 26,
          }),
        ],
      })
    );
  } else {
    bodyChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 180, after: 60 },
        children: [
          new TextRun({
            text: OUTGOING_DOC_TYPE_LABELS[docType].toUpperCase(),
            font: FONT_NAME,
            size: 28,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: content.doc_title.trim(),
            font: FONT_NAME,
            size: 28,
            bold: true,
          }),
        ],
      })
    );
  }

  if (content.kinh_gui.trim()) {
    bodyChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: `Kính gửi: ${content.kinh_gui.trim()}`,
            font: FONT_NAME,
            size: 28,
          }),
        ],
      })
    );
  }

  if (content.legal_bases.trim()) {
    const baseLines = content.legal_bases
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    for (const line of baseLines) {
      bodyChildren.push(
        new Paragraph({
          alignment: AlignmentType.BOTH,
          indent: { firstLine: convertMillimetersToTwip(12.7) },
          spacing: { after: 100, line: 276 },
          children: [
            new TextRun({
              text: line,
              font: FONT_NAME,
              size: 28,
              italics: true,
            }),
          ],
        })
      );
    }
    if (docType === OUTGOING_DOC_TYPES.QUYET_DINH) {
      bodyChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 120, after: 140 },
          children: [
            new TextRun({
              text: "QUYẾT ĐỊNH:",
              font: FONT_NAME,
              size: 28,
              bold: true,
            }),
          ],
        })
      );
    }
  }

  for (const para of content.body_paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    bodyChildren.push(
      new Paragraph({
        alignment: AlignmentType.BOTH,
        indent: { firstLine: convertMillimetersToTwip(12.7) },
        spacing: { after: 120, line: 276 },
        children: [
          new TextRun({
            text: trimmed,
            font: FONT_NAME,
            size: 28,
          }),
        ],
      })
    );
  }

  const footerTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: CELL_NO_BORDER,
            children: [
              new Paragraph({
                spacing: { before: 200, after: 60 },
                children: [
                  new TextRun({
                    text: "Nơi nhận:",
                    font: FONT_NAME,
                    size: 24,
                    bold: true,
                    italics: true,
                  }),
                ],
              }),
              ...(cleanedRecipients.length > 0
                ? cleanedRecipients
                : ["Lưu: VT."]
              ).map(
                (r) =>
                  new Paragraph({
                    spacing: { after: 40 },
                    children: [
                      new TextRun({
                        text: r.startsWith("-") ? r : `- ${r}`,
                        font: FONT_NAME,
                        size: 22,
                      }),
                    ],
                  })
              ),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            borders: CELL_NO_BORDER,
            children: [
              ...(signerTitleLines.length > 0
                ? signerTitleLines
                : ["HIỆU TRƯỞNG"]
              ).map(
                (line, idx) =>
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: idx === 0 ? 200 : 20, after: 40 },
                    children: [
                      new TextRun({
                        text: line.toUpperCase(),
                        font: FONT_NAME,
                        size: 26,
                        bold: true,
                      }),
                    ],
                  })
              ),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 720, after: 0 },
                children: [
                  new TextRun({
                    text: content.signer_name.trim() || "(Chờ ký ban hành)",
                    font: FONT_NAME,
                    size: 26,
                    bold: true,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  bodyChildren.push(footerTable);

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
            },
            margin: {
              top: convertMillimetersToTwip(20),
              bottom: convertMillimetersToTwip(20),
              left: convertMillimetersToTwip(30),
              right: convertMillimetersToTwip(15),
            },
          },
        },
        children: bodyChildren,
      },
    ],
  });

  return Packer.toBuffer(doc);
}
