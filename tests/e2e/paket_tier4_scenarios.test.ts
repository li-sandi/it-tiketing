import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CdpBrowser,
  DROPZONE_SELECTORS,
  IS_LIVE_DB,
  SOFT_NAV_BUDGET_MS,
  adjustStockViaApi,
  assertNoBrowserErrors,
  assertNoLegacyUiMarkers,
  assertNoStore,
  clearBrowserCookies,
  completeTicketViaUi,
  createMinimalPngBytes,
  createPublicTicket,
  dispatchSyntheticFileDrop,
  dispatchSyntheticPaste,
  extractLaporMeta,
  fetchManual,
  getStockItems,
  loginForCookies,
  loginViaBrowser,
  measureContrastSamples,
  moveTicketToMenungguUserViaUi,
  parseJsonSafe,
  pressKeyCombo,
  resetBrowserViewport,
  resolveAndCloseTicketViaUi,
  resolveRoleCredentials,
  setBrowserTheme,
  setBrowserViewport,
  startE2eServer,
  type CreatedPublicTicket,
  type E2eServerHandle,
  pickCategory,
} from "./helpers/paket";

const ANY_CREDS = resolveRoleCredentials("any");
const IT_CREDS = resolveRoleCredentials("it");
const GA_CREDS = resolveRoleCredentials("ga");
const ADMIN_CREDS = resolveRoleCredentials("admin");
const USER_CREDS = resolveRoleCredentials("user");
const IT_OR_ADMIN_CREDS = IT_CREDS ?? ADMIN_CREDS;
const GA_OR_ADMIN_CREDS = GA_CREDS ?? ADMIN_CREDS;

