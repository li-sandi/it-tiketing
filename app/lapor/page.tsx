import { Suspense } from "react";
import Link from "next/link";
import PublicHeader from "@/components/layout/PublicHeader";
import ItQueueSummary from "@/components/public/ItQueueSummary";
import PublicTicketForm from "@/components/tiket/PublicTicketForm";
import { getTurnstileSiteKey } from "@/lib/turnstile";
import { getActiveCategories } from "@/lib/data/categories";
import { queueHeadline } from "@/lib/antrian-publik";
import { getPublicQueueSummary } from "@/lib/data/queue-summary";
import { getActiveSites } from "@/lib/data/sites";
import { getInventoryStocks } from "@/lib/data/stocks";
import InsidenBanner from "@/components/tiket/InsidenBanner";
import { insidenUntukPublik } from "@/lib/insiden-massal";
import { getInsidenMassal } from "@/lib/settings";


function LaporFormSkeleton() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-10 rounded-lg bg-[var(--surface-muted)]" />
      <div className="h-10 rounded-lg bg-[var(--surface-muted)]" />
      <div className="h-28 rounded-lg bg-[var(--surface-muted)]" />
      <div className="h-24 rounded-lg bg-[var(--surface-muted)]" />
      <div className="h-10 rounded-lg bg-[var(--surface-muted)]" />
    </div>
  );
}

function FormUnavailable() {
  return (
    <div
      role="alert"
      className="space-y-1 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
    >
      <p className="font-semibold">Formulir laporan sedang tidak bisa dibuka.</p>
      <p>
        Coba muat ulang halaman ini beberapa menit lagi. Kalau masih sama,
        hubungi tim IT langsung lewat DingTalk.
      </p>
    </div>
  );
}

async function PublicReportFormLoader() {
  const [categoriesResult, sitesResult, stocksResult, queueResult] =
    await Promise.allSettled([
      getActiveCategories({ includeInternal: false }),
      getActiveSites(),
      getInventoryStocks(),
      getPublicQueueSummary(),
    ]);

  if (categoriesResult.status === "rejected" || sitesResult.status === "rejected") {
    // Detail teknis cukup di log server; pelapor diberi langkah yang jelas.
    console.error(
      "Form lapor gagal dimuat:",
      categoriesResult.status === "rejected"
        ? categoriesResult.reason
        : sitesResult.status === "rejected"
          ? sitesResult.reason
          : null,
    );
    return <FormUnavailable />;
  }

  const categories = categoriesResult.value;
  const sites = sitesResult.value;
  const stocks = stocksResult.status === "fulfilled" ? stocksResult.value : [];
  const queueStatus =
    queueResult.status === "fulfilled" ? queueHeadline(queueResult.value) : null;

  if (!categories.length || !sites.length) {
    console.error("Form lapor kosong: kategori aktif atau site belum ada.");
    return <FormUnavailable />;
  }

  return (
    <PublicTicketForm
      categories={categories}
      sites={sites}
      stocks={stocks}
      queueStatus={queueStatus}
      turnstileSiteKey={getTurnstileSiteKey()}
    />
  );
}

async function InsidenBannerLoader() {
  const insiden = insidenUntukPublik(await getInsidenMassal());
  return insiden ? <InsidenBanner insiden={insiden} /> : null;
}

export default function PublicReportPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6 lg:py-10">
        <div className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs sm:p-8">
          <div className="mb-6 border-b pb-5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--foreground)]"
            >
              Kembali ke Beranda
            </Link>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--foreground)]">
              Buat Tiket Layanan IT
            </h1>
            <p className="mt-1.5 text-sm text-[var(--secondary)]">
              Lengkapi formulir di bawah ini. Setelah terkirim, Anda akan menerima tautan
              khusus untuk memantau perkembangan penanganan.
            </p>
          </div>

          <Suspense fallback={null}>
            <InsidenBannerLoader />
          </Suspense>

          <Suspense fallback={null}>
            <ItQueueSummary />
          </Suspense>

          <Suspense fallback={<LaporFormSkeleton />}>
            <PublicReportFormLoader />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
