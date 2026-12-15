import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type CronJob = "sla-check" | "auto-close";

// Dibaca job pg_cron `heartbeat-alarm`: kalau `terakhir_ok` basi, alarm Telegram
// dikirim langsung dari database, jadi tetap jalan walau app mati.
export async function catatHeartbeat(job: CronJob, error?: string) {
  const now = new Date().toISOString();
  const row: Record<string, string> = error
    ? { job, terakhir_error: now, pesan_error: error.slice(0, 500), diperbarui_pada: now }
    : { job, terakhir_ok: now, diperbarui_pada: now };

  try {
    const { error: upsertError } = await createAdminClient()
      .from("cron_heartbeats")
      .upsert(row, { onConflict: "job" });
    if (upsertError) {
      console.error(`Gagal mencatat heartbeat ${job}:`, upsertError.message);
    }
  } catch (err) {
    console.error(`Gagal mencatat heartbeat ${job}:`, err);
  }
}
