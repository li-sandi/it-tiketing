# Log Perubahan Sistem IT Ticketing

Catatan perubahan untuk laporan ke atasan, urut dari yang terbaru. Satu entri per perubahan.

---

## 16 Desember 2026: Status layanan IT di beranda tampil "Off" di luar jam kerja

**Status:** belum aktif. Perubahan sudah dibuat dan dites di cabang `feat/status-layanan-jam-kerja` di komputer Miko, menunggu di-push dan digabung (merge) oleh Miko.

- **Apa yang berubah:** tanda status di beranda yang dulu selalu hijau ("Portal Layanan Aktif") sekarang mengikuti jam kerja **Senin s.d. Jumat, 08.00 - 17.00 WIB**. Di jam kerja tampil hijau "Layanan IT Buka". Di luar jam itu (malam, Sabtu, Minggu) tampil abu-abu "Layanan IT Off (di luar jam kerja)", disertai keterangan bahwa masalah **urgent yang bisa ditangani lewat remote tetap dilayani**, dan kapan layanan normal buka lagi (misalnya "besok pukul 08.00 WIB" atau "Senin pukul 08.00 WIB"). Keterangan jam layanan di bawah halaman juga ditambah kalimat yang sama.
- **Kenapa:** permintaan Miko. Jam 17.20 WIB tanda status masih hijau, sehingga karyawan bisa mengira tim IT masih siaga penuh.
- **Dampak untuk kantor:** karyawan tahu kapan IT buka normal, dan tetap tahu bahwa masalah mendesak di luar jam kerja masih bisa dibantu dari jarak jauh. Jam dihitung dengan waktu WIB, jadi hasilnya sama walau HP/laptop karyawan memakai zona waktu lain. Status diperbarui otomatis tiap menit tanpa perlu memuat ulang halaman.
- **Batasan:** hari libur nasional belum dihitung. Pada tanggal merah di hari kerja, status masih tampil "Buka".
- **Hasil audit:**
  - 5 tes otomatis baru untuk aturan jam kerja lolos di zona waktu Jakarta, UTC, dan New York (termasuk Rabu 17.20, Jumat 17.00, Sabtu, Minggu, dan pagi sebelum 08.00).
  - Pemeriksaan kode (ESLint) dan pemeriksaan tipe seluruh proyek (TypeScript) lolos tanpa error.
  - Keamanan: tidak ada data baru yang dikirim atau dibaca dari server; perubahan hanya tampilan. File lain tidak tersentuh.
  - Belum ada screenshot desktop/HP, karena aplikasi tidak bisa dijalankan dari sesi ini. Perlu dicek sekali setelah digabung.
- **Langkah berikutnya:** Miko push cabang dan gabungkan. Setelah live, cek beranda di luar jam kerja. Bila perlu, hari libur nasional bisa ditambahkan belakangan.

---

## 15 Desember 2026: Form lapor wajib mengisi ID karyawan

