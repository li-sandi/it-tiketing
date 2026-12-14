import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  checkPublicTicketRateLimitMock,
  checkEndpointRateLimitMock,
  createAdminClientMock,
  getFeatureFlagsMock,
} = vi.hoisted(() => ({
  checkPublicTicketRateLimitMock: vi.fn(),
  checkEndpointRateLimitMock: vi.fn(),
  createAdminClientMock: vi.fn(),
  getFeatureFlagsMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/rate-limit", () => ({
  checkPublicTicketRateLimit: checkPublicTicketRateLimitMock,
  checkEndpointRateLimit: checkEndpointRateLimitMock,
  resolveRateLimitNumbers: vi.fn(() => ({
    publicLimit: 20,
    emergencyLimit: 100,
    windowMinutes: 15,
    p0ClaimLimit: 3,
  })),
}));

vi.mock("@/lib/settings", () => ({
  getFeatureFlags: getFeatureFlagsMock,
  getRateLimitSetting: vi.fn(async () => ({
    public_limit: 20,
    emergency_limit: 100,
    window_minutes: 15,
  })),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: createAdminClientMock,
}));

vi.mock("@/lib/sleman", () => ({
  prosesNotifikasiTiketBaru: vi.fn(async () => ({ warnings: [], kunjungan: null })),
}));

import { getClientIp } from "@/lib/client-ip";
import { POST as publicTicketPost } from "@/app/api/tiket/publik/route";
import { POST as selfCheckPost } from "@/app/api/wiki/self-check/route";

const SITE_ID = "11111111-1111-4111-8111-111111111111";
const CATEGORY_ID = "22222222-2222-4222-8222-222222222222";

type TableResult = { data: unknown; error: null };

function chain(result: TableResult, onInsert?: (row: unknown) => void) {
  const builder: Record<string, unknown> = {};
  const self = () => builder;
  for (const method of ["select", "eq", "neq", "limit", "textSearch", "ilike"]) {
    builder[method] = vi.fn(self);
  }
  builder.insert = vi.fn((row: unknown) => {
    onInsert?.(row);
    return builder;
  });
  builder.maybeSingle = vi.fn(async () => result);
  builder.single = vi.fn(async () => result);
  builder.then = (resolve: (value: TableResult) => unknown) => resolve(result);
  return builder;
}

const ORG_A = "00000000-0000-4000-8000-000000000001";
const ORG_B = "99999999-9999-4999-8999-999999999999";

function mockAdmin(options: {
  siteUsers: number;
  threshold: number;
  categoryOrg?: string;
}) {
  const inserted: Array<Record<string, unknown>> = [];
  createAdminClientMock.mockReturnValue({
    from: vi.fn((table: string) => {
      if (table === "categories") {
        return chain({
          data: {
            id: CATEGORY_ID,
            org_id: options.categoryOrg ?? ORG_A,
            nama: "Internet lambat",
            tipe: "insiden",
            prioritas_default: "P2",
            prioritas_naik: {
              tipe: "jumlah_user",
              threshold: options.threshold,
              naik_ke: "P0",
            },
            butuh_aset: false,
            butuh_foto: false,
            bisa_remote: true,
            stock_kode: null,
          },
          error: null,
        });
      }
      if (table === "sites") {
        return chain({
          data: {
            id: SITE_ID,
            org_id: ORG_A,
            jumlah_user: options.siteUsers,
            aktif: true,
          },
          error: null,
        });
      }
      if (table === "tickets") {
        let row: Record<string, unknown> = {};
        const builder = chain({ data: null, error: null }, (value) => {
          row = value as Record<string, unknown>;
          inserted.push(row);
        });
        builder.single = vi.fn(async () => ({
          data: {
            id: "33333333-3333-4333-8333-333333333333",
            nomor_tiket: "IT-1",
            prioritas: row.prioritas,
            status: "baru",
            estimasi_pengadaan: null,
            stock_kode: null,
          },
          error: null,
        }));
        return builder;
      }
      throw new Error(`Tabel tak terduga: ${table}`);
    }),
  });
  return inserted;
}

function publicRequest(jumlahUser: string, ipHeader = "203.0.113.9") {
  const form = new FormData();
  form.set("nama", "Pelapor Uji");
  form.set("siteId", SITE_ID);
  form.set("categoryId", CATEGORY_ID);
  form.set("deskripsi", "Internet lambat di seluruh kantor");
  form.set("penanganan", "onsite");
  form.set("jumlahUser", jumlahUser);
  return new Request("http://localhost:3000/api/tiket/publik", {
    method: "POST",
    headers: { "x-forwarded-for": ipHeader },
    body: form,
  });
}

const allowed = { success: true, limit: 20, remaining: 19, reset: Date.now() + 60_000 };
const denied = { success: false, limit: 3, remaining: 0, reset: Date.now() + 60_000 };

describe("getClientIp", () => {
  afterEach(() => {
    delete process.env.TRUSTED_PROXY_HOPS;
  });

  it("uses the entry appended by the trusted proxy, not the client-supplied one", () => {
    const request = new Request("http://x", {
      headers: { "x-forwarded-for": "1.1.1.1, 198.51.100.7" },
    });
    expect(getClientIp(request)).toBe("198.51.100.7");
  });

  it("honours TRUSTED_PROXY_HOPS for chained proxies", () => {
    process.env.TRUSTED_PROXY_HOPS = "2";
    const request = new Request("http://x", {
      headers: { "x-forwarded-for": "spoofed, 198.51.100.7, 10.0.0.2" },
    });
    expect(getClientIp(request)).toBe("198.51.100.7");
  });

  it("falls back to x-real-ip, then unknown", () => {
    expect(
      getClientIp(new Request("http://x", { headers: { "x-real-ip": "9.9.9.9" } })),
    ).toBe("9.9.9.9");
    expect(getClientIp(new Request("http://x"))).toBe("unknown");
  });
});

