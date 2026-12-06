"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DateInputVN } from "@/components/common/DateInputVN";
import { StatusBadge } from "@/components/common/StatusBadge";
import {
  DELEGATION_SCOPE_LABELS,
  DELEGATION_SCOPES,
  type DelegationScope,
} from "@/constants/roles";
import type { Delegation, UserProfile } from "@/types/domain.types";
import { formatDateTimeVN } from "@/utils/dateVietnam";

interface DelegationsPanelProps {
  delegations: Delegation[];
  users: UserProfile[];
  onRefresh: () => Promise<void>;
}

export function DelegationsPanel({
  delegations,
  users,
  onRefresh,
}: DelegationsPanelProps) {
  const [granteeId, setGranteeId] = useState("");
  const [scopeType, setScopeType] = useState<DelegationScope>(
    DELEGATION_SCOPES.DUYET_CHI_DAO
  );
  const [domainFilter, setDomainFilter] = useState("");
  const [basisDoc, setBasisDoc] = useState("");
  const [validFromDate, setValidFromDate] = useState("");
  const [validFromTime, setValidFromTime] = useState("08:00");
  const [validUntilDate, setValidUntilDate] = useState("");
  const [validUntilTime, setValidUntilTime] = useState("17:00");
  const [creating, setCreating] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<Delegation | null>(null);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!granteeId || !validFromDate || !validUntilDate) {
      toast.error("Vui lòng nhập đầy đủ người nhận và thời hạn ủy quyền.");
      return;
    }

    const fromIso = `${validFromDate}T${validFromTime || "00:00"}:00+07:00`;
    const untilIso = `${validUntilDate}T${validUntilTime || "23:59"}:00+07:00`;
    if (new Date(untilIso) <= new Date(fromIso)) {
      toast.error("Thời hạn kết thúc ủy quyền phải sau thời điểm bắt đầu.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/admin/delegations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grantee_id: granteeId,
          scope_type: scopeType,
          domain_filter: domainFilter || null,
          basis_document_number: basisDoc,
          valid_from: new Date(fromIso).toISOString(),
          valid_until: new Date(untilIso).toISOString(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tạo được ủy quyền.");
        return;
      }
      toast.success("Đã cấp ủy quyền có thời hạn.");
      setBasisDoc("");
      setDomainFilter("");
      await onRefresh();
    } catch {
      toast.error("Lỗi kết nối khi tạo ủy quyền.");
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleRevoke() {
    if (!revokeTarget) return;
    try {
      const res = await fetch("/api/admin/delegations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: revokeTarget.id,
          is_revoked: !revokeTarget.is_revoked,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không cập nhật được ủy quyền.");
        return;
      }
      toast.success(
        revokeTarget.is_revoked
          ? "Đã khôi phục ủy quyền."
          : "Đã thu hồi ủy quyền."
      );
      setRevokeTarget(null);
      await onRefresh();
    } catch {
      toast.error("Lỗi kết nối.");
    }
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs"
      >
        <h2 className="text-base font-bold text-ink-primary">
          Cấp ủy quyền duyệt / ký thay có thời hạn
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <select
            required
            value={granteeId}
            onChange={(e) => setGranteeId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-ink-primary focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="">— Chọn Phó Hiệu trưởng / Người nhận —</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name}
              </option>
            ))}
          </select>

          <select
            value={scopeType}
            onChange={(e) => setScopeType(e.target.value as DelegationScope)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-ink-primary focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            {Object.entries(DELEGATION_SCOPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <input
            type="text"
            required
            placeholder="Số văn bản phân công (vd: 12/QĐ-THCSTH)"
            value={basisDoc}
            onChange={(e) => setBasisDoc(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-ink-primary focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
          />

          <input
            type="text"
            placeholder="Phạm vi lĩnh vực (vd: Chuyên môn)"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-ink-primary focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
          />

          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted">
              Hiệu lực từ *
            </label>
            <div className="grid grid-cols-[1fr_92px] gap-2">
              <DateInputVN
                required
                value={validFromDate}
                onChange={setValidFromDate}
                ariaLabel="Ngày bắt đầu hiệu lực"
                className="rounded-xl border-slate-200"
              />
              <input
                type="time"
                required
                value={validFromTime}
                onChange={(e) => setValidFromTime(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-ink-primary"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted">
              Hiệu lực đến *
            </label>
            <div className="grid grid-cols-[1fr_92px] gap-2">
              <DateInputVN
                required
                value={validUntilDate}
                onChange={setValidUntilDate}
                ariaLabel="Ngày kết thúc hiệu lực"
                className="rounded-xl border-slate-200"
              />
              <input
                type="time"
                required
                value={validUntilTime}
                onChange={(e) => setValidUntilTime(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-sm text-ink-primary"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="rounded-xl bg-brand-navy px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-navy-hover disabled:opacity-50"
          >
            {creating ? "Đang lưu..." : "Cấp ủy quyền"}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <h2 className="mb-4 text-base font-bold text-ink-primary">
          Danh sách ủy quyền ({delegations.length})
        </h2>
        <div className="space-y-3">
          {delegations.map((d) => {
            const isExpired = new Date(d.valid_until) < new Date();
            const tone = d.is_revoked
              ? "crimson"
              : isExpired
                ? "slate"
                : "emerald";
            const statusText = d.is_revoked
              ? "Đã thu hồi"
              : isExpired
                ? "Hết hạn"
                : "Đang hiệu lực";

            return (
              <div
                key={d.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4 ${
                  d.is_revoked
                    ? "border-red-200 border-l-4 border-l-brand-crimson"
                    : isExpired
                      ? "border-slate-200 border-l-4 border-l-slate-300"
                      : "border-emerald-200 border-l-4 border-l-brand-emerald"
                }`}
              >
                <div className="space-y-1 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-ink-primary">
                      {d.grantee?.full_name ?? "Người nhận"}
                    </span>
                    <StatusBadge label={statusText} tone={tone} />
                    <StatusBadge
                      label={DELEGATION_SCOPE_LABELS[d.scope_type]}
                      tone="sky"
                    />
                  </div>
                  <p className="text-xs text-ink-muted">
                    Căn cứ:{" "}
                    <strong className="text-ink-primary">
                      {d.basis_document_number}
                    </strong>{" "}
                    • Từ {formatDateTimeVN(d.valid_from)} đến{" "}
                    {formatDateTimeVN(d.valid_until)}
                    {d.domain_filter ? ` • Lĩnh vực: ${d.domain_filter}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setRevokeTarget(d)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-ink-primary transition-colors hover:bg-slate-50"
                >
                  {d.is_revoked ? "Khôi phục" : "Thu hồi"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title={
          revokeTarget?.is_revoked
            ? "Khôi phục ủy quyền?"
            : "Thu hồi ủy quyền trước hạn?"
        }
        description="Thao tác này có hiệu lực ngay lập tức đối với quyền duyệt và ký thay trên máy chủ."
        onConfirm={handleToggleRevoke}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}
