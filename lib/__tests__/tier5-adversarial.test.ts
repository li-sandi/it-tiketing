import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  createClientMock,
  createAdminClientMock,
  revalidateTagMock,
  revalidatePathMock,
  checkEndpointRateLimitMock,
  encryptSecretMock,
  decryptSecretMock,
  dispatchUserNotificationMock,
  dispatchUsersNotificationMock,
  notifApprovalKeputusanMock,
  notifTiketDigabungMock,
  loadReportDataMock,
  getAssetsListMock,
} = vi.hoisted(() => ({
  createClientMock: vi.fn(),
  createAdminClientMock: vi.fn(),
  revalidateTagMock: vi.fn(),
  revalidatePathMock: vi.fn(),
  checkEndpointRateLimitMock: vi.fn(),
  encryptSecretMock: vi.fn((val: string) => `enc:${val}`),
  decryptSecretMock: vi.fn((val: string) => val.replace(/^enc:/, "")),
  dispatchUserNotificationMock: vi.fn(),
  dispatchUsersNotificationMock: vi.fn(),
  notifApprovalKeputusanMock: vi.fn(),
  notifTiketDigabungMock: vi.fn(),
  loadReportDataMock: vi.fn(),
  getAssetsListMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));

vi.mock("next/cache", () => ({
  revalidateTag: revalidateTagMock,
  revalidatePath: revalidatePathMock,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: createClientMock,
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: createAdminClientMock,
}));

vi.mock("@/lib/supabase/client", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/rate-limit", () => ({
  checkEndpointRateLimit: checkEndpointRateLimitMock,
  checkPublicTicketRateLimit: vi.fn(),
  resolveRateLimitNumbers: vi.fn(() => ({
    publicLimit: 20,
    emergencyLimit: 100,
    p0ClaimLimit: 3,
    windowMinutes: 15,
  })),
}));

vi.mock("@/lib/crypto", () => ({
  encryptSecret: encryptSecretMock,
  decryptSecret: decryptSecretMock,
}));

vi.mock("@/lib/in-app-notifications", () => ({
  dispatchUserNotification: dispatchUserNotificationMock,
  dispatchUsersNotification: dispatchUsersNotificationMock,
}));

vi.mock("@/lib/notifikasi", () => ({
  notifApprovalKeputusan: notifApprovalKeputusanMock,
  notifTiketDigabung: notifTiketDigabungMock,
}));

vi.mock("@/lib/laporan", () => ({
  loadReportData: loadReportDataMock,
}));

vi.mock("@/lib/data/assets", () => ({
  getAssetsList: getAssetsListMock,
}));

vi.mock("@/lib/web-push", () => ({
  getVapidPublicKey: vi.fn(() => "vapid-test-key"),
  isWebPushConfigured: vi.fn(() => true),
}));

import { POST as publicReplyPost } from "@/app/api/tiket/publik/[token]/reply/route";
import { POST as subscribePost } from "@/app/api/notifications/subscribe/route";
import { DELETE as wikiDelete, PATCH as wikiPatch } from "@/app/api/wiki/[id]/route";
import { GET as searchGet } from "@/app/api/search/route";
import { GET as laporanExportGet } from "@/app/api/laporan/export/route";
import { GET as assetHistoryGet } from "@/app/api/aset/[id]/history/route";
import { GET as assetLookupGet } from "@/app/api/aset/lookup/route";
import { GET as assetExportGet } from "@/app/api/aset/export/route";
import { POST as remoteCredsPost } from "@/app/api/tiket/remote-credentials/route";
import { POST as approvalPost } from "@/app/api/tiket/[id]/approval/route";
import { POST as mergePost } from "@/app/api/tiket/[id]/merge/route";
import { POST as remoteRevealPost } from "@/app/api/tiket/[id]/remote-reveal/route";
import {
  GET as commentsGet,
  POST as commentsPost,
} from "@/app/api/tiket/[id]/comments/route";
import {
  GET as notificationsGet,
  PATCH as notificationsPatch,
} from "@/app/api/notifications/route";
import { POST as restoreTicketsPost } from "@/app/api/stok/restore-tickets/route";
import {
  computeSlaByPriority,
  computeWorkloadMetrics,
  formatPeriodRange,
} from "@/lib/laporan-metrics";
import { validateImageFile } from "@/lib/image-validation";
import { getSafeNotificationHref } from "@/components/layout/NotificationBell";
import { getSafeLightboxHref } from "@/components/ui/ImageLightbox";

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";
const VALID_UUID_3 = "33333333-3333-4333-8333-333333333333";

const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const WEBP_BYTES = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

function mockRoleSupabase(peran: string, userId = VALID_UUID_1) {
  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: userId, email: `${peran}@example.com` } },
        error: null,
      }),
    },
    from: vi.fn((table: string) => {
      if (table === "users") {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: { id: userId, peran, nama: `Nama ${peran}` },
                error: null,
              }),
            }),
          }),
        };
      }
      throw new Error(`Unexpected supabase table: ${table}`);
    }),
  };
}

