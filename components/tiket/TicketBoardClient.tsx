"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { claimTicket } from "@/app/(app)/tiket/[id]/actions";
import { PrioritasBadge, StatusBadge } from "@/components/tiket/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { ticketStatusLabels, type TicketStatus } from "@/lib/tiket-status";

export type TicketBoardRow = {
  id: string;
  nomor_tiket: string;
  prioritas: string;
  status: string;
  dibuat_pada: string;
  kategori: string;
  site?: string | null;
  deskripsi?: string | null;
  aging_level?: number | null;
  sla_respon_batas?: string | null;
  sla_resolusi_batas?: string | null;
  sla_paused_at?: string | null;
  it_id?: string | null;
  canOpen: boolean;
};

const PRIORITY_RANK: Record<string, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function formatCompactSla(ticket: TicketBoardRow, nowMs: number | null): {
  label: string;
  tone: "normal" | "warn" | "breach" | "paused";
} {
  if (
    ticket.sla_paused_at ||
    ["menunggu_user", "menunggu_pengadaan", "dijadwalkan_kunjungan"].includes(
      ticket.status,
    )
  ) {
    return { label: "Dijeda", tone: "paused" };
  }
  if (["selesai", "ditutup"].includes(ticket.status)) {
    return { label: "Selesai", tone: "normal" };
  }
  const targetIso =
    ticket.status === "baru"
      ? ticket.sla_respon_batas ?? ticket.sla_resolusi_batas
      : ticket.sla_resolusi_batas ?? ticket.sla_respon_batas;

  if (!targetIso || nowMs === null) return { label: "-", tone: "normal" };
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs)) return { label: "-", tone: "normal" };

  const diff = targetMs - nowMs;
  if (diff <= 0) {
    const overdueMin = Math.max(1, Math.floor(Math.abs(diff) / 60_000));
    if (overdueMin >= 60) {
      return { label: `Lewat ${Math.floor(overdueMin / 60)}j`, tone: "breach" };
    }
    return { label: `Lewat ${overdueMin}m`, tone: "breach" };
  }

  const mins = Math.ceil(diff / 60_000);
  if (mins < 60) {
    return {
      label: `Sisa ${mins}m`,
      tone: mins <= 15 ? "warn" : "normal",
    };
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return {
    label: remMins > 0 ? `Sisa ${hours}j ${remMins}m` : `Sisa ${hours}j`,
    tone: hours < 1 ? "warn" : "normal",
  };
}

