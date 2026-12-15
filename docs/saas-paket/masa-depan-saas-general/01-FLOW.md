# Flow — SaaS Multi-Tenant IT+GA (v1)

Keputusan Liandi 14 Des 2026: langsung SaaS multi-tenant. Dokumen ini pasangan
`07-PRD-SAAS-MULTITENANT.md` dan `08-ERD-DAN-FASE-SAAS.md`. Disusun Paijo +
AI penantang (ai-build-flow langkah 1–3). Semua flow di bawah adalah target v1;
yang tidak ada di sini tidak dibangun di v1.

Prinsip flow: satu janji sempit — *karyawan lapor tanpa akun, IT/GA mengerjakan
dari satu antrian, atasan melihat ringkasannya, aset tercatat* — untuk banyak
perusahaan (tenant) yang datanya terisolasi total.

## Aktor

- **Pengunjung/pelapor publik**: karyawan tenant, tanpa akun, lewat QR/link `/o/[slug]/lapor`.
- **Requester**: karyawan tenant dengan akun (opsional, untuk riwayat sendiri).
- **Agent**: staf IT/GA tenant yang mengerjakan tiket (departemen: IT / GA / Umum).
- **Admin tenant**: mengatur kategori, SLA, user, aset, langganan.
- **Owner tenant**: admin + billing + hapus organisasi + ekspor penuh. Minimal 1, tidak bisa dihapus sebelum owner lain ada.
- **Platform admin**: operator SaaS (Liandi). Peran terpisah total dari peran tenant;
  akses data tenant hanya sementara, beralasan, teraudit (flow 9).

Satu orang (satu email) boleh tergabung di beberapa organisasi dengan peran
berbeda. Konteks organisasi aktif selalu eksplisit di URL dan diverifikasi server
di setiap request; tidak pernah dipercaya dari body request atau localStorage saja.

## Flow 1 — Daftar perusahaan & onboarding

1. Pengunjung membuka halaman daftar → isi nama perusahaan, nama owner, email,
   kata sandi → verifikasi email (wajib; tanpa verifikasi organisasi tidak aktif).
2. Sistem membuat organisasi + slug unik dari nama perusahaan (aturan slug di PRD),
   owner sebagai anggota pertama, langganan **trial 14 hari fitur Pro**, dan
   menyalin template bawaan: kategori 2 langkah, preset SLA, jam kerja
   Senin–Jumat Asia/Jakarta, hari libur nasional sebagai saran yang bisa diubah.
3. Wizard onboarding 4 langkah yang bisa dilewati dan dilanjutkan nanti:
   (a) undang agent/admin via email, (b) import user/aset dari CSV/Excel
   (flow 7) atau tambah manual, (c) cek kategori+SLA, (d) unduh QR `/lapor`
   untuk ditempel/dibagikan.
4. Selesai bila: tiket pertama bisa dibuat dari QR tanpa sentuhan dashboard
   Supabase oleh siapa pun.
Cabang error: email sudah terdaftar → tawarkan masuk lalu buat organisasi baru
dari akun yang sama; slug bentrok → usulkan slug lain, jangan gagal diam-diam;
undangan kedaluwarsa (7 hari) → admin bisa kirim ulang, token undangan lama mati.

## Flow 2 — Pelapor publik membuat tiket (tanpa akun)

1. Scan QR / buka `/o/[slug]/lapor` → halaman menyebut nama perusahaan dengan
   jelas (pelapor harus yakin lapor ke perusahaan yang benar).
2. Pilih kategori 2 langkah → isi judul, deskripsi, nama, kontak (WA/email),
   nomor aset bila ada, lampiran foto opsional (maks ukuran+jumlah per PRD).
   Cek Mandiri/KB sederhana boleh tampil sebagai saran artikel bila tenant
   mengaktifkannya; tidak ada AI/self-check berbayar di v1.
