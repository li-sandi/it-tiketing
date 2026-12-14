import { NextResponse } from "next/server";
import { getClientIp } from "@/lib/client-ip";
import { checkSameOrigin } from "@/lib/csrf";
import { getDefaultOrgId } from "@/lib/org";
import { checkEndpointRateLimit } from "@/lib/rate-limit";
import { getFeatureFlags } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// The panel re-queries on every typing pause, so search gets a generous
// budget. Gemini calls cost money and get a much smaller per-IP budget plus a
// global ceiling so spread-out abuse cannot run up the bill.
const SEARCH_LIMIT_PER_IP = 60;
const AI_LIMIT_PER_IP = 10;
const WINDOW_MINUTES = 15;
const DEFAULT_AI_GLOBAL_PER_HOUR = 300;
const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS });
}

function positiveIntEnv(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

async function aiBudgetAvailable(ip: string): Promise<boolean> {
  try {
    const perIp = await checkEndpointRateLimit({
      ip,
      bucket: "wiki-self-check-ai",
      limit: AI_LIMIT_PER_IP,
      windowMinutes: WINDOW_MINUTES,
    });
    if (!perIp.success) return false;
    const global = await checkEndpointRateLimit({
      ip: "global",
      bucket: "wiki-self-check-ai-global",
      limit: positiveIntEnv(
        process.env.GEMINI_SELF_CHECK_GLOBAL_PER_HOUR,
        DEFAULT_AI_GLOBAL_PER_HOUR,
      ),
      windowMinutes: 60,
    });
    return global.success;
  } catch (err) {
    console.error(
      "Rate limit AI self-check gagal:",
      err instanceof Error ? err.message : err,
    );
    return false;
  }
}

export async function POST(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const flags = await getFeatureFlags();
  if (!flags.ai_self_check_enabled) {
    return NextResponse.json(
      { articles: [], aiSummary: null },
      { headers: NO_STORE_HEADERS },
    );
  }

  const ip = getClientIp(request);
  try {
    const searchLimit = await checkEndpointRateLimit({
      ip,
      bucket: "wiki-self-check",
      limit: SEARCH_LIMIT_PER_IP,
      windowMinutes: WINDOW_MINUTES,
    });
    if (!searchLimit.success) {
      const retryAfter = Math.max(
        1,
        Math.ceil((searchLimit.reset - Date.now()) / 1000),
      );
      return NextResponse.json(
        { error: "Terlalu banyak permintaan. Coba lagi nanti." },
        {
          status: 429,
          headers: { ...NO_STORE_HEADERS, "Retry-After": String(retryAfter) },
        },
      );
    }
  } catch (err) {
    // Search only hits our own database, so keep it available if the limiter
    // backend is down. The Gemini budget below fails closed instead.
    console.error(
      "Rate limit self-check gagal:",
      err instanceof Error ? err.message : err,
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return jsonError("Payload tidak valid.", 400);
  }
  if (typeof payload !== "object" || payload === null) {
    return jsonError("Payload tidak valid.", 400);
  }

  const record = payload as Record<string, unknown>;
  const deskripsi =
    typeof record.deskripsi === "string" ? record.deskripsi.trim().slice(0, 500) : "";
  const categoryId =
    typeof record.categoryId === "string" ? record.categoryId.trim() : "";
  const grup = typeof record.grup === "string" ? record.grup.trim() : "";

  if (categoryId && !UUID_PATTERN.test(categoryId)) {
    return jsonError("ID kategori tidak valid.", 400);
  }

  if (deskripsi.length < 5 && !categoryId) {
    return NextResponse.json(
      { articles: [], aiSummary: null },
      { headers: NO_STORE_HEADERS },
    );
  }

  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (err) {
    console.error(
      "Konfigurasi Supabase admin tidak tersedia untuk self-check wiki:",
      err instanceof Error ? err.message : err,
    );
    return jsonError("Gagal mencari artikel bantuan.", 500);
  }
  // Public portal: tenant routing is not in place yet, so the default org.
  const orgId = getDefaultOrgId();
  const keywords = deskripsi
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 8);

  let articles: Array<{
    id: string;
    judul: string;
    grup: string;
    masalah: string;
    solusi: string;
  }> = [];

  if (keywords.length > 0) {
    const query = keywords.join(" or ");
    const { data } = await admin
      .from("knowledge_articles")
      .select("id, judul, grup, masalah, solusi")
      .eq("org_id", orgId)
      .eq("status", "published")
      .eq("is_internal", false)
      .textSearch("search_vector", query, { type: "websearch" })
      .limit(4);
    articles = data ?? [];
  }

  if (articles.length === 0 && (categoryId || grup)) {
    let fallbackQuery = admin
      .from("knowledge_articles")
      .select("id, judul, grup, masalah, solusi")
      .eq("org_id", orgId)
      .eq("status", "published")
      .eq("is_internal", false)
      .limit(3);
    if (categoryId) fallbackQuery = fallbackQuery.eq("category_id", categoryId);
    else if (grup) fallbackQuery = fallbackQuery.eq("grup", grup);
    const { data } = await fallbackQuery;
    articles = data ?? [];
  }

  // Optional Gemini RAG synthesis (never sends PII, contacts, or remote credentials)
  let aiSummary: string | null = null;
  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (
    geminiKey &&
    articles.length > 0 &&
    deskripsi.length >= 8 &&
    (await aiBudgetAvailable(ip))
  ) {
    try {
      const contextText = articles
        .map(
          (a, i) =>
            `[${i + 1}] ${a.judul}\nMasalah: ${a.masalah.slice(0, 250)}\nSolusi: ${a.solusi.slice(0, 500)}`,
        )
        .join("\n\n");

      const prompt = `Kamu adalah asisten IT internal. Berikan 2-4 langkah pemeriksaan mandiri singkat dalam bahasa Indonesia berdasarkan SOP berikut. Jangan mengarang langkah di luar SOP.\n\nKeluhan: ${deskripsi}\n\nSOP Referensi:\n${contextText}`;

      const model =
        process.env.GEMINI_MODEL?.trim().replace(/[^a-z0-9.-]/gi, "") ||
        DEFAULT_GEMINI_MODEL;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": geminiKey,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
          signal: AbortSignal.timeout(6_000),
        },
      );
      if (!res.ok) {
        console.error("Gemini self-check gagal:", res.status, model);
      } else {
        const json = (await res.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        aiSummary =
          json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? null;
      }
    } catch {
      aiSummary = null;
    }
  }

  return NextResponse.json(
    { articles, aiSummary },
    { headers: { "Cache-Control": "no-store" } },
  );
}
