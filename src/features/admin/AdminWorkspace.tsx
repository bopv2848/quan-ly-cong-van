"use client";

import {
  Building2,
  DatabaseBackup,
  KeyRound,
  Settings,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { WorkspaceSkeleton } from "@/components/common/WorkspaceSkeleton";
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

  const activeDelegationsCount = delegations.filter(
    (d) => !d.is_revoked
  ).length;

  const tabs: Array<{
    id: AdminTab;
    label: string;
    count?: number;
    Icon: typeof Settings;
  }> = [
    {
      id: "settings",
      label: "Cấu hình trường & Bộ đếm số",
      Icon: Settings,
    },
    {
      id: "departments",
      label: "Cơ cấu bộ phận & Tổ",
      count: departments.length,
      Icon: Building2,
    },
    {
      id: "users",
      label: "Tài khoản & Đa vai trò",
      count: users.length,
      Icon: Users,
    },
    {
      id: "delegations",
      label: "Ủy quyền có thời hạn",
      count: activeDelegationsCount,
      Icon: KeyRound,
    },
    {
      id: "backup",
      label: "Sao lưu & Phục hồi",
      Icon: DatabaseBackup,
    },
  ];

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Phân mục quản trị hệ thống"
        className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/90 bg-white p-2 shadow-xs"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition-colors sm:text-sm",
                isActive
                  ? "bg-brand-navy text-white shadow-xs"
                  : "text-ink-muted hover:bg-slate-100/80 hover:text-ink-primary"
              )}
            >
              <tab.Icon className="h-4 w-4 shrink-0" />
              <span>{tab.label}</span>
              {typeof tab.count === "number" ? (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-ink-muted"
                  )}
                >
                  {tab.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {loading ? (
        <WorkspaceSkeleton variant="cards" count={3} />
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
