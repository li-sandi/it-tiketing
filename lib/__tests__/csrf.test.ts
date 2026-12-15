import { describe, expect, it } from "vitest";
import { checkSameOrigin } from "@/lib/csrf";

describe("CSRF same-origin validation", () => {
  it("allows requests without an Origin header", () => {
    const req = new Request("http://localhost:3102/api/tiket/publik", {
      method: "POST",
    });
    expect(checkSameOrigin(req)).toBeNull();
  });

  it("allows Origin matching request.url directly", () => {
    const req = new Request("https://helpdesk.debito.id/api/stok", {
      method: "POST",
      headers: { Origin: "https://helpdesk.debito.id" },
    });
    expect(checkSameOrigin(req)).toBeNull();
  });

  it("allows loopback 127.0.0.1 via Host header even when next start resolves request.url to localhost", () => {
    // Undici Request strips forbidden `Host` headers on client construction; server requests preserve `host`.
    const serverLikeReq = {
      url: "http://localhost:3102/api/tiket/publik",
      headers: new Headers({
        host: "127.0.0.1:3102",
        origin: "http://127.0.0.1:3102",
      }),
    } as unknown as Request;
    expect(checkSameOrigin(serverLikeReq)).toBeNull();
  });

  it("allows reverse-proxied origins matching x-forwarded-host and x-forwarded-proto", () => {
    const req = new Request("http://127.0.0.1:3000/api/notifications", {
      method: "PATCH",
      headers: {
        "x-forwarded-host": "helpdesk.debito.id",
        "x-forwarded-proto": "https",
        Origin: "https://helpdesk.debito.id",
      },
    });
    expect(checkSameOrigin(req)).toBeNull();
  });

  it("rejects cross-origin and malformed or non-HTTP Origin headers", () => {
    const crossOriginReq = new Request("http://localhost:3102/api/wiki", {
      method: "POST",
      headers: {
        Host: "127.0.0.1:3102",
        Origin: "https://evil.example.com",
      },
    });
    expect(checkSameOrigin(crossOriginReq)).toBe("Asal permintaan tidak diizinkan.");

    const malformedReq = new Request("http://localhost:3102/api/wiki", {
      method: "POST",
      headers: { Origin: "not-a-valid-origin" },
    });
    expect(checkSameOrigin(malformedReq)).toBe("Header asal permintaan tidak valid.");

    const jsSchemeReq = new Request("http://localhost:3102/api/wiki", {
      method: "POST",
      headers: { Origin: "javascript:alert(1)" },
    });
    expect(checkSameOrigin(jsSchemeReq)).toBe("Header asal permintaan tidak valid.");
  });
});
