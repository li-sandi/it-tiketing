import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const {
  createClientMock,
  createAdminClientMock,
  revalidateTagMock,
  revalidatePathMock,
  requireAuthUserMock,
  dispatchUserNotificationMock,
  dispatchUsersNotificationMock,
  encryptSecretMock,
} = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  createAdminClientMock: vi.fn(),
  revalidateTagMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  requireAuthUserMock: vi.fn(),
  dispatchUserNotificationMock: vi.fn(),
  dispatchUsersNotificationMock: vi.fn(),
  encryptSecretMock: vi.fn((val: string) => `enc:${val}`),
}));

vi.mock("server-only", () => ({}));

vi.mock("next/cache", () => ({
  revalidateTag: revalidateTagMock,
  revalidatePath: revalidatePathMock,
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: createAdminClientMock,
}));

vi.mock("@/lib/auth", () => ({
  requireAuthUser: requireAuthUserMock,
}));

vi.mock("@/lib/in-app-notifications", () => ({
  dispatchUserNotification: dispatchUserNotificationMock,
  dispatchUsersNotification: dispatchUsersNotificationMock,
}));

vi.mock("@/lib/crypto", () => ({
  encryptSecret: encryptSecretMock,
}));

vi.mock("@/lib/web-push", () => ({
  getVapidPublicKey: vi.fn(() => "vapid-test-key"),
  isWebPushConfigured: vi.fn(() => true),
}));

vi.mock("@/lib/notifikasi", () => ({
  notifTiketSelesai: vi.fn(),
}));

vi.mock("@/lib/remote-cleanup", () => ({
  purgeRemoteScreenshots: vi.fn().mockResolvedValue(undefined),
}));

import { POST as subscribePost } from "@/app/api/notifications/subscribe/route";
import { PATCH as asetPatch } from "@/app/api/aset/[id]/route";
import { POST as restoreTicketsPost } from "@/app/api/stok/restore-tickets/route";
import { POST as stokAdjustPost } from "@/app/api/stok/adjust/route";
import { GET as wikiGet, POST as wikiPost } from "@/app/api/wiki/route";
import { PATCH as wikiPatch } from "@/app/api/wiki/[id]/route";
import { POST as remoteCredsPost } from "@/app/api/tiket/remote-credentials/route";
import { POST as lampiranPost } from "@/app/api/tiket/lampiran/route";
import { changeTicketStatus } from "@/app/(app)/tiket/[id]/actions";

const VALID_UUID = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";

