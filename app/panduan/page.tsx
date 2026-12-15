import { Suspense } from "react";
import Link from "next/link";
import PublicHeader from "@/components/layout/PublicHeader";
import PublicGuidesClient from "@/components/wiki/PublicGuidesClient";
import { getPublishedPublicWikiArticles } from "@/lib/data/wiki";

function GuidesSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-14 rounded-xl border bg-[var(--surface)]" />
      {Array.from({ length: 4 }).map((_, idx) => (
        <div key={idx} className="h-28 rounded-xl border bg-[var(--surface)]" />
      ))}
    </div>
  );
}

async function PublicGuidesContent() {
  let articles: Awaited<ReturnType<typeof getPublishedPublicWikiArticles>> = [];
  let loadError: string | null = null;
  try {
    articles = await getPublishedPublicWikiArticles();
  } catch (err) {
    loadError =
      err instanceof Error ? err.message : "Gagal memuat panduan mandiri.";
  }

  if (loadError) {
    return (
      <p
        role="alert"
        className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
      >
        {loadError}
      </p>
    );
  }

  return <PublicGuidesClient articles={articles} />;
}

export default function PanduanPublikPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--background)]">
      <PublicHeader />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--foreground)]">
              Panduan Mandiri &amp; FAQ IT
            </h1>
            <p className="mt-1 text-sm text-[var(--secondary)]">
              Coba langkah penanganan cepat berikut sebelum membuat tiket gangguan baru.
            </p>
          </div>
          <Link
            href="/lapor"
            className="inline-flex min-h-10 items-center rounded-lg border bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
          >
            Lapor Gangguan
          </Link>
        </div>

        <Suspense fallback={<GuidesSkeleton />}>
          <PublicGuidesContent />
        </Suspense>
      </main>
    </div>
  );
}
