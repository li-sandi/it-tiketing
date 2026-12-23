import { describe, expect, it } from "vitest";
import { statusLayanan } from "@/lib/jam-layanan";

// Semua waktu ditulis dalam UTC; WIB = UTC+7.
describe("statusLayanan (jam layanan IT WIB)", () => {
  it("buka di hari kerja jam 08.00 sampai 16.59 WIB", () => {
    expect(statusLayanan(new Date("2026-12-16T01:00:00Z")).buka).toBe(true); // Rabu 08.00
    expect(statusLayanan(new Date("2026-12-16T09:59:00Z")).buka).toBe(true); // Rabu 16.59
  });

  it("off tepat 17.00 WIB dan buka lagi besok", () => {
    // Rabu 16 Des 2026 17.20 WIB
    expect(statusLayanan(new Date("2026-12-16T10:20:00Z"))).toEqual({
      buka: false,
      bukaLagi: "besok pukul 08.00 WIB",
    });
  });

  it("off sebelum 08.00 WIB dan buka lagi hari ini", () => {
    // Rabu 07.59 WIB
    expect(statusLayanan(new Date("2026-12-16T00:59:00Z"))).toEqual({
      buka: false,
      bukaLagi: "hari ini pukul 08.00 WIB",
    });
  });

  it("Jumat sore, Sabtu, dan Minggu buka lagi Senin", () => {
    const senin = { buka: false, bukaLagi: "Senin pukul 08.00 WIB" };
    expect(statusLayanan(new Date("2026-12-18T10:00:00Z"))).toEqual(senin); // Jumat 17.00
    expect(statusLayanan(new Date("2026-12-19T03:00:00Z"))).toEqual(senin); // Sabtu 10.00
    expect(statusLayanan(new Date("2026-12-20T12:00:00Z"))).toEqual({
      buka: false,
      bukaLagi: "besok pukul 08.00 WIB",
    }); // Minggu 19.00 -> Senin = besok
  });

  it("memakai jam WIB walau jam UTC masih hari sebelumnya", () => {
    // Senin 22 Des 2026 06.30 WIB = Minggu 21 Des 23.30 UTC
    expect(statusLayanan(new Date("2026-12-21T23:30:00Z")).bukaLagi).toBe("hari ini pukul 08.00 WIB");
  });
});
