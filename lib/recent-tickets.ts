export type RecentPublicTicket = {
  token: string;
  nomorTiket: string;
  kategori: string;
  createdAt: string;
};

export const RECENT_TICKETS_STORAGE_KEY = "it-ticketing-recent-tickets";
const MAX_RECENT_TICKETS = 10;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function extractTicketTrackingToken(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (UUID_PATTERN.test(trimmed)) return trimmed.toLowerCase();

  try {
    const url = trimmed.startsWith("http")
      ? new URL(trimmed)
      : new URL(trimmed, "http://localhost");
    const match = url.pathname.match(
      /\/status\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i,
    );
    if (match?.[1]) return match[1].toLowerCase();
  } catch {
    // Fallback regex below
  }

  const embedded = trimmed.match(
    /([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})/i,
  );
  return embedded?.[1] ? embedded[1].toLowerCase() : null;
}

export function parseRecentTicketsJson(raw: string): RecentPublicTicket[] {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const results: RecentPublicTicket[] = [];
    for (const rawItem of parsed) {
      if (typeof rawItem !== "object" || rawItem === null) continue;
      const item = rawItem as Record<string, unknown>;
      if (typeof item.token !== "string" || !UUID_PATTERN.test(item.token)) {
        continue;
      }
      const nomorTiket =
        typeof item.nomorTiket === "string"
          ? item.nomorTiket
          : typeof item.kodeTiket === "string"
            ? item.kodeTiket
            : "Tiket";
      const kategori =
        typeof item.kategori === "string"
          ? item.kategori
          : typeof item.judul === "string"
            ? item.judul
            : "Layanan IT";
      const createdAt =
        typeof item.createdAt === "string"
          ? item.createdAt
          : typeof item.updatedAt === "string"
            ? item.updatedAt
            : "";

      results.push({
        token: item.token.toLowerCase(),
        nomorTiket,
        kategori,
        createdAt,
      });
      if (results.length >= MAX_RECENT_TICKETS) break;
    }
    return results;
  } catch {
    return [];
  }
}

export function loadRecentTickets(): RecentPublicTicket[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_TICKETS_STORAGE_KEY);
    if (!raw) return [];
    return parseRecentTicketsJson(raw);
  } catch {
    return [];
  }
}

export function saveRecentTicket(
  entry: Omit<RecentPublicTicket, "createdAt"> & { createdAt?: string },
): RecentPublicTicket[] {
  if (!UUID_PATTERN.test(entry.token)) return loadRecentTickets();
  const normalizedToken = entry.token.toLowerCase();
  const item: RecentPublicTicket = {
    token: normalizedToken,
    nomorTiket: entry.nomorTiket,
    kategori: entry.kategori,
    createdAt: entry.createdAt ?? new Date().toISOString(),
  };

  const current = loadRecentTickets().filter(
    (existing) => existing.token.toLowerCase() !== normalizedToken,
  );
  const next = [item, ...current].slice(0, MAX_RECENT_TICKETS);

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        RECENT_TICKETS_STORAGE_KEY,
        JSON.stringify(next),
      );
      window.localStorage.setItem("public-ticket-access-token", normalizedToken);
    } catch {
      // Ignore quota / privacy mode storage errors
    }
  }
  return next;
}

export function removeRecentTicket(token: string): RecentPublicTicket[] {
  const normalized = token.toLowerCase();
  const next = loadRecentTickets().filter(
    (item) => item.token.toLowerCase() !== normalized,
  );
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        RECENT_TICKETS_STORAGE_KEY,
        JSON.stringify(next),
      );
    } catch {
      // Ignore storage error
    }
  }
  return next;
}

export function clearRecentTickets(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(RECENT_TICKETS_STORAGE_KEY);
  } catch {
    // Ignore storage error
  }
}
