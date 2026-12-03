"use client";

import { Bell, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { formatDateTimeVN } from "@/utils/dateVietnam";

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string;
  target_url: string | null;
  is_read: boolean;
  created_at: string;
}

export function NotificationBell({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      const json = await res.json();
      if (res.ok && json.success) {
        setItems((json.data.items ?? []) as NotificationRow[]);
        setUnreadCount(Number(json.data.unreadCount ?? 0));
      }
    } catch {
      // Im lặng khi mất kết nối tạm thời
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mark_all: true }),
    });
    await loadNotifications();
  }

  async function handleSelect(item: NotificationRow) {
    if (!item.is_read) {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      await loadNotifications();
    }
    setOpen(false);
    if (item.target_url) {
      router.push(item.target_url);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        className={
          compact
            ? "relative rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
            : "relative flex w-full items-center justify-between rounded-lg border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white hover:bg-white/15"
        }
        aria-label="Thông báo nhắc việc"
      >
        <span className="flex items-center gap-2">
          <Bell className="h-4 w-4 shrink-0" />
          {!compact ? <span>Nhắc việc</span> : null}
        </span>
        {unreadCount > 0 ? (
          <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-brand-crimson px-1.5 py-0.5 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : !compact ? (
          <span className="text-[11px] text-sky-200">0</span>
        ) : null}
      </button>

      {open ? (
        <div
          className={`z-50 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl ${
            compact ? "absolute right-0" : "absolute bottom-full left-0 mb-2"
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
            <span className="text-xs font-bold text-brand-navy">
              Thông báo & Nhắc việc ({unreadCount} chưa đọc)
            </span>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-sky hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Đọc hết</span>
              </button>
            ) : null}
          </div>

          <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-500">
                Chưa có thông báo nhắc việc nào.
              </p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleSelect(item)}
                  className={`block w-full px-3.5 py-2.5 text-left transition-colors hover:bg-slate-50 ${
                    item.is_read ? "bg-white" : "bg-sky-50/60"
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900">
                    {item.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600">
                    {item.body}
                  </p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {formatDateTimeVN(item.created_at)}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
