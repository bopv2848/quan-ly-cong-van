"use client";

import { Bell, CheckCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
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

interface NotificationSnapshot {
  items: NotificationRow[];
  unreadCount: number;
  fetchedAt: number;
}

const NOTIF_CACHE_TTL_MS = 10_000;
let sharedSnapshot: NotificationSnapshot | null = null;
let inflightFetch: Promise<NotificationSnapshot | null> | null = null;
const subscribers = new Set<(snap: NotificationSnapshot) => void>();

function broadcastSnapshot(snap: NotificationSnapshot) {
  sharedSnapshot = snap;
  subscribers.forEach((listener) => listener(snap));
}

async function fetchNotificationsShared(force = false): Promise<void> {
  if (
    !force &&
    sharedSnapshot &&
    Date.now() - sharedSnapshot.fetchedAt < NOTIF_CACHE_TTL_MS
  ) {
    return;
  }

  if (!inflightFetch) {
    inflightFetch = (async () => {
      try {
        const res = await fetch("/api/notifications");
        const json = await res.json();
        if (res.ok && json.success) {
          const snap: NotificationSnapshot = {
            items: (json.data.items ?? []) as NotificationRow[],
            unreadCount: Number(json.data.unreadCount ?? 0),
            fetchedAt: Date.now(),
          };
          broadcastSnapshot(snap);
          return snap;
        }
      } catch {
        // Im lặng khi mất kết nối tạm thời
      } finally {
        inflightFetch = null;
      }
      return null;
    })();
  }

  await inflightFetch;
}

export function NotificationBell({
  variant = "header",
  compact = false,
}: {
  variant?: "header" | "sidebar";
  compact?: boolean;
}) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationRow[]>(
    () => sharedSnapshot?.items ?? []
  );
  const [unreadCount, setUnreadCount] = useState(
    () => sharedSnapshot?.unreadCount ?? 0
  );

  const loadNotifications = useCallback(async (force = false) => {
    await fetchNotificationsShared(force);
  }, []);

  useEffect(() => {
    const listener = (snap: NotificationSnapshot) => {
      setItems(snap.items);
      setUnreadCount(snap.unreadCount);
    };
    subscribers.add(listener);
    if (sharedSnapshot) {
      listener(sharedSnapshot);
    }
    void loadNotifications(false);
    return () => {
      subscribers.delete(listener);
    };
  }, [loadNotifications]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  async function markAllRead() {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mark_all: true }),
    });
    await loadNotifications(true);
  }

  async function handleSelect(item: NotificationRow) {
    if (!item.is_read) {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      await loadNotifications(true);
    }
    setOpen(false);
    if (item.target_url) {
      router.push(item.target_url);
    }
  }

  const isHeaderMode = variant === "header" || compact;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications(true);
        }}
        title={
          unreadCount > 0
            ? `Có ${unreadCount} thông báo nhắc việc chưa đọc`
            : "Thông báo nhắc việc"
        }
        aria-label="Thông báo nhắc việc"
        aria-expanded={open}
        aria-haspopup="menu"
        className={
          isHeaderMode
            ? "relative inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-ink-primary shadow-2xs transition-colors hover:border-brand-sky/40 hover:bg-blue-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-sky"
            : "relative flex w-full items-center justify-between rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/15"
        }
      >
        <span className="flex items-center gap-2">
          <Bell
            className={
              isHeaderMode
                ? "h-4 w-4 shrink-0 text-brand-navy"
                : "h-4 w-4 shrink-0"
            }
          />
          {!compact && variant === "header" ? (
            <span className="hidden sm:inline">Nhắc việc</span>
          ) : !compact ? (
            <span>Nhắc việc</span>
          ) : null}
        </span>
        {unreadCount > 0 ? (
          <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-brand-crimson px-1.5 py-0.5 text-[11px] leading-none font-bold text-white shadow-xs">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : (
          <span
            className={
              isHeaderMode
                ? "inline-flex min-w-[20px] items-center justify-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] leading-none font-semibold text-slate-500"
                : "text-xs text-sky-200"
            }
          >
            0
          </span>
        )}
      </button>

      {open ? (
        <div
          role="menu"
          className={`z-50 mt-2 w-80 max-w-[92vw] overflow-hidden rounded-xl border border-slate-200 bg-white text-ink-primary shadow-xl ring-1 ring-slate-900/5 ${
            isHeaderMode ? "absolute right-0" : "absolute bottom-full left-0 mb-2"
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3">
            <span className="text-xs font-bold text-brand-navy">
              Thông báo & Nhắc việc ({unreadCount})
            </span>
            {unreadCount > 0 ? (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-sky hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Đọc hết</span>
              </button>
            ) : null}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 ? (
              <p className="p-5 text-center text-xs text-ink-muted">
                Chưa có thông báo nhắc việc nào.
              </p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleSelect(item)}
                  className={`block w-full px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                    item.is_read ? "bg-white" : "bg-blue-50/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-ink-primary">
                      {item.title}
                    </p>
                    {!item.is_read ? (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-sky" />
                    ) : null}
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-ink-muted">
                    {item.body}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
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