**Status:** sudah aktif di server utama (https://it-tiketing.vercel.app) sejak 15 Desember 2026 sore, atas persetujuan Miko. Kolom ID karyawan ditambahkan di database live lebih dulu, lalu kode digabung. Sudah dicek: form Lapor menampilkan isian ID karyawan, dan kiriman dengan ID asal ditolak server.

- **Apa yang berubah:** di form Lapor sekarang ada isian **ID karyawan** yang wajib diisi dengan format Debito: **DB lalu 9 angka** (tahun masuk, bulan masuk, nomor urut), contoh DB250102183. Di komputer letaknya di samping kolom nama, di HP di bawahnya. Tim IT bisa melihat ID ini di halaman detail tiket dan di pesan pemberitahuan tiket baru.
- **Kenapa:** permintaan Miko, supaya orang di luar kantor tidak bisa sembarangan mengirim tiket, dan setiap pelapor bisa dikenali.
- **Batasan yang disepakati:** sistem hanya mengecek format ID, tidak mencocokkan dengan daftar karyawan (Miko memilih tidak mengimpor daftar karyawan). Salah ketik dan iseng biasa tersaring, tapi orang yang tahu polanya masih bisa mengarang ID. Miko menerima ini untuk sementara.
- **Dampak untuk kantor:** pelapor perlu tahu ID karyawannya. Huruf kecil, spasi, atau mengetik 9 angka tanpa "DB" tetap diterima dan dirapikan otomatis. Kalau formatnya salah (misalnya bulan 13 atau jumlah angka kurang), form menolak dengan pesan yang jelas tepat di bawah isian. Tiket lama tidak terpengaruh. Form untuk karyawan yang punya akun tidak berubah, karena identitas mereka sudah diketahui dari akunnya.
- **Bukti uji:**
  - 152 tes otomatis lolos (zona waktu Jakarta dan UTC), termasuk tes format ID baru.
  - Uji coba di database lokal (bukan database kantor): kiriman dengan "250102183" tersimpan sebagai DB250102183 (tiket uji TKT-20261215-0004). Kiriman dengan ID asal ditolak oleh server.
  - Screenshot HP dan desktop ada di folder `docs/laporan-perubahan/bukti/2026-12-15-id-karyawan/`.
- **Langkah berikutnya:** kalau nanti iseng dengan ID karangan masih terjadi, bisa dipertimbangkan pencocokan dengan daftar karyawan.

---

## 15 Desember 2026: Halaman lapor dan status tiket dibuat lebih mudah untuk karyawan awam

**Status:** sudah aktif di server utama (https://it-tiketing.vercel.app) sejak 15 Desember 2026 sore. Digabung atas instruksi Miko, dan pemasangan berhasil.

- **Apa yang berubah:**
  - **Pilih masalah dua langkah.** Pertama pilih kelompok dengan tombol besar berbahasa sehari-hari ("Internet, Jaringan & VPN", "Perangkat & Aksesoris", "Laptop Lemot & Setup Laptop", "Aplikasi & Windows"). Setelah dibuka, baru muncul daftar masalahnya. Kode P0–P3 tidak ditampilkan lagi ke pelapor.
  - **Remote diutamakan.** Kalau masalahnya bisa dibantu dari jarak jauh, pilihan "Dibantu dari jarak jauh (disarankan)" langsung terpilih. Kotak AnyDesk/UltraViewer diberi petunjuk sederhana: cukup foto layar aplikasinya. Kotak itu disembunyikan kalau pelapor memilih "Teknisi datang ke meja", dan password remote tidak ikut terkirim.
  - **Pesan "Tiket berhasil dikirim".** Setelah melapor, muncul kotak hijau berisi nomor tiket dan tombol **Salin tautan** (plus **Bagikan ke DingTalk / aplikasi lain** di HP yang mendukung), dengan pengingat untuk menyimpan tautan.
  - **Isian kontak jujur.** Sekarang tertulis "Nama DingTalk, No. HP, atau email" supaya tim IT bisa menghubungi. Tulisan lama menjanjikan notifikasi ke nomor HP, padahal sistem tidak pernah mengirimnya.
  - **Bahasa awam.** "SLA/Respon/Resolusi" diganti "Ditanggapi / Target selesai". "Onsite/Remote" diganti "Teknisi datang ke meja / Dibantu dari jarak jauh". Ada contoh isian untuk cerita masalah, petunjuk nomor aset, dan "Poin kesulitan" (angka internal IT) tidak ditampilkan lagi ke pelapor.
  - **Pesan salah muncul di isian yang kurang.** Contohnya "Pilih dulu jenis masalahnya" muncul tepat di bawah pilihan masalah, dan halaman langsung bergulir ke sana. Kalau formulir gagal dimuat, pelapor melihat langkah jelas, bukan pesan teknis.
  - **Menu atas di HP** sekarang satu baris pendek: Lapor, Status, Panduan, Masuk. Tombol "Masuk Staf" diganti "Masuk", karena karyawan biasa juga bisa punya akun.
  - **Rating** di halaman status tidak lagi terpilih 5 bintang dari awal. Pelapor harus memilih sendiri, dan tombolnya bertuliskan "Sudah beres, tutup tiket".
  - Langkah solusi di Cek Mandiri yang tampil dengan tulisan "\n" sekarang dipecah jadi baris biasa.
- **Kenapa:** hasil audit kemudahan pakai. Karyawan yang tidak terbiasa teknologi bingung dengan istilah IT, daftar masalah yang panjang, dan isian password AnyDesk yang selalu muncul. Mereka juga tidak tahu tiketnya sudah terkirim atau belum.
- **Dampak untuk kantor:** melapor lebih cepat dan tidak menakutkan. Tiket lebih jarang "hilang" karena pelapor diingatkan menyimpan tautan. Tim IT lebih sering mendapat data remote yang dibutuhkan.
- **Bukti:**
  - 149 pengujian otomatis lolos, di zona waktu Asia/Jakarta dan UTC.
  - Pengecekan tipe dan `next build` berhasil.
  - Uji kirim tiket sungguhan dilakukan di database **lokal**, bukan database kantor.
  - Screenshot HP dan desktop sebelum dan sesudah ada di folder `docs/laporan-perubahan/bukti/2026-12-15-ramah-awam/`.
  - Setelah dipasang, halaman beranda, lapor, panduan, dan login di server utama sudah memakai tampilan baru. Pilihan masalah dua langkah juga tampil dengan data asli.
- **Belum dikerjakan / langkah berikutnya:**
  - Notifikasi lewat DingTalk belum ada. Sekarang kabar otomatis hanya lewat email. Ini dicatat sebagai usulan di TRACKER (F3) dan perlu keputusan cara kirimnya.
  - Petunjuk nomor aset sekarang menyebut lokasi stikernya: di bagian depan laptop (info dari Miko, 15 Desember 2026).
  - Halaman setelah login (Buat Tiket untuk user berakun) memakai komponen yang sama, tetapi tampilannya belum dicek dengan akun uji.

---

## 15 Desember 2026: Admin bisa mengganti kata sandi pengguna

**Status:** sudah aktif di server utama.

- **Apa:** di halaman Admin → Pengguna (Kelola User) sekarang ada tombol **Ganti sandi** di setiap baris pengguna. Admin mengetik kata sandi baru (minimal 8 karakter), lalu menekan Simpan.
- **Kenapa:** sebelumnya, kalau staf lupa kata sandi, kata sandinya hanya bisa diganti lewat dashboard Supabase. Cara itu teknis dan butuh akses khusus.
- **Dampak:**
  - Kata sandi lama langsung tidak berlaku.
  - Hanya admin yang bisa memakai fitur ini.
  - Setiap penggantian tercatat di log admin (siapa mengganti kata sandi siapa), tanpa mencatat kata sandinya.
  - Aplikasi tidak mengirim email ke pengguna, jadi admin perlu menyampaikan kata sandi baru secara langsung.
- **Bukti:**
  - 149 pengujian otomatis lolos.
  - Diuji di database lokal dengan akun uji: kata sandi lama ditolak, kata sandi baru bisa dipakai login, dan log admin tercatat.
  - Tampilan dicek di layar laptop dan HP.

---

## 15 Desember 2026: Pembaruan aplikasi dipasang

**Status:** sudah aktif di server utama.

- Semua perbaikan keamanan di bawah digabung ke versi utama aplikasi dan dipasang. Pemasangan berhasil.
- Pengecekan otomatis sebelum pemasangan juga diperbaiki. Sebelumnya pengecekan ini selalu gagal. Sekarang setiap perubahan dicek dulu sebelum digabung.
- **Bukti:**
  - 144 pengujian otomatis lolos.
  - 31 pengecekan hak akses per jenis pengguna lolos.
  - Halaman utama terbuka normal dengan data asli.

---

## 15 Desember 2026: Arah proyek ditegaskan, sistem internal Debito Terban

- Rencana menjadikan sistem ini produk untuk dijual (SaaS) dihentikan. Dokumen dan kode yang sempat dibuat untuk rencana itu disimpan sebagai arsip.
- Urutan kerja kembali ke rencana internal:
  1. amankan fondasi dulu;
  2. ukur pemakaian di Terban;
  3. baru tambah fitur.

---

## 15 Desember 2026: Akses langsung ke data dikunci

**Status:** sudah aktif.

- **Masalah:** orang yang tahu caranya bisa membaca atau mengubah sebagian data tanpa lewat aplikasi. Contohnya, daftar site dan jadwal IT bisa dibaca tanpa login.
- **Perbaikan:**
  - Pengunjung yang belum login tidak bisa lagi membaca atau mengubah data internal.
  - Akun yang sudah login tidak bisa menghapus data secara langsung.
  - Kode rahasia di link status tiket tidak bisa lagi diintip dari browser.
- **Dampak:** aplikasi berjalan seperti biasa.

---

## 15 Desember 2026: Celah "naik jabatan sendiri" ditutup

**Status:** sudah aktif.

- **Masalah:** akun yang sudah login bisa mengubah perannya sendiri menjadi admin. Penyebabnya adalah aturan akses lama di database.
- **Perbaikan:** aturan lama itu dihapus. Sekarang peran pengguna hanya bisa diubah oleh admin lewat halaman admin.
- **Dampak:** tidak ada perubahan bagi pengguna. Data peran masih wajar (1 admin, 4 staf IT), jadi tidak ada tanda celah ini pernah dipakai.

---

## 14 Desember 2026: Portal lapor publik lebih tahan penyalahgunaan

**Status:** sudah aktif sejak pembaruan 15 Desember.

- Pelapor tanpa akun tidak bisa lagi membanjiri antrian dengan tiket "darurat" (P0). Klaim darurat dibatasi per pengirim. Tiket di atas batas itu tetap dibuat, tetapi dengan prioritas normal.
- Fitur saran solusi otomatis (Cek Mandiri) diberi batas pemakaian, supaya kuota layanan AI yang berbayar tidak habis.
- Pencarian nomor aset tidak bisa lagi dipakai untuk memancing data perangkat lain, termasuk ID AnyDesk dan UltraViewer.

---

## Belum selesai (per 15 Desember 2026)

| Hal | Status | Yang dibutuhkan |
|---|---|---|
| Pengingat batas waktu (SLA) otomatis + alarm kalau macet | Siap, belum dinyalakan | Miko mengisi 4 kunci rahasia di pengaturan database |
| Verifikasi anti-robot di form lapor (Cloudflare Turnstile, gratis) | Setengah jadi | Akun Cloudflare gratis |
| Mode gangguan massal (banyak laporan untuk satu masalah digabung jadi satu tiket induk) | Belum mulai | - |
| Prioritas tiket dari pengguna login dihitung di server | Belum mulai | - |
| Kabar perkembangan tiket lewat DingTalk | Usulan, belum dibangun | Keputusan cara kirim (bot grup atau API perusahaan) dan cek biaya |

Catatan: pengingat SLA otomatis selama ini ternyata tidak berjalan. Ini prioritas berikutnya.
