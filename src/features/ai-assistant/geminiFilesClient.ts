import { GeminiApiError } from "./geminiClient";

export const MAX_INLINE_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_GEMINI_FILES_API_BYTES = 50 * 1024 * 1024;

const GEMINI_FILES_UPLOAD_URL =
  "https://generativelanguage.googleapis.com/upload/v1beta/files";
const GEMINI_FILES_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const FILE_ACTIVE_POLL_INTERVAL_MS = 1_500;
const FILE_ACTIVE_MAX_POLL_MS = 20_000;

export interface GeminiUploadedFileRef {
  name: string;
  uri: string;
  mimeType: string;
}

interface GeminiFileResourceResponse {
  file?: {
    name?: string;
    uri?: string;
    mimeType?: string;
    state?: string;
  };
  name?: string;
  uri?: string;
  mimeType?: string;
  state?: string;
}

function normalizeGeminiFilePath(fileName: string): string {
  const trimmed = fileName.trim().replace(/^\/+/, "");
  return trimmed.startsWith("files/") ? trimmed : `files/${trimmed}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntilFileActive(params: {
  apiKey: string;
  fileName: string;
  initialState?: string;
}): Promise<void> {
  if (!params.initialState || params.initialState === "ACTIVE") {
    return;
  }

  const normalizedPath = normalizeGeminiFilePath(params.fileName);
  const deadline = Date.now() + FILE_ACTIVE_MAX_POLL_MS;

  while (Date.now() < deadline) {
    await sleep(FILE_ACTIVE_POLL_INTERVAL_MS);
    const res = await fetch(`${GEMINI_FILES_BASE_URL}/${normalizedPath}`, {
      method: "GET",
      headers: {
        "x-goog-api-key": params.apiKey,
      },
      signal: AbortSignal.timeout(8_000),
    });

    if (!res.ok) {
      throw new GeminiApiError(
        `Gemini Files API kiểm tra trạng thái tệp lỗi HTTP ${res.status}.`,
        { status: res.status }
      );
    }

    const body = (await res.json()) as GeminiFileResourceResponse;
    const state = body.state ?? body.file?.state;
    if (state === "ACTIVE") {
      return;
    }
    if (state === "FAILED") {
      throw new GeminiApiError(
        "Gemini Files API không thể xử lý tệp PDF/ảnh tải lên (trạng thái FAILED)."
      );
    }
  }

  throw new GeminiApiError(
    "Gemini Files API xử lý tệp quá thời gian chờ.",
    { isTimeout: true }
  );
}

export async function uploadBufferToGeminiFilesApi(params: {
  apiKey: string;
  buffer: Buffer;
  mimeType: string;
  displayName?: string;
  timeoutMs?: number;
}): Promise<GeminiUploadedFileRef> {
  const timeoutMs = params.timeoutMs ?? 30_000;
  const numBytes = params.buffer.byteLength;
  const displayName = (params.displayName ?? "cong-van.pdf").slice(0, 120);

  let startRes: Response;
  try {
    startRes = await fetch(GEMINI_FILES_UPLOAD_URL, {
      method: "POST",
      headers: {
        "x-goog-api-key": params.apiKey,
        "X-Goog-Upload-Protocol": "resumable",
        "X-Goog-Upload-Command": "start",
        "X-Goog-Upload-Header-Content-Length": String(numBytes),
        "X-Goog-Upload-Header-Content-Type": params.mimeType,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        file: { display_name: displayName },
      }),
      signal: AbortSignal.timeout(Math.min(timeoutMs, 15_000)),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    throw new GeminiApiError(
      isTimeout
        ? "Khởi tạo tải tệp lên Gemini Files API vượt quá thời gian chờ."
        : "Không thể kết nối Gemini Files API để tải tệp dung lượng lớn.",
      { isTimeout }
    );
  }

  if (!startRes.ok) {
    const errText = await startRes.text().catch(() => "");
    throw new GeminiApiError(
      `Gemini Files API (start) lỗi HTTP ${startRes.status}: ${errText.slice(0, 200)}`,
      { status: startRes.status }
    );
  }

  const uploadUrl = startRes.headers.get("x-goog-upload-url");
  if (!uploadUrl) {
    throw new GeminiApiError(
      "Gemini Files API không trả về đường dẫn tải lên (x-goog-upload-url)."
    );
  }

  let uploadRes: Response;
  try {
    uploadRes = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        "Content-Length": String(numBytes),
        "X-Goog-Upload-Offset": "0",
        "X-Goog-Upload-Command": "upload, finalize",
      },
      body: new Uint8Array(params.buffer),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === "TimeoutError" || err.name === "AbortError");
    throw new GeminiApiError(
      isTimeout
        ? "Tải tệp dung lượng lớn lên Gemini Files API vượt quá thời gian chờ."
        : "Lỗi truyền tệp lên Gemini Files API.",
      { isTimeout }
    );
  }

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => "");
    throw new GeminiApiError(
      `Gemini Files API (upload) lỗi HTTP ${uploadRes.status}: ${errText.slice(0, 200)}`,
      { status: uploadRes.status }
    );
  }

  const payload = (await uploadRes.json()) as GeminiFileResourceResponse;
  const fileObj = payload.file ?? payload;
  if (!fileObj.name || !fileObj.uri) {
    throw new GeminiApiError(
      "Gemini Files API không trả về thông tin tệp hợp lệ (name/uri)."
    );
  }

  await waitUntilFileActive({
    apiKey: params.apiKey,
    fileName: fileObj.name,
    initialState: fileObj.state,
  });

  return {
    name: fileObj.name,
    uri: fileObj.uri,
    mimeType: fileObj.mimeType ?? params.mimeType,
  };
}

export async function deleteGeminiUploadedFile(params: {
  apiKey: string;
  fileName: string;
}): Promise<void> {
  const normalizedPath = normalizeGeminiFilePath(params.fileName);
  try {
    const res = await fetch(`${GEMINI_FILES_BASE_URL}/${normalizedPath}`, {
      method: "DELETE",
      headers: {
        "x-goog-api-key": params.apiKey,
      },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok && res.status !== 404) {
      console.warn(
        `[Gemini Files cleanup] Không xóa được tệp tạm ${normalizedPath}: HTTP ${res.status}`
      );
    }
  } catch (err) {
    console.warn(
      `[Gemini Files cleanup] Lỗi xóa tệp tạm ${normalizedPath}:`,
      err instanceof Error ? err.message : "unknown"
    );
  }
}
