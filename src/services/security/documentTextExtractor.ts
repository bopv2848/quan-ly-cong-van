import { inflateRawSync, inflateSync } from "node:zlib";

export interface DocumentTextExtractionResult {
  text: string;
  extractedMethod: "DOCX_XML" | "PDF_STREAM" | "RAW_FALLBACK";
  hasReadableText: boolean;
}

const DOCX_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MAX_ENTRY_BYTES = 512 * 1024;
const MAX_DOCX_TOTAL_BYTES = 2 * 1024 * 1024;
const MAX_DOCX_ENTRIES = 64;
const MAX_PDF_STREAMS = 200;
const MAX_PDF_TOTAL_BYTES = 4 * 1024 * 1024;

function extractPrintableUtf8(buffer: Buffer, maxChars: number): string {
  const raw = buffer.toString("utf8", 0, Math.min(buffer.length, 512 * 1024));
  return raw
    .replace(/[^\x20-\x7E\u00C0-\u1EF9\r\n\t]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxChars);
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10))
    );
}

function stripXmlToText(xml: string): string {
  const withBreaks = xml
    .replace(/<\/?(w:p|w:tr|w:br|w:tab|w:cr)[^>]*>/gi, " ")
    .replace(/<[^>]+>/g, "");
  return decodeXmlEntities(withBreaks).replace(/\s+/g, " ").trim();
}

function isRelevantDocxEntry(name: string): boolean {
  if (name === "word/document.xml" || name === "docProps/core.xml") return true;
  if (/^word\/(header|footer)\d*\.xml$/i.test(name)) return true;
  return /^word\/(comments|footnotes|endnotes)\.xml$/i.test(name);
}

function extractDocxText(buffer: Buffer, maxChars: number): string {
  let eocdOffset = -1;
  const searchStart = Math.max(0, buffer.length - 65557);
  for (let i = buffer.length - 22; i >= searchStart; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return "";

  const totalEntries = Math.min(buffer.readUInt16LE(eocdOffset + 10), MAX_DOCX_ENTRIES);
  let cdOffset = buffer.readUInt32LE(eocdOffset + 16);
  const parts: string[] = [];
  let totalDecompressed = 0;

  for (let idx = 0; idx < totalEntries && cdOffset + 46 <= buffer.length; idx++) {
    if (buffer.readUInt32LE(cdOffset) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(cdOffset + 10);
    const compressedSize = buffer.readUInt32LE(cdOffset + 20);
    const nameLen = buffer.readUInt16LE(cdOffset + 28);
    const extraLen = buffer.readUInt16LE(cdOffset + 30);
    const commentLen = buffer.readUInt16LE(cdOffset + 32);
    const localHeaderOffset = buffer.readUInt32LE(cdOffset + 42);
    const entryName = buffer.toString("utf8", cdOffset + 46, cdOffset + 46 + nameLen);
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (!isRelevantDocxEntry(entryName)) continue;
    if (localHeaderOffset + 30 > buffer.length) continue;
    if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) continue;

    const lhNameLen = buffer.readUInt16LE(localHeaderOffset + 26);
    const lhExtraLen = buffer.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > buffer.length || compressedSize > MAX_ENTRY_BYTES * 2) continue;

    try {
      const slice = buffer.subarray(dataStart, dataEnd);
      const rawXmlBuf =
        method === 0
          ? slice.subarray(0, MAX_ENTRY_BYTES)
          : method === 8
            ? inflateRawSync(slice, { maxOutputLength: MAX_ENTRY_BYTES })
            : null;
      if (!rawXmlBuf) continue;
      totalDecompressed += rawXmlBuf.length;
      if (totalDecompressed > MAX_DOCX_TOTAL_BYTES) break;
      const cleaned = stripXmlToText(rawXmlBuf.toString("utf8"));
      if (cleaned) parts.push(cleaned);
    } catch {
      continue;
    }
  }
  return parts.join(" ").slice(0, maxChars).trim();
}

function decodeHexToCodePoint(hex: string): string {
  if (hex.length === 0) return "";
  if (hex.length <= 4) {
    return String.fromCodePoint(parseInt(hex, 16));
  }
  let out = "";
  for (let i = 0; i + 4 <= hex.length; i += 4) {
    out += String.fromCodePoint(parseInt(hex.slice(i, i + 4), 16));
  }
  return out;
}

