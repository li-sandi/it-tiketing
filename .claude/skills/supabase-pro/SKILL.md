---
name: supabase-pro
description: Pengembangan backend Supabase — Postgres, Auth, Storage, Row Level Security, migrasi, dan RPC. Pakai untuk skema, policy, storage, atau fungsi database apa pun.
---

# Supabase Pro

Adaptasi Paijo untuk proyek ini. Pasangan wajib: `saas-multitenancy`.

- RLS aktif di semua tabel tenant, policy per operasi berbasis keanggotaan.
  Policy ditulis eksplisit dan dites; `using (true)` pada tabel tenant dilarang.
- Fungsi helper policy (`is_member`, `has_role`) satu sumber, `security
  definer` hanya bila perlu dan dengan `search_path` terkunci.
- Di fungsi PL/pgSQL `RETURNS TABLE`, jangan rujuk nama kolom OUT secara
  telanjang di klausa SQL — selalu kualifikasi (`t.id`, `tickets.id`).
  Ambiguity 42702 pernah mematikan fitur produksi di proyek Liandi lain.
- Ekstensi pgcrypto di Supabase ada di skema `extensions`, bukan `public`:
  panggil `extensions.hmac/digest` dari fungsi ber-`search_path=public`.
- Migrasi aditif bernomor, idempoten sejauh masuk akal, status live dicatat
  README+CHANGELOG di PR yang sama. Migrasi gagal dalam transaksi =
  rollback penuh; verifikasi rollback sebelum mencoba lagi.
- RPC `security definer` adalah permukaan publik: validasi organisasi+peran
  di dalam fungsi, jangan percaya parameter organisasi dari pemanggil.
- Storage: bucket privat, path per organisasi, policy storage, signed URL
  umur pendek. Bucket publik untuk lampiran tenant dilarang.
- Cabut grant yang tidak perlu: revoke dari `public, anon` untuk mencapai
  "authenticated saja" — revoke PUBLIC saja tidak menghapus grant anon eksplisit.
- Verifikasi RLS/grant terhadap DB uji dengan skrip yang hasilnya dicatat,
  bukan diasumsikan dari file migrasi.
