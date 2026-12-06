"use client";

import { Building2, ShieldCheck, Users } from "lucide-react";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ROLE_LABELS, type RoleCode } from "@/constants/roles";
import { NUMBERING_MODE_LABELS, type NumberingMode } from "@/constants/statuses";
import type { DashboardPayload } from "./dashboardQueryService";

export interface DashboardCurrentUserSummary {
  fullName: string;
  positionTitle: string | null;
  departmentNames: string[];
  activeDelegationsCount: number;
}

interface DashboardAdminInfoCardsProps {
  data: DashboardPayload;
  roleCodes: RoleCode[];
  currentUser?: DashboardCurrentUserSummary;
}

export function DashboardAdminInfoCards({
  data,
  roleCodes,
  currentUser,
}: DashboardAdminInfoCardsProps) {
  const activeDepts = data.departments.filter((d) => d.is_active);
  const hiddenDepts = data.departments.filter((d) => !d.is_active);

  return (
    <section
      aria-label="Thông tin quản trị đơn vị"
      className="grid gap-5 md:grid-cols-3"
    >
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-navy/10 text-brand-navy">
              <Building2 className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-bold text-brand-navy">
              Đơn vị & Quy tắc NĐ 30
            </h2>
          </div>

          <dl className="mt-3.5 space-y-2 text-xs">
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-ink-muted">Cơ quan chủ quản</dt>
              <dd className="text-right font-semibold text-ink-primary">
                {data.settings?.governing_body ?? "UBND XÃ TÂN HẢI"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-ink-muted">Đơn vị</dt>
              <dd className="text-right font-semibold text-ink-primary">
                {data.settings?.school_name ?? "Trường THCS Tân Hải"}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="text-ink-muted">Mã ký hiệu</dt>
              <dd className="rounded bg-slate-100 px-2 py-0.5 font-mono font-bold text-brand-navy">
                {data.settings?.school_symbol_code ?? "THCSTH"}
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-ink-muted">
          <p className="font-semibold text-ink-primary">
            Quy tắc đánh số Nghị định 30/2020/NĐ-CP
          </p>
          <p className="mt-0.5 leading-relaxed">
            {data.settings?.outgoing_numbering_mode
              ? NUMBERING_MODE_LABELS[
                  data.settings.outgoing_numbering_mode as NumberingMode
                ]
              : "Mỗi loại văn bản 1 dãy số riêng từ 01"}
            {" • "}Nhắc hạn trước{" "}
            <strong className="text-ink-primary">
              {data.settings?.deadline_warning_days ?? 2} ngày
            </strong>
            .
          </p>
        </div>
      </div>

      <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-green-50 text-brand-emerald">
                <Users className="h-4 w-4" />
              </span>
              <h2 className="text-sm font-bold text-brand-navy">
                Cơ cấu bộ phận
              </h2>
            </div>
            <span className="rounded-full bg-green-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-emerald">
              {activeDepts.length} đang bật
            </span>
          </div>

          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {activeDepts.map((dept) => (
              <StatusBadge key={dept.id} label={dept.name} tone="sky" />
            ))}
          </div>
        </div>

        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-ink-muted">
          {hiddenDepts.length > 0
            ? `Đang tạm ẩn (${hiddenDepts.length}): ${hiddenDepts
                .map((d) => d.name)
                .join(", ")}`
            : "Tất cả bộ phận, tổ chuyên môn đều đang hoạt động."}
        </p>
      </div>

      <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs">
        <div>
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-brand-sky">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-bold text-brand-navy">
              Vai trò tài khoản hiện tại
            </h2>
          </div>

          {currentUser ? (
            <div className="mt-3.5 space-y-1">
              <p className="text-sm font-bold text-ink-primary">
                {currentUser.fullName}
              </p>
              {currentUser.positionTitle ? (
                <p className="text-xs text-ink-muted">
                  Chức vụ: {currentUser.positionTitle}
                </p>
              ) : null}
              {currentUser.departmentNames.length > 0 ? (
                <p className="text-xs text-ink-muted">
                  Đơn vị trực thuộc:{" "}
                  <strong className="font-semibold text-ink-primary">
                    {currentUser.departmentNames.join(", ")}
                  </strong>
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-1.5">
            {roleCodes.map((code) => (
              <StatusBadge key={code} label={ROLE_LABELS[code]} tone="navy" />
            ))}
          </div>
        </div>

        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-ink-muted">
          {currentUser && currentUser.activeDelegationsCount > 0
            ? `Đang nắm giữ ${currentUser.activeDelegationsCount} ủy quyền còn hiệu lực theo quy định.`
            : "Phạm vi dữ liệu được phân quyền riêng theo tài khoản đang đăng nhập."}
        </p>
      </div>
    </section>
  );
}
