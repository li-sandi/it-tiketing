"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";

const emptySubscribe = () => () => {};

function getShortcutHintSnapshot(): "⌘K" | "Ctrl+K" {
  if (typeof navigator === "undefined") return "Ctrl+K";
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } })
      .userAgentData?.platform ||
    navigator.platform ||
    navigator.userAgent ||
    "";
  return /mac|iphone|ipad|ipod/i.test(platform) ? "⌘K" : "Ctrl+K";
}

type SearchResultItem = {
  id: string;
  label: string;
  sublabel?: string;
  href: string;
  group: "Navigasi" | "Tiket" | "Aset" | "Wiki SOP";
};

const NAV_COMMANDS: Array<{
  id: string;
  label: string;
  sublabel: string;
  href: string;
  roles?: string[];
  requiresSleman?: boolean;
}> = [
  { id: "nav-dashboard", label: "Dashboard", sublabel: "Ringkasan operasional & SLA", href: "/dashboard" },
  { id: "nav-tiket", label: "Tiket Aktif", sublabel: "Daftar tiket Anda", href: "/tiket" },
  { id: "nav-tiket-baru", label: "Buat Tiket Baru", sublabel: "Laporkan gangguan baru", href: "/tiket/baru" },
  { id: "nav-antrian", label: "Antrian IT", sublabel: "Kelola antrian & ambil tiket", href: "/antrian", roles: ["it", "admin"] },
  { id: "nav-laporan", label: "Laporan & SLA", sublabel: "Grafik kepatuhan & beban kerja", href: "/laporan", roles: ["it", "admin"] },
  { id: "nav-wiki", label: "Wiki & SOP", sublabel: "Basis pengetahuan & SOP IT", href: "/wiki" },
  { id: "nav-aset", label: "Inventaris Aset", sublabel: "Perangkat, RAM & riwayat servis", href: "/aset", roles: ["ga", "it", "admin"] },
  { id: "nav-stok", label: "Stok Sparepart", sublabel: "RAM, headset, mouse, kabel & charger", href: "/stok", roles: ["ga", "it", "admin"] },
  { id: "nav-profil", label: "Profil & Keamanan Akun", sublabel: "Ganti password, Telegram & Web Push", href: "/profil" },
  { id: "nav-admin", label: "Ringkasan Admin", sublabel: "Panel konfigurasi sistem", href: "/admin", roles: ["admin"] },
  { id: "nav-admin-kat", label: "Admin: Kategori", sublabel: "Kelola kategori & relasi stok", href: "/admin/kategori", roles: ["admin"] },
  { id: "nav-admin-sites", label: "Admin: Site", sublabel: "Site Debito Jogja & ambang P0", href: "/admin/sites", roles: ["admin"] },
  { id: "nav-admin-users", label: "Admin: Pengguna", sublabel: "Peran User, IT, GA & Admin", href: "/admin/users", roles: ["admin"] },
  { id: "nav-admin-jadwal", label: "Admin: Jadwal Kunjungan", sublabel: "Generator jadwal multi-site", href: "/admin/jadwal", roles: ["admin"], requiresSleman: true },
  { id: "nav-admin-set", label: "Admin: Pengaturan", sublabel: "Feature flags, hari libur & rate limit", href: "/admin/pengaturan", roles: ["admin"] },
  { id: "nav-admin-audit", label: "Admin: Audit Log", sublabel: "Log perubahan sistem", href: "/admin/audit", roles: ["admin"] },
];

