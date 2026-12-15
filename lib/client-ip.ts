/**
 * Resolves the client IP used as a rate-limit key.
 *
 * The left-most `X-Forwarded-For` entry is whatever the client sent, so it can
 * be forged to dodge per-IP limits. A reverse proxy appends the address it saw
 * to the right, so we count `TRUSTED_PROXY_HOPS` entries from the right
 * (default 1: Vercel, or a single nginx/Caddy in front of the app).
 */
function trustedProxyHops(): number {
  const parsed = Number(process.env.TRUSTED_PROXY_HOPS);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= 10 ? parsed : 1;
}

export function getClientIp(request: Request): string {
  const forwarded = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);

  if (forwarded.length > 0) {
    const index = Math.max(0, forwarded.length - trustedProxyHops());
    return forwarded[index] ?? "unknown";
  }

  return request.headers.get("x-real-ip")?.trim() || "unknown";
}
