import { describe, expect, it } from "vitest";
import {
  butuhCekHardware,
  formatAntriMulai,
  hitungAntriMulai,
  isDalamJamKerjaWib,
  isMenungguJamKerja,
  mulaiJamKerjaBerikutnyaWib,
} from "@/lib/antrian-jam-kerja";

// Semua waktu ditulis dalam UTC; komentar menyebut jam WIB (UTC+7).
const hardware = { butuh_aset: true, bisa_remote: false, penanganan: "onsite" };

describe("jam kerja WIB 08.00-17.00", () => {
  it("tetap di waktu yang sama selama jam kerja", () => {
    // Senin 14 Des 2026 10:00 WIB
    const at = new Date("2026-12-14T03:00:00.000Z");
    expect(mulaiJamKerjaBerikutnyaWib(at).toISOString()).toBe(at.toISOString());
    expect(isDalamJamKerjaWib(at)).toBe(true);
  });

  it("08.00 tepat termasuk jam kerja, 17.00 tepat sudah di luar", () => {
    expect(isDalamJamKerjaWib(new Date("2026-12-14T01:00:00.000Z"))).toBe(true);
    // Senin 17:00 WIB -> Selasa 08:00 WIB
    expect(
      mulaiJamKerjaBerikutnyaWib(new Date("2026-12-14T10:00:00.000Z")).toISOString(),
    ).toBe("2026-12-15T01:00:00.000Z");
  });

  it("malam hari pindah ke 08.00 besok", () => {
    // Senin 20:30 WIB -> Selasa 08:00 WIB
    expect(
      mulaiJamKerjaBerikutnyaWib(new Date("2026-12-14T13:30:00.000Z")).toISOString(),
    ).toBe("2026-12-15T01:00:00.000Z");
  });

  it("dini hari (lewat tengah malam UTC+7, masih kemarin di UTC) ke 08.00 hari itu", () => {
    // Selasa 02:00 WIB = Senin 19:00 UTC -> Selasa 08:00 WIB
    expect(
      mulaiJamKerjaBerikutnyaWib(new Date("2026-12-14T19:00:00.000Z")).toISOString(),
    ).toBe("2026-12-15T01:00:00.000Z");
  });

  it("Jumat malam dan akhir pekan lompat ke Senin 08.00", () => {
    // Jumat 18 Des 22:00 WIB
    expect(
      mulaiJamKerjaBerikutnyaWib(new Date("2026-12-18T15:00:00.000Z")).toISOString(),
    ).toBe("2026-12-21T01:00:00.000Z");
    // Sabtu 19 Des 10:00 WIB
    expect(
      mulaiJamKerjaBerikutnyaWib(new Date("2026-12-19T03:00:00.000Z")).toISOString(),
    ).toBe("2026-12-21T01:00:00.000Z");
  });

  it("melewati tanggal libur dari pengaturan", () => {
    // Kamis 24 Des 19:00 WIB, 25 Des libur -> Senin 28 Des 08:00 WIB
    expect(
      mulaiJamKerjaBerikutnyaWib(new Date("2026-12-24T12:00:00.000Z"), {
        holidays: ["2026-12-25"],
      }).toISOString(),
    ).toBe("2026-12-28T01:00:00.000Z");
  });

  it("mengikuti workdays dan jam dari pengaturan, abaikan jam yang tidak valid", () => {
    // Sabtu 10:00 WIB dengan Sabtu hari kerja
    const sabtu = new Date("2026-12-19T03:00:00.000Z");
    expect(isDalamJamKerjaWib(sabtu, { workdays: [1, 2, 3, 4, 5, 6] })).toBe(true);
    // Jam 07:30 WIB dengan jam mulai 07:00
    const pagi = new Date("2026-12-14T00:30:00.000Z");
    expect(isDalamJamKerjaWib(pagi, { jam_mulai: "07:00", jam_selesai: "16:00" })).toBe(true);
    // Nilai rusak kembali ke 08.00-17.00
    expect(isDalamJamKerjaWib(pagi, { jam_mulai: "7", jam_selesai: "16:00" })).toBe(false);
    expect(isDalamJamKerjaWib(pagi, { jam_mulai: "18:00", jam_selesai: "08:00" })).toBe(false);
  });

  it("tidak menahan tiket bila tidak ada hari kerja yang valid", () => {
    const at = new Date("2026-12-19T03:00:00.000Z");
    expect(mulaiJamKerjaBerikutnyaWib(at, { workdays: [9] }).toISOString()).toBe(
      at.toISOString(),
    );
  });
});

describe("klasifikasi tiket", () => {
  it("cek hardware = kategori wajib aset dan ditangani onsite", () => {
    expect(butuhCekHardware(hardware)).toBe(true);
    // Laptop lemot: wajib aset tapi bisa remote
    expect(
      butuhCekHardware({ butuh_aset: true, bisa_remote: true, penanganan: "remote" }),
    ).toBe(false);
    expect(
      butuhCekHardware({ butuh_aset: true, bisa_remote: true, penanganan: "onsite" }),
    ).toBe(true);
    // Internet down: tidak wajib aset
    expect(
      butuhCekHardware({ butuh_aset: false, bisa_remote: false, penanganan: "onsite" }),
    ).toBe(false);
  });

  it("tiket remote di luar jam kerja tetap langsung masuk antrian", () => {
    expect(
      hitungAntriMulai({
        dibuatPada: new Date("2026-12-14T13:30:00.000Z"),
        butuh_aset: false,
        bisa_remote: true,
        penanganan: "remote",
      }),
    ).toBeNull();
  });

  it("tiket hardware di jam kerja langsung masuk, di luar jam kerja ditunda", () => {
    expect(
      hitungAntriMulai({ dibuatPada: new Date("2026-12-14T03:00:00.000Z"), ...hardware }),
    ).toBeNull();
    expect(
      hitungAntriMulai({
        dibuatPada: new Date("2026-12-14T13:30:00.000Z"),
        ...hardware,
      })?.toISOString(),
    ).toBe("2026-12-15T01:00:00.000Z");
  });
});

describe("tampilan", () => {
  it("isMenungguJamKerja", () => {
    const now = new Date("2026-12-14T13:30:00.000Z");
    expect(isMenungguJamKerja(null, now)).toBe(false);
    expect(isMenungguJamKerja("2026-12-15T01:00:00.000Z", now)).toBe(true);
    expect(isMenungguJamKerja("2026-12-14T01:00:00.000Z", now)).toBe(false);
    expect(isMenungguJamKerja("bukan-tanggal", now)).toBe(false);
  });

  it("format waktu dalam WIB", () => {
    expect(formatAntriMulai("2026-12-15T01:00:00.000Z")).toBe(
      "Selasa, 15 Desember pukul 08.00 WIB",
    );
  });
});