3. Kirim → server memvalidasi: tenant aktif & tidak dibekukan, rate limit
   per tenant + global, CAPTCHA/Turnstile bila ambang terlampaui, nomor aset
   dicocokkan persis (`eq()` ternormalisasi) hanya di dalam organisasi itu.
   Klaim "banyak user terdampak" dari publik **tidak** otomatis jadi P0;
   ia jadi sinyal yang dinilai agent (atau mode insiden massal, flow 6).
4. Pelapor menerima tautan status bertoken: `/o/[slug]/status/[token]`.
   Token acak panjang, di-hash di DB, terikat satu tiket + satu organisasi,
   ada masa berlaku dan bisa dirotasi admin/agent.
5. Di halaman status pelapor bisa: melihat status+balasan publik, berkomentar,
   menambah lampiran, memberi rating saat tiket selesai. Komentar internal
   agent tidak pernah tampil di sini.
Cabang error: tenant trial/langganan masuk masa tenggang baca-saja → form
menampilkan pesan jujur "layanan perusahaan ini sedang tidak aktif, hubungi
admin perusahaan" (bukan error teknis, bukan tiket hilang diam-diam);
rate limit kena → pesan tunggu yang jelas + jalur kontak darurat tenant bila diatur.

## Flow 3 — Agent mengerjakan tiket

1. Agent masuk → memilih organisasi (bila lebih dari satu) → antrian
   `/o/[slug]/antrian` urut prioritas + tenggat SLA terdekat, filter
   departemen/status/kategori/penanggung jawab.
2. Ambil tiket (claim) atau ditugaskan admin → status berjalan, jam SLA respon
   berhenti, jam resolusi jalan sesuai jam kerja tenant.
3. Agent membuka detail: riwayat, aset terkait + riwayat tiket aset itu,
   komentar publik vs catatan internal (terpisah tegas), lampiran.
   Kredensial remote (AnyDesk/UV + kata sandi sementara) hanya bila tenant
   mengaktifkan fitur ini: diminta dari pelapor lewat halaman status, terenkripsi,
   kedaluwarsa maks 24 jam, terhapus otomatis saat tiket selesai, setiap
   pembukaan tercatat audit. Platform admin tidak pernah bisa melihatnya.
4. Agent bisa: membalas publik, mencatat internal, mengubah prioritas
   (dengan alasan tercatat), pause SLA dengan alasan (menunggu pelapor/vendor/
   pengadaan), serah-terima ke agent lain, menggabungkan duplikat ke tiket induk.
5. Selesai → pelapor menerima kabar (halaman status + kanal notifikasi tenant),
   rating diminta, tiket auto-close setelah masa tunggu yang diatur tenant
   bila tidak ada balasan; pelapor bisa reopen dalam masa itu.
Cabang error: dua agent claim bersamaan → satu menang, yang lain diberi tahu
siapa pemegangnya; stok/aset yang dijanjikan ke dua tiket → sistem menolak
janji kedua (reservasi), bukan membiarkan keduanya berharap.

## Flow 4 — Admin tenant mengatur

Kategori (tambah/ubah/nonaktifkan; kategori terpakai tidak dihapus keras),
preset SLA per prioritas + jam kerja + hari libur tenant, anggota+peran,
aset (CRUD + import + ekspor), template balasan, pengaturan notifikasi,
pengaturan halaman lapor (nama tampil, kontak darurat, aktif/nonaktif publik).
Semua perubahan pengaturan tercatat di audit log tenant.

## Flow 5 — Atasan melihat ringkasan

Dashboard satu halaman: tiket masuk/selesai periode ini, yang melewati SLA,
kategori terbanyak, aset paling sering bermasalah, beban per agent (tanpa
peringkat mempermalukan), tren mingguan. Angka dashboard = angka dari data
yang sama dengan antrian (satu sumber), dan laporan kepatuhan SLA hanya
dipercaya bila heartbeat cron sehat — bila cron mati, dashboard menampilkan
badge jujur "data SLA mungkin tidak mutakhir", bukan angka menggelembung.

## Flow 6 — Insiden massal

