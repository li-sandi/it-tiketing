"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BrandMark from "@/components/layout/BrandMark";
import ThemeToggle from "@/components/theme/ThemeToggle";

// short dipakai di layar HP supaya menu muat satu baris.
const NAV_ITEMS = [
  { href: "/lapor", label: "Lapor Masalah", short: "Lapor" },
  { href: "/#cek-status", label: "Cek Status Tiket", short: "Status" },
  { href: "/panduan", label: "Cara Atasi Sendiri", short: "Panduan" },
  { href: "/login", label: "Masuk", short: "Masuk" },
];

function NavLabel({ item }: { item: (typeof NAV_ITEMS)[number] }) {
  return (
    <>
      <span className="sm:hidden">{item.short}</span>
      <span className="hidden sm:inline">{item.label}</span>
    </>
  );
}

function StaticPublicNavLinks() {
  return (
    <>
      {NAV_ITEMS.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          className="inline-flex min-h-10 items-center rounded-lg px-2 py-1 text-sm font-medium text-[var(--secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)] sm:px-3 sm:py-1.5"
        >
          <NavLabel item={item} />
        </Link>
      ))}
    </>
  );
}

function PublicNavLinks() {
  const pathname = usePathname();

  return (
    <>
      {NAV_ITEMS.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-10 items-center rounded-lg px-2 py-1 text-sm font-medium sm:px-3 sm:py-1.5 ${
              active
                ? "border border-blue-200 bg-blue-50 text-blue-700"
                : "text-[var(--secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
            }`}
          >
            <NavLabel item={item} />
          </Link>
        );
      })}
    </>
  );
}

export default function PublicHeader() {
  return (
    <header className="sticky top-0 z-30 border-b bg-[var(--surface)]/95 backdrop-blur-xs">
      <div className="mx-auto flex min-h-15 max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:flex-nowrap sm:gap-4 sm:px-6 sm:py-0 lg:px-8">
        <Link href="/" className="shrink-0 rounded-lg focus-visible:outline-offset-4">
          <BrandMark />
        </Link>

        <nav aria-label="Navigasi Publik" className="flex flex-wrap items-center gap-1 sm:gap-3">
          <Suspense fallback={<StaticPublicNavLinks />}>
            <PublicNavLinks />
          </Suspense>
          <ThemeToggle />
        </nav>
      </div>
    </header>
  );
}
