import { describe, expect, it } from "vitest";
import { isValidEmployeeId, normalizeEmployeeId } from "@/lib/karyawan";

describe("ID karyawan Debito", () => {
  it("menerima format baku DB + 9 angka", () => {
    expect(isValidEmployeeId("DB250102183")).toBe(true);
  });

  it("membakukan huruf kecil, spasi, dan 9 angka tanpa DB", () => {
    expect(normalizeEmployeeId(" db250102183 ")).toBe("DB250102183");
    expect(normalizeEmployeeId("DB 2501 02183")).toBe("DB250102183");
    expect(normalizeEmployeeId("250102183")).toBe("DB250102183");
    expect(isValidEmployeeId("250102183")).toBe(true);
  });

  it("menolak jumlah angka salah, bulan tidak ada, atau awalan lain", () => {
    expect(isValidEmployeeId("DB25010218")).toBe(false);
    expect(isValidEmployeeId("DB2501021834")).toBe(false);
    expect(isValidEmployeeId("DB251302183")).toBe(false);
    expect(isValidEmployeeId("DB250002183")).toBe(false);
    expect(isValidEmployeeId("XX250102183")).toBe(false);
    expect(isValidEmployeeId("EMP-001")).toBe(false);
    expect(isValidEmployeeId("")).toBe(false);
  });
});
