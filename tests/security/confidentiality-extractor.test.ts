import assert from "node:assert/strict";
import { deflateRawSync, deflateSync } from "node:zlib";
import test from "node:test";
import { scanConfidentialityLocally } from "@/services/security/confidentialityScanner";
import { extractDocumentTextFromBuffer } from "@/services/security/documentTextExtractor";

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

function buildZipBuffer(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const rawBuf = Buffer.from(entry.content, "utf8");
    const compressed = deflateRawSync(rawBuf);

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(8, 8); // Deflate
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    nameBuf.copy(localHeader, 30);

    localParts.push(localHeader, compressed);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function buildFlatePdf(streams: Array<{ dictExtra?: string; content: Buffer }>): Buffer {
  const chunks: Buffer[] = [Buffer.from("%PDF-1.7\n", "ascii")];
  streams.forEach((s, idx) => {
    const compressed = deflateSync(s.content);
    chunks.push(
      Buffer.from(
        `${idx + 1} 0 obj\n<< /Length ${compressed.length} /Filter /FlateDecode ${s.dictExtra ?? ""}>>\nstream\n`,
        "ascii"
      ),
      compressed,
      Buffer.from("\nendstream\nendobj\n", "ascii")
    );
  });
  chunks.push(Buffer.from("%%EOF", "ascii"));
  return Buffer.concat(chunks);
}

test("DOCX nén XML chứa từ khóa TỐI MẬT trong header/body bị trích xuất và khóa AI", () => {
  const docxBuffer = buildZipBuffer([
    {
      name: "word/header1.xml",
      content: "<w:hdr><w:p><w:r><w:t>TÀI LIỆU TỐI MẬT</w:t></w:r></w:p></w:hdr>",
    },
    {
      name: "word/document.xml",
      content:
        "<w:document><w:body><w:p><w:r><w:t>Kế hoạch công tác bảo vệ bí mật nhà nước năm học 2026-2027.</w:t></w:r></w:p></w:body></w:document>",
    },
  ]);

  const extracted = extractDocumentTextFromBuffer(docxBuffer, DOCX_MIME);
  assert.equal(extracted.extractedMethod, "DOCX_XML");
  assert.equal(extracted.hasReadableText, true);

  const scan = scanConfidentialityLocally({
    selectedLevel: "THUONG",
    filename: "cong-van-binh-thuong.docx",
    rawTextSnippet: extracted.text,
  });

  assert.equal(scan.isAiBlocked, true);
  assert.ok(scan.matchedIndicators.includes("TOI MAT"));
  assert.ok(scan.matchedIndicators.includes("BI MAT NHA NUOC"));
});

test("PDF nén FlateDecode + ToUnicode CMap chứa tiếng Việt TỐI MẬT bị giải mã và khóa AI", () => {
  const cmapStream = [
    "beginbfchar",
    "<0001> <0054>", // T
    "<0002> <1ED0>", // Ố
    "<0003> <0049>", // I
    "<0004> <0020>", // space
    "<0005> <004D>", // M
    "<0006> <1EAC>", // Ậ
    "<0007> <0054>", // T
    "endbfchar",
  ].join("\n");

  const pageStream = "BT /F1 12 Tf <0001000200030004000500060007> Tj ET";

  const pdfBuffer = buildFlatePdf([
    { content: Buffer.from(cmapStream, "ascii") },
    { content: Buffer.from(pageStream, "ascii") },
  ]);

  const extracted = extractDocumentTextFromBuffer(pdfBuffer, "application/pdf");
  assert.equal(extracted.extractedMethod, "PDF_STREAM");
  assert.match(extracted.text, /TỐI MẬT/);

  const scan = scanConfidentialityLocally({
    selectedLevel: "THUONG",
    filename: "scan-001.pdf",
    rawTextSnippet: extracted.text,
  });

  assert.equal(scan.isAiBlocked, true);
  assert.ok(scan.matchedIndicators.includes("TOI MAT"));
});

test("Văn bản hành chính thông thường (kể cả nhắc từ 'mật khẩu') không bị khóa nhầm", () => {
  const normalDocx = buildZipBuffer([
    {
      name: "word/document.xml",
      content:
        "<w:document><w:body><w:p><w:r><w:t>Thông báo hướng dẫn đổi mật khẩu đăng nhập hệ thống quản lý công văn.</w:t></w:r></w:p></w:body></w:document>",
    },
  ]);

  const extracted = extractDocumentTextFromBuffer(normalDocx, DOCX_MIME);
  const scan = scanConfidentialityLocally({
    selectedLevel: "THUONG",
    filename: "thong-bao-doi-mat-khau.docx",
    rawTextSnippet: extracted.text,
  });

  assert.equal(scan.isAiBlocked, false);
  assert.deepEqual(scan.matchedIndicators, []);
});
