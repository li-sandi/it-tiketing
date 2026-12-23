export type ReportPeriod = "mingguan" | "bulanan" | "kuartalan";

export type ReportTicketRow = {
  id: string;
  nomor_tiket: string;
  prioritas: string;
  status: string;
  it_id: string | null;
  category_id: string;
  poin_kesulitan: number | null;
  rating: number | null;
  dibuat_pada: string;
  diproses_pada: string | null;
  selesai_pada: string | null;
  sla_respon_batas: string | null;
  sla_resolusi_batas: string | null;
  // Batas saat tiket dibuat (0041) + total waktu jeda (menunggu user/barang/
  // kunjungan). Kepatuhan dinilai terhadap ini, bukan batas yang sudah
  // diundur oleh aging atau reset pengadaan.
  sla_resolusi_batas_awal?: string | null;
  sla_total_paused_seconds?: number | null;
};

export function batasKepatuhanMs(t: ReportTicketRow): number | null {
  if (t.sla_resolusi_batas_awal) {
    const awal = new Date(t.sla_resolusi_batas_awal).getTime();
    if (!Number.isFinite(awal)) return null;
    const jeda = Math.max(0, t.sla_total_paused_seconds ?? 0) * 1000;
    return awal + jeda;
  }
  if (!t.sla_resolusi_batas) return null;
  const batas = new Date(t.sla_resolusi_batas).getTime();
  return Number.isFinite(batas) ? batas : null;
}

export type ItWorkloadRow = {
  itId: string;
  nama: string;
  tiketAktif: number;
  tiketSelesai: number;
  totalPoin: number;
  rataPoin: number | null;
  rataResponMenit: number | null;
  rataResolusiMenit: number | null;
  slaPatuhPersen: number | null;
  rataRating: number | null;
};

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export const MIN_REPORT_YEAR = 2000;
export const MAX_REPORT_YEAR = 2100;

export function normalizeReportYear(
  raw: unknown,
  fallbackYear = new Date().getUTCFullYear(),
): number {
  const num = typeof raw === "number" ? raw : Number(raw);
  if (
    !Number.isSafeInteger(num) ||
    num < MIN_REPORT_YEAR ||
    num > MAX_REPORT_YEAR
  ) {
    return fallbackYear;
  }
  return num;
}

export function normalizeReportQuarter(raw: unknown): number {
  const num = typeof raw === "number" ? raw : Number(raw);
  if (!Number.isSafeInteger(num) || num < 1 || num > 4) {
    return 1;
  }
  return num;
}

