"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

interface PaginationBarProps {
  pagination: PaginationMeta;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
  itemLabel?: string;
  pageSizeOptions?: number[];
}

function buildVisiblePages(current: number, total: number): Array<number | "..."> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages: Array<number | "..."> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push("...");
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < total - 1) pages.push("...");
  pages.push(total);
  return pages;
}

export function PaginationBar({
  pagination,
  onPageChange,
  onPageSizeChange,
  itemLabel = "hồ sơ",
  pageSizeOptions = [25, 50],
}: PaginationBarProps) {
  const { page, pageSize, totalItems, totalPages } = pagination;
  if (totalItems === 0) return null;

  const fromItem = (page - 1) * pageSize + 1;
  const toItem = Math.min(totalItems, page * pageSize);
  const visiblePages = buildVisiblePages(page, totalPages);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-xs">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Hiển thị{" "}
          <strong className="text-slate-900">
            {fromItem}–{toItem}
          </strong>{" "}
          / <strong className="text-slate-900">{totalItems}</strong> {itemLabel}
        </span>
        <label className="inline-flex items-center gap-1.5">
          <span>Mỗi trang:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="Số dòng mỗi trang"
            className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-brand-navy focus:outline-none"
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size} dòng
              </option>
            ))}
          </select>
        </label>
      </div>

      {totalPages > 1 ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Trước</span>
          </button>

          {visiblePages.map((entry, idx) =>
            entry === "..." ? (
              <span key={`ellipsis-${idx}`} className="px-1.5 text-slate-400">
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => onPageChange(entry)}
                aria-current={entry === page ? "page" : undefined}
                className={`min-w-8 rounded-lg px-2.5 py-1.5 font-semibold transition-colors ${
                  entry === page
                    ? "bg-brand-navy text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {entry}
              </button>
            )
          )}

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <span>Sau</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
