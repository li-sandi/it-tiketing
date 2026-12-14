const HOST_HEADER_PATTERN =
  /^(?:\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::\d{1,5})?$/i;

function normalizeProto(raw: string | null, fallbackProto: string): string {
  const first = raw?.split(",")[0]?.trim().toLowerCase();
  if (first === "http" || first === "http:") return "http";
  if (first === "https" || first === "https:") return "https";
  return fallbackProto.replace(/:$/, "");
}

/**
 * Verifies that any browser-supplied `Origin` header matches an allowed
 * effective origin for the incoming request (handling bound `127.0.0.1` vs
 * internal `localhost` URLs and reverse-proxy `X-Forwarded-*` headers).
 */
export function checkSameOrigin(request: Request): string | null {
  const originHeader = request.headers.get("origin");
  if (!originHeader) return null;

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(originHeader);
  } catch {
    return "Header asal permintaan tidak valid.";
  }

  if (parsedOrigin.protocol !== "http:" && parsedOrigin.protocol !== "https:") {
    return "Header asal permintaan tidak valid.";
  }

  const allowedOrigins = new Set<string>();
  let fallbackProto = "https";

  try {
    const requestUrl = new URL(request.url);
    allowedOrigins.add(requestUrl.origin);
    if (requestUrl.protocol === "http:" || requestUrl.protocol === "https:") {
      fallbackProto = requestUrl.protocol.replace(/:$/, "");
    }
  } catch {
    // Request URL may occasionally omit host in unit-test shims
  }

  const proto = normalizeProto(
    request.headers.get("x-forwarded-proto"),
    fallbackProto,
  );

  for (const headerName of ["x-forwarded-host", "host"] as const) {
    const rawHost = request.headers.get(headerName)?.split(",")[0]?.trim();
    if (!rawHost || !HOST_HEADER_PATTERN.test(rawHost)) continue;
    try {
      allowedOrigins.add(new URL(`${proto}://${rawHost}`).origin);
    } catch {
      // Ignore unparseable host candidates
    }
  }

  if (!allowedOrigins.has(parsedOrigin.origin)) {
    return "Asal permintaan tidak diizinkan.";
  }

  return null;
}
