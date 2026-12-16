import { NextResponse } from "next/server";
import { checkSameOrigin } from "@/lib/csrf";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getVapidPublicKey, isWebPushConfigured } from "@/lib/web-push";
import { isAllowedPushHost } from "@/lib/push-endpoint";

const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Belum login.", 401);

  const { count } = await supabase
    .from("push_subscriptions")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id);

  return NextResponse.json(
    {
      vapidPublicKey: getVapidPublicKey(),
      webPushConfigured: isWebPushConfigured(),
      subscriptionCount: count ?? 0,
    },
    { headers: NO_STORE },
  );
}

const MAX_ENDPOINT_LENGTH = 2048;

function isValidHttpOrHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:") {
      return Boolean(parsed.hostname);
    }
    if (parsed.protocol === "http:") {
      return (
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "[::1]"
      );
    }
    return false;
  } catch {
    return false;
  }
}

function isValidPushEndpoint(endpoint: string): boolean {
  if (!endpoint || endpoint.length > MAX_ENDPOINT_LENGTH) return false;
  if (/[\s\u0000-\u001f\u007f]/.test(endpoint)) return false;

  if (endpoint.startsWith("browser-notification:")) {
    const rest = endpoint.slice("browser-notification:".length);
    const originCandidate = rest.replace(/:\d{10,16}$/, "");
    return isValidHttpOrHttpsUrl(originCandidate);
  }

  // Endpoint push sungguhan harus milik layanan push browser resmi.
  return isAllowedPushHost(endpoint);
}

function parseSubscriptionKey(
  nestedValue: unknown,
  flatValue: unknown,
  nestedProvided: boolean,
  flatProvided: boolean,
): { ok: true; value: string } | { ok: false } {
  if (nestedProvided) {
    if (typeof nestedValue !== "string" || !nestedValue.trim()) {
      return { ok: false };
    }
    return { ok: true, value: nestedValue.trim() };
  }
  if (flatProvided) {
    if (typeof flatValue !== "string" || !flatValue.trim()) {
      return { ok: false };
    }
    return { ok: true, value: flatValue.trim() };
  }
  return { ok: true, value: "browser-local" };
}

export async function POST(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Belum login.", 401);

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Data langganan notifikasi tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) {
    return jsonError("Data langganan tidak valid.", 400);
  }

  const r = payload as Record<string, unknown>;
  const endpoint = typeof r.endpoint === "string" ? r.endpoint.trim() : "";

  if (!isValidPushEndpoint(endpoint)) {
    return jsonError("Endpoint notifikasi tidak valid.", 400);
  }

  let keysObj: Record<string, unknown> | null = null;
  if ("keys" in r && r.keys !== undefined) {
    if (typeof r.keys !== "object" || r.keys === null || Array.isArray(r.keys)) {
      return jsonError("Kunci langganan notifikasi tidak valid.", 400);
    }
    keysObj = r.keys as Record<string, unknown>;
  }

  const p256dhParsed = parseSubscriptionKey(
    keysObj?.p256dh,
    r.p256dh,
    keysObj !== null && "p256dh" in keysObj && keysObj.p256dh !== undefined,
    "p256dh" in r && r.p256dh !== undefined,
  );
  if (!p256dhParsed.ok) {
    return jsonError("Kunci p256dh tidak valid.", 400);
  }

  const authParsed = parseSubscriptionKey(
    keysObj?.auth,
    r.auth,
    keysObj !== null && "auth" in keysObj && keysObj.auth !== undefined,
    "auth" in r && r.auth !== undefined,
  );
  if (!authParsed.ok) {
    return jsonError("Kunci auth tidak valid.", 400);
  }

  const p256dh = p256dhParsed.value;
  const auth = authParsed.value;

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch {
    return jsonError("Gagal menyimpan langganan notifikasi.", 500);
  }

  const { error } = await admin.from("push_subscriptions").upsert(
    {
      user_id: user.id,
      endpoint,
      p256dh,
      auth,
    },
    { onConflict: "endpoint" },
  );
  if (error) return jsonError("Gagal menyimpan langganan notifikasi.", 500);

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function DELETE(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Belum login.", 401);

  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("user_id", user.id);
  if (error) return jsonError("Gagal menghapus langganan.", 500);

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
