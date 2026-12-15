"use client";

import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  RECENT_TICKETS_STORAGE_KEY,
  clearRecentTickets,
  extractTicketTrackingToken,
  parseRecentTicketsJson,
  removeRecentTicket,
  type RecentPublicTicket,
} from "@/lib/recent-tickets";

const RECENT_TICKETS_CHANGE_EVENT = "it-ticketing-recent-tickets-change";

function subscribeRecentTickets(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key === RECENT_TICKETS_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(RECENT_TICKETS_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(RECENT_TICKETS_CHANGE_EVENT, callback);
  };
}

function getRecentTicketsSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(RECENT_TICKETS_STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerRecentTicketsSnapshot(): string {
  return "[]";
}

function formatShortDate(iso: string) {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeZone: "Asia/Jakarta",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export default function PublicTicketLookup() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rawRecent = useSyncExternalStore(
    subscribeRecentTickets,
    getRecentTicketsSnapshot,
    getServerRecentTicketsSnapshot,
  );
  const recentTickets = useMemo<RecentPublicTicket[]>(
    () => parseRecentTicketsJson(rawRecent),
    [rawRecent],
  );

  function notifyLocalChange() {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(RECENT_TICKETS_CHANGE_EVENT));
    }
  }

  function handleLookup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const token = extractTicketTrackingToken(query);
    if (!token) {
      setError(
        "Tautan belum benar. Tempel tautan lengkap yang Anda simpan saat mengirim tiket.",
      );
      return;
    }
    router.push(`/status/${encodeURIComponent(token)}`);
  }

  return (
    <section
      id="cek-status"
      className="scroll-mt-20 space-y-4 rounded-xl border bg-[var(--surface)] p-5 shadow-xs"
    >
      <div>
        <h2 className="text-sm font-semibold text-[var(--foreground)]">
          Cek Status Tiket
        </h2>
        <p className="mt-0.5 text-xs text-[var(--muted)]">
          Tempel tautan yang Anda simpan saat mengirim tiket.
          {recentTickets.length > 0 &&
            " Atau pilih dari daftar tiket Anda di bawah."}
        </p>
      </div>

      <form onSubmit={handleLookup} className="flex flex-wrap gap-2">
        <label htmlFor="public-ticket-token" className="sr-only">
          Tautan status tiket
        </label>
        <input
          id="public-ticket-token"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tempel tautan tiket di sini"
          className="min-w-52 flex-1 rounded-lg border px-3 py-2 text-sm"
        />
        <button
          type="submit"
          className="min-h-10 rounded-lg bg-[#1d4ed8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1e40af]"
        >
          Cek Status
        </button>
      </form>

      {error && (
        <p role="alert" className="text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {recentTickets.length > 0 && (
        <div className="space-y-2 border-t pt-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--secondary)]">
              Tiket yang pernah dikirim dari HP/komputer ini
            </p>
            <button
              type="button"
              onClick={() => {
                clearRecentTickets();
                notifyLocalChange();
              }}
              className="text-xs font-medium text-[var(--muted)] hover:text-red-700 hover:underline"
            >
              Hapus Semua
            </button>
          </div>
          <ul className="space-y-1.5">
            {recentTickets.map((item) => (
              <li
                key={item.token}
                className="flex items-center justify-between gap-2 rounded-lg border bg-[var(--surface-muted)] px-3 py-2 text-xs"
              >
                <Link
                  href={`/status/${encodeURIComponent(item.token)}`}
                  className="min-w-0 flex-1 hover:underline"
                >
                  <span className="font-mono font-semibold tabular-nums text-[var(--foreground)]">
                    {item.nomorTiket}
                  </span>{" "}
                  <span className="text-[var(--secondary)]">
                    · {item.kategori}
                  </span>
                  {item.createdAt && (
                    <span className="ml-1.5 text-[11px] text-[var(--muted)]">
                      ({formatShortDate(item.createdAt)})
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  aria-label={`Hapus riwayat ${item.nomorTiket}`}
                  onClick={() => {
                    removeRecentTicket(item.token);
                    notifyLocalChange();
                  }}
                  className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--muted)] hover:text-red-700"
                >
                  Hapus
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
