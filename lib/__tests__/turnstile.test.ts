import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getTurnstileSiteKey, verifyTurnstile } from "@/lib/turnstile";

function fakeFetch(body: unknown, ok = true) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status: ok ? 200 : 500 }));
}

afterEach(() => {
  delete process.env.TURNSTILE_SITE_KEY;
  delete process.env.TURNSTILE_SECRET_KEY;
});

describe("verifyTurnstile", () => {
  it("dilewati kalau kunci belum diisi", async () => {
    const f = fakeFetch({ success: false });
    expect(getTurnstileSiteKey()).toBeNull();
    expect(await verifyTurnstile("", "1.1.1.1", f)).toEqual({ ok: true, skipped: true });
    expect(f).not.toHaveBeenCalled();
  });

  describe("kalau kunci diisi", () => {
    function setKeys() {
      process.env.TURNSTILE_SITE_KEY = "site";
      process.env.TURNSTILE_SECRET_KEY = "secret";
    }

    it("menolak tanpa token", async () => {
      setKeys();
      expect(await verifyTurnstile("", "1.1.1.1", fakeFetch({ success: true }))).toEqual({ ok: false, reason: "missing" });
    });

    it("menerima token yang lolos", async () => {
      setKeys();
      const f = fakeFetch({ success: true });
      expect(await verifyTurnstile("tok", "1.1.1.1", f)).toEqual({ ok: true });
      const body = (f.mock.calls[0] as unknown as [string, RequestInit])[1].body as URLSearchParams;
      expect(body.get("secret")).toBe("secret");
      expect(body.get("remoteip")).toBe("1.1.1.1");
    });

    it("menolak token yang gagal", async () => {
      setKeys();
      expect(await verifyTurnstile("tok", "1.1.1.1", fakeFetch({ success: false }))).toEqual({ ok: false, reason: "invalid" });
    });

    it("gagal tertutup kalau Cloudflare tidak bisa dihubungi", async () => {
      setKeys();
      const f = vi.fn(async () => {
        throw new Error("network");
      });
      expect(await verifyTurnstile("tok", "1.1.1.1", f)).toEqual({ ok: false, reason: "unavailable" });
    });
  });
});
