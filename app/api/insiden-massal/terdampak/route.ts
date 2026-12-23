import { NextResponse } from "next/server";
import { getClientIp } from "@/lib/client-ip";
import { checkSameOrigin } from "@/lib/csrf";
import { checkEndpointRateLimit } from "@/lib/rate-limit";
import { getInsidenMassal } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/admin";

const NO_STORE = { "Cache-Control": "no-store" };

// Satu kantor bisa keluar lewat satu IP publik (NAT), jadi batasnya longgar:
// tombol ini hanya menambah angka di tiket induk, tidak membuat tiket.
const BATAS_PER_IP = 500;
const JENDELA_MENIT = 15;

function jsonError(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE });
}

/** "Saya juga terdampak": tambah 1 ke jumlah user terdampak tiket induk. */
export async function POST(request: Request) {
  const originError = checkSameOrigin(request);
  if (originError) return jsonError(originError, 403);

  const insiden = await getInsidenMassal();
  if (!insiden.aktif || !insiden.induk_id) {
    return jsonError("Tidak ada gangguan massal yang sedang berlangsung.", 409);
  }

  const ip = getClientIp(request);
  try {
    const hasil = await checkEndpointRateLimit({
      ip,
      bucket: "insiden-terdampak",
      limit: BATAS_PER_IP,
      windowMinutes: JENDELA_MENIT,
    });
    if (!hasil.success) {
      return jsonError("Terlalu banyak permintaan. Coba lagi beberapa menit lagi.", 429);
    }
  } catch (err) {
    console.error("Rate limit terdampak gagal:", err);
    return jsonError("Layanan sedang sibuk. Coba lagi sebentar.", 503);
  }

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("tambah_terdampak_insiden", {
    p_ticket_id: insiden.induk_id,
  });
  if (error) {
    console.error("Gagal menambah jumlah terdampak:", error.message);
    return jsonError("Gagal mencatat. Coba lagi.", 500);
  }
  if (data === null) {
    return jsonError("Gangguan ini sudah selesai ditangani.", 409);
  }

  return NextResponse.json(
    { ok: true, jumlahTerdampak: data as number },
    { headers: NO_STORE },
  );
}
