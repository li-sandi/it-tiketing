import { NextResponse } from "next/server";
import { cekCronSecret } from "@/lib/cron-auth";
import { catatHeartbeat } from "@/lib/cron-heartbeat";
import { notifSlaAging, notifyTicketRecipients } from "@/lib/notifikasi";
import { ambangWarningMenit } from "@/lib/sla";
import { createAdminClient } from "@/lib/supabase/admin";
import { escapeHtml } from "@/lib/telegram";

const ACTIVE_STATUSES = ["baru", "diproses"] as const;

type SlaNotificationType =
  | "sla_respon_mendekati"
  | "sla_respon_lewat"
  | "sla_resolusi_mendekati"
  | "sla_resolusi_lewat";

type Candidate = {
  ticketId: string;
  type: SlaNotificationType;
  itId: string | null;
  siteId: string | null;
  ticketNumber: string;
  priority: string;
  description: string;
  // Kunci dedup: pengingat dikirim ulang kalau prioritas atau batasnya berubah.
  levelKey: string;
};

const PAGE_SIZE = 500;
const SEND_CONCURRENCY = 5;
// Ambang peringatan terbesar (P2/P3 = 15 menit) + sedikit cadangan.
const LOOKAHEAD_MINUTES = 20;

type ActiveTicket = {
  id: string;
  nomor_tiket: string;
  prioritas: string;
  status: string;
  it_id: string | null;
  site_id: string | null;
  deskripsi: string;
  sla_respon_batas: string | null;
  sla_resolusi_batas: string | null;
};

// Hanya tiket yang batasnya sudah dekat/lewat, dibaca per halaman supaya
// insiden massal tidak terpotong diam-diam di batas baris PostgREST.
async function loadDueTickets(
  admin: ReturnType<typeof createAdminClient>,
  now: number,
): Promise<ActiveTicket[]> {
  const horizon = new Date(now + LOOKAHEAD_MINUTES * 60 * 1000).toISOString();
  const rows: ActiveTicket[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await admin
      .from("tickets")
      .select(
        "id, nomor_tiket, prioritas, status, it_id, site_id, deskripsi, sla_respon_batas, sla_resolusi_batas",
      )
      .in("status", [...ACTIVE_STATUSES])
      // Tiket yang digabung ikut tiket induknya; pengingat cukup untuk induk.
      .is("digabung_ke_id", null)
      .or(`sla_respon_batas.lte.${horizon},sla_resolusi_batas.lte.${horizon}`)
      .order("id")
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`Gagal memuat tiket aktif: ${error.message}`);
    rows.push(...((data ?? []) as ActiveTicket[]));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}

async function runLimited<T>(items: T[], limit: number, worker: (item: T) => Promise<void>) {
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const item = items[index++];
      await worker(item);
    }
  });
  await Promise.all(runners);
}

function buildTicketLink(ticketId: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const url = new URL(`/tiket/${encodeURIComponent(ticketId)}`, base);
  return escapeHtml(url.toString());
}

async function findRecipients(
  admin: ReturnType<typeof createAdminClient>,
  candidate: Candidate,
) {
  if (candidate.itId) {
    const { data, error } = await admin
      .from("users")
      .select("id, nama, telegram_id")
      .eq("id", candidate.itId)
      .maybeSingle();
    if (error) throw new Error(`Gagal mencari IT pemegang tiket: ${error.message}`);
    if (data?.telegram_id) return [data];
  }

  if (candidate.siteId) {
    const { data, error } = await admin
      .from("users")
      .select("id, nama, telegram_id")
      .eq("peran", "it")
      .eq("site_id", candidate.siteId)
      .not("telegram_id", "is", null);
    if (error) throw new Error(`Gagal mencari IT di site: ${error.message}`);
    if (data?.length) return data;
  }

  const { data, error } = await admin
    .from("users")
    .select("id, nama, telegram_id")
    .eq("peran", "it")
    .not("telegram_id", "is", null);
  if (error) throw new Error(`Gagal mencari IT penerima: ${error.message}`);
  return data ?? [];
}

