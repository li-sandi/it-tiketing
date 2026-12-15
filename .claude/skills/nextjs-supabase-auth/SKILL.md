---
name: nextjs-supabase-auth
description: Integrasi Supabase Auth dengan Next.js App Router — sesi server, middleware, rute terlindung, undangan, dan pemisahan identitas login dari peran organisasi. Pakai untuk login/daftar/undangan/proteksi rute.
---

# Next.js + Supabase Auth

Adaptasi Paijo untuk proyek ini.

- Identitas ≠ peran: Supabase Auth membuktikan siapa; `profil+peran/site di DB
  menentukan boleh apa. Jangan simpan peran di metadata
  auth yang bisa diubah klien.
- Sesi dibaca dan diverifikasi di server (route handler/Server Component);
  middleware hanya gerbang kasar, bukan satu-satunya penegakan izin.
- Setiap rute internal memverifikasi: user login → site/peran
  aktif → peran cukup untuk aksi itu. Gagal salah satu =
  tolak tanpa membocorkan keberadaan data di luar haknya.
- Akun dibuat/diundang admin; tidak ada signup publik. Undangan:
  token acak di-hash, terikat email+peran+site, kedaluwarsa 7 hari,
  sekali pakai, kirim ulang membatalkan token lama.
- Reset kata sandi lewat alur resmi Supabase; tidak ada kata sandi buatan
  admin yang dikirim lewat chat/email polos.
- Service-role key hanya di server, tidak pernah `NEXT_PUBLIC_`, tidak
  pernah sampai ke bundle klien. Anon key dianggap publik: keamanan
  bertumpu pada RLS, bukan menyembunyikan anon key.
- Peran/site dicabut berlaku segera di request
  berikutnya, bukan menunggu token kedaluwarsa.
