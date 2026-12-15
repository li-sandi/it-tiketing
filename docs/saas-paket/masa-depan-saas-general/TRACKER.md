# Tracker — SaaS Multi-Tenant IT+GA Ticketing

Perbarui file ini setiap langkah selesai: centang, tulis bukti (PR/tes/
screenshot), dan sebutkan langkah berikutnya. Jangan centang tanpa bukti.

- [ ] Fase 0 — Gerbang fondasi + kerangka tenant
  - [ ] Rencana Fase 0 disetujui Liandi
  - [ ] Skema organizations/memberships/peran + RLS + FK komposit
  - [ ] Matriks isolasi tenant otomatis hijau di CI
  - [ ] Lima P0 tertutup dengan tes regresi (PRD §3, §9.1–9.3)
  - [ ] Cron + heartbeat + alarm terbukti (simulasi cron mati)
- [ ] Fase 1 — Akun, organisasi, onboarding (daftar→tiket pertama tanpa dashboard Supabase)
- [ ] Fase 2 — Tiketing inti + jalur publik /o/[slug]/lapor + token status + insiden massal
- [ ] Fase 3 — Aset, stok, approval, kredensial remote, dashboard, KB SOP, notifikasi 1 kanal
- [ ] Fase 4 — Import/ekspor, billing manual, batas paket, trial→tenggang→hapus tenant
- [ ] Fase 5 — Kesiapan jualan: landing/harga, privasi+syarat, backup+restore drill, alarm
- [ ] Fase 6 — Pilot tertutup 3–5 tenant, ukur adopsi, nilai kriteria sukses PRD §11

Gerbang yang tidak boleh dilompati: signup publik hanya sesudah Fase 0 lolos
+ pilot terbukti + instruksi Liandi. Keputusan MENUNGGU LIANDI (PRD §6)
dijawab sebelum fase yang bergantung padanya dimulai.
