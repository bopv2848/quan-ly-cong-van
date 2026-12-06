"use client";

import { CheckCircle2, DatabaseBackup, Download, ShieldAlert, Upload } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { toast } from "sonner";

interface VerifyResult {
  checksumValid: boolean;
  schemaVersion: string;
  exportedAt: string;
  scope: "FULL_SCHOOL" | "CONFIG_ONLY";
  counts: Record<string, number>;
}

export function BackupPanel() {
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyResult | null>(null);

  async function handleVerifyFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setVerifying(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/admin/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Tệp sao lưu không hợp lệ.");
        setVerifyResult(null);
        return;
      }
      const result = json.data as VerifyResult;
      setVerifyResult(result);
      if (result.checksumValid) {
        toast.success("Kiểm tra phục hồi đạt 100%: Mã toàn vẹn SHA-256 khớp.");
      } else {
        toast.error("Cảnh báo: Mã toàn vẹn SHA-256 không khớp (tệp đã bị sửa).");
      }
    } catch {
      toast.error("Không đọc được tệp JSON sao lưu.");
    } finally {
      setVerifying(false);
      e.target.value = "";
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink-primary">
              <DatabaseBackup className="h-5 w-5 shrink-0 text-brand-navy" />
              <span>Sao lưu dữ liệu JSON kèm mã kiểm tra SHA-256</span>
            </h2>
            <p className="mt-1 text-xs text-ink-muted">
              Quản trị kỹ thuật (chưa cấp quyền nghiệp vụ) chỉ xuất được nhóm bảng cấu hình, cơ cấu 6 tổ, tài khoản và ủy quyền; Hiệu trưởng/Quản trị nghiệp vụ xuất được toàn bộ dữ liệu công văn.
            </p>
          </div>
          <a
            href="/api/admin/backup"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-navy px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-navy-hover"
          >
            <Download className="h-4 w-4" />
            <span>Tải bản sao lưu (.json)</span>
          </a>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <h3 className="text-sm font-bold text-ink-primary">
          Kiểm tra phục hồi bản sao lưu (Dry-run Verification)
        </h3>
        <p className="mt-1 text-xs text-ink-muted">
          Chọn tệp <code>.json</code> đã sao lưu để kiểm tra chữ ký SHA-256 và đếm bản ghi từng bảng mà không ghi đè dữ liệu hiện hành.
        </p>

        <div className="mt-4">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-brand-sky/35 bg-sky-50 px-4 py-2.5 text-xs font-semibold text-brand-sky transition-colors hover:bg-sky-100">
            <Upload className="h-4 w-4" />
            <span>
              {verifying ? "Đang kiểm tra..." : "Chọn tệp sao lưu để kiểm tra"}
            </span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => void handleVerifyFile(e)}
            />
          </label>
        </div>

        {verifyResult ? (
          <div
            className={`mt-4 rounded-xl border p-4 text-xs ${
              verifyResult.checksumValid
                ? "border-emerald-200 bg-emerald-50/80 text-emerald-950"
                : "border-red-200 bg-red-50/80 text-red-950"
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {verifyResult.checksumValid ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-red-700" />
              )}
              <span>
                {verifyResult.checksumValid
                  ? "Bản sao lưu hợp lệ — Sẵn sàng phục hồi"
                  : "Cảnh báo toàn vẹn: Checksum SHA-256 sai lệch!"}
              </span>
            </div>
            <p className="mt-1">
              Phạm vi: <strong>{verifyResult.scope}</strong> • Thời điểm xuất:{" "}
              {verifyResult.exportedAt}
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {Object.entries(verifyResult.counts).map(([table, count]) => (
                <div
                  key={table}
                  className="rounded-lg border border-white/60 bg-white/80 px-2.5 py-1.5"
                >
                  <span className="font-mono text-xs">{table}:</span>{" "}
                  <strong className="tabular-nums">{count}</strong>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
