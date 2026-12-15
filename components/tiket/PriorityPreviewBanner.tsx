import {
  hitungPrioritas,
  parseAturanKenaikan,
  prioritasLabelAwam,
  type Prioritas,
} from "@/lib/prioritas";

const SLA_SUMMARY: Record<Prioritas, { respon: string; resolusi: string }> = {
  P0: { respon: "5 menit", resolusi: "30 menit" },
  P1: { respon: "15 menit", resolusi: "2 jam" },
  P2: { respon: "30 menit", resolusi: "4 jam" },
  P3: { respon: "2 jam", resolusi: "1 hari kerja" },
};

export default function PriorityPreviewBanner({
  prioritasDefault,
  prioritasNaik,
  jumlahUserTerdampak,
  jumlahUserSite,
  jumlahTaskVendor,
}: {
  prioritasDefault: Prioritas;
  prioritasNaik: unknown;
  jumlahUserTerdampak?: number;
  jumlahUserSite?: number;
  jumlahTaskVendor?: number;
}) {
  const aturan = parseAturanKenaikan(prioritasNaik);
  const estimasi = hitungPrioritas({
    prioritasDefault,
    aturan,
    jumlahUserTerdampak,
    jumlahUserSite,
    jumlahTaskVendor,
  });
  const target = SLA_SUMMARY[estimasi];
  const escalated = estimasi !== prioritasDefault;

  return (
    <p className="rounded-xl border bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--secondary)]">
      <span className="font-semibold text-[var(--foreground)]">
        Tingkat urgensi: {prioritasLabelAwam[estimasi]}
      </span>
      {escalated && " (naik karena dampaknya besar)"}. Tim IT akan
      menanggapi dalam <strong className="text-[var(--foreground)]">{target.respon}</strong>{" "}
      dan menargetkan selesai dalam{" "}
      <strong className="text-[var(--foreground)]">{target.resolusi}</strong>.
    </p>
  );
}
