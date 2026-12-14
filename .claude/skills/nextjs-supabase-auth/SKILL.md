---
name: nextjs-supabase-auth
description: Integrasi Supabase Auth dengan Next.js App Router — sesi server, middleware, rute terlindung, undangan, dan pemisahan identitas login dari peran organisasi. Pakai untuk login/daftar/undangan/proteksi rute.
---

# Next.js + Supabase Auth

Adaptasi Paijo untuk proyek ini.

- Identitas ≠ peran: Supabase Auth membuktikan siapa; `memberships`
  menentukan boleh apa di organisasi mana. Jangan simpan peran di metadata
  auth yang bisa diubah klien.
- Sesi dibaca dan diverifikasi di server (route handler/Server Component);
  middleware hanya gerbang kasar, bukan satu-satunya penegakan izin.
- Setiap rute `/o/[slug]/...` memverifikasi: user login → slug organisasi
  ada → membership aktif → peran cukup untuk aksi itu. Gagal salah satu =
  tolak tanpa membocorkan keberadaan data tenant lain.
- Daftar: verifikasi email wajib sebelum organisasi aktif. Undangan:
  token acak di-hash, terikat organisasi+email+peran, kedaluwarsa 7 hari,
  sekali pakai, kirim ulang membatalkan token lama.
- Reset kata sandi lewat alur resmi Supabase; tidak ada kata sandi buatan
  admin yang dikirim lewat chat/email polos.
- Service-role key hanya di server, tidak pernah `NEXT_PUBLIC_`, tidak
  pernah sampai ke bundle klien. Anon key dianggap publik: keamanan
  bertumpu pada RLS, bukan menyembunyikan anon key.
- Keluar dari organisasi / peran dicabut berlaku segera di request
  berikutnya, bukan menunggu token kedaluwarsa.
