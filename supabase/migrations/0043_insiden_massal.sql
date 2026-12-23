-- 0043: mode gangguan massal (F2-4, audit 8 Des 2026).
--
-- Status gangguan disimpan di settings.insiden_massal (lihat lib/insiden-massal.ts).
-- Migrasi ini hanya menambah satu RPC: tombol "Saya juga terdampak" menambah
-- jumlah_user_terdampak tiket induk secara atomik, tanpa membuat tiket baru.
-- Hanya service role (route server yang sudah memeriksa rate limit) yang boleh memanggil.

create or replace function public.tambah_terdampak_insiden(p_ticket_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jumlah integer;
begin
  update public.tickets
  set jumlah_user_terdampak = coalesce(jumlah_user_terdampak, 0) + 1
  where id = p_ticket_id
    and digabung_ke_id is null
    and status not in ('selesai', 'ditutup')
  returning jumlah_user_terdampak into v_jumlah;

  return v_jumlah;
end;
$$;

revoke all on function public.tambah_terdampak_insiden(uuid) from public, anon, authenticated;
grant execute on function public.tambah_terdampak_insiden(uuid) to service_role;

insert into public.settings (kunci, nilai, deskripsi)
values (
  'insiden_massal',
  '{"aktif": false}'::jsonb,
  'Mode gangguan massal: tiket induk, judul banner, kategori dan site yang digabung otomatis.'
)
on conflict (kunci) do nothing;
