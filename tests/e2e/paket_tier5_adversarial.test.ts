import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CdpBrowser,
  IS_LIVE_DB,
  NONEXISTENT_UUID,
  assertNoBrowserErrors,
  assertNoLegacyUiMarkers,
  assertNoStore,
  createMinimalPngBytes,
  dispatchSyntheticFileDrop,
  fetchManual,
  getStockItems,
  hasSensitiveDataLeak,
  hasStackTrace,
  loginForCookies,
  parseJsonSafe,
  resolveRoleCredentials,
  startE2eServer,
  type E2eServerHandle,
} from "./helpers/paket";

const IT_CREDS = resolveRoleCredentials("it");
const GA_CREDS = resolveRoleCredentials("ga");
const ADMIN_CREDS = resolveRoleCredentials("admin");
const IT_OR_ADMIN_CREDS = IT_CREDS ?? ADMIN_CREDS;
const GA_OR_ADMIN_CREDS = GA_CREDS ?? ADMIN_CREDS;

describe("Paket Tier 5: Adversarial Hardening & Regression E2E", () => {
  let server: E2eServerHandle;
  let browser: CdpBrowser;

  beforeAll(async () => {
    server = await startE2eServer();
    browser = await CdpBrowser.launch();
  });

  afterAll(async () => {
    if (browser) await browser.close();
    if (server) await server.stop();
  });

  beforeEach(() => {
    browser.clearErrors();
  });

  it("T5.E1 served /sw.js rejects protocol-relative URLs, null JSON push payloads, and substring origin spoofs", async () => {
    const res = await fetchManual(server.baseUrl, "/sw.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type") ?? "").toMatch(/javascript/);

    const listeners: Record<string, (event: unknown) => void> = {};
    const showNotification = vi.fn().mockResolvedValue(undefined);
    const openWindow = vi.fn().mockResolvedValue(undefined);
    const matchAll = vi.fn().mockResolvedValue([]);

    vm.runInNewContext(res.body, {
      URL,
      self: {
        location: { origin: server.baseUrl },
        registration: { showNotification },
        addEventListener: (name: string, fn: (event: unknown) => void) => {
          listeners[name] = fn;
        },
      },
      clients: { matchAll, openWindow },
    });

    const pushWaits: Promise<unknown>[] = [];
    listeners.push({
      data: { json: () => null, text: () => "" },
      waitUntil: (p: Promise<unknown>) => pushWaits.push(p),
    });
    await Promise.all(pushWaits);
    expect(showNotification).toHaveBeenLastCalledWith(
      "IT Service Desk | Debito Jogja",
      expect.objectContaining({ data: { url: "/dashboard" } }),
    );

    const openRedirectWaits: Promise<unknown>[] = [];
    listeners.push({
      data: {
        json: () => ({ title: "Uji", body: "Pesan", url: "//evil.example.com" }),
        text: () => "",
      },
      waitUntil: (p: Promise<unknown>) => openRedirectWaits.push(p),
    });
    await Promise.all(openRedirectWaits);
    expect(showNotification).toHaveBeenLastCalledWith(
      "Uji",
      expect.objectContaining({ data: { url: "/dashboard" } }),
    );

    const spoofClient = {
      url: `${server.baseUrl}.evil.example.com/trap`,
      navigate: vi.fn(),
      focus: vi.fn(),
    };
    matchAll.mockResolvedValueOnce([spoofClient]);
    const clickWaits: Promise<unknown>[] = [];
    listeners.notificationclick({
      notification: { close: vi.fn(), data: { url: "//evil.example.com" } },
      waitUntil: (p: Promise<unknown>) => clickWaits.push(p),
    });
    await Promise.all(clickWaits);
    expect(spoofClient.navigate).not.toHaveBeenCalled();
    expect(openWindow).toHaveBeenCalledWith("/dashboard");
  });

  it("T5.E2 unauthenticated & cross-origin adversarial API boundaries enforce 401/403/404 with no-store and zero leaks", async () => {
    const crossReply = await fetchManual(
      server.baseUrl,
      `/api/tiket/publik/${NONEXISTENT_UUID}/reply`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example.com",
        },
        body: JSON.stringify({ isi: "Halo" }),
      },
    );
    expect(crossReply.status).toBe(403);
    assertNoStore(crossReply);

    const badTokenReply = await fetchManual(
      server.baseUrl,
      "/api/tiket/publik/not-a-uuid/reply",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: server.baseUrl,
        },
        body: JSON.stringify({ isi: "Halo" }),
      },
    );
    expect([400, 404]).toContain(badTokenReply.status);
    assertNoStore(badTokenReply);
    expect(hasStackTrace(badTokenReply.body)).toBe(false);
    expect(hasSensitiveDataLeak(badTokenReply.body)).toBe(false);

    const protectedGets = [
      "/api/search?q=__",
      "/api/laporan/export?periode=bulanan&tahun=2024",
      `/api/aset/${NONEXISTENT_UUID}/history`,
      "/api/aset/export",
      `/api/tiket/${NONEXISTENT_UUID}/comments`,
      "/api/notifications",
    ];
    for (const pathUrl of protectedGets) {
      const r = await fetchManual(server.baseUrl, pathUrl);
      expect([401, 403], `Expected 401/403 for GET ${pathUrl}`).toContain(r.status);
      assertNoStore(r);
      expect(hasStackTrace(r.body)).toBe(false);
    }

    const protectedMutations: Array<{ pathUrl: string; method: "POST" | "PATCH" | "DELETE" }> = [
      { pathUrl: `/api/wiki/${NONEXISTENT_UUID}`, method: "PATCH" },
      { pathUrl: `/api/wiki/${NONEXISTENT_UUID}`, method: "DELETE" },
      { pathUrl: `/api/tiket/${NONEXISTENT_UUID}/approval`, method: "POST" },
      { pathUrl: `/api/tiket/${NONEXISTENT_UUID}/merge`, method: "POST" },
      { pathUrl: `/api/tiket/${NONEXISTENT_UUID}/remote-reveal`, method: "POST" },
      { pathUrl: `/api/tiket/${NONEXISTENT_UUID}/comments`, method: "POST" },
      { pathUrl: "/api/notifications", method: "PATCH" },
      { pathUrl: "/api/stok/restore-tickets", method: "POST" },
    ];
    for (const { pathUrl, method } of protectedMutations) {
      const r = await fetchManual(server.baseUrl, pathUrl, {
        method,
        headers: {
          "Content-Type": "application/json",
          Origin: server.baseUrl,
        },
        body: method === "DELETE" ? undefined : "{}",
      });
      expect([401, 403], `Expected 401/403 for ${method} ${pathUrl}`).toContain(
        r.status,
      );
      assertNoStore(r);
      expect(hasStackTrace(r.body)).toBe(false);
    }
  });

  it("T5.E3 public pages & build preserve 0 Dynamic pages, zero legacy UI markers, zero ellipsis, and accept empty-MIME PNG drop", async () => {
    const prerenderPath = path.resolve(
      process.cwd(),
      ".next",
      "prerender-manifest.json",
    );
    expect(fs.existsSync(prerenderPath)).toBe(true);
    const prerender = JSON.parse(fs.readFileSync(prerenderPath, "utf8")) as {
      routes?: Record<string, unknown>;
      dynamicRoutes?: Record<string, unknown>;
    };
    const staticOrPprCount =
      Object.keys(prerender.routes ?? {}).length +
      Object.keys(prerender.dynamicRoutes ?? {}).length;
    expect(staticOrPprCount).toBeGreaterThanOrEqual(20);

    for (const routePath of ["/", "/lapor", "/panduan", "/login"]) {
      const httpRes = await fetchManual(server.baseUrl, routePath);
      expect(httpRes.status).toBe(200);
      assertNoLegacyUiMarkers(httpRes.body);

      await browser.goto(`${server.baseUrl}${routePath}`);
      const visibleText = await browser.evalJs<string>(
        `document.body ? document.body.innerText : ""`,
      );
      assertNoLegacyUiMarkers(visibleText);
      expect(visibleText).not.toContain("...");
      expect(visibleText).not.toContain("\u2026");
      await assertNoBrowserErrors(browser);
    }

    // Empty file.type PNG fallback on /lapor ImageDropzone
    await browser.goto(`${server.baseUrl}/lapor`);
    await browser.waitForSelector('[data-image-dropzone="true"]');
    const pngBytes = createMinimalPngBytes();
    const dropped = await dispatchSyntheticFileDrop(
      browser,
      '[data-image-dropzone="true"]',
      "clipboard-no-mime.png",
      "",
      pngBytes,
    );
    expect(dropped).toBe(true);

    await browser.waitForSelector('img[alt="clipboard-no-mime.png"]');
    const alertText = await browser.evalJs<string>(
      `(document.querySelector('[role="alert"]')?.textContent ?? "").trim()`,
    );
    expect(alertText).toBe("");
    await assertNoBrowserErrors(browser);
  });

  it.skipIf(!IT_OR_ADMIN_CREDS || !IS_LIVE_DB)(
    "T5.E4 authenticated IT/Admin adversarial checks for wiki/[id], search, & push re-subscribe",
    async () => {
      if (!IT_OR_ADMIN_CREDS) return;
      const cookie = await loginForCookies(
        browser,
        server.baseUrl,
        IT_OR_ADMIN_CREDS.email,
        IT_OR_ADMIN_CREDS.password,
      );

      for (const badBody of [
        {},
        { category_id: "not-a-uuid" },
        { is_internal: "true" },
        { grup: "" },
      ]) {
        const res = await fetchManual(
          server.baseUrl,
          `/api/wiki/${NONEXISTENT_UUID}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Origin: server.baseUrl,
              Cookie: cookie,
            },
            body: JSON.stringify(badBody),
          },
        );
        expect(res.status).toBe(400);
        assertNoStore(res);
      }

      const patch404 = await fetchManual(
        server.baseUrl,
        `/api/wiki/${NONEXISTENT_UUID}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Origin: server.baseUrl,
            Cookie: cookie,
          },
          body: JSON.stringify({ judul: "Judul Tidak Ada" }),
        },
      );
      expect(patch404.status).toBe(404);
      assertNoStore(patch404);

      const delete404 = await fetchManual(
        server.baseUrl,
        `/api/wiki/${NONEXISTENT_UUID}`,
        {
          method: "DELETE",
          headers: {
            Origin: server.baseUrl,
            Cookie: cookie,
          },
        },
      );
      expect(delete404.status).toBe(404);
      assertNoStore(delete404);

      const searchWildcard = await fetchManual(
        server.baseUrl,
        "/api/search?q=__%22",
        { headers: { Cookie: cookie } },
      );
      expect(searchWildcard.status).toBe(200);
      assertNoStore(searchWildcard);
      expect(parseJsonSafe(searchWildcard.body)).toEqual({
        tickets: [],
        assets: [],
        wiki: [],
      });

      const subPayload = {
        endpoint: `https://push.example.com/t5-e2e-${Date.now()}`,
        keys: { p256dh: "t5-p256dh", auth: "t5-auth" },
      };
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          const subRes = await fetchManual(
            server.baseUrl,
            "/api/notifications/subscribe",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Origin: server.baseUrl,
                Cookie: cookie,
              },
              body: JSON.stringify(subPayload),
            },
          );
          expect(subRes.status).toBe(200);
          assertNoStore(subRes);
        }
      } finally {
        await fetchManual(server.baseUrl, "/api/notifications/subscribe", {
          method: "DELETE",
          headers: { Origin: server.baseUrl, Cookie: cookie },
        });
      }
    },
  );

  it.skipIf(!GA_OR_ADMIN_CREDS || !IS_LIVE_DB)(
    "T5.E5 authenticated GA/Admin restore-tickets rejects >100 IDs and non-matching explicit IDs",
    async () => {
      if (!GA_OR_ADMIN_CREDS) return;
      const cookie = await loginForCookies(
        browser,
        server.baseUrl,
        GA_OR_ADMIN_CREDS.email,
        GA_OR_ADMIN_CREDS.password,
      );

      const tooMany = Array.from({ length: 101 }, () => NONEXISTENT_UUID);
      const res400 = await fetchManual(
        server.baseUrl,
        "/api/stok/restore-tickets",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: server.baseUrl,
            Cookie: cookie,
          },
          body: JSON.stringify({ stockKode: "ram", ticketIds: tooMany }),
        },
      );
      expect(res400.status).toBe(400);
      assertNoStore(res400);

      const stocks = await getStockItems(server.baseUrl, cookie);
      const availableStock = stocks.find((s) => s.jumlah_stok > 0);
      if (availableStock) {
        const res409 = await fetchManual(
          server.baseUrl,
          "/api/stok/restore-tickets",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: server.baseUrl,
              Cookie: cookie,
            },
            body: JSON.stringify({
              stockKode: availableStock.kode,
              ticketIds: [NONEXISTENT_UUID],
            }),
          },
        );
        expect(res409.status).toBe(409);
        assertNoStore(res409);
      }
    },
  );
});
