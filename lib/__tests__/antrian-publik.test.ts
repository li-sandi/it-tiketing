import { describe, expect, it, vi } from "vitest";

const { createAdminClientMock, selectSpy } = vi.hoisted(() => ({
  createAdminClientMock: vi.fn(),
  selectSpy: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: createAdminClientMock }));

import { queueHeadline, summarizeQueue } from "@/lib/antrian-publik";
import { getPublicQueueSummary } from "@/lib/data/queue-summary";

describe("summarizeQueue", () => {
  it("menghitung per kelompok status dan grup yang sedang dikerjakan", () => {
    const s = summarizeQueue([
      { status: "diproses", prioritas: "P1", grup: "Network & VPN" },
      { status: "diproses", prioritas: "P2", grup: "Network & VPN" },
      { status: "diproses", prioritas: "P3", grup: "Hardware & Periferal" },
      { status: "baru", prioritas: "P0", grup: "Akses & Keamanan" },
      { status: "baru", prioritas: "P3", grup: null },
      { status: "menunggu_user", prioritas: "P2", grup: "Software & Aplikasi" },
      { status: "menunggu_pengadaan", prioritas: "P3", grup: "Hardware & Periferal" },
      { status: "selesai", prioritas: "P0", grup: "Network & VPN" },
      { status: "ditutup", prioritas: "P1", grup: "Network & VPN" },
    ]);
    expect(s).toEqual({
      sedangDikerjakan: 3,
      menungguGiliran: 2,
      menungguPihakLain: 2,
      mendesak: 2,
      jenisDikerjakan: [
        { grup: "Network & VPN", jumlah: 2 },
        { grup: "Hardware & Periferal", jumlah: 1 },
      ],
    });
  });

  it("membatasi daftar jenis ke 4 dan memberi label Lainnya untuk grup kosong", () => {
    const rows = ["A", "B", "C", "D", "E", "", null].map((grup) => ({
      status: "diproses",
      prioritas: "P3",
      grup,
    }));
    const s = summarizeQueue(rows);
    expect(s.jenisDikerjakan).toHaveLength(4);
    expect(s.jenisDikerjakan[0]).toEqual({ grup: "Lainnya", jumlah: 2 });
  });

  it("antrian kosong menghasilkan nol semua", () => {
    expect(summarizeQueue([])).toMatchObject({
      sedangDikerjakan: 0,
      menungguGiliran: 0,
      menungguPihakLain: 0,
      mendesak: 0,
      jenisDikerjakan: [],
    });
  });
});

describe("getPublicQueueSummary", () => {
  function mockAdmin(result: { data: unknown; error: { message: string } | null }) {
    const builder: Record<string, unknown> = {};
    for (const m of ["in", "is", "limit"]) builder[m] = () => builder;
    builder.select = (cols: string) => {
      selectSpy(cols);
      return builder;
    };
    builder.then = (ok: (v: unknown) => unknown, bad: (e: unknown) => unknown) =>
      Promise.resolve(result).then(ok, bad);
    createAdminClientMock.mockReturnValue({ from: () => builder });
  }

  it("hanya mengambil kolom non-pribadi dan tidak mengembalikan detail tiket", async () => {
    mockAdmin({
      data: [
        { status: "diproses", prioritas: "P2", categories: { grup: "Network & VPN" } },
        { status: "baru", prioritas: "P3", categories: [{ grup: "Software & Aplikasi" }] },
      ],
      error: null,
    });
    const result = await getPublicQueueSummary();

    const cols = selectSpy.mock.calls.at(-1)?.[0] as string;
    expect(cols).toBe("status, prioritas, categories(grup)");
    for (const sensitif of ["deskripsi", "pembuat", "nomor_tiket", "it_id", "site", "token", "kontak"]) {
      expect(cols).not.toContain(sensitif);
    }
    expect(Object.keys(result).sort()).toEqual(
      ["diperbaruiPada", "jenisDikerjakan", "mendesak", "menungguGiliran", "menungguPihakLain", "sedangDikerjakan"],
    );
    expect(result.sedangDikerjakan).toBe(1);
    expect(result.menungguGiliran).toBe(1);
  });

  it("melempar error kalau query gagal (komponen menelannya)", async () => {
    mockAdmin({ data: null, error: { message: "boom" } });
    await expect(getPublicQueueSummary()).rejects.toThrow("ringkasan antrian");
  });
});

describe("queueHeadline", () => {
  const kosong = summarizeQueue([]);
  it("antrian kosong tetap memberi kalimat status", () => {
    expect(queueHeadline(kosong)).toBe(
      "Tim IT sedang tidak menangani tiket. Laporan Anda bisa langsung dikerjakan.",
    );
  });
  it("menyebut tiket yang dikerjakan dan yang menunggu", () => {
    expect(queueHeadline({ ...kosong, sedangDikerjakan: 2, menungguGiliran: 3 })).toBe(
      "Tim IT sedang mengerjakan 2 tiket, 3 tiket menunggu giliran.",
    );
    expect(queueHeadline({ ...kosong, sedangDikerjakan: 1 })).toBe(
      "Tim IT sedang mengerjakan 1 tiket.",
    );
  });
  it("tidak ada yang dikerjakan tapi ada antrian", () => {
    expect(queueHeadline({ ...kosong, menungguGiliran: 1 })).toBe(
      "Tim IT sedang tidak mengerjakan tiket, 1 tiket menunggu giliran.",
    );
    expect(queueHeadline({ ...kosong, menungguPihakLain: 1 })).toBe(
      "Tim IT sedang tidak mengerjakan tiket.",
    );
  });
});
