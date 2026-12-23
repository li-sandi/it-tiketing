import { describe, expect, it } from "vitest";

import { currentIsoWeekKey, tahunKuartalWib } from "@/lib/minggu-laporan";

describe("minggu dan kuartal laporan mingguan (WIB)", () => {
  it("memakai minggu ISO di pergantian tahun", () => {
    expect(currentIsoWeekKey(new Date("2026-12-31T03:00:00Z"))).toBe("2026-W53");
    expect(currentIsoWeekKey(new Date("2027-01-04T03:00:00Z"))).toBe("2027-W01");
    expect(currentIsoWeekKey(new Date("2025-12-29T03:00:00Z"))).toBe("2026-W01");
  });

  it("tahun dan kuartal mengikuti WIB, bukan UTC", () => {
    // 31 Des 2026 20.00 UTC = 1 Jan 2027 03.00 WIB
    expect(tahunKuartalWib(new Date("2026-12-31T20:00:00Z"))).toEqual({ tahun: 2027, kuartal: 1 });
    expect(tahunKuartalWib(new Date("2026-08-15T03:00:00Z"))).toEqual({ tahun: 2026, kuartal: 3 });
  });
});
