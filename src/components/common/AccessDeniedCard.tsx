import Link from "next/link";
import { ShieldAlert } from "lucide-react";

interface AccessDeniedCardProps {
  title?: string;
  message: string;
}

export function AccessDeniedCard({
  title = "Không có quyền truy cập nội dung nghiệp vụ",
  message,
}: AccessDeniedCardProps) {
  return (
    <div className="mx-auto mt-8 max-w-xl rounded-xl border border-amber-200 bg-white p-8 text-center shadow-sm">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-brand-amber">
        <ShieldAlert className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{message}</p>
      <div className="mt-6 flex justify-center gap-3">
        <Link
          href="/tong-quan"
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Về Tổng quan
        </Link>
        <Link
          href="/quan-tri"
          className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-medium text-white hover:bg-brand-navy-hover"
        >
          Đi tới Quản trị
        </Link>
      </div>
    </div>
  );
}
