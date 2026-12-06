import type { ConfidentialityLevel } from "@/constants/statuses";
import type { DocumentFile } from "@/types/domain.types";

export const MAX_CLIENT_UPLOAD_BYTES = 50 * 1024 * 1024;
export const DIRECT_UPLOAD_THRESHOLD_BYTES = 4 * 1024 * 1024;

export interface UploadProgressInfo {
  filename: string;
  percent: number;
  stage: "PREPARING" | "UPLOADING" | "VERIFYING";
}

export interface ClientUploadParams {
  file: File;
  confidentialityLevel?: ConfidentialityLevel;
  ownerEntityType?: "incoming_documents" | "tasks" | "outgoing_documents";
  ownerEntityId?: string;
  onProgress?: (info: UploadProgressInfo) => void;
}

export interface ClientUploadResult {
  ok: true;
  file: DocumentFile;
  scan?: {
    isAiBlocked: boolean;
    matchedIndicators?: string[];
  };
  uploadMode: "PROXY_API" | "DIRECT_SIGNED";
}

export interface ClientUploadFailure {
  ok: false;
  error: string;
}

function inferMimeType(file: File): string {
  if (file.type) return file.type;
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return "application/pdf";
  if (lower.endsWith(".docx")) {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "application/octet-stream";
}

function putFileWithProgress(params: {
  url: string;
  file: File;
  mimeType: string;
  onPercent: (ratio: number) => void;
}): Promise<{ ok: boolean; status: number }> {
  return new Promise((resolve, reject) => {
    if (typeof XMLHttpRequest === "undefined") {
      fetch(params.url, {
        method: "PUT",
        headers: {
          "Content-Type": params.mimeType,
          "x-upsert": "false",
        },
        body: params.file,
      })
        .then((res) => resolve({ ok: res.ok, status: res.status }))
        .catch(reject);
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open("PUT", params.url, true);
    xhr.setRequestHeader("Content-Type", params.mimeType);
    xhr.setRequestHeader("x-upsert", "false");

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        params.onPercent(Math.min(1, evt.loaded / evt.total));
      }
    };

    xhr.onload = () => {
      resolve({
        ok: xhr.status >= 200 && xhr.status < 300,
        status: xhr.status,
      });
    };

    xhr.onerror = () => reject(new Error("Lỗi mạng khi tải tệp trực tiếp."));
    xhr.onabort = () => reject(new Error("Quá trình tải tệp bị hủy."));
    xhr.send(params.file);
  });
}

async function uploadViaDirectSignedUrl(
  params: ClientUploadParams,
  mimeType: string
): Promise<ClientUploadResult | ClientUploadFailure> {
  const {
    file,
    confidentialityLevel = "THUONG",
    ownerEntityType,
    ownerEntityId,
    onProgress,
  } = params;

  onProgress?.({ filename: file.name, percent: 5, stage: "PREPARING" });

  const ticketRes = await fetch("/api/files/upload-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: file.name,
      mime_type: mimeType,
      file_size: file.size,
      confidentiality_level: confidentialityLevel,
      owner_entity_type: ownerEntityType ?? null,
      owner_entity_id: ownerEntityId ?? null,
    }),
  });
  const ticketJson = await ticketRes.json();
  if (!ticketRes.ok || !ticketJson.success) {
    return {
      ok: false,
      error:
        (ticketJson.error as string | undefined) ??
        `Không tạo được phiên tải tệp trực tiếp cho ${file.name}.`,
    };
  }

  const { signed_url: signedUrl, upload_ticket: uploadTicket } = ticketJson.data as {
    signed_url: string;
    upload_ticket: string;
  };

  onProgress?.({ filename: file.name, percent: 10, stage: "UPLOADING" });

  const putRes = await putFileWithProgress({
    url: signedUrl,
    file,
    mimeType,
    onPercent: (ratio) => {
      const percent = Math.min(90, Math.round(10 + ratio * 80));
      onProgress?.({ filename: file.name, percent, stage: "UPLOADING" });
    },
  });

  if (!putRes.ok) {
    return {
      ok: false,
      error: `Tải trực tiếp tệp ${file.name} lên kho lưu trữ thất bại (HTTP ${putRes.status}).`,
    };
  }

  onProgress?.({ filename: file.name, percent: 94, stage: "VERIFYING" });

  const completeRes = await fetch("/api/files/complete-upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ upload_ticket: uploadTicket }),
  });
  const completeJson = await completeRes.json();
  if (!completeRes.ok || !completeJson.success) {
    return {
      ok: false,
      error:
        (completeJson.error as string | undefined) ??
        `Xác thực SHA-256 / độ Mật thất bại cho tệp ${file.name}.`,
    };
  }

  onProgress?.({ filename: file.name, percent: 100, stage: "VERIFYING" });

  return {
    ok: true,
    file: completeJson.data.file as DocumentFile,
    scan: completeJson.data.scan as ClientUploadResult["scan"],
    uploadMode: "DIRECT_SIGNED",
  };
}

export async function uploadDocumentFileClient(
  params: ClientUploadParams
): Promise<ClientUploadResult | ClientUploadFailure> {
  const {
    file,
    confidentialityLevel = "THUONG",
    ownerEntityType,
    ownerEntityId,
    onProgress,
  } = params;

  if (file.size === 0 || file.size > MAX_CLIENT_UPLOAD_BYTES) {
    return {
      ok: false,
      error: `Tệp "${file.name}" phải lớn hơn 0 và không vượt quá 50MB.`,
    };
  }

  const mimeType = inferMimeType(file);

  // Tệp > 4MB tự động dùng Direct Signed Upload (có XHR upload.onprogress) để vượt trần 4,5MB của Vercel
  if (file.size > DIRECT_UPLOAD_THRESHOLD_BYTES) {
    return uploadViaDirectSignedUrl(params, mimeType);
  }

  onProgress?.({ filename: file.name, percent: 25, stage: "UPLOADING" });

  const fd = new FormData();
  fd.append("file", file);
  fd.append("confidentiality_level", confidentialityLevel);
  if (ownerEntityType && ownerEntityId) {
    fd.append("owner_entity_type", ownerEntityType);
    fd.append("owner_entity_id", ownerEntityId);
  }

  const res = await fetch("/api/files/upload", {
    method: "POST",
    body: fd,
  });
  const json = await res.json();
  if (!res.ok || !json.success) {
    return {
      ok: false,
      error: (json.error as string | undefined) ?? `Không tải lên được tệp ${file.name}.`,
    };
  }

  onProgress?.({ filename: file.name, percent: 100, stage: "VERIFYING" });

  return {
    ok: true,
    file: json.data.file as DocumentFile,
    scan: json.data.scan as ClientUploadResult["scan"],
    uploadMode: "PROXY_API",
  };
}
