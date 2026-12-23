import { describe, expect, it } from "vitest";
import {
  INSIDEN_NONAKTIF,
  insidenUntukPublik,
  laporanCocokInsiden,
  normalisasiInsiden,
} from "@/lib/insiden-massal";

const AKTIF = normalisasiInsiden({
  aktif: true,
  induk_id: "11111111-1111-4111-8111-111111111111",
  nomor_induk: "TKT-1",
  judul: "Internet kantor mati",
  category_id: "cat-internet",
  site_id: "site-terban",
  diaktifkan_oleh: "it-1",
  dimulai_pada: "2026-12-23T02:00:00.000Z",
});

describe("normalisasiInsiden", () => {
  it("nilai rusak atau tidak lengkap dianggap nonaktif", () => {
    expect(normalisasiInsiden(null)).toEqual(INSIDEN_NONAKTIF);
    expect(normalisasiInsiden({ aktif: false })).toEqual(INSIDEN_NONAKTIF);
    expect(normalisasiInsiden({ aktif: true, judul: "x" })).toEqual(INSIDEN_NONAKTIF);
    expect(normalisasiInsiden({ aktif: "true", induk_id: "a", judul: "b" })).toEqual(INSIDEN_NONAKTIF);
  });

  it("judul dipotong 140 karakter", () => {
    const panjang = normalisasiInsiden({ aktif: true, induk_id: "a", judul: "x".repeat(300) });
    expect(panjang.judul).toHaveLength(140);
  });
});

describe("laporanCocokInsiden", () => {
  it("cocok bila kategori dan site sama", () => {
    expect(laporanCocokInsiden(AKTIF, { categoryId: "cat-internet", siteId: "site-terban" })).toBe(true);
  });
  it("tidak cocok untuk kategori lain atau site lain", () => {
    expect(laporanCocokInsiden(AKTIF, { categoryId: "cat-printer", siteId: "site-terban" })).toBe(false);
    expect(laporanCocokInsiden(AKTIF, { categoryId: "cat-internet", siteId: "site-sleman" })).toBe(false);
  });
  it("gangguan semua site cocok untuk site mana pun", () => {
    const semua = { ...AKTIF, site_id: null };
    expect(laporanCocokInsiden(semua, { categoryId: "cat-internet", siteId: "site-sleman" })).toBe(true);
  });
  it("mode nonaktif tidak pernah cocok", () => {
    expect(laporanCocokInsiden(INSIDEN_NONAKTIF, { categoryId: "cat-internet", siteId: null })).toBe(false);
  });
});

describe("insidenUntukPublik", () => {
  it("tidak membocorkan id pengaktif", () => {
    const publik = insidenUntukPublik(AKTIF);
    expect(publik).not.toBeNull();
    expect(JSON.stringify(publik)).not.toContain("it-1");
    expect(insidenUntukPublik(INSIDEN_NONAKTIF)).toBeNull();
  });
});