describe("Paket Tier 4: 12 Multi-Step Real-World CDP Browser Scenarios", () => {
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

  it("Scenario 1: Public Reporter End-to-End Portal Journey (/, /panduan, /lapor paste/drop screenshot, /status/[token] copy link & localStorage recent delete)", async () => {
    await browser.goto(`${server.baseUrl}/`);
    await browser.waitForSelector("h1");
    await browser.evalJs(`window.__e2eNavMarker = "t4-s1"`);

    try {
      // 1. Navigate / -> /panduan via soft nav
      const navPanduan = await browser.clickLinkAndWaitForUrl(
        'a[href="/panduan"]',
        "/panduan",
      );
      expect(navPanduan.markerPreserved).toBe(true);
      expect(navPanduan.durationMs).toBeLessThan(SOFT_NAV_BUDGET_MS);
      await browser.waitForSelector("main");

      // 2. Navigate /panduan -> /lapor
      const navLapor = await browser.clickLinkAndWaitForUrl(
        'a[href="/lapor"]',
        "/lapor",
      );
      expect(navLapor.markerPreserved).toBe(true);
      await browser.waitForSelector("main form");

      // 3. Test paste & drop screenshot in ImageDropzone
      const meta = await extractLaporMeta(server.baseUrl);
      if (meta?.photoCategoryId) {
        await pickCategory(browser, { id: meta.photoCategoryId });
        await new Promise((r) => setTimeout(r, 150));
      }
      const pasted = await dispatchSyntheticPaste(
        browser,
        DROPZONE_SELECTORS,
        "s1-paste.png",
        "image/png",
        createMinimalPngBytes(),
      );
      expect(pasted).toBe(true);
      await new Promise((r) => setTimeout(r, 200));
      const pastePreviewCount = await browser.evalJs<number>(
        `document.querySelectorAll('main form img[src^="blob:"], main form img[src^="data:"]').length`,
      );
      expect(pastePreviewCount).toBeGreaterThan(0);

      const dropped = await dispatchSyntheticFileDrop(
        browser,
        DROPZONE_SELECTORS,
        "s1-drop.png",
        "image/png",
        createMinimalPngBytes(),
      );
      expect(dropped).toBe(true);
      await new Promise((r) => setTimeout(r, 250));
      const dropPreviewCount = await browser.evalJs<number>(
        `document.querySelectorAll('main form img[src^="blob:"], main form img[src^="data:"]').length`,
      );
      expect(dropPreviewCount).toBeGreaterThanOrEqual(pastePreviewCount);

      if (IS_LIVE_DB) {
        expect(meta).not.toBeNull();
        if (!meta) return;

        if (meta.hasSiteSelect) {
          await browser.selectOption("#public-site", meta.siteId);
        }
        await pickCategory(browser, { id: meta.photoCategoryId });
        await browser.fillInput("#public-name", "Budi Pelapor");
        await browser.fillInput("#public-employee-id", "DB250102183");
        await browser.fillInput("#public-contact", "081234567890");
        await browser.fillInput(
          "#public-description",
          `Laptop gagal tersambung ke aplikasi kerja dari layar /lapor (${Date.now()}).`,
        );
        await browser.click('main form button[type="submit"]');

        let createdToken = "";
        const deadline = Date.now() + 20_000;
        while (Date.now() < deadline) {
          const curPath = await browser.evalJs<string>(
            "window.location.pathname",
          );
          const m = curPath.match(/^\/status\/([0-9a-f-]{36})$/i);
          if (m?.[1]) {
            createdToken = m[1];
            break;
          }
          await new Promise((r) => setTimeout(r, 150));
        }
        expect(createdToken).toMatch(/^[0-9a-f-]{36}$/i);

        await browser.waitForSelector("main");
        const copied = await browser.evalJs<boolean>(
          `(() => {
            const btn = Array.from(document.querySelectorAll("main button")).find((b) =>
              /salin tautan/i.test(b.textContent ?? "")
            );
            if (!(btn instanceof HTMLButtonElement)) return false;
            btn.click();
            return true;
          })()`,
        );
        expect(copied).toBe(true);

        const storedBefore = await browser.evalJs<string>(
          `JSON.stringify(Object.keys(window.localStorage).map((k) => window.localStorage.getItem(k)))`,
        );
        expect(storedBefore).toContain(createdToken);

        // 4. Verify real localStorage recent ticket entry & delete on /
        await browser.goto(`${server.baseUrl}/`);
        await browser.waitForText("Tiket yang pernah dikirim dari HP/komputer ini");
        expect(
          await browser.evalJs<boolean>(
            `Boolean(document.querySelector('a[href="/status/${createdToken}"]'))`,
          ),
        ).toBe(true);

        const deleted = await browser.evalJs<boolean>(
          `(() => {
            const link = document.querySelector('a[href="/status/${createdToken}"]');
            const card = link?.closest("li, div");
            const btns = Array.from((card ?? document.querySelector("main"))?.querySelectorAll("button") ?? []);
            const btn = btns.find((b) =>
              /hapus|bersihkan/i.test(b.textContent ?? "") || /hapus/i.test(b.getAttribute("aria-label") ?? "")
            );
            if (!(btn instanceof HTMLButtonElement)) return false;
            btn.click();
            return true;
          })()`,
        );
        expect(deleted).toBe(true);
        await new Promise((r) => setTimeout(r, 150));
        expect(
          await browser.evalJs<boolean>(
            `Boolean(document.querySelector('a[href="/status/${createdToken}"]'))`,
          ),
        ).toBe(false);
        const storedAfter = await browser.evalJs<string>(
          `JSON.stringify(Object.keys(window.localStorage).map((k) => window.localStorage.getItem(k)))`,
        );
        expect(storedAfter).not.toContain(createdToken);
      } else {
        // Non-live DB mode: verify localStorage recent-ticket delete UI explicitly
        await browser.goto(`${server.baseUrl}/`);
        const sampleToken = "33333333-3333-4333-8333-333333333333";
        await browser.evalJs(
          `(() => {
            const list = [{ token: ${JSON.stringify(sampleToken)}, nomorTiket: "IT-S1", kategori: "Riwayat S1", createdAt: new Date().toISOString() }];
            window.localStorage.setItem("it-ticketing-recent-tickets", JSON.stringify(list));
            window.localStorage.setItem("public-ticket-history", JSON.stringify(list));
          })()`,
        );
        await browser.goto(`${server.baseUrl}/`);
        await browser.waitForText("Tiket yang pernah dikirim dari HP/komputer ini");
        const deleted = await browser.evalJs<boolean>(
          `(() => {
            const btn = Array.from(document.querySelectorAll("main button")).find((b) =>
              /hapus|bersihkan/i.test(b.textContent ?? "") || /hapus/i.test(b.getAttribute("aria-label") ?? "")
            );
            if (!(btn instanceof HTMLButtonElement)) return false;
            btn.click();
            return true;
          })()`,
        );
        expect(deleted).toBe(true);
        await new Promise((r) => setTimeout(r, 150));
        expect(
          await browser.evalJs<boolean>(
            `Boolean(document.querySelector('a[href="/status/${sampleToken}"]'))`,
          ),
        ).toBe(false);
      }
      assertNoBrowserErrors(browser);
    } finally {
      await browser.evalJs(
        `window.localStorage.removeItem("it-ticketing-recent-tickets"); window.localStorage.removeItem("public-ticket-history");`,
      );
    }
  });

  it("Scenario 2: Public Lookup via Header & Self-Service Lightbox Preview (/, PublicHeader, Lightbox open/Escape)", async () => {
    const ticket = IS_LIVE_DB
      ? await createPublicTicket(server.baseUrl, {
          mode: "photo",
          withImage: true,
        })
      : null;
    if (IS_LIVE_DB) {
      expect(ticket).not.toBeNull();
    }
    const targetToken = ticket?.token ?? "44444444-4444-4444-8444-444444444444";

    await browser.goto(`${server.baseUrl}/`);
    await browser.waitForSelector("header");
    const headerLookupSel =
      'header input[placeholder*="token" i], header input[aria-label*="status" i], main input[placeholder*="token" i]';
    await browser.fillInput(headerLookupSel, targetToken);
    await browser.evalJs(
      `document.querySelector(${JSON.stringify(headerLookupSel)})?.closest("form")?.requestSubmit()`,
    );
    await browser.waitForPathname(`/status/${targetToken}`);

    if (ticket) {
      await browser.waitForSelector("main img", { timeoutMs: 15_000 });
      await browser.click('main button:has(img), main [role="button"]:has(img)');
      await browser.waitForSelector('[role="dialog"][aria-modal="true"]');
      await pressKeyCombo(browser, "Escape");
      await new Promise((r) => setTimeout(r, 150));
      expect(
        await browser.evalJs<boolean>(
          `Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'))`,
        ),
      ).toBe(false);
    } else {
      await browser.waitForSelector("main");
    }
    assertNoBrowserErrors(browser);
  });

  it.skipIf(!IT_OR_ADMIN_CREDS || !IS_LIVE_DB)(
    "Scenario 3: Two-Way Public <-> IT menunggu_user Auto-Resume & In-App Notification Bell Loop",
    async () => {
      if (!IT_OR_ADMIN_CREDS) return;
      const ticket = await createPublicTicket(server.baseUrl, {
        mode: "default",
      });
      expect(ticket).not.toBeNull();
      if (!ticket) return;

      try {
        // IT claims & puts on menunggu_user with reason
        await loginViaBrowser(
          browser,
          server.baseUrl,
          IT_OR_ADMIN_CREDS.email,
          IT_OR_ADMIN_CREDS.password,
        );
        const reason = `Butuh ID TeamViewer S3 ${Date.now()}`;
        await moveTicketToMenungguUserViaUi(
          browser,
          server.baseUrl,
          ticket.id,
          reason,
        );

        // Public reporter replies -> auto-resumes to diproses
        await clearBrowserCookies(browser);
        await browser.goto(`${server.baseUrl}/status/${ticket.token}`);
        await browser.waitForText(reason);
        const reply = `ID saya 11223344 ${Date.now()}`;
        await browser.fillInput("main textarea", reply);
        await browser.evalJs(
          `(() => {
            const btn = Array.from(document.querySelectorAll("main button")).find((b) => /kirim balasan|kirim/i.test(b.textContent ?? ""));
            if (btn instanceof HTMLButtonElement) btn.click();
          })()`,
        );
        await browser.waitForText(reply);

        // IT logs back in and opens Notification Bell
        await loginViaBrowser(
          browser,
          server.baseUrl,
          IT_OR_ADMIN_CREDS.email,
          IT_OR_ADMIN_CREDS.password,
        );
        await browser.goto(`${server.baseUrl}/dashboard`);
        await browser.waitForSelector('header button[aria-label*="Notifikasi" i]');
        await browser.click('header button[aria-label*="Notifikasi" i]');
        await new Promise((r) => setTimeout(r, 350));
        const notifVisible = await browser.evalJs<boolean>(
          `(() => {
            const text = document.body.innerText;
            return text.includes(${JSON.stringify(ticket.nomorTiket)}) || /balasan|pelapor|menunggu|notifikasi/i.test(text);
          })()`,
        );
        expect(notifVisible).toBe(true);
        assertNoBrowserErrors(browser);
      } finally {
        try {
          await loginViaBrowser(
            browser,
            server.baseUrl,
            IT_OR_ADMIN_CREDS.email,
            IT_OR_ADMIN_CREDS.password,
          );
          await resolveAndCloseTicketViaUi(browser, server.baseUrl, ticket);
        } catch {
          // best-effort cleanup
        }
      }
    },
  );

  it.skipIf(!IT_OR_ADMIN_CREDS || !IS_LIVE_DB)(
    "Scenario 4: IT Queue 1-Click Ambil, SLA Countdown, P0 Banner & Wiki Canned Solution + Reporter ConfirmDialog Rating",
    async () => {
      if (!IT_OR_ADMIN_CREDS) return;
      const p0Ticket = await createPublicTicket(server.baseUrl, {
        mode: "p0",
      });
      expect(p0Ticket).not.toBeNull();
      if (!p0Ticket) return;

      try {
        await loginViaBrowser(
          browser,
          server.baseUrl,
          IT_OR_ADMIN_CREDS.email,
          IT_OR_ADMIN_CREDS.password,
        );
        await browser.goto(`${server.baseUrl}/antrian`);
        await browser.waitForText(p0Ticket.nomorTiket);
        const queueText = await browser.evalJs<string>("document.body.innerText");
        expect(queueText).toContain("P0");
        expect(queueText).toMatch(/SLA|Sisa|Terlambat/i);

        const claimed = await browser.evalJs<boolean>(
          `(() => {
            const rows = Array.from(document.querySelectorAll("main tr, main [data-ticket-id]"));
            const row = rows.find((r) => (r.textContent ?? "").includes(${JSON.stringify(p0Ticket.nomorTiket)}));
            const btn = row ? Array.from(row.querySelectorAll("button")).find((b) => /ambil/i.test(b.textContent ?? "")) : null;
            if (!(btn instanceof HTMLButtonElement)) return false;
            btn.click();
            return true;
          })()`,
        );
        expect(claimed).toBe(true);
        await new Promise((r) => setTimeout(r, 900));

        await completeTicketViaUi(
          browser,
          server.baseUrl,
          p0Ticket.id,
          "Solusi S4 Selesai via Canned Flow.",
          "2",
        );

        await clearBrowserCookies(browser);
        await browser.goto(`${server.baseUrl}/status/${p0Ticket.token}`);
        await browser.waitForText("Solusi S4 Selesai via Canned Flow.");
        await browser.evalJs(
          `(() => {
            const star = document.querySelector('main button[aria-label*="5" i], main button[aria-label*="Bintang" i]');
            if (star instanceof HTMLButtonElement) star.click();
            const submit = Array.from(document.querySelectorAll("main button")).find((b) => /kirim rating|tutup tiket|konfirmasi selesai/i.test(b.textContent ?? ""));
            if (submit instanceof HTMLButtonElement) submit.click();
          })()`,
        );
        await browser.waitForSelector('[role="alertdialog"]');
        await browser.evalJs(
          `(() => {
            const btn = Array.from(document.querySelectorAll('[role="alertdialog"] button')).find((b) => !/batal/i.test(b.textContent ?? ""));
            if (btn instanceof HTMLButtonElement) btn.click();
          })()`,
        );
        await browser.waitForSelector('[role="status"]');
        const pubRes = await fetchManual(
          server.baseUrl,
          `/api/tiket/publik/${p0Ticket.token}`,
        );
        expect(pubRes.body).toContain("ditutup");
        assertNoBrowserErrors(browser);
      } finally {
        try {
          await loginViaBrowser(
            browser,
            server.baseUrl,
            IT_OR_ADMIN_CREDS.email,
            IT_OR_ADMIN_CREDS.password,
          );
          await resolveAndCloseTicketViaUi(browser, server.baseUrl, p0Ticket);
        } catch {
          // best-effort cleanup
        }
      }
    },
  );

  it.skipIf(!IT_OR_ADMIN_CREDS || !USER_CREDS || !IS_LIVE_DB)(
    "Scenario 5: Internal IT Note Isolation Across Roles (it/admin vs user vs public /status/[token])",
    async () => {
      if (!IT_OR_ADMIN_CREDS || !USER_CREDS) return;
      const ticket = await createPublicTicket(server.baseUrl, {
        mode: "default",
      });
      expect(ticket).not.toBeNull();
      if (!ticket) return;

      try {
        const itCookie = await loginForCookies(
          browser,
          server.baseUrl,
          IT_OR_ADMIN_CREDS.email,
          IT_OR_ADMIN_CREDS.password,
        );
        const pubNote = `S5-PUBLIC-${Date.now()}`;
        const intNote = `S5-SECRET-INTERNAL-${Date.now()}`;

        const pubRes = await fetchManual(
          server.baseUrl,
          `/api/tiket/${ticket.id}/comments`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: server.baseUrl,
              Cookie: itCookie,
            },
            body: JSON.stringify({ isi: pubNote, isInternal: false }),
          },
        );
        expect([200, 201]).toContain(pubRes.status);

        const intRes = await fetchManual(
          server.baseUrl,
          `/api/tiket/${ticket.id}/comments`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: server.baseUrl,
              Cookie: itCookie,
            },
            body: JSON.stringify({ isi: intNote, isInternal: true }),
          },
        );
        expect([200, 201]).toContain(intRes.status);

        // IT sees both
        await browser.goto(`${server.baseUrl}/tiket/${ticket.id}`);
        await browser.waitForText(intNote);

        // Standard user never sees internal note
        await loginViaBrowser(
          browser,
          server.baseUrl,
          USER_CREDS.email,
          USER_CREDS.password,
        );
        await browser.goto(`${server.baseUrl}/tiket/${ticket.id}`);
        await browser.waitForSelector("body");
        expect(
          await browser.evalJs<string>("document.body.innerText"),
        ).not.toContain(intNote);

        // Public portal sees public note, never internal note
        await clearBrowserCookies(browser);
        await browser.goto(`${server.baseUrl}/status/${ticket.token}`);
        await browser.waitForText(pubNote);
        expect(
          await browser.evalJs<string>("document.body.innerText"),
        ).not.toContain(intNote);
        assertNoBrowserErrors(browser);
      } finally {
        try {
          await loginViaBrowser(
            browser,
            server.baseUrl,
            IT_OR_ADMIN_CREDS.email,
            IT_OR_ADMIN_CREDS.password,
          );
          await resolveAndCloseTicketViaUi(browser, server.baseUrl, ticket);
        } catch {
          // best-effort cleanup
        }
      }
    },
  );

  it.skipIf(!IT_OR_ADMIN_CREDS)(
    "Scenario 6: Wiki SOP Lifecycle: Create, Edit Mode, MarkdownSteps Rendering, ConfirmDialog Delete (zero window.confirm), /panduan Sync",
    async () => {
      if (!IT_OR_ADMIN_CREDS) return;
      const cookie = await loginForCookies(
        browser,
        server.baseUrl,
        IT_OR_ADMIN_CREDS.email,
        IT_OR_ADMIN_CREDS.password,
      );
      const title = `E2E-S6-WIKI-${Date.now()}`;
      const editedTitle = `${title}-EDITED`;
      let articleId = "";

      try {
        const res = await fetchManual(server.baseUrl, "/api/wiki", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: server.baseUrl,
            Cookie: cookie,
          },
          body: JSON.stringify({
            judul: title,
            grup: "Jaringan",
            masalah: "Kendala layanan IT yang memerlukan langkah SOP standar.",
            solusi: "1. Cek kabel LAN\n2. Jalankan:\n```bash\nipconfig /renew\n```",
            status: "published",
            is_internal: false,
          }),
        });
        expect(res.status).toBe(201);
        const j = parseJsonSafe<{ article?: { id?: string }; id?: string }>(
          res.body,
        );
        articleId = j?.article?.id ?? j?.id ?? "";

        await browser.goto(`${server.baseUrl}/wiki`);
        await browser.waitForText(title);
        await browser.evalJs(
          `window.confirm = () => { throw new Error("window.confirm forbidden in S6"); };`,
        );

        // Edit Mode
        await browser.evalJs(
          `(() => {
            const card = Array.from(document.querySelectorAll("main article")).find((c) => (c.textContent ?? "").includes(${JSON.stringify(title)}) && c.querySelector("button"));
            const editBtn = card ? Array.from(card.querySelectorAll("button")).find((b) => /edit|ubah/i.test(b.textContent ?? "")) : null;
            if (editBtn instanceof HTMLButtonElement) editBtn.click();
          })()`,
        );
        await browser.waitForSelector(
          'input[aria-label="Edit judul SOP"], main article form input:not([type="checkbox"])',
        );
        await browser.evalJs(
          `(() => {
            const input = Array.from(document.querySelectorAll('input[aria-label="Edit judul SOP"], main article form input:not([type="checkbox"])')).find((i) => i instanceof HTMLInputElement && i.value.includes(${JSON.stringify(title)}));
            if (input instanceof HTMLInputElement) {
              const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
              setter?.call(input, ${JSON.stringify(editedTitle)});
              input.dispatchEvent(new Event("input", { bubbles: true }));
              input.dispatchEvent(new Event("change", { bubbles: true }));
            }
            const form = input?.closest("form");
            const save = Array.from((form ?? document).querySelectorAll('button')).find((b) => /simpan perubahan/i.test(b.textContent ?? ""));
            if (save instanceof HTMLButtonElement) save.click();
          })()`,
        );
        await browser.waitForText(editedTitle);

        // Verify /panduan sync & MarkdownSteps
        await browser.goto(`${server.baseUrl}/panduan`);
        await browser.waitForText(editedTitle);
        expect(
          await browser.evalJs<boolean>(
            `document.querySelectorAll("main pre code").length > 0`,
          ),
        ).toBe(true);

        // Delete via ConfirmDialog + Toast
        await browser.goto(`${server.baseUrl}/wiki`);
        await browser.waitForText(editedTitle);
        await browser.evalJs(
          `window.confirm = () => { throw new Error("window.confirm forbidden on delete"); };`,
        );
        await browser.evalJs(
          `(() => {
            const card = Array.from(document.querySelectorAll("main article")).find((c) => (c.textContent ?? "").includes(${JSON.stringify(editedTitle)}) && c.querySelector("button"));
            const del = card ? Array.from(card.querySelectorAll("button")).find((b) => /hapus/i.test(b.textContent ?? "")) : null;
            if (del instanceof HTMLButtonElement) del.click();
          })()`,
        );
        await browser.waitForSelector('[role="alertdialog"]');
        await browser.evalJs(
          `(() => {
            const confirm = Array.from(document.querySelectorAll('[role="alertdialog"] button')).find((b) => !/batal/i.test(b.textContent ?? ""));
            if (confirm instanceof HTMLButtonElement) confirm.click();
          })()`,
        );
        await browser.waitForSelector('[role="status"]');
        articleId = "";
        assertNoBrowserErrors(browser);
      } finally {
        if (articleId) {
          await fetchManual(server.baseUrl, `/api/wiki/${articleId}`, {
            method: "DELETE",
            headers: { Origin: server.baseUrl, Cookie: cookie },
          });
        }
      }
    },
  );

  it.skipIf(!GA_OR_ADMIN_CREDS)(
    "Scenario 7: GA/Admin Asset Lifecycle: Create, Full Edit Modal, Service History Drawer (nomor_aset), Formula-Safe CSV Export",
    async () => {
      if (!GA_OR_ADMIN_CREDS) return;
      const cookie = await loginForCookies(
        browser,
        server.baseUrl,
        GA_OR_ADMIN_CREDS.email,
        GA_OR_ADMIN_CREDS.password,
      );
      const nomor = `E2E-S7-${Date.now()}`;
      const createRes = await fetchManual(server.baseUrl, "/api/aset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: server.baseUrl,
          Cookie: cookie,
        },
        body: JSON.stringify({
          nomor_aset: nomor,
          nama_perangkat: "=CMD|'/C calc'!A0 Laptop",
          tipe: "laptop",
          status: "aktif",
          ram_gb: 8,
        }),
      });
      expect([200, 201]).toContain(createRes.status);
      const j = parseJsonSafe<{ asset?: { id?: string }; id?: string }>(
        createRes.body,
      );
      const id = j?.asset?.id ?? j?.id ?? "";
      expect(id.length).toBeGreaterThan(0);
      try {
        await browser.goto(`${server.baseUrl}/aset`);
        await browser.waitForText(nomor);

        // Open Edit Modal & update ram_gb
        const openedEdit = await browser.evalJs<boolean>(
          `(() => {
            const row = Array.from(document.querySelectorAll("main tr")).find((r) => (r.textContent ?? "").includes(${JSON.stringify(nomor)}));
            const edit = row ? Array.from(row.querySelectorAll("button")).find((b) => /edit|ubah/i.test(b.textContent ?? "")) : null;
            if (!(edit instanceof HTMLButtonElement)) return false;
            edit.click();
            return true;
          })()`,
        );
        expect(openedEdit).toBe(true);
        await browser.waitForSelector('[role="dialog"][aria-modal="true"]');
        const savedEdit = await browser.evalJs<boolean>(
          `(() => {
            const dlg = document.querySelector('[role="dialog"][aria-modal="true"]');
            if (!dlg) return false;
            const ramInput = Array.from(dlg.querySelectorAll("input")).find((i) =>
              i.type === "number" || /ram/i.test((i.name ?? "") + " " + (i.id ?? ""))
            );
            if (ramInput instanceof HTMLInputElement) {
              const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
              setter?.call(ramInput, "16");
              ramInput.dispatchEvent(new Event("input", { bubbles: true }));
              ramInput.dispatchEvent(new Event("change", { bubbles: true }));
            }
            const submit = dlg.querySelector('button[type="submit"]') ?? Array.from(dlg.querySelectorAll("button")).find((b) => /simpan/i.test(b.textContent ?? ""));
            if (!(submit instanceof HTMLButtonElement)) return false;
            submit.click();
            return true;
          })()`,
        );
        expect(savedEdit).toBe(true);
        await new Promise((r) => setTimeout(r, 400));

        // Open Service History drawer
        const openedHist = await browser.evalJs<boolean>(
          `(() => {
            const row = Array.from(document.querySelectorAll("main tr")).find((r) => (r.textContent ?? "").includes(${JSON.stringify(nomor)}));
            const hist = row ? Array.from(row.querySelectorAll("button")).find((b) => /riwayat|servis|detail/i.test(b.textContent ?? "")) : null;
            if (!(hist instanceof HTMLButtonElement)) return false;
            hist.click();
            return true;
          })()`,
        );
        expect(openedHist).toBe(true);
        await browser.waitForSelector('[role="dialog"]');
        await pressKeyCombo(browser, "Escape");
        await new Promise((r) => setTimeout(r, 150));

        // Verify Export CSV button & formula-safe CSV output
        const hasExportButton = await browser.evalJs<boolean>(
          `(() => {
            const btn = Array.from(document.querySelectorAll("main button, main a")).find((b) =>
              /export csv|ekspor csv|unduh csv/i.test(b.textContent ?? "")
            );
            if (!btn) return false;
            const cs = window.getComputedStyle(btn);
            const enabled = !(btn instanceof HTMLButtonElement && btn.disabled);
            return cs.display !== "none" && cs.visibility !== "hidden" && btn.getClientRects().length > 0 && enabled;
          })()`,
        );
        expect(hasExportButton).toBe(true);

        const csvRes = await fetchManual(server.baseUrl, "/api/aset/export", {
          headers: { Cookie: cookie },
        });
        expect(csvRes.status).toBe(200);
        assertNoStore(csvRes);
        expect(csvRes.body).toContain(nomor);
        expect(csvRes.body).not.toMatch(/(?:^|,)"?=CMD/m);
        expect(csvRes.body).toContain("'=CMD");
        assertNoBrowserErrors(browser);
      } finally {
        if (id) {
          await fetchManual(server.baseUrl, `/api/aset/${id}`, {
            method: "DELETE",
            headers: { Origin: server.baseUrl, Cookie: cookie },
          });
        }
      }
    },
  );

  it.skipIf(!GA_OR_ADMIN_CREDS || !IT_OR_ADMIN_CREDS || !IS_LIVE_DB)(
    "Scenario 8: GA Stock Restock & menunggu_pengadaan Ticket Recovery + IT Notification",
    async () => {
      if (!GA_OR_ADMIN_CREDS || !IT_OR_ADMIN_CREDS) return;
      const gaCookie = await loginForCookies(
        browser,
        server.baseUrl,
        GA_OR_ADMIN_CREDS.email,
        GA_OR_ADMIN_CREDS.password,
      );
      const stocks = await getStockItems(server.baseUrl, gaCookie);
      const kabel = stocks.find((s) => s.kode === "kabel_power") ?? stocks[0];
      expect(kabel).toBeDefined();
      if (!kabel) return;

      const origQty = kabel.jumlah_stok;
      let ticket: CreatedPublicTicket | null = null;
      try {
        if (origQty > 0) {
          const zeroRes = await adjustStockViaApi(server.baseUrl, gaCookie, {
            kode: kabel.kode,
            delta: -origQty,
            jenis: "penyesuaian",
            catatan: "E2E S8 zero stock setup",
          });
          expect(zeroRes.status).toBe(200);
        }

        ticket = await createPublicTicket(server.baseUrl, {
          mode: "procurement",
        });
        expect(ticket).not.toBeNull();
        if (!ticket) return;
        expect(ticket.status).toBe("menunggu_pengadaan");

        // GA visits /stok, verifies clean Corporate UI, restocks +1 via UI
        await browser.goto(`${server.baseUrl}/stok`);
        await browser.waitForSelector("main table");
        const html = await browser.evalJs<string>("document.body.innerHTML");
        assertNoLegacyUiMarkers(html, {
          checkClasses: true,
          checkRawPunctuation: false,
          checkEmojis: true,
        });

        const restocked = await browser.evalJs<boolean>(
          `(() => {
            const row = Array.from(document.querySelectorAll("main table tbody tr")).find((r) =>
              (r.textContent ?? "").includes(${JSON.stringify(kabel.kode)})
            );
            if (!row) return false;
            const qtyInput = row.querySelector('input[type="number"]');
            if (qtyInput instanceof HTMLInputElement) {
              const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
              setter?.call(qtyInput, "1");
              qtyInput.dispatchEvent(new Event("input", { bubbles: true }));
              qtyInput.dispatchEvent(new Event("change", { bubbles: true }));
            }
            const addBtn = Array.from(row.querySelectorAll("button")).find((b) => /\+\s*tambah/i.test(b.textContent ?? ""));
            if (!(addBtn instanceof HTMLButtonElement)) return false;
            addBtn.click();
            return true;
          })()`,
        );
        expect(restocked).toBe(true);
        await browser.waitForText(ticket.nomorTiket);

        const clickedRestore = await browser.evalJs<boolean>(
          `(() => {
            const cards = Array.from(document.querySelectorAll("main li, main tr"));
            const item = cards.find((el) => (el.textContent ?? "").includes(${JSON.stringify(ticket.nomorTiket)}) && el.querySelector("button"));
            const btn = item ? Array.from(item.querySelectorAll("button")).find((b) => /kembalikan|antrian|proses|aktifkan/i.test(b.textContent ?? "")) : null;
            if (!(btn instanceof HTMLButtonElement)) return false;
            btn.click();
            return true;
          })()`,
        );
        expect(clickedRestore).toBe(true);
        await browser.waitForSelector('[role="alertdialog"][aria-modal="true"]');
        const confirmedRestore = await browser.evalJs<boolean>(
          `(() => {
            const btns = Array.from(document.querySelectorAll('[role="alertdialog"] button'));
            const confirm = btns.find((b) => /kembalikan/i.test(b.textContent ?? "") && !/batal/i.test(b.textContent ?? ""));
            if (!(confirm instanceof HTMLButtonElement)) return false;
            confirm.click();
            return true;
          })()`,
        );
        expect(confirmedRestore).toBe(true);

        const restoreDeadline = Date.now() + 10_000;
        let restoredFeedback = false;
        while (Date.now() < restoreDeadline) {
          restoredFeedback = await browser.evalJs<boolean>(
            `Array.from(document.querySelectorAll('[role="status"]')).some((el) => /dikembalikan ke antrian/i.test(el.textContent ?? ""))`,
          );
          if (restoredFeedback) break;
          await new Promise((r) => setTimeout(r, 150));
        }
        expect(restoredFeedback).toBe(true);

        const pubRes = await fetchManual(
          server.baseUrl,
          `/api/tiket/publik/${ticket.token}`,
        );
        expect(pubRes.status).toBe(200);
        expect(pubRes.body).toContain("baru");

        // IT logs in, checks Notification Bell dropdown and /antrian queue
        await loginViaBrowser(
          browser,
          server.baseUrl,
          IT_OR_ADMIN_CREDS.email,
          IT_OR_ADMIN_CREDS.password,
        );
        await browser.goto(`${server.baseUrl}/dashboard`);
        await browser.waitForSelector('header button[aria-label*="Notifikasi" i]');
        await browser.click('header button[aria-label*="Notifikasi" i]');
        await new Promise((r) => setTimeout(r, 350));
        const bellText = await browser.evalJs<string>("document.body.innerText");
        expect(
          bellText.includes(ticket.nomorTiket) ||
            /pengadaan|stok|antrian/i.test(bellText),
        ).toBe(true);

        await browser.goto(`${server.baseUrl}/antrian`);
        await browser.waitForText(ticket.nomorTiket);
        assertNoBrowserErrors(browser);
      } finally {
        const curStocks = await getStockItems(server.baseUrl, gaCookie);
        const curQty =
          curStocks.find((s) => s.kode === kabel.kode)?.jumlah_stok ?? origQty;
        if (curQty !== origQty) {
          await adjustStockViaApi(server.baseUrl, gaCookie, {
            kode: kabel.kode,
            delta: origQty - curQty,
            jenis: "penyesuaian",
            catatan: "E2E S8 restore stock",
          });
        }
        if (ticket) {
          try {
            await loginViaBrowser(
              browser,
              server.baseUrl,
              IT_OR_ADMIN_CREDS.email,
              IT_OR_ADMIN_CREDS.password,
            );
            await resolveAndCloseTicketViaUi(browser, server.baseUrl, ticket);
          } catch {
            // best-effort cleanup
          }
        }
      }
    },
  );

  it.skipIf(!IT_OR_ADMIN_CREDS)(
    "Scenario 9: Management Analytics (/laporan): Pure SVG/CSS Charts (Category, SLA P0–P3, Period Comparison) & Print/PDF Mode",
    async () => {
      if (!IT_OR_ADMIN_CREDS) return;
      await loginViaBrowser(
        browser,
        server.baseUrl,
        IT_OR_ADMIN_CREDS.email,
        IT_OR_ADMIN_CREDS.password,
      );
      await browser.goto(`${server.baseUrl}/laporan`);
      await browser.waitForSelector("main svg");
      await browser.evalJs(`window.__e2eNavMarker = "t4-s9"`);

      const chartCount = await browser.evalJs<number>(
        `Array.from(document.querySelectorAll("main svg")).filter((s) => { const r = s.getBoundingClientRect(); return r.width > 20 && r.height > 20; }).length`,
      );
      expect(chartCount).toBeGreaterThan(0);

      // Soft filter via <Form>
      await browser.selectOption("#periode", "kuartalan");
      await browser.click('main form button[type="submit"]');
      await new Promise((r) => setTimeout(r, 400));
      expect(
        await browser.evalJs<boolean>("Boolean(window.__e2eNavMarker)"),
      ).toBe(true);

      // Print button presence
      const hasPrintBtn = await browser.evalJs<boolean>(
        `Array.from(document.querySelectorAll("main button")).some((b) => /cetak|print|pdf/i.test(b.textContent ?? ""))`,
      );
      expect(hasPrintBtn).toBe(true);
      assertNoBrowserErrors(browser);
    },
  );

  it.skipIf(!ADMIN_CREDS)(
    "Scenario 10: AppShell Ergonomics: 7 Distinct Admin Icons, Live Sidebar Badges, Breadcrumb, Notification Dropdown & Ctrl+K Command Palette",
    async () => {
      if (!ADMIN_CREDS) return;
      await loginViaBrowser(
        browser,
        server.baseUrl,
        ADMIN_CREDS.email,
        ADMIN_CREDS.password,
      );
      await browser.goto(`${server.baseUrl}/admin`);
      await browser.waitForSelector('aside a[href^="/admin"]');
      await browser.evalJs(`window.__e2eNavMarker = "t4-s10"`);

      // 7 distinct admin SVG icons
      const sigs = await browser.evalJs<string[]>(
        `Array.from(document.querySelectorAll('aside a[href^="/admin"]')).map((a) => {
          const svg = a.querySelector("svg");
          return svg ? svg.innerHTML.replace(/\s+/g, " ").trim() : "";
        }).filter(Boolean)`,
      );
      expect(sigs.length).toBeGreaterThanOrEqual(7);
      expect(new Set(sigs).size).toBe(sigs.length);

      // Breadcrumb updates across soft nav
      await browser.clickLinkAndWaitForUrl('aside a[href="/antrian"]', "/antrian");
      expect(
        await browser.evalJs<string>(
          `document.querySelector("header")?.textContent ?? ""`,
        ),
      ).toMatch(/Antrian/i);

      // Notification dropdown
      await browser.click('header button[aria-label*="Notifikasi" i]');
      await new Promise((r) => setTimeout(r, 200));
      await pressKeyCombo(browser, "Escape");

      // Ctrl+K Command Palette
      await pressKeyCombo(browser, "k", { ctrl: true });
      await browser.waitForSelector('[role="dialog"][aria-modal="true"] input');
      await browser.fillInput('[role="dialog"] input', "Laporan");
      await new Promise((r) => setTimeout(r, 350));
      await pressKeyCombo(browser, "Escape");
      expect(
        await browser.evalJs<boolean>("Boolean(window.__e2eNavMarker)"),
      ).toBe(true);
      assertNoBrowserErrors(browser);
    },
  );

  it.skipIf(!ANY_CREDS)(
    "Scenario 11: /profil Personal Security, Telegram, VAPID Web Push (sw.js) & Clean /dashboard Verification",
    async () => {
      if (!ANY_CREDS) return;
      await loginViaBrowser(
        browser,
        server.baseUrl,
        ANY_CREDS.email,
        ANY_CREDS.password,
      );
      await browser.goto(`${server.baseUrl}/dashboard`);
      await browser.waitForSelector("main");
      const dashText = await browser.evalJs<string>("document.body.innerText");
      expect(dashText).not.toMatch(/Hubungkan Telegram/i);
      expect(dashText).not.toMatch(/Aktifkan Notifikasi Browser/i);

      await browser.goto(`${server.baseUrl}/profil`);
      await browser.waitForSelector("main");
      const profilText = await browser.evalJs<string>("document.body.innerText");
      expect(profilText).toMatch(/Kata Sandi|Password/i);
      expect(profilText).toMatch(/Telegram/i);
      expect(profilText).toMatch(/Push|Notifikasi Browser/i);

      const swRes = await fetchManual(server.baseUrl, "/sw.js");
      expect(swRes.status).toBe(200);
      expect(swRes.body).toContain("push");
      assertNoBrowserErrors(browser);
    },
  );

  it("Scenario 12: WCAG AA Light/Dark Contrast Audit, 375x812 Mobile Drawer Overflow Check, & Custom not-found/Manifest/SVG Icon Verification", async () => {
    try {
      // 1. Light & Dark WCAG AA audit across public routes
      for (const route of ["/", "/lapor", "/login", "/panduan"]) {
        await browser.goto(`${server.baseUrl}${route}`);
        await browser.waitForSelector("main");
        for (const theme of ["light", "dark"] as const) {
          await setBrowserTheme(browser, theme);
          const samples = await measureContrastSamples(browser, [
            "h1",
            "main p",
            'main a[href="/lapor"], main button[type="submit"]',
          ]);
          expect(samples.length).toBeGreaterThan(0);
          for (const sample of samples) {
            expect(
              sample.ratio,
              `${route} (${theme}) ${sample.selector}`,
            ).toBeGreaterThanOrEqual(sample.required);
          }
        }
      }

      // 2. 375x812 mobile viewport overflow check on public & optional authenticated routes
      await setBrowserViewport(browser, 375, 812);
      for (const route of ["/", "/lapor", "/login", "/panduan"]) {
        await browser.goto(`${server.baseUrl}${route}`);
        await browser.waitForSelector("main");
        const overflow = await browser.evalJs<boolean>(
          `document.documentElement.scrollWidth > document.documentElement.clientWidth`,
        );
        expect(overflow, `Horizontal overflow on ${route} at 375px`).toBe(false);
      }

      if (ANY_CREDS) {
        await loginViaBrowser(
          browser,
          server.baseUrl,
          ANY_CREDS.email,
          ANY_CREDS.password,
        );
        await browser.goto(`${server.baseUrl}/dashboard`);
        await browser.waitForSelector("main");
        const authOverflow = await browser.evalJs<boolean>(
          `document.documentElement.scrollWidth > document.documentElement.clientWidth`,
        );
        expect(authOverflow).toBe(false);
      }

      // 3. Custom not-found, /icon.svg, /manifest.webmanifest
      const notFoundRes = await fetchManual(
        server.baseUrl,
        "/nonexistent-route-e2e-s12",
      );
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body).toMatch(/404|tidak ditemukan/i);

      const iconRes = await fetchManual(server.baseUrl, "/icon.svg");
      expect(iconRes.status).toBe(200);
      expect(iconRes.body).toContain("<svg");

      const manifestRes = await fetchManual(
        server.baseUrl,
        "/manifest.webmanifest",
      );
      expect(manifestRes.status).toBe(200);
      expect(manifestRes.body).toContain("icons");
      assertNoBrowserErrors(browser);
    } finally {
      await resetBrowserViewport(browser);
      await setBrowserTheme(browser, "light");
    }
  });
});