export default function TicketBoardClient({
  tickets,
  emptyMessage,
  showSite = true,
  showDescription = false,
  enableQuickClaim = false,
}: {
  tickets: TicketBoardRow[];
  emptyMessage: string;
  showSite?: boolean;
  showDescription?: boolean;
  enableQuickClaim?: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"priority" | "newest" | "oldest">("priority");
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number | null>(null);

  const hasSlaColumns = tickets.some(
    (t) => Boolean(t.sla_respon_batas || t.sla_resolusi_batas),
  );

  useEffect(() => {
    if (!hasSlaColumns) return;
    const initId = window.setTimeout(() => setNowMs(Date.now()), 0);
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(id);
    };
  }, [hasSlaColumns]);

  const availableStatuses = useMemo(
    () => Array.from(new Set(tickets.map((t) => t.status))),
    [tickets],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = tickets.filter((t) => {
      if (priorityFilter !== "ALL" && t.prioritas !== priorityFilter) return false;
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (q) {
        return (
          t.nomor_tiket.toLowerCase().includes(q) ||
          t.kategori.toLowerCase().includes(q) ||
          (t.deskripsi ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "newest") {
        return new Date(b.dibuat_pada).getTime() - new Date(a.dibuat_pada).getTime();
      }
      if (sortBy === "oldest") {
        return new Date(a.dibuat_pada).getTime() - new Date(b.dibuat_pada).getTime();
      }
      const pDiff = (PRIORITY_RANK[a.prioritas] ?? 9) - (PRIORITY_RANK[b.prioritas] ?? 9);
      if (pDiff !== 0) return pDiff;
      return new Date(a.dibuat_pada).getTime() - new Date(b.dibuat_pada).getTime();
    });
  }, [tickets, search, priorityFilter, statusFilter, sortBy]);

  async function handleQuickClaim(ticket: TicketBoardRow) {
    setClaimingId(ticket.id);
    try {
      const result = await claimTicket(ticket.id);
      if (result.error) {
        toast(result.error, "error");
        return;
      }
      toast(
        result.notice ?? `Tiket ${ticket.nomor_tiket} berhasil diambil.`,
        "success",
      );
      router.refresh();
    } catch {
      toast("Gagal mengambil tiket.", "error");
    } finally {
      setClaimingId(null);
    }
  }

  function renderSlaPill(ticket: TicketBoardRow) {
    const sla = formatCompactSla(ticket, nowMs);
    const style =
      sla.tone === "breach"
        ? "border-red-300 bg-red-50 text-red-800 font-semibold"
        : sla.tone === "warn"
          ? "border-amber-300 bg-amber-50 text-amber-900 font-semibold"
          : sla.tone === "paused"
            ? "border-slate-300 bg-[var(--surface-muted)] text-[var(--secondary)]"
            : "border-emerald-200 bg-emerald-50 text-emerald-800";
    return (
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] tabular-nums ${style}`}
      >
        {sla.label}
      </span>
    );
  }

  function canQuickClaimTicket(ticket: TicketBoardRow) {
    return (
      enableQuickClaim &&
      !ticket.it_id &&
      (ticket.status === "baru" || ticket.status === "menunggu_pengadaan")
    );
  }

  if (tickets.length === 0) {
    return (
      <div className="rounded-xl border bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border bg-[var(--surface)] p-3 shadow-xs">
        <input
          type="search"
          aria-label="Cari nomor tiket, kategori, atau deskripsi"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nomor tiket atau kategori"
          className="min-w-48 flex-1 rounded-lg border px-3 py-1.5 text-sm"
        />
        <select
          aria-label="Filter prioritas"
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="rounded-lg border px-2.5 py-1.5 text-xs font-medium"
        >
          <option value="ALL">Semua Prioritas</option>
          <option value="P0">P0</option>
          <option value="P1">P1</option>
          <option value="P2">P2</option>
          <option value="P3">P3</option>
        </select>
        {availableStatuses.length > 1 && (
          <select
            aria-label="Filter status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border px-2.5 py-1.5 text-xs font-medium"
          >
            <option value="ALL">Semua Status</option>
            {availableStatuses.map((s) => (
              <option key={s} value={s}>
                {ticketStatusLabels[s as TicketStatus] ?? s}
              </option>
            ))}
          </select>
        )}
        <select
          aria-label="Urutkan tiket"
          value={sortBy}
          onChange={(e) =>
            setSortBy(e.target.value as "priority" | "newest" | "oldest")
          }
          className="rounded-lg border px-2.5 py-1.5 text-xs font-medium"
        >
          <option value="priority">Urut: Prioritas</option>
          <option value="newest">Urut: Terbaru</option>
          <option value="oldest">Urut: Terlama</option>
        </select>
      </div>

      {visible.length === 0 ? (
        <div className="rounded-xl border bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
          Tidak ada tiket yang cocok dengan filter saat ini.
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-xl border bg-[var(--surface)] shadow-xs md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-[var(--muted)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Nomor</th>
                  <th className="px-4 py-3 font-medium">Prioritas</th>
                  <th className="px-4 py-3 font-medium">Kategori</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  {hasSlaColumns && (
                    <th className="px-4 py-3 font-medium">Sisa SLA</th>
                  )}
                  <th className="px-4 py-3 font-medium">Masuk (WIB)</th>
                  <th className="px-4 py-3 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((t) => (
                  <tr key={t.id} className="hover:bg-[var(--surface-muted)]">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium tabular-nums text-[var(--foreground)]">
                      {t.nomor_tiket}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <PrioritasBadge prioritas={t.prioritas} />
                        {(t.aging_level ?? 0) > 0 && (
                          <span className="rounded border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                            +{t.aging_level}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="max-w-sm px-4 py-3">
                      <p className="truncate font-medium text-[var(--foreground)]">
                        {t.kategori}
                      </p>
                      {showDescription && t.deskripsi && (
                        <p className="truncate text-xs text-[var(--secondary)]">
                          {t.deskripsi}
                        </p>
                      )}
                      {showSite && t.site && (
                        <p className="text-[11px] text-[var(--muted)]">{t.site}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge status={t.status} />
                    </td>
                    {hasSlaColumns && (
                      <td className="whitespace-nowrap px-4 py-3">
                        {renderSlaPill(t)}
                      </td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-[var(--muted)]">
                      {formatDate(t.dibuat_pada)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        {canQuickClaimTicket(t) && (
                          <button
                            type="button"
                            disabled={claimingId === t.id}
                            onClick={() => void handleQuickClaim(t)}
                            className="inline-flex min-h-8 items-center rounded-lg bg-[#1d4ed8] px-3 py-1 text-xs font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
                          >
                            {claimingId === t.id ? "Mengambil" : "Ambil"}
                          </button>
                        )}
                        {t.canOpen ? (
                          <Link
                            href={`/tiket/${t.id}`}
                            className="inline-flex min-h-8 items-center rounded-lg border bg-[var(--surface)] px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50"
                          >
                            Buka
                          </Link>
                        ) : (
                          <span className="text-xs text-[var(--muted)]">-</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-2.5 md:hidden">
            {visible.map((t) => (
              <li key={t.id}>
                <div className="rounded-xl border bg-[var(--surface)] p-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[var(--muted)]">
                      {t.nomor_tiket}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {hasSlaColumns && renderSlaPill(t)}
                      <PrioritasBadge prioritas={t.prioritas} />
                      <StatusBadge status={t.status} />
                    </div>
                  </div>
                  <p className="mt-2 font-medium text-[var(--foreground)]">
                    {t.kategori}
                  </p>
                  {showDescription && t.deskripsi && (
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--secondary)]">
                      {t.deskripsi}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
                    <span className="tabular-nums">{formatDate(t.dibuat_pada)}</span>
                    <div className="flex items-center gap-2">
                      {canQuickClaimTicket(t) && (
                        <button
                          type="button"
                          disabled={claimingId === t.id}
                          onClick={() => void handleQuickClaim(t)}
                          className="inline-flex min-h-8 items-center rounded-lg bg-[#1d4ed8] px-3 py-1 font-semibold text-white hover:bg-[#1e40af] disabled:opacity-50"
                        >
                          {claimingId === t.id ? "Mengambil" : "Ambil"}
                        </button>
                      )}
                      {t.canOpen && (
                        <Link
                          href={`/tiket/${t.id}`}
                          className="font-semibold text-blue-700 hover:underline"
                        >
                          Buka detail
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
