---
name: nextjs-pro
description: Next.js idiomatik untuk produksi — App Router, Server Components, route handler, caching yang benar, dan deploy. Pakai saat menulis/meninjau struktur aplikasi, halaman, atau API route.
---

# Next.js Pro

Adaptasi Paijo untuk proyek ini (Next.js App Router + Supabase).

- Server Component sebagai bawaan; Client Component hanya untuk interaksi.
  Data tenant tidak pernah diambil di klien lalu disaring di klien.
- Route handler = batas kepercayaan: autentikasi, keanggotaan organisasi,
  peran, validasi input (skema eksplisit), batas paket — semua di server,
  sebelum query apa pun. Organisasi dari sesi, bukan body.
- Cache: data tenant tidak boleh masuk cache bersama tanpa kunci organisasi.
  Halaman `/o/[slug]/...` dinamis per tenant; jangan static-cache halaman
  berisi data tenant. Invalidasi sesudah mutasi harus menyebut organisasi.
- Error: pesan pengguna Bahasa Indonesia yang jujur dan bisa ditindaklanjuti;
  detail error DB/stack tidak diteruskan ke klien, dicatat di log server
  tanpa secret/data sensitif tenant.
- Form publik: validasi server tetap wajib walau klien sudah memvalidasi;
  lampiran divalidasi mime/ukuran di server.
- Performa: paginasi antrian/riwayat, hindari N+1, ukur halaman berat
  (antrian/dashboard) dengan data realistis sebelum klaim cepat.
- Build harus lolos typecheck+lint+tes di CI; env yang kurang gagal dengan
  pesan jelas saat start, bukan error misterius saat runtime.
