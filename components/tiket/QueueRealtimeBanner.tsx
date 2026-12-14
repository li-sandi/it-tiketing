"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function QueueRealtimeBanner() {
  const router = useRouter();
  const [liveConnected, setLiveConnected] = useState(false);
  const [p0Alert, setP0Alert] = useState<{
    nomor_tiket?: string;
    deskripsi?: string;
  } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string | null>(null);
  const soundEnabledRef = useRef(false);
  const refreshTimerRef = useRef<number | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;

    function playChime() {
      if (!soundEnabledRef.current || typeof window === "undefined") return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      } catch {
        // Browser audio blocked
      }
    }

    try {
      const supabase = createClient();
      channel = supabase
        .channel("it-queue-live")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "tickets" },
          (payload) => {
            const nextRow = payload.new as
              | { prioritas?: string; nomor_tiket?: string; deskripsi?: string; status?: string }
              | undefined;
            if (
              payload.eventType === "INSERT" &&
              nextRow?.prioritas === "P0"
            ) {
              setP0Alert({
                nomor_tiket: nextRow.nomor_tiket,
                deskripsi: nextRow.deskripsi,
              });
              playChime();
            }

            setLastUpdatedLabel(
              new Intl.DateTimeFormat("id-ID", {
                timeStyle: "medium",
                timeZone: "Asia/Jakarta",
              }).format(new Date()),
            );

            if (refreshTimerRef.current) {
              window.clearTimeout(refreshTimerRef.current);
            }
            refreshTimerRef.current = window.setTimeout(() => {
              router.refresh();
            }, 600);
          },
        )
        .subscribe((status) => {
          setLiveConnected(status === "SUBSCRIBED");
        });
    } catch {
      // Realtime subscription fallback stays disconnected
    }

    return () => {
      if (refreshTimerRef.current) {
        window.clearTimeout(refreshTimerRef.current);
      }
      if (channel) {
        try {
          const supabase = createClient();
          void supabase.removeChannel(channel);
        } catch {
          // Ignore cleanup
        }
      }
    };
  }, [router]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-[var(--surface)] px-4 py-2.5 text-xs shadow-xs">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${
              liveConnected ? "bg-emerald-600" : "bg-slate-400"
            }`}
          />
          <span className="font-medium text-[var(--foreground)]">
            {liveConnected ? "Pembaruan Antrian Real-Time Aktif" : "Mode Antrian Standar"}
          </span>
          {lastUpdatedLabel && (
            <span className="tabular-nums text-[var(--muted)]">
              (Diperbarui {lastUpdatedLabel} WIB)
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[var(--secondary)]">
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
            />
            Suara P0
          </label>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="min-h-8 rounded-lg border bg-[var(--surface)] px-2.5 py-1 font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Muat Ulang
          </button>
        </div>
      </div>

      {p0Alert && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 shadow-xs"
        >
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              Tiket Kritis P0 Masuk{p0Alert.nomor_tiket ? `: ${p0Alert.nomor_tiket}` : ""}
            </p>
            {p0Alert.deskripsi && (
              <p className="truncate text-xs">{p0Alert.deskripsi}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setP0Alert(null)}
            className="min-h-8 rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-medium text-red-800 hover:bg-red-100"
          >
            Tutup Peringatan
          </button>
        </div>
      )}
    </div>
  );
}
