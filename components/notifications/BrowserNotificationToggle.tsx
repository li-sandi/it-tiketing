"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useToast } from "@/components/ui/ToastProvider";

const emptySubscribe = () => () => {};

function getNotificationSupport() {
  return typeof window !== "undefined" && "Notification" in window;
}

function getPermissionSnapshot(): NotificationPermission | null {
  if (!getNotificationSupport()) return null;
  return Notification.permission;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function BrowserNotificationToggle({
  detailed = false,
}: {
  detailed?: boolean;
}) {
  const { toast } = useToast();
  const initialPermission = useSyncExternalStore(
    emptySubscribe,
    getPermissionSnapshot,
    () => null,
  );
  const [overridePermission, setOverridePermission] =
    useState<NotificationPermission | null>(null);
  const [subscriptionCount, setSubscriptionCount] = useState(0);
  const [webPushConfigured, setWebPushConfigured] = useState(false);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadSubscriptionState = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications/subscribe", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        vapidPublicKey?: string | null;
        webPushConfigured?: boolean;
        subscriptionCount?: number;
      };
      setVapidPublicKey(data.vapidPublicKey ?? null);
      setWebPushConfigured(Boolean(data.webPushConfigured));
      setSubscriptionCount(data.subscriptionCount ?? 0);
    } catch {
      // Optional status fetch
    }
  }, []);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void fetch("/api/notifications/subscribe", { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : null))
        .then(
          (
            data: {
              vapidPublicKey?: string | null;
              webPushConfigured?: boolean;
              subscriptionCount?: number;
            } | null,
          ) => {
            if (!active || !data) return;
            setVapidPublicKey(data.vapidPublicKey ?? null);
            setWebPushConfigured(Boolean(data.webPushConfigured));
            setSubscriptionCount(data.subscriptionCount ?? 0);
          },
        )
        .catch(() => {
          // Optional status fetch
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  const permission = overridePermission ?? initialPermission;
  if (permission === null) {
    return detailed ? (
      <p className="text-xs text-[var(--muted)]">
        Browser ini belum mendukung Notification API.
      </p>
    ) : null;
  }

  async function enableNotifications() {
    setBusy(true);
    try {
      const result = await Notification.requestPermission();
      setOverridePermission(result);
      if (result !== "granted") {
        toast("Izin notifikasi browser belum diberikan.", "info");
        return;
      }

      let endpoint = `browser-notification:${window.location.origin}:${Date.now()}`;
      let p256dh = "browser-local";
      let auth = "browser-local";

      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker
          .register("/sw.js")
          .catch(() => null);
        if (reg && "pushManager" in reg && vapidPublicKey) {
          const existing = await reg.pushManager.getSubscription();
          const sub =
            existing ??
            (await reg.pushManager
              .subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
                  .buffer as ArrayBuffer,
              })
              .catch(() => null));

          if (sub) {
            const json = sub.toJSON();
            if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
              endpoint = json.endpoint;
              p256dh = json.keys.p256dh;
              auth = json.keys.auth;
            }
          }
        }
      }

      const res = await fetch("/api/notifications/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint, p256dh, auth }),
      });
      if (!res.ok) {
        throw new Error("Gagal menyimpan langganan notifikasi.");
      }

      await loadSubscriptionState();
      toast(
        p256dh !== "browser-local"
          ? "Web Push Service Worker aktif (berjalan meski tab ditutup)."
          : "Notifikasi browser lokal aktif.",
        "success",
      );

      try {
        new Notification("Notifikasi Layanan IT Aktif", {
          body: "Anda akan menerima pemberitahuan pembaruan tiket dan P0.",
        });
      } catch {
        // Mobile browsers may disallow direct new Notification() outside SW
      }
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Gagal mengaktifkan notifikasi.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  async function disableNotifications() {
    setBusy(true);
    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        const sub = await reg?.pushManager.getSubscription();
        await sub?.unsubscribe().catch(() => null);
      }
      await fetch("/api/notifications/subscribe", { method: "DELETE" });
      await loadSubscriptionState();
      toast("Langganan notifikasi perangkat dihapus.", "info");
    } finally {
      setBusy(false);
    }
  }

  async function sendTestNotification() {
    setBusy(true);
    try {
      const res = await fetch("/api/notifications/test", { method: "POST" });
      if (!res.ok) throw new Error("Gagal mengirim uji notifikasi.");
      toast("Uji notifikasi dikirim (periksa ikon lonceng & push).", "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Gagal mengirim uji notifikasi.",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        {permission === "granted" && subscriptionCount > 0 ? (
          <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-medium text-emerald-800">
            {webPushConfigured
              ? `Web Push Aktif (${subscriptionCount} perangkat)`
              : "Notifikasi Browser Aktif"}
          </span>
        ) : permission === "denied" ? (
          <span className="rounded-lg border bg-[var(--surface-muted)] px-3 py-1.5 text-[var(--muted)]">
            Notifikasi browser diblokir di pengaturan browser
          </span>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void enableNotifications()}
            className="min-h-9 rounded-lg bg-[#1d4ed8] px-3.5 py-1.5 font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
          >
            {busy ? "Mengaktifkan" : "Aktifkan Notifikasi Push"}
          </button>
        )}

        {detailed && permission === "granted" && subscriptionCount === 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void enableNotifications()}
            className="min-h-9 rounded-lg border bg-[var(--surface)] px-3 py-1.5 font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)] disabled:opacity-50"
          >
            Daftarkan Perangkat Ini
          </button>
        )}

        {detailed && subscriptionCount > 0 && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => void sendTestNotification()}
              className="min-h-9 rounded-lg border bg-[var(--surface)] px-3 py-1.5 font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)] disabled:opacity-50"
            >
              Kirim Uji Notifikasi
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void disableNotifications()}
              className="min-h-9 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
            >
              Nonaktifkan
            </button>
          </>
        )}
      </div>

      {detailed && (
        <p className="text-xs text-[var(--muted)]">
          {webPushConfigured
            ? "Web Push Service Worker (/sw.js) siap mengirim notifikasi P0 dan balasan tiket meski tab sedang ditutup."
            : "VAPID key server belum diset; mode fallback notifikasi in-app dan tab aktif tetap berjalan."}
        </p>
      )}
    </div>
  );
}
