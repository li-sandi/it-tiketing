import { queueHeadline } from "@/lib/antrian-publik";
import { getPublicQueueSummary, type PublicItBoard } from "@/lib/data/queue-summary";
import { BOARD_STATUS_LABELS } from "@/lib/papan-petugas";

const jamFormatter = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Jakarta",
});

const STATUS_STYLE: Record<string, string> = {
  diproses: "bg-amber-100 text-amber-800",
  menunggu_user: "bg-blue-50 text-blue-800",
  dijadwalkan_kunjungan: "bg-blue-50 text-blue-800",
  menunggu_pengadaan: "bg-blue-50 text-blue-800",
};

// Server component: nama petugas IT + nomor tiket + status. Detail disamarkan.
// Tidak ada nama pelapor, isi laporan, kategori, atau lokasi.
export default async function ItQueueSummary() {
  let board: PublicItBoard;
  try {
    board = await getPublicQueueSummary();
  } catch (error) {
    // Papan ini pelengkap: kalau gagal, form lapor tetap tampil.
    console.error("Papan tim IT gagal dimuat:", error);
    return null;
  }

  const jam = jamFormatter.format(new Date(board.diperbaruiPada));

  return (
    <section
      aria-labelledby="kesibukan-it"
      className="mb-6 rounded-lg border bg-[var(--surface-muted)] p-4"
    >
      <h2 id="kesibukan-it" className="text-sm font-semibold text-[var(--foreground)]">
        Yang sedang dikerjakan tim IT
      </h2>
      <p className="mt-1 text-sm text-[var(--secondary)]">{queueHeadline(board)}</p>

      <ul className="mt-3 divide-y rounded-lg border bg-[var(--surface)]">
        {board.petugas.map((p, i) => {
          const sibuk = p.tugas.some((t) => t.status === "diproses");
          return (
            <li key={`${p.nama}-${i}`} className="px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`size-2.5 shrink-0 rounded-full ${
                    sibuk ? "bg-amber-500" : p.tugas.length ? "bg-blue-500" : "bg-emerald-500"
                  }`}
                />
                <span className="text-sm font-semibold text-[var(--foreground)]">{p.nama}</span>
                {p.tugas.length === 0 && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">
                    Tidak ada tugas
                  </span>
                )}
              </div>
              {p.tugas.length > 0 && (
                <ul className="mt-1.5 space-y-1 pl-[18px]">
                  {p.tugas.map((t, j) => (
                    <li
                      key={`${t.nomor}-${j}`}
                      className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--foreground)]"
                    >
                      <span className="font-medium tabular-nums">Task {t.nomor}</span>
                      <span aria-label="detail disembunyikan" className="text-[var(--muted)]">
                        ****
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[t.status] ?? ""}`}
                      >
                        {BOARD_STATUS_LABELS[t.status]}
                      </span>
                    </li>
                  ))}
                  {p.lainnya > 0 && (
                    <li className="text-xs text-[var(--secondary)]">+{p.lainnya} tugas lain</li>
                  )}
                </ul>
              )}
            </li>
          );
        })}
        <li className="px-3 py-2.5 text-sm text-[var(--foreground)]">
          <span className="font-semibold">Belum diambil petugas:</span>{" "}
          {board.menungguGiliran > 0 ? `${board.menungguGiliran} tiket` : "tidak ada"}
        </li>
      </ul>

      {board.mendesak > 0 && (
        <p className="mt-3 text-sm text-[var(--secondary)]">
          Ada {board.mendesak} gangguan mendesak yang didahulukan, jadi laporan lain
          mungkin perlu menunggu sedikit lebih lama.
        </p>
      )}

      <p className="mt-3 text-xs text-[var(--muted)]">
        Tiket dikerjakan sesuai urutan dan tingkat kepentingan. Data diperbarui
        sekitar pukul {jam} WIB.
      </p>
    </section>
  );
}
