"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import BrandMark from "@/components/layout/BrandMark";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { createClient } from "@/lib/supabase/client";

type NavItem = {
  href: string;
  label: string;
  roles?: string[];
  badgeKey?: "antrian" | "stok";
  icon:
    | "dashboard"
    | "tickets"
    | "plus"
    | "queue"
    | "chart"
    | "book"
    | "laptop"
    | "box"
    | "user"
    | "shield"
    | "layers"
    | "map-pin"
    | "users"
    | "calendar"
    | "sliders"
    | "activity";
};

export type AppRouteMeta = {
  title: string;
  subtitle?: string;
  breadcrumbs: Array<{ label: string; href?: string }>;
  action?: {
    href: string;
    label: string;
    primary?: boolean;
  };
};

export function getAppRouteMeta(pathname: string, role?: string): AppRouteMeta {
  if (pathname === "/dashboard") {
    return {
      title: "Dashboard",
      breadcrumbs: [{ label: "Dashboard" }],
      subtitle:
        "Ringkasan tiket, status penanganan, dan pintasan operasional layanan IT Debito Jogja.",
      action: { href: "/tiket/baru", label: "Buat Tiket Baru", primary: true },
    };
  }
  if (pathname === "/antrian") {
    return {
      title: "Antrian IT",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Antrian IT" }],
      subtitle:
        "Kelola antrian masuk berdasarkan prioritas SLA, pengadaan sparepart, dan tiket aktif Anda.",
      action: { href: "/stok", label: "Cek Stok Sparepart" },
    };
  }
  if (pathname === "/tiket") {
    return {
      title: "Tiket Aktif",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Tiket Aktif" }],
      subtitle:
        "Daftar seluruh tiket operasional yang sedang berjalan, diurutkan dari prioritas tertinggi.",
      action: { href: "/tiket/baru", label: "Buat Tiket Baru", primary: true },
    };
  }
  if (pathname === "/tiket/baru") {
    return {
      title: "Buat Tiket Baru",
      breadcrumbs: [
        { label: "Tiket Aktif", href: "/tiket" },
        { label: "Buat Tiket Baru" },
      ],
      subtitle:
        "Pilih kelompok kategori dan jelaskan kendala agar tim IT dapat segera menindaklanjuti.",
      action: { href: "/tiket", label: "Daftar Tiket" },
    };
  }
  if (pathname.startsWith("/tiket/")) {
    const isStaff = role === "it" || role === "admin";
    return {
      title: "Detail Tiket",
      breadcrumbs: [
        isStaff
          ? { label: "Antrian IT", href: "/antrian" }
          : { label: "Tiket Aktif", href: "/tiket" },
        { label: "Detail Tiket" },
      ],
      action: isStaff
        ? { href: "/antrian", label: "Kembali ke Antrian" }
        : { href: "/tiket", label: "Daftar Tiket" },
    };
  }
  if (pathname === "/aset") {
    return {
      title: "Inventaris Aset IT",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Inventaris Aset" }],
      subtitle:
        "Kelola nomor aset, riwayat servis perangkat, kapasitas RAM, dan ID remote statis.",
    };
  }
  if (pathname === "/stok") {
    const isStaff = role === "it" || role === "admin";
    return {
      title: "Stok Sparepart & Pengadaan",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Stok Sparepart" }],
      subtitle:
        "Pantau dan perbarui stok RAM, Headset, Mouse, Kabel Power, serta Charger Laptop.",
      action: isStaff ? { href: "/antrian", label: "Antrian IT" } : undefined,
    };
  }
  if (pathname === "/wiki") {
    return {
      title: "Wiki & SOP Layanan IT",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Wiki & SOP" }],
      subtitle:
        "Panduan penyelesaian mandiri dan dokumentasi solusi standar operasional.",
    };
  }
  if (pathname === "/laporan") {
    return {
      title: "Laporan & Beban Kerja IT",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Laporan & SLA" }],
    };
  }
  if (pathname === "/profil") {
    return {
      title: "Profil & Keamanan Akun",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Profil & Akun" }],
      subtitle:
        "Kelola kata sandi, tautan notifikasi Telegram, serta Web Push browser perangkat Anda.",
    };
  }
  if (pathname === "/admin") {
    return {
      title: "Admin Panel",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Admin" }],
      subtitle:
        "Pengelolaan konfigurasi sistem, kategori layanan, site, pengguna, dan audit.",
    };
  }
  if (pathname.startsWith("/admin/")) {
    const segment = pathname.replace("/admin/", "");
    const segmentLabel: Record<string, string> = {
      kategori: "Kategori",
      sites: "Site",
      users: "Pengguna",
      jadwal: "Jadwal",
      pengaturan: "Pengaturan",
      audit: "Audit Log",
    };
    const subLabel = segmentLabel[segment] ?? "Konfigurasi";
    return {
      title: `Admin: ${subLabel}`,
      breadcrumbs: [
        { label: "Dashboard", href: "/dashboard" },
        { label: "Admin", href: "/admin" },
        { label: subLabel },
      ],
      subtitle:
        "Pengelolaan konfigurasi sistem, kategori layanan, site, pengguna, dan audit.",
    };
  }
  return { title: "IT Service Desk", breadcrumbs: [{ label: "Beranda" }] };
}

