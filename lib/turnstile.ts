import "server-only";

// Cloudflare Turnstile (gratis) untuk form lapor publik.
// Aktif hanya kalau TURNSTILE_SITE_KEY dan TURNSTILE_SECRET_KEY diisi, supaya
// deploy tanpa kunci tetap berjalan seperti sebelumnya.

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TIMEOUT_MS = 5000;

export function getTurnstileSiteKey(): string | null {
  const siteKey = process.env.TURNSTILE_SITE_KEY?.trim();
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  return siteKey && secret ? siteKey : null;
}

export type TurnstileResult =
  | { ok: true; skipped?: boolean }
  | { ok: false; reason: "missing" | "invalid" | "unavailable" };

export async function verifyTurnstile(
  token: string,
  ip: string,
  fetchImpl: typeof fetch = fetch,
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret || !getTurnstileSiteKey()) return { ok: true, skipped: true };
  if (!token || token.length > 2048) return { ok: false, reason: "missing" };

  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);

  try {
    const res = await fetchImpl(VERIFY_URL, {
      method: "POST",
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return { ok: false, reason: "unavailable" };
    const data = (await res.json()) as { success?: boolean };
    return data.success === true ? { ok: true } : { ok: false, reason: "invalid" };
  } catch (err) {
    console.error("Verifikasi Turnstile gagal:", err instanceof Error ? err.message : err);
    return { ok: false, reason: "unavailable" };
  }
}
