import { Suspense } from "react";
import { redirect } from "next/navigation";
import AntrianLoading from "@/app/(app)/antrian/loading";
import ItStatusToggle from "@/components/it/ItStatusToggle";
import QueueRealtimeBanner from "@/components/tiket/QueueRealtimeBanner";
import TicketBoardClient from "@/components/tiket/TicketBoardClient";
import { isMenungguJamKerja } from "@/lib/antrian-jam-kerja";
import { getCurrentUserProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

function getRelationName(
  relation: { nama: string } | { nama: string }[] | null,
) {
  if (Array.isArray(relation)) return relation[0]?.nama ?? "-";
  return relation?.nama ?? "-";
}

async function AntrianContent() {
  const [profile, supabase] = await Promise.all([
    getCurrentUserProfile(),
    createClient(),
  ]);
  if (!profile) redirect("/login");
  if (!["it", "admin"].includes(profile.peran)) {
    redirect("/tiket");
  }

  const ticketFields =
    "id, nomor_tiket, deskripsi, prioritas, aging_level, status, dibuat_pada, sla_respon_batas, sla_resolusi_batas, sla_paused_at, it_id, antri_mulai, categories(nama), sites(nama)";
  let queueQuery = supabase
    .from("tickets")
    .select(ticketFields)
    .eq("status", "baru")
    // Tiket yang digabung (mis. laporan gangguan massal) ditangani lewat induknya.
    .is("digabung_ke_id", null);
  if (profile.peran === "it") {
    queueQuery = queueQuery.is("it_id", null);
  }
  const procurementQueueQuery = supabase
    .from("tickets")
    .select(ticketFields)
    .eq("status", "menunggu_pengadaan")
    .is("it_id", null)
    .order("prioritas", { ascending: true })
    .order("dibuat_pada", { ascending: true });
  const myTicketStatuses = [
    ...(profile.peran === "it" ? ["baru"] : []),
    "diproses",
    "menunggu_user",
    "dijadwalkan_kunjungan",
    "menunggu_pengadaan",
  ];
  const [
    { data: queue, error: queueError },
    { data: procurementQueue, error: procurementError },
    { data: myTickets, error: myTicketsError },
    { data: myStatusRow },
  ] = await Promise.all([
    queueQuery
      .order("prioritas", { ascending: true })
      .order("dibuat_pada", { ascending: true }),
    procurementQueueQuery,
    supabase
      .from("tickets")
      .select(ticketFields)
      .eq("it_id", profile.id)
      .in("status", myTicketStatuses)
      .order("prioritas", { ascending: true })
      .order("dibuat_pada", { ascending: true }),
    profile.peran === "it"
      ? supabase
          .from("it_status")
          .select("status")
          .eq("it_id", profile.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  // Tiket cek hardware yang masuk di luar jam kerja baru masuk antrian pada
  // jam kerja berikutnya (lihat migrasi 0039).
  const now = new Date();
  const readyQueue = (queue ?? []).filter(
    (ticket) => !isMenungguJamKerja(ticket.antri_mulai, now),
  );
  const deferredQueue = (queue ?? []).filter((ticket) =>
    isMenungguJamKerja(ticket.antri_mulai, now),
  );

  function toBoardRows(rows: NonNullable<typeof queue>) {
    return rows.map((ticket) => ({
      id: ticket.id,
      nomor_tiket: ticket.nomor_tiket,
      prioritas: ticket.prioritas,
      status: ticket.status,
      dibuat_pada: ticket.dibuat_pada,
      kategori: getRelationName(ticket.categories),
      site: getRelationName(ticket.sites),
      deskripsi: ticket.deskripsi,
      aging_level: ticket.aging_level,
      sla_respon_batas: ticket.sla_respon_batas,
      sla_resolusi_batas: ticket.sla_resolusi_batas,
      sla_paused_at: ticket.sla_paused_at,
      it_id: ticket.it_id,
      canOpen: true,
    }));
  }

  return (
    <>
      <QueueRealtimeBanner />
      {profile.peran === "it" && (
        <ItStatusToggle initialStatus={myStatusRow?.status ?? "free"} />
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--foreground)]">
          Antrian Baru ({readyQueue.length})
        </h2>
        {queueError ? (
          <p role="alert" className="text-sm text-red-700">
            Gagal memuat antrian baru: {queueError.message}
          </p>
        ) : (
          <TicketBoardClient
            tickets={toBoardRows(readyQueue)}
            emptyMessage="Tidak ada tiket baru di antrian."
            showSite
            showDescription
            enableQuickClaim
          />
        )}
      </section>

      {!queueError && deferredQueue.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--foreground)]">
              Masuk Antrian Hari Kerja Berikutnya ({deferredQueue.length})
            </h2>
            <p className="text-sm text-[var(--secondary)]">
              Tiket cek hardware yang masuk di luar jam kerja (08.00-17.00
              WIB). Otomatis pindah ke Antrian Baru saat jam kerja dimulai.
            </p>
          </div>
          <TicketBoardClient
            tickets={toBoardRows(deferredQueue)}
            emptyMessage="Tidak ada tiket yang menunggu jam kerja."
            showSite
            showDescription
          />
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--foreground)]">
          Menunggu Pengadaan Sparepart ({procurementQueue?.length ?? 0})
        </h2>
        {procurementError ? (
          <p role="alert" className="text-sm text-red-700">
            Gagal memuat antrian pengadaan: {procurementError.message}
          </p>
        ) : (
          <TicketBoardClient
            tickets={toBoardRows(procurementQueue ?? [])}
            emptyMessage="Tidak ada tiket yang menunggu pengadaan sparepart."
            showSite
            showDescription
            enableQuickClaim
          />
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--foreground)]">
          Tiket Saya ({myTickets?.length ?? 0})
        </h2>
        {myTicketsError ? (
          <p role="alert" className="text-sm text-red-700">
            Gagal memuat tiket yang sedang ditangani: {myTicketsError.message}
          </p>
        ) : (
          <TicketBoardClient
            tickets={toBoardRows(myTickets ?? [])}
            emptyMessage="Anda belum memegang tiket aktif."
            showSite={false}
            showDescription
          />
        )}
      </section>
    </>
  );
}

export default function AntrianPage() {
  return (
    <Suspense fallback={<AntrianLoading />}>
      <AntrianContent />
    </Suspense>
  );
}