const OPERATIONAL_NAV: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/tiket", label: "Tiket Aktif", icon: "tickets" },
  { href: "/tiket/baru", label: "Buat Tiket", icon: "plus" },
  {
    href: "/antrian",
    label: "Antrian IT",
    roles: ["it", "admin"],
    icon: "queue",
    badgeKey: "antrian",
  },
  { href: "/laporan", label: "Laporan & SLA", roles: ["it", "admin"], icon: "chart" },
  { href: "/wiki", label: "Wiki & SOP", icon: "book" },
  { href: "/profil", label: "Profil & Akun", icon: "user" },
];

const INVENTORY_NAV: NavItem[] = [
  { href: "/aset", label: "Inventaris Aset", roles: ["ga", "it", "admin"], icon: "laptop" },
  {
    href: "/stok",
    label: "Stok Sparepart",
    roles: ["ga", "it", "admin"],
    icon: "box",
    badgeKey: "stok",
  },
];

const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Ringkasan Admin", roles: ["admin"], icon: "shield" },
  { href: "/admin/kategori", label: "Kategori", roles: ["admin"], icon: "layers" },
  { href: "/admin/sites", label: "Site", roles: ["admin"], icon: "map-pin" },
  { href: "/admin/users", label: "Pengguna", roles: ["admin"], icon: "users" },
  { href: "/admin/jadwal", label: "Jadwal", roles: ["admin"], icon: "calendar" },
  { href: "/admin/pengaturan", label: "Pengaturan", roles: ["admin"], icon: "sliders" },
  { href: "/admin/audit", label: "Audit Log", roles: ["admin"], icon: "activity" },
];

function NavIcon({ name }: { name: NavItem["icon"] }) {
  const cls = "size-4 shrink-0";
  switch (name) {
    case "dashboard":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      );
    case "tickets":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3a2 2 0 0 0 0-4V7z" />
          <path strokeLinecap="round" d="M9 12h6" />
        </svg>
      );
    case "plus":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <circle cx="12" cy="12" r="9" />
          <path strokeLinecap="round" d="M12 8v8M8 12h8" />
        </svg>
      );
    case "queue":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h10" />
        </svg>
      );
    case "chart":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 20h16M7 16v-5M12 16V7M17 16v-8" />
        </svg>
      );
    case "book":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21V5.5z" />
          <path strokeLinecap="round" d="M8 7h8M8 11h6" />
        </svg>
      );
    case "laptop":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <rect x="4" y="5" width="16" height="11" rx="1.5" />
          <path strokeLinecap="round" d="M2 19h20" />
        </svg>
      );
    case "box":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.5l-9-4.5-9 4.5v7l9 4.5 9-4.5v-7z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.2 8.7L12 13l8.8-4.3M12 13v7" />
        </svg>
      );
    case "user":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <circle cx="12" cy="8" r="4" />
          <path strokeLinecap="round" d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      );
    case "shield":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v5c0 4.5-3 8.3-7 9.8-4-1.5-7-5.3-7-9.8V6l7-3z" />
        </svg>
      );
    case "layers":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path strokeLinecap="round" strokeLinejoin="round" d="m12 3 9 4.5-9 4.5-9-4.5L12 3Z" />
          <path strokeLinecap="round" strokeLinejoin="round" d="m3 12 9 4.5 9-4.5M3 16.5l9 4.5 9-4.5" />
        </svg>
      );
    case "map-pin":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s7-5.7 7-11a7 7 0 1 0-14 0c0 5.3 7 11 7 11Z" />
          <circle cx="12" cy="10" r="2.5" />
        </svg>
      );
    case "users":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <circle cx="9" cy="8" r="3.5" />
          <path strokeLinecap="round" d="M3 19a6 6 0 0 1 12 0" />
          <path strokeLinecap="round" d="M16.5 6.5a3 3 0 0 1 0 5.5M18 19a5 5 0 0 0-2-4" />
        </svg>
      );
    case "calendar":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path strokeLinecap="round" d="M8 3v4M16 3v4M3 10h18" />
        </svg>
      );
    case "sliders":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path strokeLinecap="round" d="M4 7h16M4 17h16M9 4v6M15 14v6" />
        </svg>
      );
    case "activity":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={cls}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 12h4l3-7 4 14 3-7h4" />
        </svg>
      );
  }
}

