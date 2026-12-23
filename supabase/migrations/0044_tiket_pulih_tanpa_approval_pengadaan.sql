-- 0044: tiket yang kembali dari "menunggu pengadaan" bisa diambil IT lagi.
--
-- Masalah (live 23 Des 2026, TKT-20261223-0010): saat stok kosong, tiket baru
-- diberi approval_status 'menunggu' supaya GA/Admin menyetujui pembelian.
-- Begitu stok diisi dan tiket dikembalikan ke antrian, status persetujuan itu
-- tetap 'menunggu', padahal kategorinya tidak butuh persetujuan. Tombol Ambil
-- lalu ditolak dengan "masih menunggu persetujuan GA/Admin".
--
-- Perbaikan: ketika tiket keluar dari menunggu_pengadaan karena barang sudah
-- ada, persetujuan pembelian yang masih menunggu tidak diperlukan lagi.
-- approval_status dihitung ulang dari aturan biasa (kategori butuh approval atau
-- rekomendasi upgrade RAM). Keputusan GA yang sudah diambil (disetujui/ditolak)
-- tidak diubah.

create or replace function public.cek_stok_keluar_pengadaan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stock public.inventory_stocks%rowtype;
  v_bebas integer;
  v_butuh_approval boolean := false;
begin
  if old.status = 'menunggu_pengadaan'
     and new.status not in ('menunggu_pengadaan', 'selesai', 'ditutup')
     and new.stock_kode is not null then
    select * into v_stock
    from public.inventory_stocks
    where kode = new.stock_kode
    for update;

    if found then
      v_bebas := v_stock.jumlah_stok - public.stok_dipesan(v_stock.id);
      if v_bebas <= 0 then
        raise exception 'Stok % belum tersedia untuk tiket ini (stok %, sudah dipesan tiket lain %).',
          v_stock.nama, v_stock.jumlah_stok, public.stok_dipesan(v_stock.id)
          using errcode = 'P0001';
      end if;
    end if;

    if new.approval_status = 'menunggu' then
      select coalesce(c.butuh_approval, false)
      into v_butuh_approval
      from public.categories c
      where c.id = new.category_id;

      if not coalesce(v_butuh_approval, false)
         and not coalesce(new.rekomendasi_upgrade_ram, false) then
        new.approval_status := 'tidak_perlu';
      end if;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.cek_stok_keluar_pengadaan() from public, anon, authenticated;

-- Tiket yang sudah terlanjur dikembalikan dengan persetujuan pembelian tersangkut.
update public.tickets t
set approval_status = 'tidak_perlu'
from public.categories c
where c.id = t.category_id
  and t.stock_kode is not null
  and t.status not in ('menunggu_pengadaan', 'selesai', 'ditutup')
  and t.approval_status = 'menunggu'
  and t.it_id is null
  and not coalesce(c.butuh_approval, false)
  and not coalesce(t.rekomendasi_upgrade_ram, false);
