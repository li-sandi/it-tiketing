import { Suspense } from "react";
import { redirect } from "next/navigation";
import ProfilLoading from "@/app/(app)/profil/loading";
import BrowserNotificationToggle from "@/components/notifications/BrowserNotificationToggle";
import ProfilClient from "@/components/profil/ProfilClient";
import HubungkanTelegram from "@/components/telegram/HubungkanTelegram";
import { getCurrentUserProfile } from "@/lib/auth";
import { getSiteById } from "@/lib/data/sites";

async function ProfilContent() {
  const profile = await getCurrentUserProfile();
  if (!profile) redirect("/login");

  const site = profile.site_id
    ? await getSiteById(profile.site_id).catch(() => null)
    : null;

  return (
    <>
      <ProfilClient
        nama={profile.nama ?? profile.email ?? "Pengguna"}
        email={profile.email ?? "-"}
        peran={profile.peran ?? "user"}
        siteNama={site?.nama ?? "Debito Jogja"}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
          <HubungkanTelegram
            botUsername={process.env.TELEGRAM_BOT_USERNAME ?? ""}
            sudahTerhubung={Boolean(profile.telegram_id)}
          />
        </div>

        <section className="space-y-3 rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
          <div>
            <h2 className="text-base font-semibold text-[var(--foreground)]">
              Notifikasi Browser &amp; Web Push
            </h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Terima peringatan langsung ketika ada tiket baru P0, pembaruan balasan,
              atau pengadaan selesai.
            </p>
          </div>
          <BrowserNotificationToggle detailed />
        </section>
      </div>
    </>
  );
}

export default function ProfilPage() {
  return (
    <Suspense fallback={<ProfilLoading />}>
      <ProfilContent />
    </Suspense>
  );
}