describe("public ticket P0 escalation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("always charges the general quota and caps P0 claims in their own bucket", async () => {
    const inserted = mockAdmin({ siteUsers: 50, threshold: 10 });
    checkPublicTicketRateLimitMock.mockResolvedValue(allowed);

    const res = await publicTicketPost(publicRequest("40"));

    expect(res.status).toBe(201);
    expect(inserted[0]?.prioritas).toBe("P0");
    expect(checkPublicTicketRateLimitMock).toHaveBeenNthCalledWith(1, {
      ip: "203.0.113.9",
      bucket: "general",
      limit: 20,
      windowMinutes: 15,
    });
    expect(checkPublicTicketRateLimitMock).toHaveBeenNthCalledWith(2, {
      ip: "203.0.113.9",
      bucket: "p0-claim",
      limit: 3,
      windowMinutes: 15,
    });
  });

  it("creates the ticket at its default priority once the P0 claim cap is reached", async () => {
    const inserted = mockAdmin({ siteUsers: 50, threshold: 10 });
    checkPublicTicketRateLimitMock
      .mockResolvedValueOnce(allowed)
      .mockResolvedValueOnce(denied);

    const res = await publicTicketPost(publicRequest("40"));

    expect(res.status).toBe(201);
    expect(inserted[0]?.prioritas).toBe("P2");
  });

  it("does not let a reporter claim more affected users than the site has", async () => {
    const inserted = mockAdmin({ siteUsers: 50, threshold: 200 });
    checkPublicTicketRateLimitMock.mockResolvedValue(allowed);

    const res = await publicTicketPost(publicRequest("999999"));

    expect(res.status).toBe(201);
    expect(inserted[0]?.prioritas).toBe("P2");
    expect(checkPublicTicketRateLimitMock).toHaveBeenCalledTimes(1);
  });

  it("stores the site's organization on the ticket", async () => {
    const inserted = mockAdmin({ siteUsers: 50, threshold: 10 });
    checkPublicTicketRateLimitMock.mockResolvedValue(allowed);

    await publicTicketPost(publicRequest("1"));

    expect(inserted[0]?.org_id).toBe(ORG_A);
  });

  it("refuses a category that belongs to another organization", async () => {
    const inserted = mockAdmin({ siteUsers: 50, threshold: 10, categoryOrg: ORG_B });
    checkPublicTicketRateLimitMock.mockResolvedValue(allowed);

    const res = await publicTicketPost(publicRequest("1"));

    expect(res.status).toBe(400);
    expect(inserted).toHaveLength(0);
  });

  it("rejects a P0 claim with 429 once the general quota is spent", async () => {
    const inserted = mockAdmin({ siteUsers: 50, threshold: 10 });
    checkPublicTicketRateLimitMock.mockResolvedValue({ ...denied, limit: 20 });

    const res = await publicTicketPost(publicRequest("40"));

    expect(res.status).toBe(429);
    expect(inserted).toHaveLength(0);
  });
});

describe("Cek Mandiri (wiki self-check) abuse limits", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", fetchMock);
    process.env.GEMINI_API_KEY = "test-gemini-key";
    getFeatureFlagsMock.mockResolvedValue({ ai_self_check_enabled: true });
    createAdminClientMock.mockReturnValue({
      from: vi.fn(() =>
        chain({
          data: [
            {
              id: "a1",
              judul: "Wifi putus",
              grup: "jaringan",
              masalah: "Wifi tidak tersambung",
              solusi: "Restart router",
            },
          ],
          error: null,
        }),
      ),
    });
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "1. Restart router" }] } }],
        }),
        { status: 200 },
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GEMINI_API_KEY;
  });

  function selfCheckRequest() {
    return new Request("http://localhost:3000/api/wiki/self-check", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.9" },
      body: JSON.stringify({ deskripsi: "laptop tidak bisa connect wifi" }),
    });
  }

  it("returns 429 when the per-IP search budget is spent", async () => {
    checkEndpointRateLimitMock.mockResolvedValueOnce(denied);

    const res = await selfCheckPost(selfCheckRequest());

    expect(res.status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("skips Gemini but still returns articles when the AI budget is spent", async () => {
    checkEndpointRateLimitMock
      .mockResolvedValueOnce(allowed)
      .mockResolvedValueOnce(denied);

    const res = await selfCheckPost(selfCheckRequest());
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.articles).toHaveLength(1);
    expect(body.aiSummary).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the API key in a header, never in the URL", async () => {
    checkEndpointRateLimitMock.mockResolvedValue(allowed);

    const res = await selfCheckPost(selfCheckRequest());
    const body = await res.json();

    expect(body.aiSummary).toBe("1. Restart router");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain("key=");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(
      "test-gemini-key",
    );
  });
});

describe("Cek Mandiri when the limiter backend is down", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "test-gemini-key";
    vi.stubGlobal("fetch", vi.fn());
    getFeatureFlagsMock.mockResolvedValue({ ai_self_check_enabled: true });
    createAdminClientMock.mockReturnValue({
      from: vi.fn(() =>
        chain({
          data: [{ id: "a1", judul: "Wifi", grup: "jaringan", masalah: "m", solusi: "s" }],
          error: null,
        }),
      ),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.GEMINI_API_KEY;
  });

  it("still serves articles but never calls Gemini", async () => {
    checkEndpointRateLimitMock.mockRejectedValue(new Error("fetch failed"));

    const res = await selfCheckPost(
      new Request("http://localhost:3000/api/wiki/self-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deskripsi: "laptop tidak bisa connect wifi" }),
      }),
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.articles).toHaveLength(1);
    expect(body.aiSummary).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});