Admin/agent menyatakan insiden massal (mis. internet kantor mati) → banner di
halaman lapor tenant + tiket induk. Pelapor berikutnya diarahkan "saya juga
terdampak" (satu klik, tercatat jumlahnya) alih-alih membuat tiket duplikat
atau kena rate limit. Insiden ditutup → semua yang terdampak menerima kabar
lewat halaman status masing-masing. Insiden satu tenant tidak memengaruhi
tenant lain dalam bentuk apa pun.

## Flow 7 — Import & ekspor data

Import CSV/Excel user dan aset: unduh template → unggah → pratinjau +
validasi per baris → laporan baris gagal dengan alasan → konfirmasi →
hasil ringkas. Import ulang file yang sama idempoten (kunci alami: email
untuk user, nomor aset untuk aset) — tidak menggandakan. Ekspor tiket/aset/
user milik organisasi sendiri (CSV), tercatat audit, ada batas ukuran/frekuensi.
Ekspor adalah hak keluar pelanggan: tersedia juga di masa tenggang.

## Flow 8 — Trial, langganan, masa tenggang (billing manual v1)

1. Trial 14 hari Pro tanpa kartu. Pengingat hari ke-11 dan ke-14 ke owner.
2. Owner memilih paket → halaman pembayaran menampilkan instruksi transfer
   manual + kode unik/berita transfer → owner konfirmasi sudah transfer →
   platform admin memverifikasi dan mengaktifkan (tercatat audit) → masa
   aktif bertambah sesuai periode yang dibayar. Payment gateway = non-goal v1.
3. Batas paket (agent, modul, lampiran) ditegakkan server; melewati batas =
   ditolak dengan pesan upgrade yang jelas, data lama tidak hilang.
4. Langganan habis → masa tenggang baca-saja 30 hari: data bisa dilihat dan
   diekspor, tiket baru dari publik ditolak dengan pesan jujur (flow 2),
   tidak ada penghapusan diam-diam. Sesudah tenggang + pemberitahuan terakhir,
   organisasi dihapus permanen termasuk storage (flow 10).

## Flow 9 — Platform admin & akses dukungan

Platform admin melihat daftar tenant + status langganan + kesehatan sistem
(heartbeat cron, error, kuota) **tanpa** isi tiket tenant secara bawaan.
Untuk membantu tenant: minta akses dukungan (alasan wajib) → akses baca
sementara (maks 24 jam) ke organisasi itu, tercatat audit yang tidak bisa
dihapus operator, admin tenant menerima pemberitahuan. Kredensial remote
tenant tidak pernah termasuk akses ini. Platform admin juga bisa membekukan
tenant spam/penyalahgunaan (dengan alasan tercatat + pemberitahuan owner).

## Flow 10 — Hapus organisasi

Owner meminta hapus (konfirmasi kata sandi + ketik slug) → ekspor terakhir
ditawarkan → soft-delete + masa tenggang 30 hari (bisa dibatalkan owner) →
hapus permanen DB + storage + token + undangan; slug tidak langsung bisa
dipakai organisasi lain (masa karantina slug). Log audit platform tentang
penghapusan dipertahankan terpisah tanpa isi data tenant.

## Flow sistem — cron, notifikasi, alarm

Satu pemicu cron otoritatif menjalankan: peringatan SLA, aging, auto-close,
kedaluwarsa token/undangan/kredensial remote, pengingat trial/langganan,
laporan mingguan per tenant. Setiap run mencatat heartbeat (mulai, selesai,
hasil per tenant). Pemrosesan per tenant terisolasi dan berpaginasi: tenant
besar tidak menunda tenant lain. Dedup notifikasi per (tenant, tiket, jenis,
level, penerima). Cron gagal/terlambat melewati ambang → alarm ke platform
admin (Telegram) + badge kejujuran di dashboard tenant. Notifikasi tenant:
satu kanal utama terbukti di v1 (Telegram grup IT tenant ATAU email — diputuskan
di PRD), pemetaan kanal ke organisasi diverifikasi saat penautan (kode tautan
sekali pakai dari halaman pengaturan tenant); salah petakan harus mustahil,
bukan sekadar tidak diharapkan.
