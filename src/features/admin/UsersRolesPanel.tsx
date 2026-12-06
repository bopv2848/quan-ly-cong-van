"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { StatusBadge } from "@/components/common/StatusBadge";
import { ROLE_CODES, ROLE_LABELS, type RoleCode } from "@/constants/roles";
import type {
  Department,
  UserProfile,
  UserRoleAssignment,
} from "@/types/domain.types";

export interface UserWithRoles extends UserProfile {
  roles: UserRoleAssignment[];
}

interface UsersRolesPanelProps {
  users: UserWithRoles[];
  departments: Department[];
  onRefresh: () => Promise<void>;
}

export function UsersRolesPanel({
  users,
  departments,
  onRefresh,
}: UsersRolesPanelProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [positionTitle, setPositionTitle] = useState("");
  const [roleCode, setRoleCode] = useState<RoleCode>(ROLE_CODES.TO_TRUONG);
  const [departmentId, setDepartmentId] = useState<string>("");
  const [canViewBusinessDocs, setCanViewBusinessDocs] = useState(false);
  const [creating, setCreating] = useState(false);

  const [addingForUserId, setAddingForUserId] = useState<string | null>(null);
  const [extraRole, setExtraRole] = useState<RoleCode>(ROLE_CODES.TO_TRUONG);
  const [extraDeptId, setExtraDeptId] = useState<string>("");

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          email,
          password,
          position_title: positionTitle || null,
          roles: [
            {
              role_code: roleCode,
              department_id: departmentId || null,
              can_view_business_docs:
                roleCode === ROLE_CODES.ADMIN_KY_THUAT
                  ? canViewBusinessDocs
                  : true,
            },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không tạo được tài khoản.");
        return;
      }
      toast.success(`Đã tạo tài khoản cá nhân cho ${fullName}.`);
      setFullName("");
      setEmail("");
      setPassword("");
      setShowPassword(false);
      setPositionTitle("");
      await onRefresh();
    } catch {
      toast.error("Lỗi kết nối khi tạo tài khoản.");
    } finally {
      setCreating(false);
    }
  }

  async function handleAddRole(userId: string) {
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          add_role: {
            role_code: extraRole,
            department_id: extraDeptId || null,
            can_view_business_docs: extraRole !== ROLE_CODES.ADMIN_KY_THUAT,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không gán được vai trò.");
        return;
      }
      toast.success("Đã gán thêm vai trò kiêm nhiệm.");
      setAddingForUserId(null);
      await onRefresh();
    } catch {
      toast.error("Lỗi kết nối khi gán vai trò.");
    }
  }

  async function handleRemoveRole(userId: string, assignmentId: string) {
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId,
          remove_assignment_id: assignmentId,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast.error(json.error ?? "Không gỡ được vai trò.");
        return;
      }
      toast.success("Đã gỡ vai trò.");
      await onRefresh();
    } catch {
      toast.error("Lỗi kết nối khi gỡ vai trò.");
    }
  }

  const fieldClass =
    "rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100";

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreateUser}
        className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs"
      >
        <h2 className="text-base font-bold text-ink-primary">
          Tạo tài khoản cá nhân mới
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <input
            type="text"
            required
            placeholder="Họ và tên"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className={fieldClass}
          />
          <input
            type="email"
            required
            placeholder="Email đăng nhập"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={fieldClass}
          />
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              minLength={8}
              autoComplete="new-password"
              placeholder="Mật khẩu (>= 8 ký tự)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pr-10 pl-3 text-sm text-ink-primary placeholder:text-slate-400 transition-colors focus:border-brand-sky focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              aria-pressed={showPassword}
              title={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 transition-colors hover:text-ink-primary focus:outline-none focus-visible:text-brand-navy"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <input
            type="text"
            placeholder="Chức danh (vd: Tổ trưởng Toán - Tin)"
            value={positionTitle}
            onChange={(e) => setPositionTitle(e.target.value)}
            className={fieldClass}
          />
          <select
            value={roleCode}
            onChange={(e) => setRoleCode(e.target.value as RoleCode)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-ink-primary focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            {Object.entries(ROLE_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-ink-primary focus:border-brand-sky focus:outline-none focus:ring-2 focus:ring-blue-100"
          >
            <option value="">— Không gắn bộ phận cụ thể —</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>

        {roleCode === ROLE_CODES.ADMIN_KY_THUAT ? (
          <label className="mt-3 flex items-center gap-2 text-xs font-medium text-amber-800">
            <input
              type="checkbox"
              checked={canViewBusinessDocs}
              onChange={(e) => setCanViewBusinessDocs(e.target.checked)}
              className="accent-brand-navy"
            />
            <span>
              Cấp thêm quyền xem nội dung công văn nghiệp vụ (mặc định tắt để bảo mật)
            </span>
          </label>
        ) : null}

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={creating}
            className="rounded-xl bg-brand-navy px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-navy-hover disabled:opacity-50"
          >
            {creating ? "Đang tạo..." : "Tạo tài khoản"}
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs">
        <h2 className="mb-4 text-base font-bold text-ink-primary">
          Danh sách người dùng & Đa vai trò ({users.length})
        </h2>
        <div className="space-y-3">
          {users.map((u) => (
            <div
              key={u.id}
              className="rounded-xl border border-slate-200/90 bg-slate-50/35 p-4 transition-colors hover:border-slate-300"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-bold text-ink-primary">
                    <span>{u.full_name}</span>
                    <span className="text-xs font-normal text-ink-muted">
                      ({u.email})
                    </span>
                    {u.must_change_password ? (
                      <StatusBadge label="Chưa đổi MK lần đầu" tone="amber" />
                    ) : null}
                  </p>
                  {u.position_title ? (
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {u.position_title}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setAddingForUserId(addingForUserId === u.id ? null : u.id)
                  }
                  className="rounded-xl border border-brand-navy/25 bg-white px-3 py-1.5 text-xs font-semibold text-brand-navy transition-colors hover:border-brand-navy hover:bg-brand-navy hover:text-white"
                >
                  + Gán vai trò
                </button>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {u.roles.map((r) => (
                  <span
                    key={r.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs"
                  >
                    <StatusBadge
                      label={ROLE_LABELS[r.role_code]}
                      tone={
                        r.role_code === ROLE_CODES.ADMIN_KY_THUAT &&
                        !r.can_view_business_docs
                          ? "amber"
                          : "navy"
                      }
                    />
                    {r.department ? (
                      <span className="text-ink-primary">
                        {r.department.name}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => handleRemoveRole(u.id, r.id)}
                      className="ml-1 text-slate-400 hover:text-brand-crimson"
                      title="Gỡ vai trò"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>

              {addingForUserId === u.id ? (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3">
                  <select
                    value={extraRole}
                    onChange={(e) => setExtraRole(e.target.value as RoleCode)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-ink-primary"
                  >
                    {Object.entries(ROLE_LABELS).map(([code, label]) => (
                      <option key={code} value={code}>
                        {label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={extraDeptId}
                    onChange={(e) => setExtraDeptId(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-ink-primary"
                  >
                    <option value="">— Bộ phận (nếu có) —</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => handleAddRole(u.id)}
                    className="rounded-xl bg-brand-emerald px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    Lưu vai trò
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