export default function CommandPalette({
  role,
  showSchedule = false,
}: {
  role: string;
  showSchedule?: boolean;
}) {
  const router = useRouter();
  const shortcutHint = useSyncExternalStore(
    emptySubscribe,
    getShortcutHintSnapshot,
    () => "Ctrl+K",
  );
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [remoteResults, setRemoteResults] = useState<SearchResultItem[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const openFreshPalette = () => {
    setQuery("");
    setSelectedIndex(0);
    setRemoteResults([]);
    setSearching(false);
    setOpen(true);
  };

  useEffect(() => {
    function onGlobalKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => {
          if (!prev) {
            setQuery("");
            setSelectedIndex(0);
            setRemoteResults([]);
            setSearching(false);
            return true;
          }
          return false;
        });
      }
    }
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          tickets?: Array<{ id: string; nomor_tiket: string; prioritas: string; deskripsi: string }>;
          assets?: Array<{ id: string; nomor_aset: string; nama_perangkat: string; pemegang_nama: string | null }>;
          wiki?: Array<{ id: string; judul: string; grup: string }>;
        };
        const items: SearchResultItem[] = [
          ...(data.tickets ?? []).map((t) => ({
            id: `t-${t.id}`,
            label: `${t.nomor_tiket} (${t.prioritas})`,
            sublabel: t.deskripsi.slice(0, 75),
            href: `/tiket/${t.id}`,
            group: "Tiket" as const,
          })),
          ...(data.assets ?? []).map((a) => ({
            id: `a-${a.id}`,
            label: `${a.nomor_aset} - ${a.nama_perangkat}`,
            sublabel: a.pemegang_nama ? `Pemegang: ${a.pemegang_nama}` : "Inventaris aset",
            href: `/aset?q=${encodeURIComponent(a.nomor_aset)}`,
            group: "Aset" as const,
          })),
          ...(data.wiki ?? []).map((w) => ({
            id: `w-${w.id}`,
            label: w.judul,
            sublabel: `SOP · ${w.grup}`,
            href: `/wiki?q=${encodeURIComponent(w.judul)}`,
            group: "Wiki SOP" as const,
          })),
        ];
        setRemoteResults(items);
        setSelectedIndex(0);
      } catch {
        // Abort or network fail ignored in command search
      } finally {
        setSearching(false);
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const navMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return NAV_COMMANDS.filter((item) => {
      if (item.requiresSleman && !showSchedule) return false;
      if (item.roles && !item.roles.includes(role)) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.sublabel.toLowerCase().includes(q)
      );
    }).map((item) => ({
      id: item.id,
      label: item.label,
      sublabel: item.sublabel,
      href: item.href,
      group: "Navigasi" as const,
    }));
  }, [query, role, showSchedule]);

  const allItems = useMemo(
    () => [...remoteResults, ...navMatches].slice(0, 12),
    [remoteResults, navMatches],
  );

  function navigateTo(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={openFreshPalette}
        aria-label={`Buka pencarian cepat Command Palette (${shortcutHint})`}
        className="inline-flex min-h-9 items-center gap-2 rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="size-3.5"
        >
          <circle cx="11" cy="11" r="7" />
          <path strokeLinecap="round" d="m20 20-3.5-3.5" />
        </svg>
        <span className="hidden sm:inline">Cari cepat</span>
        <kbd className="hidden rounded border bg-[var(--surface-muted)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--muted)] sm:inline">
          {shortcutHint}
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 sm:pt-24"
          role="dialog"
          aria-modal="true"
          aria-label="Pencarian Cepat Command Palette"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setOpen(false)}
          />
          <div className="relative z-10 w-full max-w-xl overflow-hidden rounded-xl border bg-[var(--surface)] shadow-xl">
            <div className="flex items-center gap-2 border-b px-4 py-3">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="size-4 shrink-0 text-[var(--muted)]"
              >
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="m20 20-3.5-3.5" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  const next = e.target.value;
                  setQuery(next);
                  setSelectedIndex(0);
                  if (next.trim().length < 2) {
                    setRemoteResults([]);
                    setSearching(false);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    setOpen(false);
                  } else if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSelectedIndex((prev) =>
                      allItems.length > 0 ? (prev + 1) % allItems.length : 0,
                    );
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSelectedIndex((prev) =>
                      allItems.length > 0
                        ? (prev - 1 + allItems.length) % allItems.length
                        : 0,
                    );
                  } else if (e.key === "Enter" && allItems[selectedIndex]) {
                    e.preventDefault();
                    navigateTo(allItems[selectedIndex].href);
                  }
                }}
                placeholder="Ketik nomor tiket, nomor aset, judul SOP, atau nama halaman"
                className="min-h-8 flex-1 border-0 bg-transparent text-sm text-[var(--foreground)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded border bg-[var(--surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--muted)]"
              >
                Esc
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2">
              {searching && (
                <p className="px-3 py-2 text-xs text-[var(--muted)]">
                  Mencari tiket, aset, dan SOP
                </p>
              )}
              {allItems.length === 0 && !searching ? (
                <p className="px-3 py-6 text-center text-sm text-[var(--muted)]">
                  Tidak ada hasil yang cocok.
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {allItems.map((item, idx) => {
                    const selected = idx === selectedIndex;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onMouseEnter={() => setSelectedIndex(idx)}
                          onClick={() => navigateTo(item.href)}
                          className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm ${
                            selected
                              ? "bg-blue-50 text-blue-900"
                              : "text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{item.label}</p>
                            {item.sublabel && (
                              <p className="truncate text-xs text-[var(--muted)]">
                                {item.sublabel}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 rounded border bg-[var(--surface)] px-2 py-0.5 text-[10px] font-semibold uppercase text-[var(--secondary)]">
                            {item.group}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
