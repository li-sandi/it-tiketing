import { describe, expect, it } from "vitest";
import { buildStaffBoard } from "@/lib/papan-petugas";

const staff = [
  { id: "a", nama: "Andi" },
  { id: "b", nama: "Budi" },
  { id: "c", nama: "Citra" },
];

describe("buildStaffBoard", () => {
  it("petugas tanpa tugas tetap tampil, yang sedang mengerjakan di atas", () => {
    const board = buildStaffBoard(staff, [
      { status: "diproses", itId: "c", nomor: "TKT-Printer-macet" },
      { status: "menunggu_pengadaan", itId: "b", nomor: "TKT-Tambah-RAM" },
      { status: "baru", itId: null, nomor: "TKT-Internet-mati" },
    ]);
    expect(board.map((p) => p.nama)).toEqual(["Citra", "Budi", "Andi"]);
    expect(board[2].tugas).toEqual([]);
  });

  it("mengabaikan tiket selesai/ditutup/baru dan mengurutkan status", () => {
    const board = buildStaffBoard(staff, [
      { status: "menunggu_user", itId: "a", nomor: "TKT-VPN" },
      { status: "diproses", itId: "a", nomor: "TKT-WPS-error" },
      { status: "selesai", itId: "a", nomor: "TKT-Headset" },
      { status: "ditutup", itId: "a", nomor: "TKT-Mouse" },
      { status: "baru", itId: "a", nomor: "TKT-Charger" },
    ]);
    expect(board[0].tugas).toEqual([
      { nomor: "TKT-WPS-error", status: "diproses" },
      { nomor: "TKT-VPN", status: "menunggu_user" },
    ]);
  });

  it("membatasi 5 tugas per petugas dan menghitung sisanya", () => {
    const tickets = Array.from({ length: 7 }, (_, i) => ({
      status: "diproses",
      itId: "a",
      nomor: `TKT-${i}`,
    }));
    const [andi] = buildStaffBoard(staff, tickets);
    expect(andi.tugas).toHaveLength(5);
    expect(andi.lainnya).toBe(2);
  });

  it("pemegang tiket di luar daftar IT tetap muncul dengan namanya", () => {
    const board = buildStaffBoard(
      [],
      [{ status: "diproses", itId: "x", nomor: "TKT-9" }],
      new Map([["x", "Admin IT"]]),
    );
    expect(board).toEqual([
      { nama: "Admin IT", tugas: [{ nomor: "TKT-9", status: "diproses" }], lainnya: 0 },
    ]);
  });
});
