"use client";

import {
  Download,
  ExternalLink,
  FileText,
  Lock,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/common/StatusBadge";
import type { DocumentFile } from "@/types/domain.types";

interface DocumentFilePreviewProps {
  files: DocumentFile[];
  primaryFileId: string | null;
  targetPage: number;
}

export function DocumentFilePreview({
  files,
  primaryFileId,
  targetPage,
}: DocumentFilePreviewProps) {
  const [selectedFileId, setSelectedFileId] = useState<string | null>(
    primaryFileId ?? files[0]?.id ?? null
  );
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [loadingUrl, setLoadingUrl] = useState(false);

  useEffect(() => {
    if (!selectedFileId && (primaryFileId || files[0]?.id)) {
      setSelectedFileId(primaryFileId ?? files[0]?.id ?? null);
    }
  }, [files, primaryFileId, selectedFileId]);

  const activeFile = files.find((f) => f.id === selectedFileId) ?? files[0] ?? null;

  const fetchSignedUrl = useCallback(async (fileId: string, download = false) => {
    if (!download) setLoadingUrl(true);
    try {
      const res = await fetch(
        `/api/files/${fileId}/signed-url${download ? "?download=1" : ""}`
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không cấp được liên kết xem tệp tạm thời.");
        return null;
      }
      if (!download) {
        setSignedUrl(json.data.signedUrl as string);
      }
      return json.data.signedUrl as string;
    } catch {
      toast.error("Lỗi kết nối khi lấy liên kết xem tệp.");
      return null;
    } finally {
      if (!download) setLoadingUrl(false);
    }
  }, []);

  useEffect(() => {
    if (activeFile?.id) {
      void fetchSignedUrl(activeFile.id, false);
    } else {
      setSignedUrl(null);
    }
  }, [activeFile?.id, fetchSignedUrl]);

  async function handleDownload() {
    if (!activeFile) return;
    const url = await fetchSignedUrl(activeFile.id, true);
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
      toast.success("Đã tạo liên kết tải xuống (hết hạn sau 120 giây).");
    }
  }

  if (files.length === 0) {
    return (
      <div className="flex h-96 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
        <FileText className="mb-2 h-8 w-8 text-slate-400" />
        <p className="text-sm font-semibold text-slate-700">
          Hồ sơ này chưa có tệp đính kèm
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Văn thư có thể bổ sung bản scan hoặc phụ lục ở cột bên phải.
        </p>
      </div>
    );
  }

  const isPdf = activeFile?.mime_type === "application/pdf";
  const isImage = activeFile?.mime_type.startsWith("image/");
  const previewSrc =
    signedUrl && isPdf
      ? `${signedUrl}#page=${Math.max(1, targetPage)}`
      : signedUrl;

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {files.map((f, idx) => {
            const isPrimary = f.id === primaryFileId;
            const isSelected = f.id === activeFile?.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFileId(f.id)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  isSelected
                    ? "bg-brand-navy text-white"
                    : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {isPrimary ? "Bản chính" : `Phụ lục ${idx}`}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <StatusBadge label="Signed URL 120s" tone="sky" />
          {activeFile ? (
            <>
              <button
                type="button"
                onClick={() => void fetchSignedUrl(activeFile.id, false)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50"
                title="Làm mới liên kết xem tệp"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void handleDownload()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Tải tệp</span>
              </button>
            </>
          ) : null}
        </div>
      </div>

      {activeFile ? (
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs text-slate-600">
          <span className="truncate font-medium">{activeFile.original_filename}</span>
          <span className="ml-2 flex shrink-0 items-center gap-2">
            {isPdf ? <span>Đang mở Trang {targetPage}</span> : null}
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Lock className="h-3 w-3" />
              <span>Kho riêng tư</span>
            </span>
          </span>
        </div>
      ) : null}

      <div className="min-h-[540px] bg-slate-100 p-2">
        {loadingUrl ? (
          <div className="flex h-[540px] items-center justify-center text-sm text-slate-500">
            Đang tạo liên kết bảo mật để hiển thị văn bản gốc...
          </div>
        ) : !previewSrc ? (
          <div className="flex h-[540px] items-center justify-center text-sm text-slate-500">
            Không thể tải bản xem trước.
          </div>
        ) : isPdf ? (
          <iframe
            key={previewSrc}
            src={previewSrc}
            title={activeFile?.original_filename ?? "Xem trước PDF"}
            className="h-[600px] w-full rounded-lg border border-slate-200 bg-white"
          />
        ) : isImage ? (
          <div className="flex max-h-[600px] justify-center overflow-auto rounded-lg bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewSrc}
              alt={activeFile?.original_filename ?? "Ảnh văn bản"}
              className="max-w-full object-contain"
            />
          </div>
        ) : (
          <div className="flex h-[400px] flex-col items-center justify-center rounded-lg bg-white p-6 text-center">
            <FileText className="mb-3 h-10 w-10 text-brand-navy" />
            <p className="text-sm font-semibold text-slate-800">
              Tệp Word (.docx) cần tải về để xem đầy đủ định dạng
            </p>
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-4 py-2 text-xs font-semibold text-white hover:bg-brand-navy-hover"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Tải xuống tệp gốc</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