function parseToUnicodeCMap(
  content: string,
  cmap: Map<string, string>,
  keyLengths: Set<number>
): void {
  if (!content.includes("beginbfchar") && !content.includes("beginbfrange")) return;

  for (const block of content.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const m of block[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) {
      const key = m[1].toUpperCase();
      keyLengths.add(key.length);
      cmap.set(key, decodeHexToCodePoint(m[2]));
    }
  }

  for (const block of content.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of block[1].matchAll(
      /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F]+)>|\[([^\]]+)\])/g
    )) {
      const startHex = m[1].toUpperCase();
      const start = parseInt(startHex, 16);
      const end = Math.min(parseInt(m[2], 16), start + 512);
      const keyLen = startHex.length;
      keyLengths.add(keyLen);

      if (m[3]) {
        const destStart = parseInt(m[3], 16);
        for (let code = start; code <= end; code++) {
          const key = code.toString(16).toUpperCase().padStart(keyLen, "0");
          cmap.set(key, String.fromCodePoint(destStart + (code - start)));
        }
      } else if (m[4]) {
        const dests = Array.from(m[4].matchAll(/<([0-9a-fA-F]+)>/g), (x) => x[1]);
        for (let i = 0; i < dests.length && start + i <= end; i++) {
          const key = (start + i).toString(16).toUpperCase().padStart(keyLen, "0");
          cmap.set(key, decodeHexToCodePoint(dests[i]));
        }
      }
    }
  }
}

function decodePdfLiteral(raw: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "\\" && i + 1 < raw.length) {
      const next = raw[++i];
      if (next === "n") bytes.push(10);
      else if (next === "r") bytes.push(13);
      else if (next === "t") bytes.push(9);
      else if (next === "b" || next === "f") bytes.push(32);
      else if (/[0-7]/.test(next)) {
        const oct = next + raw.slice(i + 1, i + 3).match(/^[0-7]{0,2}/)?.[0];
        i += oct.length - 1;
        bytes.push(parseInt(oct, 8) & 0xff);
      } else bytes.push(next.charCodeAt(0) & 0xff);
    } else {
      bytes.push(ch.charCodeAt(0) & 0xff);
    }
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    let text = "";
    for (let i = 2; i + 1 < bytes.length; i += 2) {
      text += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
    }
    return text;
  }
  return Buffer.from(bytes).toString("latin1");
}

function decodePdfHexString(
  hexRaw: string,
  cmap: Map<string, string>,
  keyLengths: Set<number>
): string {
  const hex = hexRaw.replace(/\s+/g, "").toUpperCase();
  if (!hex) return "";
  if (hex.startsWith("FEFF")) {
    return decodeHexToCodePoint(hex.slice(4));
  }
  if (cmap.size > 0) {
    const orderedLens = Array.from(keyLengths).sort((a, b) => b - a);
    let out = "";
    for (let pos = 0; pos < hex.length; ) {
      let matched = false;
      for (const len of orderedLens) {
        const token = hex.slice(pos, pos + len);
        if (token.length === len && cmap.has(token)) {
          out += cmap.get(token);
          pos += len;
          matched = true;
          break;
        }
      }
      if (!matched) pos += 2;
    }
    if (out.trim()) return out;
  }
  return Buffer.from(hex, "hex").toString("latin1");
}