export async function GET(request: Request) {
  if (!cekCronSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const admin = createAdminClient();
    const now = Date.now();

    const tickets = await loadDueTickets(admin, now);

    const candidates: Candidate[] = [];
    const agingQueue: string[] = [];

    for (const ticket of tickets) {
      const warningMinutes = ambangWarningMenit(ticket.prioritas);
      const responseDeadline = ticket.sla_respon_batas
        ? new Date(ticket.sla_respon_batas).getTime()
        : null;
      const resolutionDeadline = ticket.sla_resolusi_batas
        ? new Date(ticket.sla_resolusi_batas).getTime()
        : null;

      if (ticket.status === "baru" && responseDeadline && Number.isFinite(responseDeadline)) {
        const nearThreshold = responseDeadline - warningMinutes * 60 * 1000;
        const type =
          now >= responseDeadline
            ? "sla_respon_lewat"
            : now >= nearThreshold
              ? "sla_respon_mendekati"
              : null;
        if (type) {
          candidates.push({
            ticketId: ticket.id,
            type,
            itId: ticket.it_id,
            siteId: ticket.site_id,
            ticketNumber: ticket.nomor_tiket,
            priority: ticket.prioritas,
            description: ticket.deskripsi,
            levelKey: `${ticket.prioritas}@${ticket.sla_respon_batas}`,
          });
        }
        if (
          now >= responseDeadline &&
          ["P3", "P2", "P1"].includes(ticket.prioritas)
        ) {
          agingQueue.push(ticket.id);
        }
      }

      if (ticket.status === "diproses" && resolutionDeadline && Number.isFinite(resolutionDeadline)) {
        const nearThreshold = resolutionDeadline - warningMinutes * 60 * 1000;
        const type =
          now >= resolutionDeadline
            ? "sla_resolusi_lewat"
            : now >= nearThreshold
              ? "sla_resolusi_mendekati"
              : null;
        if (type) {
          candidates.push({
            ticketId: ticket.id,
            type,
            itId: ticket.it_id,
            siteId: ticket.site_id,
            ticketNumber: ticket.nomor_tiket,
            priority: ticket.prioritas,
            description: ticket.deskripsi,
            levelKey: `${ticket.prioritas}@${ticket.sla_resolusi_batas}`,
          });
        }
      }
    }

    const results: Array<{ ticket: string; tipe: SlaNotificationType; terkirim: number }> = [];
    await runLimited(candidates, SEND_CONCURRENCY, async (candidate) => {
      try {
        const recipients = await findRecipients(admin, candidate);
        const late = candidate.type.endsWith("_lewat");
        const response = candidate.type.includes("respon");
        const label = response ? "SLA Respon" : "SLA Resolusi";
        const condition = late ? "TERLAMBAT" : "mendekati batas";
        const emoji = late ? "🔴" : "⏰";
        const description = escapeHtml(
          candidate.description.replace(/\s+/g, " ").trim().slice(0, 150),
        );
        const message = `${emoji} <b>${label} ${condition}</b>
${escapeHtml(candidate.ticketNumber)} — ${escapeHtml(candidate.priority)}

${description}

<a href="${buildTicketLink(candidate.ticketId)}">Buka tiket →</a>`;
        const outcome = await notifyTicketRecipients(
          candidate.ticketId,
          candidate.type,
          recipients.map(({ id, nama, telegram_id }) => ({ id, nama, telegram_id })),
          message,
          candidate.levelKey,
        );
        results.push({
          ticket: candidate.ticketNumber,
          tipe: candidate.type,
          terkirim: outcome.sent,
        });
      } catch (error) {
        console.error(`Gagal kirim SLA ${candidate.type} untuk ${candidate.ticketId}:`, error);
        results.push({
          ticket: candidate.ticketNumber,
          tipe: candidate.type,
          terkirim: 0,
        });
      }
    });

    const agedResults: Array<{ ticketId: string; from: string; to: string }> = [];
    for (const ticketId of agingQueue) {
      try {
        const { data: agedRows, error: ageError } = await admin.rpc(
          "age_overdue_ticket",
          { p_ticket_id: ticketId },
        );
        if (ageError) {
          console.error(`Gagal aging tiket ${ticketId}:`, ageError.message);
          continue;
        }
        const row = Array.isArray(agedRows) ? agedRows[0] : agedRows;
        if (row?.aged) {
          agedResults.push({
            ticketId,
            from: row.old_priority,
            to: row.new_priority,
          });
          await notifSlaAging(ticketId, row.old_priority, row.new_priority).catch(
            (err) => console.error(`Gagal notif aging ${ticketId}:`, err),
          );
        }
      } catch (err) {
        console.error(`Error aging ${ticketId}:`, err);
      }
    }

    await catatHeartbeat("sla-check");

    return NextResponse.json({
      ok: true,
      totalTiket: tickets.length,
      totalKandidat: candidates.length,
      hasil: results,
      aged: agedResults,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Terjadi kesalahan saat mengecek SLA.";
    await catatHeartbeat("sla-check", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