export function formatPeriodRange(params: {
  periode: ReportPeriod;
  tahun: number;
  kuartal?: number;
  now?: Date;
}): { start: Date; end: Date; label: string } {
  const now = params.now ?? new Date();
  if (params.periode === "mingguan") {
    const end = new Date(now.getTime());
    const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return {
      start,
      end,
      label: "7 Hari Terakhir",
    };
  }
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  if (params.periode === "bulanan") {
    const year = normalizeReportYear(params.tahun, wib.getUTCFullYear());
    const month = wib.getUTCMonth();
    const start = new Date(Date.UTC(year, month, 1, -7, 0, 0));
    const end = new Date(Date.UTC(year, month + 1, 1, -7, 0, 0));
    return {
      start,
      end,
      label: new Intl.DateTimeFormat("id-ID", {
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date(Date.UTC(year, month, 15))),
    };
  }

  const year = normalizeReportYear(params.tahun, wib.getUTCFullYear());
  const q = normalizeReportQuarter(params.kuartal);
  const startMonth = (q - 1) * 3;
  const start = new Date(Date.UTC(year, startMonth, 1, -7, 0, 0));
  const end = new Date(Date.UTC(year, startMonth + 3, 1, -7, 0, 0));
  return {
    start,
    end,
    label: `Q${q} ${year}`,
  };
}

export function computeWorkloadMetrics(
  tickets: ReportTicketRow[],
  staffList: Array<{ id: string; nama: string }>,
): {
  summary: {
    totalTiket: number;
    tiketAktif: number;
    tiketSelesai: number;
    rataResponMenit: number | null;
    rataResolusiMenit: number | null;
    slaPatuhPersen: number | null;
    rataRating: number | null;
    totalPoinKesulitan: number;
  };
  workloadByIt: ItWorkloadRow[];
} {
  const activeStatuses = new Set([
    "baru",
    "diproses",
    "menunggu_user",
    "dijadwalkan_kunjungan",
    "menunggu_pengadaan",
  ]);

  let responseSum = 0;
  let responseCount = 0;
  let resolutionSum = 0;
  let resolutionCount = 0;
  let slaEligible = 0;
  let slaMet = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  let totalPoints = 0;
  let totalActive = 0;
  let totalDone = 0;

  type Acc = {
    active: number;
    done: number;
    points: number;
    pointCount: number;
    respSum: number;
    respCount: number;
    resSum: number;
    resCount: number;
    slaEligible: number;
    slaMet: number;
    ratingSum: number;
    ratingCount: number;
  };

  const accByIt = new Map<string, Acc>();
  for (const staff of staffList) {
    accByIt.set(staff.id, {
      active: 0,
      done: 0,
      points: 0,
      pointCount: 0,
      respSum: 0,
      respCount: 0,
      resSum: 0,
      resCount: 0,
      slaEligible: 0,
      slaMet: 0,
      ratingSum: 0,
      ratingCount: 0,
    });
  }

  for (const t of tickets) {
    const isActive = activeStatuses.has(t.status);
    const isDone = t.status === "selesai" || t.status === "ditutup";
    if (isActive) totalActive++;
    if (isDone) totalDone++;
    const hasPoints =
      typeof t.poin_kesulitan === "number" && Number.isFinite(t.poin_kesulitan);
    const hasRating =
      typeof t.rating === "number" && Number.isFinite(t.rating);
    if (hasPoints) totalPoints += t.poin_kesulitan!;
    if (hasRating) {
      ratingSum += t.rating!;
      ratingCount++;
    }

    const createdMs = new Date(t.dibuat_pada).getTime();
    const rawRespMins =
      t.diproses_pada && Number.isFinite(createdMs)
        ? Math.max(0, (new Date(t.diproses_pada).getTime() - createdMs) / 60000)
        : null;
    const respMins =
      rawRespMins !== null && Number.isFinite(rawRespMins) ? rawRespMins : null;
    if (respMins !== null) {
      responseSum += respMins;
      responseCount++;
    }

    const rawResMins =
      t.selesai_pada && Number.isFinite(createdMs)
        ? Math.max(0, (new Date(t.selesai_pada).getTime() - createdMs) / 60000)
        : null;
    const resMins =
      rawResMins !== null && Number.isFinite(rawResMins) ? rawResMins : null;
    if (resMins !== null) {
      resolutionSum += resMins;
      resolutionCount++;
    }

    let ticketSlaMet: boolean | null = null;
    const slaMs = isDone && t.selesai_pada ? batasKepatuhanMs(t) : null;
    if (isDone && t.selesai_pada && slaMs !== null) {
      const doneMs = new Date(t.selesai_pada).getTime();
      if (Number.isFinite(doneMs)) {
        slaEligible++;
        const met = doneMs <= slaMs;
        if (met) slaMet++;
        ticketSlaMet = met;
      }
    }

    if (t.it_id) {
      let acc = accByIt.get(t.it_id);
      if (!acc) {
        acc = {
          active: 0,
          done: 0,
          points: 0,
          pointCount: 0,
          respSum: 0,
          respCount: 0,
          resSum: 0,
          resCount: 0,
          slaEligible: 0,
          slaMet: 0,
          ratingSum: 0,
          ratingCount: 0,
        };
        accByIt.set(t.it_id, acc);
      }
      if (isActive) acc.active++;
      if (isDone) acc.done++;
      if (hasPoints) {
        acc.points += t.poin_kesulitan!;
        acc.pointCount++;
      }
      if (respMins !== null) {
        acc.respSum += respMins;
        acc.respCount++;
      }
      if (resMins !== null) {
        acc.resSum += resMins;
        acc.resCount++;
      }
      if (ticketSlaMet !== null) {
        acc.slaEligible++;
        if (ticketSlaMet) acc.slaMet++;
      }
      if (hasRating) {
        acc.ratingSum += t.rating!;
        acc.ratingCount++;
      }
    }
  }

  const nameMap = new Map(staffList.map((s) => [s.id, s.nama]));
  // Workload view sorted alphabetically by name (never ranked!)
  const workloadByIt: ItWorkloadRow[] = Array.from(accByIt.entries())
    .map(([itId, acc]) => ({
      itId,
      nama: nameMap.get(itId) ?? "IT",
      tiketAktif: acc.active,
      tiketSelesai: acc.done,
      totalPoin: acc.points,
      rataPoin:
        acc.pointCount > 0 ? Number((acc.points / acc.pointCount).toFixed(1)) : null,
      rataResponMenit:
        acc.respCount > 0 ? Math.round(acc.respSum / acc.respCount) : null,
      rataResolusiMenit:
        acc.resCount > 0 ? Math.round(acc.resSum / acc.resCount) : null,
      slaPatuhPersen:
        acc.slaEligible > 0
          ? Math.round((acc.slaMet / acc.slaEligible) * 100)
          : null,
      rataRating:
        acc.ratingCount > 0
          ? Number((acc.ratingSum / acc.ratingCount).toFixed(2))
          : null,
    }))
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));

  return {
    summary: {
      totalTiket: tickets.length,
      tiketAktif: totalActive,
      tiketSelesai: totalDone,
      rataResponMenit:
        responseCount > 0 ? Math.round(responseSum / responseCount) : null,
      rataResolusiMenit:
        resolutionCount > 0 ? Math.round(resolutionSum / resolutionCount) : null,
      slaPatuhPersen:
        slaEligible > 0 ? Math.round((slaMet / slaEligible) * 100) : null,
      rataRating:
        ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(2)) : null,
      totalPoinKesulitan: totalPoints,
    },
    workloadByIt,
  };
}