function extractTextFromPdfSegment(
  segment: string,
  cmap: Map<string, string>,
  keyLengths: Set<number>
): string {
  const tokens: string[] = [];
  const opRegex =
    /\(((?:\\.|[^\\()])*)\)\s*(?:Tj|'|")|<([0-9a-fA-F\s]+)>\s*(?:Tj|'|")|\[((?:[^\[\]]|\((?:\\.|[^\\()])*\))*)\]\s*TJ/g;
  for (const m of segment.matchAll(opRegex)) {
    if (m[1] !== undefined) tokens.push(decodePdfLiteral(m[1]));
    else if (m[2] !== undefined) tokens.push(decodePdfHexString(m[2], cmap, keyLengths));
    else if (m[3] !== undefined) {
      const inner: string[] = [];
      for (const part of m[3].matchAll(/\(((?:\\.|[^\\()])*)\)|<([0-9a-fA-F\s]+)>/g)) {
        if (part[1] !== undefined) inner.push(decodePdfLiteral(part[1]));
        else if (part[2] !== undefined) inner.push(decodePdfHexString(part[2], cmap, keyLengths));
      }
      if (inner.length > 0) tokens.push(inner.join(""));
    }
  }
  return tokens.join(" ").replace(/\s+/g, " ").trim();
}

function tryInflatePdfStream(slice: Buffer, hasFlateFilter: boolean): Buffer | null {
  try {
    return inflateSync(slice, { maxOutputLength: MAX_ENTRY_BYTES });
  } catch {
    if (!hasFlateFilter) return slice;
    try {
      return inflateRawSync(slice, { maxOutputLength: MAX_ENTRY_BYTES });
    } catch {
      return null;
    }
  }
}

function extractPdfText(buffer: Buffer, maxChars: number): string {
  const rawLatin = buffer.toString("latin1");
  const metadataChunks: string[] = [];
  for (const meta of rawLatin.matchAll(
    /\/(?:Title|Subject|Keywords)\s*(?:\(((?:\\.|[^\\()])*)\)|<([0-9a-fA-F\s]+)>)/g
  )) {
    if (meta[1]) metadataChunks.push(decodePdfLiteral(meta[1]));
    else if (meta[2]) metadataChunks.push(decodePdfHexString(meta[2], new Map(), new Set()));
  }

  const decodedStreams: string[] = [];
  const cmap = new Map<string, string>();
  const keyLengths = new Set<number>();
  let pos = 0;
  let streamCount = 0;
  let totalDecoded = 0;

  while (pos < buffer.length && streamCount < MAX_PDF_STREAMS) {
    const streamIdx = buffer.indexOf("stream", pos, "latin1");
    if (streamIdx < 0) break;
    let dataStart = streamIdx + 6;
    if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buffer[dataStart] === 0x0a || buffer[dataStart] === 0x0d) dataStart += 1;
    else {
      pos = dataStart;
      continue;
    }
    const endIdx = buffer.indexOf("endstream", dataStart, "latin1");
    if (endIdx < 0) break;

    streamCount++;
    const dictWindow = buffer
      .toString("latin1", Math.max(0, streamIdx - 320), streamIdx);
    const hasFlate = /\/FlateDecode/i.test(dictWindow);
    const rawSlice = buffer.subarray(dataStart, endIdx);
    pos = endIdx + 9;
    if (rawSlice.length > MAX_ENTRY_BYTES * 2) continue;

    const inflated = hasFlate
      ? tryInflatePdfStream(rawSlice, true)
      : tryInflatePdfStream(rawSlice, false);
    if (!inflated) continue;
    totalDecoded += inflated.length;
    if (totalDecoded > MAX_PDF_TOTAL_BYTES) break;

    const text = inflated.toString("latin1");
    parseToUnicodeCMap(text, cmap, keyLengths);
    decodedStreams.push(text);
  }

  const parts = [...metadataChunks];
  for (const seg of decodedStreams) {
    const extracted = extractTextFromPdfSegment(seg, cmap, keyLengths);
    if (extracted) parts.push(extracted);
  }
  const combined = parts.join(" ").replace(/\s+/g, " ").trim();
  if (combined.length > 0) return combined.slice(0, maxChars);

  return extractTextFromPdfSegment(rawLatin, cmap, keyLengths).slice(0, maxChars);
}

/**
 * Trích xuất văn bản thật từ tệp DOCX (giải nén XML nội bộ) hoặc PDF (giải nén FlateDecode + ToUnicode CMap)
 * để phục vụ chốt chặn kiểm tra độ Mật lớp 2 hoàn toàn cục bộ trên máy chủ.
 */
export function extractDocumentTextFromBuffer(
  buffer: Buffer,
  mimeType?: string | null,
  maxChars = 32000
): DocumentTextExtractionResult {
  const isPdf =
    mimeType === "application/pdf" ||
    (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-");
  const isDocx = mimeType === DOCX_MIME;

  if (isDocx) {
    const text = extractDocxText(buffer, maxChars);
    if (text.length > 0) {
      return { text, extractedMethod: "DOCX_XML", hasReadableText: true };
    }
  }

  if (isPdf) {
    const text = extractPdfText(buffer, maxChars);
    if (text.length > 0) {
      return { text, extractedMethod: "PDF_STREAM", hasReadableText: true };
    }
  }

  const fallback = extractPrintableUtf8(buffer, maxChars);
  return {
    text: fallback,
    extractedMethod: "RAW_FALLBACK",
    hasReadableText: fallback.length > 0,
  };
}
