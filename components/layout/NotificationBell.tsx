"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type NotificationItem = {
  id: string;
  ticket_id: string | null;
  jenis: string;
  judul: string;
  pesan: string;
  tautan: string | null;
  dibaca: boolean;
  dibuat_pada: string;
};

function formatTime(iso: string) {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "Asia/Jakarta",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function getSafeNotificationHref(
  rawUrl: string | null | undefined,
): string {
  if (
    typeof rawUrl === "string" &&
    rawUrl.startsWith("/") &&
    !rawUrl.startsWith("//") &&
    !rawUrl.startsWith("/\\")
  ) {
    return rawUrl;
  }
  return "/dashboard";
}

export default function NotificationBell({ userId }: { userId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busy, setBusy] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const syncSeqRef = useRef(0);
  const mutationEpochRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);

  const loadNotifications = useCallback(async () => {
    const seq = ++syncSeqRef.current;
    const epochAtStart = mutationEpochRef.current;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const res = await fetch("/api/notifications", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        notifications?: NotificationItem[];
        unreadCount?: number;
      };
      if (
        !mountedRef.current ||
        seq !== syncSeqRef.current ||
        epochAtStart !== mutationEpochRef.current
      ) {
        return;
      }
      setItems(data.notifications ?? []);
      setUnreadCount(data.unreadCount ?? 0);
    } catch {
      // Silent background load or intentional abort
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const initialTimer = window.setTimeout(() => {
      void loadNotifications();
    }, 0);

    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;
    try {
      const supabase = createClient();
      channel = supabase
        .channel(`in-app-notif-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "in_app_notifications",
            filter: `user_id=eq.${userId}`,
          },
          () => {
            void loadNotifications();
          },
        )
        .subscribe();
    } catch {
      // Realtime optional fallback
    }

    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
      window.clearTimeout(initialTimer);
      if (channel) {
        try {
          const supabase = createClient();
          void supabase.removeChannel(channel);
        } catch {
          // Ignore cleanup
        }
      }
    };
  }, [loadNotifications, userId]);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("mousedown", onClickOutside);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onClickOutside);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function markReadAndOpen(item: NotificationItem) {
    if (!item.dibaca) {
      mutationEpochRef.current += 1;
      abortControllerRef.current?.abort();
      setItems((prev) =>
        prev.map((x) => (x.id === item.id ? { ...x, dibaca: true } : x)),
      );
      setUnreadCount((c) => Math.max(0, c - 1));
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      }).catch(() => null);
    }
    setOpen(false);
    if (item.tautan) {
      router.push(getSafeNotificationHref(item.tautan));
    }
  }

  async function markAllRead() {
    mutationEpochRef.current += 1;
    abortControllerRef.current?.abort();
    setBusy(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
      if (res.ok) {
        setItems((prev) => prev.map((x) => ({ ...x, dibaca: true })));
        setUnreadCount(0);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
        aria-expanded={open}
        className="relative inline-flex size-9 items-center justify-center rounded-lg border bg-[var(--surface)] text-[var(--secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="size-4"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5m6 0v1a3 3 0 1 1-6 0v-1m6 0H9"
          />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold tabular-nums text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Daftar Notifikasi In-App"
          className="absolute right-0 top-11 z-40 w-80 max-w-[90vw] rounded-xl border bg-[var(--surface)] shadow-xl sm:w-96"
        >
          <div className="flex items-center justify-between border-b px-4 py-3">
            <p className="text-xs font-semibold text-[var(--foreground)]">
              Notifikasi ({unreadCount} baru)
            </p>
            {unreadCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void markAllRead()}
                className="text-xs font-medium text-blue-700 hover:underline disabled:opacity-50"
              >
                Tandai semua dibaca
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto divide-y">
            {items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-[var(--muted)]">
                Belum ada notifikasi masuk.
              </p>
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void markReadAndOpen(item)}
                  className={`block w-full px-4 py-3 text-left transition-colors hover:bg-[var(--surface-muted)] ${
                    !item.dibaca ? "bg-blue-50" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--foreground)]">
                      {!item.dibaca && (
                        <span
                          aria-label="Belum dibaca"
                          className="mr-1.5 inline-block size-2 rounded-full bg-blue-600"
                        />
                      )}
                      {item.judul}
                    </p>
                    <span className="shrink-0 tabular-nums text-[10px] text-[var(--muted)]">
                      {formatTime(item.dibuat_pada)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-[var(--secondary)]">
                    {item.pesan}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
