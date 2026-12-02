import Link from "next/link";
import { Building2, FileCheck2, ShieldAlert, Users } from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ROLE_LABELS } from "@/constants/roles";
import { NUMBERING_MODE_LABELS, type NumberingMode } from "@/constants/statuses";
import { getCurrentUserContext } from "@/services/security/policyGuard";
import { isSupabaseConfigured } from "@/services/supabase/config";
import { createSupabaseServerClient } from "@/services/supabase/server";

export const dynamic = "force-dynamic";

export default async function TongQuanPage() {
  const ctx = await getCurrentUserContext();
  let settings: {
    school_name?: string;
    governing_body?: string;
    school_symbol_code?: string;
    outgoing_numbering_mode?: string;
  } | null = null;
  let departments: { id: string; code: string; name: string; is_active: boolean }[] = [];

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const [settingsRes, deptsRes] = await Promise.all([
      supabase.from("school_settings").select("*").limit(1).maybeSingle(),
      supabase
        .from("departments")
        .select("id, code, name, is_active")
        .order("sort_order", { ascending: true }),
    ]);
    settings = settingsRes.data;
    departments = deptsRes.data ?? [];
  }

  const activeDepts = departments.filter((d) => d.is_active);
  const hiddenDepts = departments.filter((d) => !d.is_active);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tổng quan điều hành"
        description={`Xin chào ${ctx?.user.full_name ?? "Cán bộ"} — ${settings?.school_name ?? "Trường THCS Tân Hải"}`}
        actions={
          ctx?.canManageAdmin ? (
            <Link
              href="/quan-tri"
              className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-medium text-white hover:bg-brand-navy-hover"
            >
              Mở cấu hình Quản trị
            </Link>
          ) : undefined
        }
      />

      {ctx?.isTechAdminOnly ? (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand-amber" />
          <div>
            <p className="font-semibold">
              Chế độ tách quyền Quản trị kỹ thuật đang bật
            </p>
            <p className="mt-0.5 text-xs leading-relaxed">
              Tài khoản của thầy/cô hiện chỉ quản trị cấu hình, tài khoản và sao lưu; nội dung công văn đến/đi đang được khóa để bảo đảm tiêu chí Nghiệm thu 1.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-brand-navy">
            <Building2 className="h-5 w-5" />
            <h2 className="text-sm font-bold">Đơn vị & Quy tắc NĐ 30</h2>
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-900">
            {settings?.governing_body ?? "UBND XÃ TÂN HẢI"}
          </p>
          <p className="text-sm text-slate-700">
            {settings?.school_name ?? "Trường THCS Tân Hải"} ({settings?.school_symbol_code ?? "THCSTH"})
          </p>
          <p className="mt-2 text-xs text-slate-600">
            Đánh số:{" "}
            {settings?.outgoing_numbering_mode
              ? NUMBERING_MODE_LABELS[
                  settings.outgoing_numbering_mode as NumberingMode
                ]
              : "Mỗi loại văn bản 1 dãy số riêng từ 01"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-brand-emerald">
            <Users className="h-5 w-5" />
            <h2 className="text-sm font-bold">
              Cơ cấu bộ phận ({activeDepts.length} đang bật)
            </h2>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {activeDepts.map((dept) => (
              <StatusBadge key={dept.id} label={dept.name} tone="sky" />
            ))}
          </div>
          {hiddenDepts.length > 0 ? (
            <p className="mt-2.5 text-xs text-slate-500">
              Đang ẩn: {hiddenDepts.map((d) => d.name).join(", ")} (bật trong Quản trị)
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 text-brand-sky">
            <FileCheck2 className="h-5 w-5" />
            <h2 className="text-sm font-bold">Vai trò tài khoản hiện tại</h2>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(ctx?.roleCodes ?? []).map((code) => (
              <StatusBadge key={code} label={ROLE_LABELS[code]} tone="navy" />
            ))}
          </div>
          <p className="mt-2.5 text-xs text-slate-600">
            Giai đoạn 1 (Nền tảng, Bảo mật 2 lớp, Quản trị & Kho tệp riêng tư) đã sẵn sàng.
          </p>
        </div>
      </div>
    </div>
  );
}