function mockRoleSupabase(peran: string, userId = VALID_UUID) {
  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: userId, email: "staff@example.com" } },
        error: null,
      }),
    },
    from: vi.fn((table: string) => {
      if (table === "users") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { peran, nama: "Staff Uji" },
                error: null,
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected table: ${table}`);
    }),
  };
}

describe("M6 backend P0/P1 fixes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("POST /api/notifications/subscribe", () => {
    it("rejects dangerous/invalid endpoint URLs and malformed keys with 400 no-store", async () => {
      const upsertMock = vi.fn().mockResolvedValue({ error: null });
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID } },
          }),
        },
      });
      createAdminClientMock.mockReturnValue({
        from: vi.fn(() => ({ upsert: upsertMock })),
      });

      const badEndpoints = [
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "vbscript:msgbox(1)",
        "file:///etc/passwd",
        "not-a-valid-url",
        "http://evil.example.com/push",
        "browser-notification:javascript:alert(1)",
        "browser-notification:http://evil.example.com:1733000000000",
        "browser-notification:http://evil.example.com",
      ];

      for (const endpoint of badEndpoints) {
        const res = await subscribePost(
          new Request("http://localhost:3000/api/notifications/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint }),
          }),
        );
        expect(res.status, `Expected 400 for endpoint ${endpoint}`).toBe(400);
        expect(res.headers.get("cache-control")).toBe("no-store");
      }

      const badKeysPayloads = [
        { endpoint: "https://push.example.com/sub", keys: ["bad"] },
        { endpoint: "https://push.example.com/sub", keys: null },
        {
          endpoint: "https://push.example.com/sub",
          keys: { p256dh: "   ", auth: "ok" },
        },
        { endpoint: "https://push.example.com/sub", p256dh: 123, auth: "ok" },
      ];

      for (const payload of badKeysPayloads) {
        const res = await subscribePost(
          new Request("http://localhost:3000/api/notifications/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }),
        );
        expect(res.status).toBe(400);
        expect(res.headers.get("cache-control")).toBe("no-store");
      }

      expect(upsertMock).not.toHaveBeenCalled();
    });

    it("supports nested keys, flat keys, and browser-notification fallback", async () => {
      const upsertMock = vi.fn().mockResolvedValue({ error: null });
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID } },
          }),
        },
      });
      createAdminClientMock.mockReturnValue({
        from: vi.fn(() => ({ upsert: upsertMock })),
      });

      const nestedRes = await subscribePost(
        new Request("http://localhost:3000/api/notifications/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: "https://fcm.googleapis.com/fcm/send/abc",
            keys: { p256dh: "nested-p256dh", auth: "nested-auth" },
          }),
        }),
      );
      expect(nestedRes.status).toBe(200);
      expect(upsertMock).toHaveBeenLastCalledWith(
        {
          user_id: VALID_UUID,
          endpoint: "https://fcm.googleapis.com/fcm/send/abc",
          p256dh: "nested-p256dh",
          auth: "nested-auth",
        },
        { onConflict: "endpoint" },
      );

      const fallbackRes = await subscribePost(
        new Request("http://localhost:3000/api/notifications/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: "browser-notification:https://it.example.com:1733000000000",
          }),
        }),
      );
      expect(fallbackRes.status).toBe(200);
      expect(upsertMock).toHaveBeenLastCalledWith(
        {
          user_id: VALID_UUID,
          endpoint: "browser-notification:https://it.example.com:1733000000000",
          p256dh: "browser-local",
          auth: "browser-local",
        },
        { onConflict: "endpoint" },
      );

      const localhostRes = await subscribePost(
        new Request("http://localhost:3000/api/notifications/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            endpoint: "http://localhost:3000/push-sub",
            p256dh: "flat-p256dh",
            auth: "flat-auth",
          }),
        }),
      );
      expect(localhostRes.status).toBe(200);
      expect(upsertMock).toHaveBeenLastCalledWith(
        {
          user_id: VALID_UUID,
          endpoint: "http://localhost:3000/push-sub",
          p256dh: "flat-p256dh",
          auth: "flat-auth",
        },
        { onConflict: "endpoint" },
      );
    });
  });

  describe("PATCH /api/aset/[id]", () => {
    it("preserves 403 unauthenticated status and rejects invalid tipe/status/nama_perangkat with 400", async () => {
      createClientMock.mockResolvedValue({
        auth: { getUser: vi.fn().mockResolvedValue({ data: { user: null } }) },
      });
      const unauthRes = await asetPatch(
        new Request(`http://localhost:3000/api/aset/${VALID_UUID}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tipe: "laptop" }),
        }),
        { params: Promise.resolve({ id: VALID_UUID }) },
      );
      expect(unauthRes.status).toBe(403);
      expect(unauthRes.headers.get("cache-control")).toBe("no-store");

      createClientMock.mockResolvedValue(mockRoleSupabase("ga"));
      const updateMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null }),
      });
      createAdminClientMock.mockReturnValue({
        from: vi.fn(() => ({ update: updateMock })),
      });

      for (const badBody of [
        [],
        { tipe: "spaceship" },
        { tipe: 123 },
        { status: "destroyed" },
        { status: null },
        { nama_perangkat: "   " },
      ]) {
        const res = await asetPatch(
          new Request(`http://localhost:3000/api/aset/${VALID_UUID}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(badBody),
          }),
          { params: Promise.resolve({ id: VALID_UUID }) },
        );
        expect(res.status).toBe(400);
        expect(res.headers.get("cache-control")).toBe("no-store");
      }
      expect(updateMock).not.toHaveBeenCalled();

      const validRes = await asetPatch(
        new Request(`http://localhost:3000/api/aset/${VALID_UUID}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nama_perangkat: "Laptop ThinkPad X1",
            tipe: "laptop",
            status: "perbaikan",
          }),
        }),
        { params: Promise.resolve({ id: VALID_UUID }) },
      );
      expect(validRes.status).toBe(200);
      expect(revalidateTagMock).toHaveBeenCalledWith("assets", { expire: 0 });
    });
  });

  describe("POST /api/stok/restore-tickets & POST /api/stok/adjust", () => {
    it("rejects empty or invalid ticketIds on restore-tickets with 400", async () => {
      createClientMock.mockResolvedValue(mockRoleSupabase("ga"));

      for (const badTicketIds of [[], ["not-a-uuid"], [VALID_UUID, "bad"], "str"]) {
        const res = await restoreTicketsPost(
          new Request("http://localhost:3000/api/stok/restore-tickets", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ stockKode: "ram", ticketIds: badTicketIds }),
          }),
        );
        expect(res.status).toBe(400);
        expect(res.headers.get("cache-control")).toBe("no-store");
      }
      expect(createAdminClientMock).not.toHaveBeenCalled();
    });

    it("rejects fractional delta and non-UUID ticketId on stok/adjust before RPC", async () => {
      const rpcMock = vi.fn().mockResolvedValue({
        data: {
          movement_id: VALID_UUID,
          kode: "ram",
          nama: "RAM 8GB",
          satuan: "unit",
          stok_sebelum: 1,
          stok_sesudah: 3,
          stok_minimum: 2,
        },
        error: null,
      });
      createClientMock.mockResolvedValue({
        ...mockRoleSupabase("ga"),
        rpc: rpcMock,
      });

      for (const badBody of [
        { kode: "ram", delta: 1.5, jenis: "masuk" },
        { kode: "ram", delta: 0.5, jenis: "masuk" },
        { kode: "ram", delta: "2", jenis: "masuk" },
        { kode: "ram", delta: 1, jenis: "masuk", ticketId: "not-a-uuid" },
        { kode: "ram", delta: 1, jenis: "masuk", ticketId: 12345 },
      ]) {
        const res = await stokAdjustPost(
          new NextRequest("http://localhost:3000/api/stok/adjust", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(badBody),
          }),
        );
        expect(res.status).toBe(400);
        expect(res.headers.get("cache-control")).toBe("no-store");
      }
      expect(rpcMock).not.toHaveBeenCalled();

      const okRes = await stokAdjustPost(
        new NextRequest("http://localhost:3000/api/stok/adjust", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kode: "ram",
            delta: 2,
            jenis: "masuk",
            ticketId: VALID_UUID_2,
          }),
        }),
      );
      expect(okRes.status).toBe(200);
      expect(rpcMock).toHaveBeenCalledWith(
        "adjust_inventory_stock",
        expect.objectContaining({
          p_delta: 2,
          p_ticket_id: VALID_UUID_2,
        }),
      );
    });
  });

  describe("GET/POST /api/wiki & PATCH /api/wiki/[id]", () => {
    it("includes is_internal in GET select, validates UUIDs on POST, and enforces status/max-lengths on PATCH", async () => {
      const selectMock = vi.fn().mockReturnValue({
        order: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      });
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: { id: VALID_UUID } } }),
        },
        from: vi.fn(() => ({ select: selectMock })),
      });

      const getRes = await wikiGet(new Request("http://localhost:3000/api/wiki"));
      expect(getRes.status).toBe(200);
      expect(selectMock).toHaveBeenCalledWith(
        expect.stringContaining("is_internal"),
      );

      createClientMock.mockResolvedValue(mockRoleSupabase("it"));
      for (const badPost of [
        {
          judul: "Panduan WiFi",
          masalah: "Koneksi sering putus.",
          solusi: "Restart adapter jaringan.",
          category_id: "bukan-uuid",
        },
        {
          judul: "Panduan WiFi",
          masalah: "Koneksi sering putus.",
          solusi: "Restart adapter jaringan.",
          sumber_ticket_id: "bukan-uuid",
        },
        {
          judul: "Panduan WiFi",
          masalah: "Koneksi sering putus.",
          solusi: "Restart adapter jaringan.",
          status: "archived",
        },
        {
          judul: "Panduan WiFi",
          masalah: "Koneksi sering putus.",
          solusi: "Restart adapter jaringan.",
          status: 123,
        },
      ]) {
        const res = await wikiPost(
          new Request("http://localhost:3000/api/wiki", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(badPost),
          }),
        );
        expect(res.status).toBe(400);
        expect(res.headers.get("cache-control")).toBe("no-store");
      }

      for (const badPatch of [
        { status: "archived" },
        { judul: "x".repeat(201) },
        { masalah: "x".repeat(5001) },
        { solusi: "x".repeat(10001) },
      ]) {
        const res = await wikiPatch(
          new Request(`http://localhost:3000/api/wiki/${VALID_UUID}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(badPatch),
          }),
          { params: Promise.resolve({ id: VALID_UUID }) },
        );
        expect(res.status).toBe(400);
        expect(res.headers.get("cache-control")).toBe("no-store");
      }
      expect(createAdminClientMock).not.toHaveBeenCalled();
    });
  });

  describe("remote-credentials, lampiran, and actions.ts hardening", () => {
    it("returns 500 JSON no-store when createAdminClient throws on lampiran and remote-credentials", async () => {
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID, email: "user@example.com" } },
            error: null,
          }),
        },
        from: vi.fn(() => ({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: VALID_UUID_2,
                    nomor_tiket: "IT-2026-0001",
                    nomor_aset: null,
                    status: "menunggu_user",
                    it_id: null,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        })),
      });
      createAdminClientMock.mockImplementation(() => {
        throw new Error("Missing service role key");
      });

      const remoteRes = await remoteCredsPost(
        new Request("http://localhost:3000/api/tiket/remote-credentials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticketId: VALID_UUID_2,
            anydeskId: "123456789",
            anydeskPassword: "secret",
          }),
        }),
      );
      expect(remoteRes.status).toBe(500);
      expect(remoteRes.headers.get("cache-control")).toBe("no-store");

      const pngBytes = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      ]);
      const formData = new FormData();
      formData.append("ticketId", VALID_UUID_2);
      formData.append(
        "file",
        new File([pngBytes], "screen.png", { type: "image/png" }),
      );
      const lampiranRes = await lampiranPost(
        new Request("http://localhost:3000/api/tiket/lampiran", {
          method: "POST",
          body: formData,
        }),
      );
      expect(lampiranRes.status).toBe(500);
      expect(lampiranRes.headers.get("cache-control")).toBe("no-store");
    });

    it("remote-credentials notifies active IT users when resuming unassigned menunggu_user ticket", async () => {
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID, email: "pelapor@example.com" } },
            error: null,
          }),
        },
        from: vi.fn(() => ({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: {
                    id: VALID_UUID_2,
                    nomor_tiket: "IT-2026-0002",
                    nomor_aset: null,
                    status: "menunggu_user",
                    it_id: null,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        })),
      });

      createAdminClientMock.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "remote_credentials") {
            return { insert: vi.fn().mockResolvedValue({ error: null }) };
          }
          if (table === "tickets") {
            return {
              update: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    select: vi.fn().mockReturnValue({
                      maybeSingle: vi.fn().mockResolvedValue({
                        data: { id: VALID_UUID_2 },
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === "ticket_comments" || table === "ticket_events") {
            return { insert: vi.fn().mockResolvedValue({ error: null }) };
          }
          if (table === "users") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({
                  data: [{ id: "it-1", telegram_id: "1001" }],
                  error: null,
                }),
              }),
            };
          }
          throw new Error(`Unexpected admin table: ${table}`);
        }),
      });

      const res = await remoteCredsPost(
        new Request("http://localhost:3000/api/tiket/remote-credentials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticketId: VALID_UUID_2,
            anydeskId: "123456789",
            anydeskPassword: "new-password",
          }),
        }),
      );
      expect(res.status).toBe(200);
      const json = (await res.json()) as { resumedToDiproses?: boolean };
      expect(json.resumedToDiproses).toBe(true);
      expect(dispatchUsersNotificationMock).toHaveBeenCalledWith([
        expect.objectContaining({
          userId: "it-1",
          ticketId: VALID_UUID_2,
          jenis: "ticket_resumed",
          telegramId: "1001",
        }),
      ]);
    });

    it("changeTicketStatus surfaces ticket_comments insert error as a warning", async () => {
      requireAuthUserMock.mockResolvedValue({
        user: { id: "it-1" },
        supabase: {
          from: vi.fn((table: string) => {
            if (table === "users") {
              return {
                select: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: { peran: "it", nama: "Petugas IT" },
                      error: null,
                    }),
                  }),
                }),
              };
            }
            if (table === "tickets") {
              return {
                select: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: {
                        id: VALID_UUID,
                        nomor_tiket: "IT-2026-0099",
                        pembuat_id: null,
                        it_id: "it-1",
                        status: "diproses",
                        diproses_pada: "2026-12-01T00:00:00.000Z",
                      },
                      error: null,
                    }),
                  }),
                }),
                update: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    eq: vi.fn().mockReturnValue({
                      eq: vi.fn().mockReturnValue({
                        select: vi.fn().mockReturnValue({
                          maybeSingle: vi.fn().mockResolvedValue({
                            data: { id: VALID_UUID },
                            error: null,
                          }),
                        }),
                      }),
                    }),
                  }),
                }),
              };
            }
            if (table === "ticket_comments") {
              return {
                insert: vi.fn().mockResolvedValue({
                  error: { message: "comment rls failure" },
                }),
              };
            }
            if (table === "ticket_events") {
              return {
                insert: vi.fn().mockResolvedValue({ error: null }),
              };
            }
            throw new Error(`Unexpected table: ${table}`);
          }),
        },
      });

      const res = await changeTicketStatus(
        VALID_UUID,
        "menunggu_user",
        undefined,
        { reason: "Mohon kirim password AnyDesk terbaru." },
      );
      expect(res.error).toBeUndefined();
      expect(res.notice).toContain("comment rls failure");
    });
  });
});