export type SlaPriorityBreakdownRow = {
  prioritas: "P0" | "P1" | "P2" | "P3";
  total: number;
  eligible: number;
  patuh: number;
  persen: number | null;
};

export function computeSlaByPriority(
  tickets: ReportTicketRow[],
): SlaPriorityBreakdownRow[] {
  const levels: Array<"P0" | "P1" | "P2" | "P3"> = ["P0", "P1", "P2", "P3"];
  const map = new Map<
    "P0" | "P1" | "P2" | "P3",
    { total: number; eligible: number; patuh: number }
  >(levels.map((l) => [l, { total: 0, eligible: 0, patuh: 0 }]));

  for (const t of tickets) {
    if (!["P0", "P1", "P2", "P3"].includes(t.prioritas)) continue;
    const key = t.prioritas as "P0" | "P1" | "P2" | "P3";
    const entry = map.get(key)!;
    entry.total += 1;
    const isDone = t.status === "selesai" || t.status === "ditutup";
    const slaMs = isDone && t.selesai_pada ? batasKepatuhanMs(t) : null;
    if (isDone && t.selesai_pada && slaMs !== null) {
      const doneMs = new Date(t.selesai_pada).getTime();
      if (Number.isFinite(doneMs)) {
        entry.eligible += 1;
        if (doneMs <= slaMs) {
          entry.patuh += 1;
        }
      }
    }
  }

  return levels.map((prioritas) => {
    const entry = map.get(prioritas)!;
    return {
      prioritas,
      total: entry.total,
      eligible: entry.eligible,
      patuh: entry.patuh,
      persen:
        entry.eligible > 0
          ? Math.round((entry.patuh / entry.eligible) * 100)
          : null,
    };
  });
}

export function getPreviousPeriodRange(params: {
  periode: ReportPeriod;
  tahun: number;
  kuartal?: number;
  now?: Date;
}): { start: Date; end: Date; label: string } {
  const now = params.now ?? new Date();
  if (params.periode === "mingguan") {
    const current = formatPeriodRange(params);
    const prevEnd = new Date(current.start.getTime());
    const prevStart = new Date(prevEnd.getTime() - 7 * 24 * 60 * 60 * 1000);
    return { start: prevStart, end: prevEnd, label: "7 Hari Sebelumnya" };
  }
  if (params.periode === "bulanan") {
    const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const year = normalizeReportYear(params.tahun, wib.getUTCFullYear());
    const month = wib.getUTCMonth();
    const start = new Date(Date.UTC(year, month - 1, 1, -7, 0, 0));
    const end = new Date(Date.UTC(year, month, 1, -7, 0, 0));
    return {
      start,
      end,
      label: new Intl.DateTimeFormat("id-ID", {
        month: "long",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(new Date(start.getTime() + 12 * 60 * 60 * 1000)),
    };
  }
  const wib = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const year = normalizeReportYear(params.tahun, wib.getUTCFullYear());
  const q = normalizeReportQuarter(params.kuartal);
  const prevQ = q === 1 ? 4 : q - 1;
  const prevYear = q === 1 ? year - 1 : year;
  const startMonth = (prevQ - 1) * 3;
  return {
    start: new Date(Date.UTC(prevYear, startMonth, 1, -7, 0, 0)),
    end: new Date(Date.UTC(prevYear, startMonth + 3, 1, -7, 0, 0)),
    label: `Q${prevQ} ${prevYear}`,
  };
}