describe("Tier 5 White-Box Adversarial Hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkEndpointRateLimitMock.mockResolvedValue({
      success: true,
      limit: 30,
      remaining: 29,
      reset: Date.now() + 60_000,
    });
    encryptSecretMock.mockImplementation((val: string) => `enc:${val}`);
    decryptSecretMock.mockImplementation((val: string) => val.replace(/^enc:/, ""));
    notifApprovalKeputusanMock.mockResolvedValue(undefined);
    notifTiketDigabungMock.mockResolvedValue(undefined);
  });

  describe("1. POST /api/tiket/publik/[token]/reply atomicity, rate limit, & closed guard", () => {
    it("rolls back remote_credentials, Storage attachment, and attachments row on commentError", async () => {
      const storageRemoveMock = vi.fn().mockResolvedValue({ error: null });
      const attachmentDeleteEqMock = vi.fn().mockResolvedValue({ error: null });
      const credDeleteEqMock = vi.fn().mockResolvedValue({ error: null });

      createAdminClientMock.mockReturnValue({
        storage: {
          from: vi.fn(() => ({
            upload: vi.fn().mockResolvedValue({ error: null }),
            remove: storageRemoveMock,
          })),
        },
        from: vi.fn((table: string) => {
          if (table === "tickets") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      id: VALID_UUID_2,
                      nomor_tiket: "IT-2026-0100",
                      pembuat_nama: "Budi",
                      nomor_aset: null,
                      status: "menunggu_user",
                      it_id: VALID_UUID_3,
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (table === "attachments") {
            return {
              // Hitung kuota lampiran per tiket (lib/kuota-lampiran.ts).
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ count: 0, error: null }),
              }),
              insert: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: "att-1" },
                    error: null,
                  }),
                }),
              }),
              delete: vi.fn().mockReturnValue({ eq: attachmentDeleteEqMock }),
            };
          }
          if (table === "remote_credentials") {
            return {
              insert: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: "cred-1" },
                    error: null,
                  }),
                }),
              }),
              delete: vi.fn().mockReturnValue({ eq: credDeleteEqMock }),
            };
          }
          if (table === "ticket_comments") {
            return {
              insert: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: null,
                    error: { message: "comment insert failed" },
                  }),
                }),
              }),
            };
          }
          throw new Error(`Unexpected table: ${table}`);
        }),
      });

      const form = new FormData();
      form.set("isi", "Ini password terbaru saya");
      form.set("remoteApp", "anydesk");
      form.set("remoteId", "999888777");
      form.set("remotePassword", "Pass123!");
      form.set(
        "file",
        new File([PNG_BYTES], "screen.png", { type: "image/png" }),
      );

      const res = await publicReplyPost(
        new Request(`http://localhost:3000/api/tiket/publik/${VALID_UUID_1}/reply`, {
          method: "POST",
          headers: { Origin: "http://localhost:3000" },
          body: form,
        }),
        { params: Promise.resolve({ token: VALID_UUID_1 }) },
      );

      expect(res.status).toBe(500);
      expect(res.headers.get("cache-control")).toBe("no-store, private");
      expect(credDeleteEqMock).toHaveBeenCalledWith("id", "cred-1");
      expect(storageRemoveMock).toHaveBeenCalledTimes(1);
      expect(attachmentDeleteEqMock).toHaveBeenCalledWith("id", "att-1");
    });

    it("rolls back Storage attachment and attachments row on credError", async () => {
      const storageRemoveMock = vi.fn().mockResolvedValue({ error: null });
      const attachmentDeleteEqMock = vi.fn().mockResolvedValue({ error: null });

      createAdminClientMock.mockReturnValue({
        storage: {
          from: vi.fn(() => ({
            upload: vi.fn().mockResolvedValue({ error: null }),
            remove: storageRemoveMock,
          })),
        },
        from: vi.fn((table: string) => {
          if (table === "tickets") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      id: VALID_UUID_2,
                      nomor_tiket: "IT-2026-0101",
                      pembuat_nama: "Budi",
                      nomor_aset: null,
                      status: "diproses",
                      it_id: null,
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (table === "attachments") {
            return {
              // Hitung kuota lampiran per tiket (lib/kuota-lampiran.ts).
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ count: 0, error: null }),
              }),
              insert: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: "att-2" },
                    error: null,
                  }),
                }),
              }),
              delete: vi.fn().mockReturnValue({ eq: attachmentDeleteEqMock }),
            };
          }
          if (table === "remote_credentials") {
            return {
              insert: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: null,
                    error: { message: "cred insert failed" },
                  }),
                }),
              }),
            };
          }
          throw new Error(`Unexpected table: ${table}`);
        }),
      });

      const form = new FormData();
      form.set("remoteApp", "uv");
      form.set("remoteId", "112233");
      form.set("remotePassword", "Pass123!");
      form.set(
        "file",
        new File([PNG_BYTES], "uv.png", { type: "image/png" }),
      );

      const res = await publicReplyPost(
        new Request(`http://localhost:3000/api/tiket/publik/${VALID_UUID_1}/reply`, {
          method: "POST",
          headers: { Origin: "http://localhost:3000" },
          body: form,
        }),
        { params: Promise.resolve({ token: VALID_UUID_1 }) },
      );

      expect(res.status).toBe(500);
      expect(storageRemoveMock).toHaveBeenCalledTimes(1);
      expect(attachmentDeleteEqMock).toHaveBeenCalledWith("id", "att-2");
    });

    it("rolls back all artifacts including comment when statusUpdateError occurs and rejects closed or rate-limited requests", async () => {
      const storageUploadMock = vi.fn().mockResolvedValue({ error: null });
      const storageRemoveMock = vi.fn().mockResolvedValue({ error: null });
      const attachmentDeleteEqMock = vi.fn().mockResolvedValue({ error: null });
      const credDeleteEqMock = vi.fn().mockResolvedValue({ error: null });
      const commentDeleteEqMock = vi.fn().mockResolvedValue({ error: null });

      createAdminClientMock.mockReturnValue({
        storage: {
          from: vi.fn(() => ({
            upload: storageUploadMock,
            remove: storageRemoveMock,
          })),
        },
        from: vi.fn((table: string) => {
          if (table === "tickets") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      id: VALID_UUID_2,
                      nomor_tiket: "IT-2026-0102",
                      pembuat_nama: "Budi",
                      nomor_aset: null,
                      status: "menunggu_user",
                      it_id: null,
                    },
                    error: null,
                  }),
                }),
              }),
              update: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    select: vi.fn().mockReturnValue({
                      maybeSingle: vi.fn().mockResolvedValue({
                        data: null,
                        error: { message: "status update failed" },
                      }),
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === "attachments") {
            return {
              // Hitung kuota lampiran per tiket (lib/kuota-lampiran.ts).
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({ count: 0, error: null }),
              }),
              insert: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: "att-3" },
                    error: null,
                  }),
                }),
              }),
              delete: vi.fn().mockReturnValue({ eq: attachmentDeleteEqMock }),
            };
          }
          if (table === "remote_credentials") {
            return {
              insert: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: "cred-3" },
                    error: null,
                  }),
                }),
              }),
              delete: vi.fn().mockReturnValue({ eq: credDeleteEqMock }),
            };
          }
          if (table === "ticket_comments") {
            return {
              insert: vi.fn().mockReturnValue({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: {
                      id: "cmt-3",
                      penulis_nama: "Budi",
                      penulis_peran: "pelapor",
                      isi: "Balasan",
                      dibuat_pada: "2026-12-02T00:00:00Z",
                    },
                    error: null,
                  }),
                }),
              }),
              delete: vi.fn().mockReturnValue({ eq: commentDeleteEqMock }),
            };
          }
          throw new Error(`Unexpected table: ${table}`);
        }),
      });

      const form = new FormData();
      form.set("isi", "Balasan");
      form.set("remoteApp", "anydesk");
      form.set("remotePassword", "secret");
      form.set("file", new File([PNG_BYTES], "p.png", { type: "image/png" }));

      const statusFailRes = await publicReplyPost(
        new Request(`http://localhost:3000/api/tiket/publik/${VALID_UUID_1}/reply`, {
          method: "POST",
          headers: { Origin: "http://localhost:3000" },
          body: form,
        }),
        { params: Promise.resolve({ token: VALID_UUID_1 }) },
      );
      expect(statusFailRes.status).toBe(500);
      expect(commentDeleteEqMock).toHaveBeenCalledWith("id", "cmt-3");
      expect(credDeleteEqMock).toHaveBeenCalledWith("id", "cred-3");
      expect(storageRemoveMock).toHaveBeenCalledTimes(1);
      expect(attachmentDeleteEqMock).toHaveBeenCalledWith("id", "att-3");

      // Closed ticket returns 400 before uploads
      storageUploadMock.mockClear();
      createAdminClientMock.mockReturnValue({
        storage: { from: vi.fn(() => ({ upload: storageUploadMock })) },
        from: vi.fn(() => ({
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              maybeSingle: vi.fn().mockResolvedValue({
                data: {
                  id: VALID_UUID_2,
                  nomor_tiket: "IT-2026-0103",
                  pembuat_nama: "Budi",
                  nomor_aset: null,
                  status: "ditutup",
                  it_id: null,
                },
                error: null,
              }),
            }),
          }),
        })),
      });

      const closedRes = await publicReplyPost(
        new Request(`http://localhost:3000/api/tiket/publik/${VALID_UUID_1}/reply`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ isi: "Coba balas tiket ditutup" }),
        }),
        { params: Promise.resolve({ token: VALID_UUID_1 }) },
      );
      expect(closedRes.status).toBe(400);
      expect(storageUploadMock).not.toHaveBeenCalled();

      // Rate limited returns 429
      checkEndpointRateLimitMock.mockResolvedValueOnce({
        success: false,
        limit: 30,
        remaining: 0,
        reset: Date.now() + 60_000,
      });
      const rateRes = await publicReplyPost(
        new Request(`http://localhost:3000/api/tiket/publik/${VALID_UUID_1}/reply`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ isi: "Halo" }),
        }),
        { params: Promise.resolve({ token: VALID_UUID_1 }) },
      );
      expect(rateRes.status).toBe(429);
      expect(rateRes.headers.get("cache-control")).toBe("no-store, private");
      expect(rateRes.headers.get("retry-after")).toBeTruthy();
    });
  });

  describe("2. POST /api/notifications/subscribe admin upsert & origin guard", () => {
    it("uses createAdminClient after auth verification for shared-browser upsert and rejects bad origin", async () => {
      const badOriginRes = await subscribePost(
        new Request("http://localhost:3000/api/notifications/subscribe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "https://evil.example.com",
          },
          body: JSON.stringify({ endpoint: "https://push.example.com/1" }),
        }),
      );
      expect(badOriginRes.status).toBe(403);
      expect(badOriginRes.headers.get("cache-control")).toBe("no-store");

      const upsertMock = vi.fn().mockResolvedValue({ error: null });
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID_2 } },
          }),
        },
      });
      createAdminClientMock.mockReturnValue({
        from: vi.fn(() => ({ upsert: upsertMock })),
      });

      const okRes = await subscribePost(
        new Request("http://localhost:3000/api/notifications/subscribe", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({
            endpoint: "https://fcm.googleapis.com/fcm/send/shared-device",
            keys: { p256dh: "k1", auth: "a1" },
          }),
        }),
      );
      expect(okRes.status).toBe(200);
      expect(upsertMock).toHaveBeenCalledWith(
        {
          user_id: VALID_UUID_2,
          endpoint: "https://fcm.googleapis.com/fcm/send/shared-device",
          p256dh: "k1",
          auth: "a1",
        },
        { onConflict: "endpoint" },
      );
    });
  });

  describe("3. public/sw.js push & notificationclick security via node:vm", () => {
    function loadSwContext(origin = "https://app.example.com") {
      const listeners: Record<string, (event: unknown) => void> = {};
      const showNotification = vi.fn().mockResolvedValue(undefined);
      const openWindow = vi.fn().mockResolvedValue(undefined);
      const matchAll = vi.fn().mockResolvedValue([]);

      const sandbox = {
        URL,
        self: {
          location: { origin },
          registration: { showNotification },
          addEventListener: (name: string, fn: (event: unknown) => void) => {
            listeners[name] = fn;
          },
        },
        clients: {
          matchAll,
          openWindow,
        },
      };

      const swPath = path.resolve(process.cwd(), "public", "sw.js");
      const code = fs.readFileSync(swPath, "utf8");
      vm.runInNewContext(code, sandbox);

      return { listeners, showNotification, openWindow, matchAll };
    }

    it("handles null/primitive/array push JSON and rejects protocol-relative or external URLs", async () => {
      const { listeners, showNotification } = loadSwContext();

      for (const badPayload of [null, "string-payload", 42, ["arr"]]) {
        const waitPromises: Promise<unknown>[] = [];
        listeners.push({
          data: {
            json: () => badPayload,
            text: () => "fallback",
          },
          waitUntil: (p: Promise<unknown>) => waitPromises.push(p),
        });
        await Promise.all(waitPromises);
        expect(showNotification).toHaveBeenLastCalledWith(
          "IT Service Desk | Debito Jogja",
          expect.objectContaining({
            data: { url: "/dashboard" },
          }),
        );
      }

      for (const badUrl of [
        "//evil.example.com",
        "/\\evil.example.com",
        "https://evil.example.com/phish",
        "javascript:alert(1)",
      ]) {
        const waitPromises: Promise<unknown>[] = [];
        listeners.push({
          data: {
            json: () => ({ title: "P0", body: "Alert", url: badUrl }),
            text: () => "",
          },
          waitUntil: (p: Promise<unknown>) => waitPromises.push(p),
        });
        await Promise.all(waitPromises);
        expect(showNotification).toHaveBeenLastCalledWith(
          "P0",
          expect.objectContaining({
            data: { url: "/dashboard" },
          }),
        );
      }

      const validWait: Promise<unknown>[] = [];
      listeners.push({
        data: {
          json: () => ({ title: "Tiket", body: "Update", url: "/tiket/123" }),
          text: () => "",
        },
        waitUntil: (p: Promise<unknown>) => validWait.push(p),
      });
      await Promise.all(validWait);
      expect(showNotification).toHaveBeenLastCalledWith(
        "Tiket",
        expect.objectContaining({
          data: { url: "/tiket/123" },
        }),
      );
    });

    it("verifies exact client.url origin and rejects unsafe URLs on notificationclick", async () => {
      const { listeners, openWindow, matchAll } = loadSwContext(
        "https://app.example.com",
      );

      const spoofedClient = {
        url: "https://app.example.com.evil.com/spoof",
        navigate: vi.fn(),
        focus: vi.fn(),
      };
      matchAll.mockResolvedValueOnce([spoofedClient]);

      const waitPromises: Promise<unknown>[] = [];
      listeners.notificationclick({
        notification: {
          close: vi.fn(),
          data: { url: "//evil.example.com/steal" },
        },
        waitUntil: (p: Promise<unknown>) => waitPromises.push(p),
      });
      await Promise.all(waitPromises);

      expect(spoofedClient.navigate).not.toHaveBeenCalled();
      expect(spoofedClient.focus).not.toHaveBeenCalled();
      expect(openWindow).toHaveBeenCalledWith("/dashboard");

      const legitimateClient = {
        url: "https://app.example.com/antrian",
        navigate: vi.fn(),
        focus: vi.fn().mockResolvedValue(undefined),
      };
      matchAll.mockResolvedValueOnce([legitimateClient]);

      const waitValid: Promise<unknown>[] = [];
      listeners.notificationclick({
        notification: {
          close: vi.fn(),
          data: { url: "/tiket/999" },
        },
        waitUntil: (p: Promise<unknown>) => waitValid.push(p),
      });
      await Promise.all(waitValid);

      expect(legitimateClient.navigate).toHaveBeenCalledWith("/tiket/999");
      expect(legitimateClient.focus).toHaveBeenCalledTimes(1);
    });
  });

  describe("4. PATCH & DELETE /api/wiki/[id] validation & 404 handling", () => {
    it("validates category_id, is_internal, grup, empty payload, and returns 404 when missing", async () => {
      createClientMock.mockResolvedValue(mockRoleSupabase("it"));

      for (const badBody of [
        {},
        { category_id: "not-a-uuid" },
        { is_internal: "true" },
        { is_internal: null },
        { grup: "" },
        { grup: 123 },
      ]) {
        const res = await wikiPatch(
          new Request(`http://localhost:3000/api/wiki/${VALID_UUID_1}`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Origin: "http://localhost:3000",
            },
            body: JSON.stringify(badBody),
          }),
          { params: Promise.resolve({ id: VALID_UUID_1 }) },
        );
        expect(res.status).toBe(400);
        expect(res.headers.get("cache-control")).toBe("no-store");
      }

      const updateMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      });
      const deleteMock = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      });
      createAdminClientMock.mockReturnValue({
        from: vi.fn(() => ({ update: updateMock, delete: deleteMock })),
      });

      const patch404 = await wikiPatch(
        new Request(`http://localhost:3000/api/wiki/${VALID_UUID_1}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ category_id: VALID_UUID_2 }),
        }),
        { params: Promise.resolve({ id: VALID_UUID_1 }) },
      );
      expect(patch404.status).toBe(404);
      expect(patch404.headers.get("cache-control")).toBe("no-store");
      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({ category_id: VALID_UUID_2 }),
      );

      const delete404 = await wikiDelete(
        new Request(`http://localhost:3000/api/wiki/${VALID_UUID_1}`, {
          method: "DELETE",
          headers: { Origin: "http://localhost:3000" },
        }),
        { params: Promise.resolve({ id: VALID_UUID_1 }) },
      );
      expect(delete404.status).toBe(404);
      expect(delete404.headers.get("cache-control")).toBe("no-store");
    });
  });

  describe("5. GET /api/search sanitization, role scoping, & error handling", () => {
    it("strips _ and quotes, enforces user/ga/it scoping, and returns 500 on query error", async () => {
      const fromSpy = vi.fn();
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID_1 } },
            error: null,
          }),
        },
        from: fromSpy,
      });

      const emptyWildcardRes = await searchGet(
        new Request("http://localhost:3000/api/search?q=__%22"),
      );
      expect(emptyWildcardRes.status).toBe(200);
      expect(await emptyWildcardRes.json()).toEqual({
        tickets: [],
        assets: [],
        wiki: [],
      });
      expect(fromSpy).not.toHaveBeenCalled();

      // Role scoping verification for user vs ga vs it
      for (const role of ["user", "ga", "it"] as const) {
        const calls: Array<{ table: string; filters: string[] }> = [];
        createClientMock.mockResolvedValue({
          auth: {
            getUser: vi.fn().mockResolvedValue({
              data: { user: { id: VALID_UUID_1 } },
              error: null,
            }),
          },
          from: vi.fn((table: string) => {
            if (table === "users") {
              return {
                select: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: { peran: role },
                      error: null,
                    }),
                  }),
                }),
              };
            }
            const filters: string[] = [];
            calls.push({ table, filters });
            const builder: Record<string, unknown> = {
              select: vi.fn(() => builder),
              or: vi.fn((arg: string) => {
                filters.push(`or:${arg}`);
                return builder;
              }),
              eq: vi.fn((col: string, val: unknown) => {
                filters.push(`eq:${col}=${String(val)}`);
                return builder;
              }),
              order: vi.fn(() => builder),
              limit: vi.fn(() => builder),
              then: (
                onFulfilled?: (val: { data: unknown[]; error: null }) => unknown,
              ) => Promise.resolve({ data: [], error: null }).then(onFulfilled),
            };
            return builder;
          }),
        });

        const res = await searchGet(
          new Request("http://localhost:3000/api/search?q=vpn_test%22"),
        );
        expect(res.status).toBe(200);

        const ticketCall = calls.find((c) => c.table === "tickets");
        const assetCall = calls.find((c) => c.table === "assets");
        const wikiCall = calls.find((c) => c.table === "knowledge_articles");
        expect(ticketCall?.filters[0]).toContain("ilike.%vpntest%");
        if (role === "user") {
          expect(ticketCall?.filters).toContain(`eq:pembuat_id=${VALID_UUID_1}`);
          expect(assetCall).toBeUndefined();
          expect(wikiCall?.filters).toContain("eq:is_internal=false");
        } else if (role === "ga") {
          expect(ticketCall?.filters).toContain(
            `or:pembuat_id.eq.${VALID_UUID_1},approval_status.neq.tidak_perlu`,
          );
          expect(assetCall).toBeDefined();
          expect(wikiCall?.filters).toContain("eq:is_internal=false");
        } else {
          expect(assetCall).toBeDefined();
          expect(wikiCall?.filters).not.toContain("eq:is_internal=false");
        }
      }

      // Supabase error returns 500 no-store
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID_1 } },
            error: null,
          }),
        },
        from: vi.fn((table: string) => {
          if (table === "users") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: { peran: "it" },
                    error: null,
                  }),
                }),
              }),
            };
          }
          const builder: Record<string, unknown> = {
            select: vi.fn(() => builder),
            or: vi.fn(() => builder),
            eq: vi.fn(() => builder),
            order: vi.fn(() => builder),
            limit: vi.fn(() => builder),
            then: (
              onFulfilled?: (val: {
                data: null;
                error: { message: string };
              }) => unknown,
            ) =>
              Promise.resolve({
                data: null,
                error: { message: "db failure" },
              }).then(onFulfilled),
          };
          return builder;
        }),
      });

      const errRes = await searchGet(
        new Request("http://localhost:3000/api/search?q=printer"),
      );
      expect(errRes.status).toBe(500);
      expect(errRes.headers.get("cache-control")).toBe("no-store");
    });
  });

  describe("6. GET /api/laporan/export & lib/laporan-metrics resilience", () => {
    it("formats bulanan label with requested year, guards NaN timestamps, and handles export failure", async () => {
      const monthly = formatPeriodRange({
        periode: "bulanan",
        tahun: 2024,
        now: new Date("2026-11-26T10:00:00.000Z"),
      });
      expect(monthly.label).toContain("2024");
      expect(monthly.label).not.toContain("2026");

      const metrics = computeWorkloadMetrics(
        [
          {
            id: "1",
            nomor_tiket: "TKT-BAD",
            prioritas: "P1",
            status: "selesai",
            it_id: "it-1",
            category_id: "cat-1",
            poin_kesulitan: Number.NaN,
            rating: Number.NaN,
            dibuat_pada: "2026-11-26T01:00:00.000Z",
            diproses_pada: "not-a-timestamp",
            selesai_pada: "still-not-a-timestamp",
            sla_respon_batas: "bad",
            sla_resolusi_batas: "bad",
          },
        ],
        [{ id: "it-1", nama: "Andi" }],
      );
      expect(metrics.summary.rataResponMenit).toBeNull();
      expect(metrics.summary.rataResolusiMenit).toBeNull();
      expect(metrics.summary.slaPatuhPersen).toBeNull();
      expect(metrics.summary.rataRating).toBeNull();
      expect(metrics.summary.totalPoinKesulitan).toBe(0);

      const sla = computeSlaByPriority([
        {
          id: "1",
          nomor_tiket: "TKT-BAD",
          prioritas: "P0",
          status: "selesai",
          it_id: null,
          category_id: "cat-1",
          poin_kesulitan: null,
          rating: null,
          dibuat_pada: "2026-11-26T01:00:00.000Z",
          diproses_pada: null,
          selesai_pada: "bad-date",
          sla_respon_batas: null,
          sla_resolusi_batas: "2026-11-26T02:00:00.000Z",
        },
      ]);
      expect(sla[0]).toEqual({
        prioritas: "P0",
        total: 1,
        eligible: 0,
        patuh: 0,
        persen: null,
      });

      createClientMock.mockResolvedValue(mockRoleSupabase("it"));
      loadReportDataMock.mockRejectedValueOnce(new Error("Missing service role key"));
      const errRes = await laporanExportGet(
        new Request("http://localhost:3000/api/laporan/export?periode=bulanan&tahun=2024"),
      );
      expect(errRes.status).toBe(500);
      expect(errRes.headers.get("cache-control")).toBe("no-store");
      expect(await errRes.json()).toEqual({
        error: "Gagal mengekspor data laporan.",
      });

      loadReportDataMock.mockResolvedValueOnce({
        tickets: [
          {
            nomor_tiket: "=CMD()",
            prioritas: "P1",
            status: "selesai",
            poin_kesulitan: 3,
            rating: 5,
            dibuat_pada: "2026-11-26T01:00:00.000Z",
            diproses_pada: "2026-11-26T01:05:00.000Z",
            selesai_pada: "2026-11-26T01:30:00.000Z",
            sla_resolusi_batas: "2026-11-26T03:00:00.000Z",
          },
        ],
      });
      const csvRes = await laporanExportGet(
        new Request("http://localhost:3000/api/laporan/export?periode=bulanan&tahun=2024"),
      );
      expect(csvRes.status).toBe(200);
      expect(csvRes.headers.get("cache-control")).toBe("no-store");
      const csvText = await csvRes.text();
      expect(csvText).toContain("'=CMD()");
    });
  });

  describe("7. GET /api/aset/[id]/history, /api/aset/lookup, & /api/aset/export", () => {
    it("escapes % _ \\ in ilike asset lookups and exports formula-safe asset CSV", async () => {
      createClientMock.mockResolvedValue(mockRoleSupabase("ga"));
      const historyIlikeMock = vi.fn().mockReturnValue({
        order: vi.fn().mockReturnValue({
          limit: vi.fn().mockResolvedValue({ data: [], error: null }),
        }),
      });
      createAdminClientMock.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "assets") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      id: VALID_UUID_1,
                      nomor_aset: "PC_01\\50%",
                      nama_perangkat: "PC Uji",
                      tipe: "pc",
                      ram_gb: 8,
                      pemegang_nama: "Budi",
                      status: "aktif",
                    },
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
                  order: vi.fn().mockReturnValue({
                    limit: vi.fn().mockResolvedValue({ data: [], error: null }),
                  }),
                }),
                ilike: historyIlikeMock,
              }),
            };
          }
          throw new Error(`Unexpected table: ${table}`);
        }),
      });

      const historyRes = await assetHistoryGet(
        new Request(`http://localhost:3000/api/aset/${VALID_UUID_1}/history`),
        { params: Promise.resolve({ id: VALID_UUID_1 }) },
      );
      expect(historyRes.status).toBe(200);
      expect(historyIlikeMock).toHaveBeenCalledWith("nomor_aset", "PC\\_01\\\\50\\%");

      const lookupIlikeMock = vi.fn().mockReturnValue({
        maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
      });
      createAdminClientMock.mockReturnValue({
        from: vi.fn(() => ({
          select: vi.fn().mockReturnValue({
            ilike: lookupIlikeMock,
          }),
        })),
      });

      const lookupRes = await assetLookupGet(
        new Request("http://localhost:3000/api/aset/lookup?nomorAset=DJ%25_01"),
      );
      expect(lookupRes.status).toBe(200);
      expect(lookupIlikeMock).toHaveBeenCalledWith("nomor_aset", "DJ\\%\\_01");

      // /api/aset/export auth & formula-safe CSV
      createClientMock.mockResolvedValue(mockRoleSupabase("user"));
      const export403 = await assetExportGet();
      expect(export403.status).toBe(403);
      expect(export403.headers.get("cache-control")).toBe("no-store");

      createClientMock.mockResolvedValue(mockRoleSupabase("ga"));
      getAssetsListMock.mockResolvedValueOnce([
        {
          nomor_aset: "=EVIL",
          nama_perangkat: "Laptop",
          tipe: "laptop",
          ram_gb: 16,
          sites: { nama: "Debito Jogja" },
          pemegang_nama: "+Budi",
          anydesk_id: null,
          uv_id: null,
          status: "aktif",
        },
      ]);
      const export200 = await assetExportGet();
      expect(export200.status).toBe(200);
      expect(export200.headers.get("cache-control")).toBe("no-store");
      const csv = await export200.text();
      expect(csv).toContain("'=EVIL");
      expect(csv).toContain("'+Budi");
    });
  });

  describe("8. Ticket remote-credentials, approval concurrency, merge, reveal, comments, & notifications", () => {
    it("rejects closed tickets and empty payloads on POST /api/tiket/remote-credentials", async () => {
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID_1 } },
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
                    nomor_tiket: "IT-2026-0050",
                    nomor_aset: null,
                    status: "ditutup",
                    it_id: null,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        })),
      });

      const closedRes = await remoteCredsPost(
        new Request("http://localhost:3000/api/tiket/remote-credentials", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({
            ticketId: VALID_UUID_2,
            anydeskId: "123456",
          }),
        }),
      );
      expect(closedRes.status).toBe(400);
      expect(closedRes.headers.get("cache-control")).toBe("no-store");

      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID_1 } },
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
                    nomor_tiket: "IT-2026-0050",
                    nomor_aset: null,
                    status: "diproses",
                    it_id: null,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        })),
      });
      createAdminClientMock.mockReturnValue({ from: vi.fn() });

      const emptyRes = await remoteCredsPost(
        new Request("http://localhost:3000/api/tiket/remote-credentials", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ ticketId: VALID_UUID_2 }),
        }),
      );
      expect(emptyRes.status).toBe(400);
      expect(emptyRes.headers.get("cache-control")).toBe("no-store");
    });

    it("returns 409 on concurrent approval decision without duplicate events or notifications", async () => {
      createClientMock.mockResolvedValue(mockRoleSupabase("ga"));
      const eventsInsertMock = vi.fn();

      createAdminClientMock.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "tickets") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: { id: VALID_UUID_2, approval_status: "menunggu" },
                    error: null,
                  }),
                }),
              }),
              update: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    select: vi.fn().mockReturnValue({
                      maybeSingle: vi.fn().mockResolvedValue({
                        data: null,
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            };
          }
          if (table === "ticket_events") {
            return { insert: eventsInsertMock };
          }
          throw new Error(`Unexpected table: ${table}`);
        }),
      });

      const res = await approvalPost(
        new Request(`http://localhost:3000/api/tiket/${VALID_UUID_2}/approval`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ keputusan: "disetujui" }),
        }),
        { params: Promise.resolve({ id: VALID_UUID_2 }) },
      );

      expect(res.status).toBe(409);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(eventsInsertMock).not.toHaveBeenCalled();
      expect(notifApprovalKeputusanMock).not.toHaveBeenCalled();
    });

    it("enforces role checks, self-merge guard, remote-reveal expiry, comments isolation, and notifications API", async () => {
      // merge: user role rejected
      createClientMock.mockResolvedValue(mockRoleSupabase("user"));
      const merge403 = await mergePost(
        new Request(`http://localhost:3000/api/tiket/${VALID_UUID_1}/merge`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ childIds: [VALID_UUID_2] }),
        }),
        { params: Promise.resolve({ id: VALID_UUID_1 }) },
      );
      expect(merge403.status).toBe(403);

      // merge: self-only childIds rejected with 400
      createClientMock.mockResolvedValue(mockRoleSupabase("it"));
      const mergeSelf400 = await mergePost(
        new Request(`http://localhost:3000/api/tiket/${VALID_UUID_1}/merge`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ childIds: [VALID_UUID_1] }),
        }),
        { params: Promise.resolve({ id: VALID_UUID_1 }) },
      );
      expect(mergeSelf400.status).toBe(400);

      // remote-reveal: unassigned IT rejected with 403; assigned IT gets null on closed ticket
      createClientMock.mockResolvedValue(mockRoleSupabase("it", VALID_UUID_1));
      createAdminClientMock.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "tickets") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: { id: VALID_UUID_2, it_id: VALID_UUID_3, status: "diproses" },
                    error: null,
                  }),
                }),
              }),
            };
          }
          throw new Error(`Unexpected table: ${table}`);
        }),
      });
      const reveal403 = await remoteRevealPost(
        new Request(`http://localhost:3000/api/tiket/${VALID_UUID_2}/remote-reveal`, {
          method: "POST",
          headers: { Origin: "http://localhost:3000" },
        }),
        { params: Promise.resolve({ id: VALID_UUID_2 }) },
      );
      expect(reveal403.status).toBe(403);

      const auditInsertMock = vi.fn().mockResolvedValue({ error: null });
      createAdminClientMock.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "tickets") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: { id: VALID_UUID_2, it_id: VALID_UUID_1, status: "selesai" },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (table === "remote_credentials") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockResolvedValue({
                  data: [
                    {
                      id: "rc-1",
                      aplikasi: "anydesk",
                      remote_id: "12345",
                      password_terenkripsi: "enc:secret",
                      kedaluwarsa_pada: new Date(Date.now() + 60_000).toISOString(),
                    },
                  ],
                  error: null,
                }),
              }),
            };
          }
          if (table === "attachments") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    order: vi.fn().mockResolvedValue({ data: [], error: null }),
                  }),
                }),
              }),
            };
          }
          if (table === "ticket_events") {
            return { insert: auditInsertMock };
          }
          throw new Error(`Unexpected table: ${table}`);
        }),
      });
      const revealClosed = await remoteRevealPost(
        new Request(`http://localhost:3000/api/tiket/${VALID_UUID_2}/remote-reveal`, {
          method: "POST",
          headers: { Origin: "http://localhost:3000" },
        }),
        { params: Promise.resolve({ id: VALID_UUID_2 }) },
      );
      expect(revealClosed.status).toBe(200);
      const revealJson = (await revealClosed.json()) as {
        credentials: Array<{ password: string | null; expired: boolean }>;
      };
      expect(revealJson.credentials[0]).toMatchObject({
        password: null,
        expired: true,
      });
      expect(auditInsertMock).toHaveBeenCalledTimes(1);

      // GET & POST /api/tiket/[id]/comments: user forces is_internal = false
      const eqFilters: Array<[string, unknown]> = [];
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID_1, email: "u@example.com" } },
            error: null,
          }),
        },
        from: vi.fn((table: string) => {
          if (table === "users") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: { id: VALID_UUID_1, nama: "User", peran: "user" },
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
                      id: VALID_UUID_2,
                      nomor_tiket: "IT-1",
                      pembuat_id: VALID_UUID_1,
                      it_id: null,
                      status: "diproses",
                      approval_status: "tidak_perlu",
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (table === "ticket_comments") {
            const builder: Record<string, unknown> = {
              select: vi.fn(() => builder),
              eq: vi.fn((c: string, v: unknown) => {
                eqFilters.push([c, v]);
                return builder;
              }),
              order: vi.fn(() => builder),
              insert: vi.fn((row: Record<string, unknown>) => ({
                select: vi.fn().mockReturnValue({
                  single: vi.fn().mockResolvedValue({
                    data: { id: "c-1", ...row },
                    error: null,
                  }),
                }),
              })),
              then: (onFulfilled?: (v: { data: unknown[]; error: null }) => unknown) =>
                Promise.resolve({ data: [], error: null }).then(onFulfilled),
            };
            return builder;
          }
          throw new Error(`Unexpected table: ${table}`);
        }),
      });
      createAdminClientMock.mockReturnValue({
        from: vi.fn(() => ({ insert: vi.fn().mockResolvedValue({ error: null }) })),
      });

      const getCmtRes = await commentsGet(
        new Request(`http://localhost:3000/api/tiket/${VALID_UUID_2}/comments`),
        { params: Promise.resolve({ id: VALID_UUID_2 }) },
      );
      expect(getCmtRes.status).toBe(200);
      expect(eqFilters).toContainEqual(["is_internal", false]);

      const postCmtRes = await commentsPost(
        new Request(`http://localhost:3000/api/tiket/${VALID_UUID_2}/comments`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ isi: "Pesan", isInternal: true }),
        }),
        { params: Promise.resolve({ id: VALID_UUID_2 }) },
      );
      expect(postCmtRes.status).toBe(201);
      const postCmtJson = (await postCmtRes.json()) as {
        comment: { is_internal: boolean };
      };
      expect(postCmtJson.comment.is_internal).toBe(false);

      // GET / PATCH /api/notifications
      createClientMock.mockResolvedValue({
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: { user: { id: VALID_UUID_1 } },
            error: null,
          }),
        },
        from: vi.fn(() => ({
          select: vi.fn((_cols: string, opts?: { head?: boolean }) => {
            if (opts?.head) {
              return {
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockResolvedValue({ count: 1, error: null }),
                }),
              };
            }
            return {
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockReturnValue({
                  limit: vi.fn().mockResolvedValue({ data: [], error: null }),
                }),
              }),
            };
          }),
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ error: null }),
            }),
          }),
        })),
      });
      const notifGetRes = await notificationsGet();
      expect(notifGetRes.status).toBe(200);
      expect(notifGetRes.headers.get("cache-control")).toBe("no-store");

      const notifBadIdRes = await notificationsPatch(
        new Request("http://localhost:3000/api/notifications", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ id: "bad-id" }),
        }),
      );
      expect(notifBadIdRes.status).toBe(400);

      const notifOkPatch = await notificationsPatch(
        new Request("http://localhost:3000/api/notifications", {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ markAll: true }),
        }),
      );
      expect(notifOkPatch.status).toBe(200);
    });
  });

  describe("9. POST /api/stok/restore-tickets bounds & 409 mismatch", () => {
    it("rejects >100 ticketIds with 400 and returns 409 when explicit ticketIds match 0 restorable rows", async () => {
      createClientMock.mockResolvedValue(mockRoleSupabase("ga"));
      const tooManyIds = Array.from({ length: 101 }, () => VALID_UUID_1);

      const res400 = await restoreTicketsPost(
        new Request("http://localhost:3000/api/stok/restore-tickets", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ stockKode: "ram", ticketIds: tooManyIds }),
        }),
      );
      expect(res400.status).toBe(400);
      expect(res400.headers.get("cache-control")).toBe("no-store");

      createAdminClientMock.mockReturnValue({
        from: vi.fn((table: string) => {
          if (table === "inventory_stocks") {
            return {
              select: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: {
                      kode: "ram",
                      nama: "RAM 8GB",
                      jumlah_stok: 2,
                      satuan: "unit",
                    },
                    error: null,
                  }),
                }),
              }),
            };
          }
          if (table === "tickets") {
            return {
              update: vi.fn().mockReturnValue({
                eq: vi.fn().mockReturnValue({
                  eq: vi.fn().mockReturnValue({
                    in: vi.fn().mockReturnValue({
                      select: vi.fn().mockResolvedValue({ data: [], error: null }),
                    }),
                  }),
                }),
              }),
            };
          }
          throw new Error(`Unexpected table: ${table}`);
        }),
      });

      const res409 = await restoreTicketsPost(
        new Request("http://localhost:3000/api/stok/restore-tickets", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ stockKode: "ram", ticketIds: [VALID_UUID_2] }),
        }),
      );
      expect(res409.status).toBe(409);
      expect(res409.headers.get("cache-control")).toBe("no-store");
    });
  });

  describe("10. image-validation magic-byte fallback & NotificationBell / ImageLightbox URL safety", () => {
    it("accepts valid PNG/JPEG/WebP with empty file.type and rejects mismatched non-empty MIME types", async () => {
      const pngEmptyMime = await validateImageFile(
        new File([PNG_BYTES], "screen.png", { type: "" }),
      );
      expect(pngEmptyMime.ok).toBe(true);

      const jpegEmptyMime = await validateImageFile(
        new File([JPEG_BYTES], "photo.jpg", { type: "" }),
      );
      expect(jpegEmptyMime.ok).toBe(true);

      const webpEmptyMime = await validateImageFile(
        new File([WEBP_BYTES], "img.webp", { type: "" }),
      );
      expect(webpEmptyMime.ok).toBe(true);

      const textWithPngBytes = await validateImageFile(
        new File([PNG_BYTES], "spoof.txt", { type: "text/plain" }),
      );
      expect(textWithPngBytes.ok).toBe(false);

      const jpegWithPngBytes = await validateImageFile(
        new File([PNG_BYTES], "spoof.jpg", { type: "image/jpeg" }),
      );
      expect(jpegWithPngBytes.ok).toBe(false);
    });

    it("sanitizes NotificationBell tautan and ImageLightbox src/href against open redirects and SVG XSS", () => {
      expect(getSafeNotificationHref("/tiket/123")).toBe("/tiket/123");
      expect(getSafeNotificationHref("//evil.example.com")).toBe("/dashboard");
      expect(getSafeNotificationHref("/\\evil.example.com")).toBe("/dashboard");
      expect(getSafeNotificationHref("https://evil.example.com")).toBe("/dashboard");
      expect(getSafeNotificationHref("javascript:alert(1)")).toBe("/dashboard");

      expect(getSafeLightboxHref("/api/file/1")).toBe("/api/file/1");
      expect(getSafeLightboxHref("https://cdn.example.com/a.png")).toBe(
        "https://cdn.example.com/a.png",
      );
      expect(getSafeLightboxHref("blob:http://localhost:3000/123")).toBe(
        "blob:http://localhost:3000/123",
      );
      expect(getSafeLightboxHref("data:image/png;base64,AAAA")).toBe(
        "data:image/png;base64,AAAA",
      );
      expect(
        getSafeLightboxHref("data:image/svg+xml;utf8,<svg onload=alert(1)/>"),
      ).toBeNull();
      expect(getSafeLightboxHref("javascript:alert(1)")).toBeNull();
      expect(getSafeLightboxHref("//evil.example.com/a.png")).toBeNull();
    });
  });
});
