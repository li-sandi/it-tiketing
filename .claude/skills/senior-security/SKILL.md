---
name: senior-security
description: Sudut pandang keamanan senior — threat modeling, secure design review, triase celah, defense in depth. Pakai saat merancang fitur permukaan publik, auth, token, upload, kredensial, atau meninjau PR sensitif. Defensif saja, untuk kode milik Liandi.
---

# Senior Security

Adaptasi Paijo untuk proyek ini. Aset yang dijaga: data tiket/aset banyak
perusahaan, kredensial remote karyawan mereka, dan kepercayaan pelanggan.

## Ancaman utama produk ini

1. Tenant A membaca/menulis data tenant B (RLS bolong, service-role lupa
   filter, PostgREST langsung, storage, cache, FTS, ekspor).
2. Anonim menyalahgunakan jalur publik (banjir tiket, enumerasi aset,
   membakar kuota/biaya, menebak token).
3. Agent/requester melampaui perannya (kolom sensitif, catatan internal,
   kredensial remote tanpa audit).
4. Operator/platform mengakses data tenant tanpa jejak.
5. Secret bocor (repo, log, PR, chat, bundle klien).

## Pagar rancangan

- Setiap fitur baru menjawab tertulis: siapa aktornya, data organisasi mana,
  apa yang terjadi bila ID/token ditebak, apa batas rate/kuotanya, apa
  auditnya. Tidak bisa menjawab = belum siap dibangun.
- Token apa pun (status publik, undangan, tautan kanal): acak panjang,
  di-hash saat disimpan, kedaluwarsa, bisa dicabut/rotasi, terikat sasaran.
- Upload: validasi mime+ukuran server, kuota per tenant, bucket privat,
  nama file tidak dipercaya, tidak ada eksekusi dari lampiran.
- Kredensial remote: enkripsi AES-256-GCM, kedaluwarsa maks 24 jam,
  auto-purge saat tiket selesai, audit tiap pembukaan, platform tidak bisa melihat.
- Rate limit dua lapis (per tenant + global), IP tepercaya platform,
  CAPTCHA saat ambang, kemampuan membekukan tenant penyalahgunaan.
- Header keamanan, CSRF untuk mutasi berbasis cookie, error DB tidak
  diteruskan ke klien, dependensi diperbarui + audit kerentanan berkala.
- Insiden: prosedur tertulis (bekukan, cabut token/secret, beri tahu tenant
  terdampak, catat kronologi) sebelum tenant berbayar pertama.

Temuan celah: buktikan dengan reproduksi di lingkungan uji, nilai dampak
lintas tenant, tambal + tes regresi. Jangan menambal diam-diam tanpa tes.
