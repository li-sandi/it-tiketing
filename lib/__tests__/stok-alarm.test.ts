import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/in-app-notifications", () => ({ dispatchUsersNotification: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { crossedMinimum } from "@/lib/stok-alarm";

const base = { kode: "SSD", nama: "SSD 256GB", satuan: "pcs", stok_minimum: 2 };

describe("crossedMinimum", () => {
  it("menyala saat stok turun ke batas minimum", () => {
    expect(crossedMinimum({ ...base, stok_sebelum: 3, stok_sesudah: 2 })).toBe(true);
    expect(crossedMinimum({ ...base, stok_sebelum: 5, stok_sesudah: 0 })).toBe(true);
  });
  it("tidak berulang kalau sudah di bawah minimum, atau saat stok bertambah", () => {
    expect(crossedMinimum({ ...base, stok_sebelum: 2, stok_sesudah: 1 })).toBe(false);
    expect(crossedMinimum({ ...base, stok_sebelum: 1, stok_sesudah: 4 })).toBe(false);
    expect(crossedMinimum({ ...base, stok_sebelum: 5, stok_sesudah: 4 })).toBe(false);
  });
});
