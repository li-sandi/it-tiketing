import { beforeEach, describe, expect, it, vi } from "vitest";

const upsert = vi.fn();
const from = vi.fn((table: string) => ({ table, upsert }));
const ticketsIn = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      if (table === "tickets") {
        // select().in().is().or().order().range() -> hasil query
        const chain = {
          in: () => chain,
          is: () => chain,
          or: () => chain,
          order: () => chain,
          range: () => ticketsIn(),
        };
        return { select: () => chain };
      }
      return from(table);
    },
    rpc: vi.fn(),
  }),
}));
vi.mock("@/lib/notifikasi", () => ({
  notifSlaAging: vi.fn(),
  notifyTicketRecipients: vi.fn(),
}));

import { catatHeartbeat } from "@/lib/cron-heartbeat";
import { GET as slaCheck } from "@/app/api/cron/sla-check/route";

function cronRequest(secret = "test-secret") {
  return new Request("http://localhost/api/cron/sla-check", {
    headers: { "x-cron-secret": secret },
  });
}

describe("cron heartbeat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = "test-secret";
    upsert.mockResolvedValue({ error: null });
  });

  it("records a success with terakhir_ok", async () => {
    await catatHeartbeat("sla-check");
    expect(from).toHaveBeenCalledWith("cron_heartbeats");
    const [row, options] = upsert.mock.calls[0];
    expect(row.job).toBe("sla-check");
    expect(row.terakhir_ok).toEqual(expect.any(String));
    expect(row).not.toHaveProperty("terakhir_error");
    expect(options).toEqual({ onConflict: "job" });
  });

  it("records a failure without touching terakhir_ok", async () => {
    await catatHeartbeat("auto-close", "x".repeat(900));
    const [row] = upsert.mock.calls[0];
    expect(row).not.toHaveProperty("terakhir_ok");
    expect(row.pesan_error).toHaveLength(500);
  });

  it("does not throw when the database write fails", async () => {
    upsert.mockResolvedValue({ error: { message: "down" } });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(catatHeartbeat("sla-check")).resolves.toBeUndefined();
    spy.mockRestore();
  });

  it("sla-check writes an ok heartbeat after a successful run", async () => {
    ticketsIn.mockResolvedValue({ data: [], error: null });
    const response = await slaCheck(cronRequest());
    expect(response.status).toBe(200);
    expect(upsert.mock.calls[0][0]).toMatchObject({ job: "sla-check" });
    expect(upsert.mock.calls[0][0].terakhir_ok).toEqual(expect.any(String));
  });

  it("sla-check writes an error heartbeat when the run fails", async () => {
    ticketsIn.mockResolvedValue({ data: null, error: { message: "boom" } });
    const response = await slaCheck(cronRequest());
    expect(response.status).toBe(500);
    expect(upsert.mock.calls[0][0].pesan_error).toContain("boom");
    expect(upsert.mock.calls[0][0]).not.toHaveProperty("terakhir_ok");
  });

  it("sla-check rejects a wrong secret without a heartbeat", async () => {
    const response = await slaCheck(cronRequest("wrong-secret"));
    expect(response.status).toBe(401);
    expect(upsert).not.toHaveBeenCalled();
  });
});
