"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type {
  Delegation,
  Department,
  DocumentCounter,
  SchoolSettings,
} from "@/types/domain.types";
import { cn } from "@/utils/cn";
import type { AdminInitialData } from "./adminQueryService";
import { BackupPanel } from "./BackupPanel";
import { DelegationsPanel } from "./DelegationsPanel";
import { DepartmentsPanel } from "./DepartmentsPanel";
import { SchoolSettingsPanel } from "./SchoolSettingsPanel";
import { UsersRolesPanel, type UserWithRoles } from "./UsersRolesPanel";

type AdminTab = "settings" | "departments" | "users" | "delegations" | "backup";

const TABS: { id: AdminTab; label: string }[] = [
  { id: "settings", label: "Cấu hình trường & Bộ đếm số" },
  { id: "departments", label: "Cơ cấu bộ phận & 6 Tổ" },
  { id: "users", label: "Tài khoản & Đa vai trò" },
  { id: "delegations", label: "Ủy quyền có thời hạn" },
  { id: "backup", label: "Sao lưu & Kiểm tra phục hồi" },
];

export function AdminWorkspace({
  initialData = null,
}: {
  initialData?: AdminInitialData | null;
}) {
  const [activeTab, setActiveTab] = useState<AdminTab>("settings");
  const [loading, setLoading] = useState(!initialData);
  const skipInitialFetchRef = useRef(Boolean(initialData));
  const [settings, setSettings] = useState<SchoolSettings | null>(
    initialData?.settings ?? null
  );
  const [counters, setCounters] = useState<DocumentCounter[]>(
    initialData?.counters ?? []
  );
  const [departments, setDepartments] = useState<Department[]>(
    initialData?.departments ?? []
  );
  const [users, setUsers] = useState<UserWithRoles[]>(
    initialData?.users ?? []
  );
  const [delegations, setDelegations] = useState<Delegation[]>(
    initialData?.delegations ?? []
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, cRes, dRes, uRes, delRes] = await Promise.all([
        fetch("/api/admin/settings"),
        fetch("/api/admin/counters"),
        fetch("/api/admin/departments"),
        fetch("/api/admin/users"),
        fetch("/api/admin/delegations"),
      ]);

      const [sJson, cJson, dJson, uJson, delJson] = await Promise.all([
        sRes.json(),
        cRes.json(),
        dRes.json(),
        uRes.json(),
        delRes.json(),
      ]);

      if (sJson.success) setSettings(sJson.data);
      if (cJson.success) setCounters(cJson.data);
      if (dJson.success) setDepartments(dJson.data);
      if (uJson.success) setUsers(uJson.data);
      if (delJson.success) setDelegations(delJson.data);
    } catch {
      toast.error("Không tải được dữ liệu quản trị.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (skipInitialFetchRef.current) {
      skipInitialFetchRef.current = false;
      return;
    }
    void loadAll();
  }, [loadAll]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "rounded-lg px-4 py-2 text-sm font-medium transition-colors",
              activeTab === tab.id
                ? "bg-brand-navy text-white"
                : "bg-white text-slate-700 hover:bg-slate-100"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
      ) : (
        <>
          {activeTab === "settings" ? (
            <SchoolSettingsPanel
              initialSettings={settings}
              initialCounters={counters}
              onRefresh={loadAll}
            />
          ) : null}
          {activeTab === "departments" ? (
            <DepartmentsPanel departments={departments} onRefresh={loadAll} />
          ) : null}
          {activeTab === "users" ? (
            <UsersRolesPanel
              users={users}
              departments={departments}
              onRefresh={loadAll}
            />
          ) : null}
          {activeTab === "delegations" ? (
            <DelegationsPanel
              delegations={delegations}
              users={users}
              onRefresh={loadAll}
            />
          ) : null}
          {activeTab === "backup" ? <BackupPanel /> : null}
        </>
      )}
    </div>
  );
}
