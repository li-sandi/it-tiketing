import { describe, expect, it } from "vitest";
import {
  evaluateStockStatus,
  formatProcurementEstimate,
  getNextMonthProcurementDate,
  stokBebas,
} from "@/lib/stok";

describe("stok helper & auto-procurement", () => {
  it("evaluates stock status thresholds correctly", () => {
    expect(evaluateStockStatus(0, 2)).toBe("habis");
    expect(evaluateStockStatus(2, 2)).toBe("menipis");
    expect(evaluateStockStatus(1, 3)).toBe("menipis");
    expect(evaluateStockStatus(5, 2)).toBe("tersedia");
  });

  it("calculates 1st day of next month in WIB", () => {
    expect(getNextMonthProcurementDate(new Date("2026-11-26T04:00:00Z"))).toBe(
      "2026-12-01",
    );
    expect(getNextMonthProcurementDate(new Date("2026-12-31T20:00:00Z"))).toBe(
      "2027-02-01",
    ); // 20:00Z on Dec 31 is already Jan 1 03:00 WIB -> next month is Feb 1!
    expect(getNextMonthProcurementDate(new Date("2026-12-15T10:00:00Z"))).toBe(
      "2027-01-01",
    );
  });

  it("formats procurement dates in Indonesian locale", () => {
    const formatted = formatProcurementEstimate("2026-12-01");
    expect(formatted).toContain("2026");
    expect(formatProcurementEstimate(null)).toBeNull();
  });
});

describe("stokBebas dan reservasi", () => {
  it("mengurangi stok dengan unit yang sudah dipesan, tidak pernah negatif", () => {
    expect(stokBebas({ jumlah_stok: 3, jumlah_dipesan: 1 })).toBe(2);
    expect(stokBebas({ jumlah_stok: 1, jumlah_dipesan: 2 })).toBe(0);
    expect(stokBebas({ jumlah_stok: 2 })).toBe(2);
  });
});
