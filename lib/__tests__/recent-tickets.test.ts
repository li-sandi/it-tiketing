import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  RECENT_TICKETS_STORAGE_KEY,
  clearRecentTickets,
  extractTicketTrackingToken,
  loadRecentTickets,
  parseRecentTicketsJson,
  removeRecentTicket,
  saveRecentTicket,
} from "@/lib/recent-tickets";

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";

describe("recent-tickets tracking helpers", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const localStorage = createMemoryStorage();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: { localStorage },
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        writable: true,
        value: originalWindow,
      });
    }
  });

  it("extracts tracking UUID from bare tokens, paths, and full URLs", () => {
    expect(extractTicketTrackingToken(`  ${VALID_UUID_1.toUpperCase()}  `)).toBe(
      VALID_UUID_1,
    );
    expect(
      extractTicketTrackingToken(`/status/${VALID_UUID_2}?from=home`),
    ).toBe(VALID_UUID_2);
    expect(
      extractTicketTrackingToken(
        `https://helpdesk.debito.id/status/${VALID_UUID_1}#thread`,
      ),
    ).toBe(VALID_UUID_1);
    expect(extractTicketTrackingToken("")).toBeNull();
    expect(extractTicketTrackingToken("bukan-token-valid")).toBeNull();
  });

  it("saves, deduplicates, caps at 10, removes single, and clears recent tickets", () => {
    saveRecentTicket({
      token: VALID_UUID_1,
      nomorTiket: "TKT-001",
      kategori: "Jaringan",
      createdAt: "2026-11-26T01:00:00.000Z",
    });
    saveRecentTicket({
      token: VALID_UUID_2,
      nomorTiket: "TKT-002",
      kategori: "Hardware",
      createdAt: "2026-11-26T02:00:00.000Z",
    });
    // Re-saving token 1 moves it to the front without duplicating
    saveRecentTicket({
      token: VALID_UUID_1.toUpperCase(),
      nomorTiket: "TKT-001",
      kategori: "Jaringan",
      createdAt: "2026-11-26T03:00:00.000Z",
    });

    const loaded = loadRecentTickets();
    expect(loaded).toHaveLength(2);
    expect(loaded[0].token).toBe(VALID_UUID_1);
    expect(loaded[1].token).toBe(VALID_UUID_2);
    expect(
      globalThis.window.localStorage.getItem("public-ticket-access-token"),
    ).toBe(VALID_UUID_1);

    // Invalid UUIDs are ignored
    const afterInvalid = saveRecentTicket({
      token: "invalid-token",
      nomorTiket: "TKT-999",
      kategori: "Test",
    });
    expect(afterInvalid).toHaveLength(2);

    // Cap at 10
    for (let i = 3; i <= 12; i++) {
      const hex = String(i).padStart(2, "0");
      saveRecentTicket({
        token: `00000000-0000-4000-8000-0000000000${hex}`,
        nomorTiket: `TKT-0${hex}`,
        kategori: "Umum",
      });
    }
    expect(loadRecentTickets()).toHaveLength(10);

    // Remove single token & clear all
    removeRecentTicket(VALID_UUID_1);
    expect(loadRecentTickets().some((x) => x.token === VALID_UUID_1)).toBe(
      false,
    );

    clearRecentTickets();
    expect(loadRecentTickets()).toEqual([]);
    expect(
      globalThis.window.localStorage.getItem(RECENT_TICKETS_STORAGE_KEY),
    ).toBeNull();
  });

  it("parses legacy/alternate recent ticket payloads (kodeTiket/judul/updatedAt) safely", () => {
    const parsed = parseRecentTicketsJson(
      JSON.stringify([
        {
          token: VALID_UUID_1,
          kodeTiket: "IT-A",
          judul: "Tiket A",
          updatedAt: "2026-11-26T04:00:00.000Z",
        },
        { token: "bad-token", judul: "Ignored" },
      ]),
    );
    expect(parsed).toEqual([
      {
        token: VALID_UUID_1,
        nomorTiket: "IT-A",
        kategori: "Tiket A",
        createdAt: "2026-11-26T04:00:00.000Z",
      },
    ]);
  });
});
