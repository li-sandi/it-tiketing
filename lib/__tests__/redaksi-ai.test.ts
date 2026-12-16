import { describe, expect, it } from "vitest";
import { redaksiUntukAi } from "@/lib/redaksi-ai";

describe("redaksiUntukAi", () => {
  it("menyamarkan password, email, nomor HP, dan ID remote", () => {
    const out = redaksiUntukAi(
      "VPN gagal, password: Rahasia123 email budi@debito.co.id hp 0812-3456-7890 anydesk 123 456 789",
    );
    expect(out).not.toContain("Rahasia123");
    expect(out).not.toContain("budi@debito.co.id");
    expect(out).not.toContain("3456");
    expect(out).not.toContain("123 456 789");
    expect(out).toContain("VPN gagal");
  });

  it("membiarkan keluhan biasa", () => {
    const text = "Headset tidak ada suara sejak pagi, RAM 4 GB, Windows 11";
    expect(redaksiUntukAi(text)).toBe(text);
  });
});