export type AppShellNavProps = {
  userName: string;
  userEmail?: string | null;
  role: string;
  showSchedule?: boolean;
  navBadges?: {
    antrian?: number;
    stok?: number;
  };
};

function AppShellNavBody({
  userName,
  userEmail,
  role,
  showSchedule = false,
  navBadges,
  onNavigate,
}: AppShellNavProps & { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const realtimeId = useId();
  const [signingOut, setSigningOut] = useState(false);

  const hasAntrianBadge = OPERATIONAL_NAV.some(
    (item) =>
      item.badgeKey === "antrian" &&
      (!item.roles || item.roles.includes(role)),
  );
  const hasStokBadge = INVENTORY_NAV.some(
    (item) =>
      item.badgeKey === "stok" && (!item.roles || item.roles.includes(role)),
  );
  const shouldListenBadges = hasAntrianBadge || hasStokBadge;

  useEffect(() => {
    if (!shouldListenBadges) return;

    let refreshTimer: number | null = null;
    const scheduleRefresh = () => {
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      refreshTimer = window.setTimeout(() => {
        refreshTimer = null;
        router.refresh();
      }, 350);
    };

    let channel: ReturnType<ReturnType<typeof createClient>["channel"]> | null =
      null;
    try {
      const supabase = createClient();
      const builder = supabase
        .channel(`sidebar-badges-${role}-${realtimeId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "tickets" },
          scheduleRefresh,
        );
      if (hasStokBadge) {
        builder.on(
          "postgres_changes",
          { event: "*", schema: "public", table: "inventory_stocks" },
          scheduleRefresh,
        );
      }
      channel = builder.subscribe();
    } catch {
      // Realtime optional fallback
    }

    return () => {
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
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
  }, [shouldListenBadges, hasStokBadge, role, realtimeId, router]);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      window.location.href = "/login";
    } catch {
      setSigningOut(false);
    }
  }

  function isVisible(item: NavItem) {
    if (item.href === "/admin/jadwal" && !showSchedule) return false;
    return !item.roles || item.roles.includes(role);
  }

  function isActive(href: string) {
    if (href === "/tiket") {
      return (
        pathname === "/tiket" ||
        (pathname.startsWith("/tiket/") && pathname !== "/tiket/baru")
      );
    }
    return pathname === href;
  }

  const operationalLinks = OPERATIONAL_NAV.filter(isVisible);
  const inventoryLinks = INVENTORY_NAV.filter(isVisible);
  const adminLinks = ADMIN_NAV.filter(isVisible);
  const initials = (userName || "U")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const renderSection = (title: string, items: NavItem[]) => {
    if (!items.length) return null;
    return (
      <div className="space-y-1">
        <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
          {title}
        </p>
        <ul className="space-y-0.5">
          {items.map((item) => {
            const active = isActive(item.href);
            const badgeCount = item.badgeKey ? navBadges?.[item.badgeKey] ?? 0 : 0;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onNavigate={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-h-9 items-center gap-2.5 rounded-lg px-3 py-1.5 text-sm ${
                    active
                      ? "bg-blue-50 font-semibold text-blue-700"
                      : "text-[var(--secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-blue-700"
                    />
                  )}
                  <NavIcon name={item.icon} />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {badgeCount > 0 && (
                    <span
                      aria-label={`${badgeCount} item menunggu`}
                      className="inline-flex min-w-5 items-center justify-center rounded-full bg-blue-100 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-blue-800"
                    >
                      {badgeCount > 99 ? "99+" : badgeCount}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  };

  return (
    <>
      <nav
        aria-label="Menu Utama"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {renderSection("Operasional", operationalLinks)}
        {renderSection("Inventaris & Stok", inventoryLinks)}
        {renderSection("Administrasi", adminLinks)}
      </nav>

      <div className="border-t p-3">
        <Link
          href="/profil"
          onNavigate={onNavigate}
          className="flex items-center gap-2.5 rounded-lg bg-[var(--surface-muted)] px-2.5 py-2 hover:bg-[var(--border)]"
        >
          <div
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#1d4ed8] text-xs font-semibold text-white"
          >
            {initials || "U"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-[var(--foreground)]">
              {userName}
            </p>
            <p className="truncate text-[11px] text-[var(--muted)]">
              <span className="font-semibold uppercase">{role}</span>
              {userEmail ? ` · ${userEmail}` : ""}
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
          className="mt-2 flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] disabled:opacity-50"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="size-3.5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"
            />
          </svg>
          {signingOut ? "Keluar" : "Keluar"}
        </button>
      </div>
    </>
  );
}

export function AppShellSidebar(props: AppShellNavProps) {
  return <AppShellNavBody {...props} />;
}

export function AppShellMobileDrawer(props: AppShellNavProps) {
  const pathname = usePathname();
  const [openForPath, setOpenForPath] = useState<string | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerOpen = openForPath === pathname;

  useEffect(() => {
    if (!drawerOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpenForPath(null);
        menuButtonRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  return (
    <>
      <button
        ref={menuButtonRef}
        type="button"
        onClick={() => setOpenForPath(pathname)}
        aria-label="Buka menu navigasi"
        aria-expanded={drawerOpen}
        className="inline-flex size-9 items-center justify-center rounded-lg border bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)] lg:hidden"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          className="size-5"
        >
          <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </button>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigasi Utama"
        >
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setOpenForPath(null)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r bg-[var(--surface)] shadow-xl">
            <div className="absolute right-2 top-2.5">
              <button
                type="button"
                onClick={() => {
                  setOpenForPath(null);
                  menuButtonRef.current?.focus();
                }}
                aria-label="Tutup menu navigasi"
                className="inline-flex size-9 items-center justify-center rounded-lg border bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="size-4"
                >
                  <path strokeLinecap="round" d="M6 6l12 12M18 6l-12 12" />
                </svg>
              </button>
            </div>
            <div className="flex h-full flex-col">
              <div className="flex h-14 items-center border-b px-4">
                <Link
                  href="/dashboard"
                  onNavigate={() => setOpenForPath(null)}
                  className="min-w-0 flex-1 rounded-lg focus-visible:outline-offset-4"
                >
                  <BrandMark />
                </Link>
              </div>
              <AppShellNavBody
                {...props}
                onNavigate={() => setOpenForPath(null)}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function AppShellHeaderTitle({ role }: { role?: string }) {
  const pathname = usePathname();
  const meta = getAppRouteMeta(pathname, role);

  return (
    <div className="min-w-0">
      {meta.breadcrumbs.length > 1 && (
        <nav
          aria-label="Breadcrumb"
          className="hidden items-center gap-1.5 text-[11px] text-[var(--muted)] sm:flex"
        >
          {meta.breadcrumbs.map((crumb, idx) => (
            <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1.5">
              {idx > 0 && <span aria-hidden="true">/</span>}
              {crumb.href ? (
                <Link href={crumb.href} className="hover:text-[var(--foreground)] hover:underline">
                  {crumb.label}
                </Link>
              ) : (
                <span className="font-medium text-[var(--secondary)]">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <h1 className="truncate text-base font-semibold text-[var(--foreground)] sm:text-lg">
        {meta.title}
      </h1>
    </div>
  );
}

export function AppShellHeaderAction({ role }: { role: string }) {
  const pathname = usePathname();
  const meta = getAppRouteMeta(pathname, role);

  if (!meta.action) return null;

  return (
    <Link
      href={meta.action.href}
      className={
        meta.action.primary
          ? "inline-flex min-h-9 items-center rounded-lg bg-[#1d4ed8] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1e40af]"
          : "inline-flex min-h-9 items-center rounded-lg border bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
      }
    >
      {meta.action.label}
    </Link>
  );
}

export function AppShellHeaderSubtitle() {
  const pathname = usePathname();
  const meta = getAppRouteMeta(pathname);

  if (!meta.subtitle) return null;

  return (
    <p className="mb-5 text-sm text-[var(--muted)] print:hidden">
      {meta.subtitle}
    </p>
  );
}

export function AppShellFrame({
  sidebarSlot,
  mobileNavSlot,
  headerTitleSlot,
  headerToolsSlot,
  headerActionSlot,
  subtitleSlot,
  children,
}: {
  sidebarSlot: ReactNode;
  mobileNavSlot: ReactNode;
  headerTitleSlot: ReactNode;
  headerToolsSlot?: ReactNode;
  headerActionSlot: ReactNode;
  subtitleSlot: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-1 bg-[var(--background)]">
      <aside className="print:hidden hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:flex lg:w-60 lg:flex-col lg:border-r lg:bg-[var(--surface)]">
        <div className="flex h-full flex-col">
          <div className="flex h-14 items-center border-b px-4">
            <Link
              href="/dashboard"
              className="min-w-0 flex-1 rounded-lg focus-visible:outline-offset-4"
            >
              <BrandMark />
            </Link>
          </div>
          {sidebarSlot}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-60 print:pl-0">
        <header className="print:hidden sticky top-0 z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b bg-[var(--surface)]/95 px-4 backdrop-blur-xs sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            {mobileNavSlot}
            {headerTitleSlot}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {headerToolsSlot}
            {headerActionSlot}
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {subtitleSlot}
          <div className="space-y-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
