import type { SlaPriorityBreakdownRow } from "@/lib/laporan-metrics";

type PreviousComparison = {
  previousRangeLabel: string;
  previousTotalTiket: number;
  totalDeltaPercent: number | null;
  previousSlaPatuhPersen: number | null;
  slaDeltaPoints: number | null;
};

export default function LaporanCharts({
  byGroup,
  slaByPriority,
  totalTiket,
  currentRangeLabel = "Periode Ini",
  slaPatuhPersen = null,
  previousComparison,
}: {
  byGroup: Array<{ grup: string; jumlah: number }>;
  slaByPriority: SlaPriorityBreakdownRow[];
  totalTiket: number;
  currentRangeLabel?: string;
  slaPatuhPersen?: number | null;
  previousComparison?: PreviousComparison;
}) {
  const maxGroupCount = Math.max(1, ...byGroup.map((g) => g.jumlah));
  const maxPeriodVolume = Math.max(
    1,
    totalTiket,
    previousComparison?.previousTotalTiket ?? 0,
  );

  return (
    <section className="grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-[var(--foreground)]">
            Proporsi Gangguan per Kelompok Kategori
          </h3>
          <p className="text-xs text-[var(--muted)]">
            Distribusi jenis kendala yang paling sering masuk pada periode ini.
          </p>
        </div>

        {byGroup.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">Belum ada data kategori pada periode ini.</p>
        ) : (
          <div className="space-y-3" role="img" aria-label="Grafik batang proporsi kelompok kategori">
            {byGroup.map((item) => {
              const barPct = Math.round((item.jumlah / maxGroupCount) * 100);
              const sharePct =
                totalTiket > 0 ? Math.round((item.jumlah / totalTiket) * 100) : 0;
              return (
                <div key={item.grup} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[var(--foreground)]">
                      {item.grup}
                    </span>
                    <span className="shrink-0 tabular-nums text-[var(--secondary)]">
                      {item.jumlah} tiket ({sharePct}%)
                    </span>
                  </div>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
                  >
                    <rect
                      x="0"
                      y="0"
                      width={Math.max(4, barPct)}
                      height="6"
                      rx="3"
                      className="fill-[#1d4ed8]"
                    />
                  </svg>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-xl border bg-[var(--surface)] p-5 shadow-xs">
        <div className="mb-3">
          <h3 className="text-sm font-semibold text-[var(--foreground)]">
            Kepatuhan SLA per Prioritas (P0-P3)
          </h3>
          <p className="text-xs text-[var(--muted)]">
            Persentase tiket selesai tepat waktu sebelum batas resolusi.
          </p>
        </div>

        <div className="space-y-3" role="img" aria-label="Grafik kepatuhan SLA per tingkat prioritas">
          {slaByPriority.map((row) => {
            const pct = row.persen ?? 0;
            const statusText =
              row.persen === null
                ? "Belum ada tiket selesai"
                : row.persen >= 90
                  ? "Sesuai target"
                  : "Perlu perhatian";
            const fillClass =
              row.persen === null
                ? "fill-slate-300"
                : row.persen >= 90
                  ? "fill-emerald-600"
                  : row.persen >= 70
                    ? "fill-amber-500"
                    : "fill-red-600";

            return (
              <div key={row.prioritas} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--foreground)]">
                    {row.prioritas}{" "}
                    <span className="font-normal text-[var(--muted)]">
                      ({row.total} masuk · {row.patuh}/{row.eligible} patuh · {statusText})
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-[var(--foreground)]">
                    {row.persen !== null ? `${row.persen}%` : "-"}
                  </span>
                </div>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 100 6"
                  preserveAspectRatio="none"
                  className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-muted)]"
                >
                  {row.persen !== null && (
                    <rect
                      x="0"
                      y="0"
                      width={Math.max(4, pct)}
                      height="6"
                      rx="3"
                      className={fillClass}
                    />
                  )}
                </svg>
              </div>
            );
          })}
        </div>
      </div>

      {previousComparison && (
        <div className="print-avoid-break rounded-xl border bg-[var(--surface)] p-5 shadow-xs lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--foreground)]">
                Perbandingan Periode Sebelumnya
              </h3>
              <p className="text-xs text-[var(--muted)]">
                Perbandingan volume tiket dan kepatuhan SLA antara {currentRangeLabel} dan{" "}
                {previousComparison.previousRangeLabel}.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--secondary)]">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block size-2.5 rounded-xs bg-[#1d4ed8]" />
                {currentRangeLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="inline-block size-2.5 rounded-xs bg-slate-500" />
                {previousComparison.previousRangeLabel}
              </span>
            </div>
          </div>

          <div
            className="grid gap-5 md:grid-cols-2"
            role="img"
            aria-label="Grafik perbandingan volume tiket dan kepatuhan SLA terhadap periode sebelumnya"
          >
            <div className="space-y-3 rounded-lg border bg-[var(--surface-muted)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--foreground)]">
                  Volume Tiket
                </span>
                <span className="rounded-md border bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--secondary)]">
                  {previousComparison.totalDeltaPercent !== null
                    ? `${previousComparison.totalDeltaPercent > 0 ? "+" : ""}${previousComparison.totalDeltaPercent}%`
                    : "Belum ada pembanding"}
                </span>
              </div>

              <div className="space-y-2">
                <div className="space-y-1">
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[var(--foreground)]">
                      {currentRangeLabel}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-[var(--foreground)]">
                      {totalTiket} tiket
                    </span>
                  </div>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface)]"
                  >
                    <rect
                      x="0"
                      y="0"
                      width={totalTiket > 0 ? Math.max(4, Math.round((totalTiket / maxPeriodVolume) * 100)) : 0}
                      height="6"
                      rx="3"
                      className="fill-[#1d4ed8]"
                    />
                  </svg>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="truncate text-[var(--secondary)]">
                      {previousComparison.previousRangeLabel}
                    </span>
                    <span className="shrink-0 tabular-nums text-[var(--secondary)]">
                      {previousComparison.previousTotalTiket} tiket
                    </span>
                  </div>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface)]"
                  >
                    <rect
                      x="0"
                      y="0"
                      width={
                        previousComparison.previousTotalTiket > 0
                          ? Math.max(
                              4,
                              Math.round(
                                (previousComparison.previousTotalTiket / maxPeriodVolume) * 100,
                              ),
                            )
                          : 0
                      }
                      height="6"
                      rx="3"
                      className="fill-slate-500"
                    />
                  </svg>
                </div>
              </div>
            </div>

            <div className="space-y-3 rounded-lg border bg-[var(--surface-muted)] p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--foreground)]">
                  Kepatuhan SLA (%)
                </span>
                <span className="rounded-md border bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--secondary)]">
                  {previousComparison.slaDeltaPoints !== null
                    ? `${previousComparison.slaDeltaPoints > 0 ? "+" : ""}${previousComparison.slaDeltaPoints} poin`
                    : "Belum ada pembanding"}
                </span>
              </div>

              <div className="space-y-2">
                <div className="space-y-1">
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-[var(--foreground)]">
                      {currentRangeLabel}
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-[var(--foreground)]">
                      {slaPatuhPersen !== null ? `${slaPatuhPersen}%` : "-"}
                    </span>
                  </div>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface)]"
                  >
                    {slaPatuhPersen !== null && (
                      <rect
                        x="0"
                        y="0"
                        width={Math.max(4, Math.min(100, slaPatuhPersen))}
                        height="6"
                        rx="3"
                        className={slaPatuhPersen >= 90 ? "fill-emerald-600" : "fill-[#1d4ed8]"}
                      />
                    )}
                  </svg>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between gap-2 text-xs">
                    <span className="truncate text-[var(--secondary)]">
                      {previousComparison.previousRangeLabel}
                    </span>
                    <span className="shrink-0 tabular-nums text-[var(--secondary)]">
                      {previousComparison.previousSlaPatuhPersen !== null
                        ? `${previousComparison.previousSlaPatuhPersen}%`
                        : "-"}
                    </span>
                  </div>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface)]"
                  >
                    {previousComparison.previousSlaPatuhPersen !== null && (
                      <rect
                        x="0"
                        y="0"
                        width={Math.max(
                          4,
                          Math.min(100, previousComparison.previousSlaPatuhPersen),
                        )}
                        height="6"
                        rx="3"
                        className="fill-slate-500"
                      />
                    )}
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
