import { queueHeadline } from "@/lib/antrian-publik";
import { getPublicQueueSummary } from "@/lib/data/queue-summary";
import { groupLabel } from "@/lib/kategori-label";

const jamFormatter = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

function Angka({ nilai, label }: { nilai: number; label: string }) {
  return (
    <div className="rounded-lg bg-[var(--surface)] px-3 py-2.5">
      <p className="text-xl font-bold tabular-nums text-[var(--foreground)]">{nilai}</p>
      <p className="text-xs leading-snug break-words text-[var(--secondary)]">{label}</p>
    </div>
  );
}

// Server component: hanya angka ringkasan, tanpa detail tiket orang lain.
export default async function ItQueueSummary() {
  let summary: Awaited<ReturnType<typeof getPublicQueueSummary>>;
  try {
    summary = await getPublicQueueSummary();
  } catch (error) {
    // Ringkasan hanya pelengkap: kalau gagal, form lapor tetap tampil.
    console.error("Ringkasan antrian IT gagal dimuat:", error);
    return null;
  }

  const totalAktif =
    summary.sedangDikerjakan + summary.menungguGiliran + summary.menungguPihakLain;
  const jam = jamFormatter.format(new Date(summary.diperbaruiPada));

  return (
    <section
      aria-labelledby="kesibukan-it"
      className="mb-6 rounded-lg border bg-[var(--surface-muted)] p-4"
    >
      <h2 id="kesibukan-it" className="text-sm font-semibold text-[var(--foreground)]">
        Yang sedang dikerjakan tim IT
      </h2>

      <p className="mt-2 flex items-start gap-2 text-sm font-medium text-[var(--foreground)]">
        <span
          aria-hidden="true"
          className={`mt-1.5 size-2.5 shrink-0 rounded-full ${
            summary.sedangDikerjakan > 0 ? "bg-amber-500" : "bg-emerald-500"
          }`}
        />
        <span>{queueHeadline(summary)}</span>
      </p>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Angka nilai={summary.sedangDikerjakan} label="sedang dikerjakan" />
        <Angka nilai={summary.menungguGiliran} label="menunggu giliran" />
        <Angka nilai={summary.menungguPihakLain} label="tertunda: menunggu konfirmasi atau barang" />
      </div>

      {totalAktif > 0 && summary.jenisDikerjakan.length > 0 && (
        <p className="mt-3 text-sm text-[var(--secondary)]">
          Sedang ditangani:{" "}
          {summary.jenisDikerjakan
            .map((item) => `${groupLabel(item.grup).title} (${item.jumlah})`)
            .join(", ")}
          .
        </p>
      )}

      {summary.mendesak > 0 && (
        <p className="mt-1.5 text-sm text-[var(--secondary)]">
          Ada {summary.mendesak} gangguan mendesak yang didahulukan, jadi
          laporan lain mungkin perlu menunggu sedikit lebih lama.
        </p>
      )}

      <p className="mt-3 text-xs text-[var(--muted)]">
        Tiket dikerjakan sesuai urutan dan tingkat kepentingan. Data diperbarui
        sekitar pukul {jam} WIB.
      </p>
    </section>
  );
}
