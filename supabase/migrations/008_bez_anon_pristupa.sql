-- RENT PRO 7 · Funkcije baze može da pozove samo prijavljen korisnik (anon nema pristup).
revoke execute on function public.korisnici_agencije() from public, anon;
revoke execute on function public.napravi_backup(text) from public, anon;
revoke execute on function public.proveri_backup(bigint) from public, anon;
revoke execute on function public.sistem_info() from public, anon;
revoke execute on function public.super_agencije() from public, anon;
revoke execute on function public.super_postavi_agenciju(uuid, boolean, text) from public, anon;
revoke execute on function public.uvezi_podatke(jsonb, boolean) from public, anon;
revoke execute on function public.vrati_backup(bigint, text) from public, anon;
grant execute on function public.korisnici_agencije() to authenticated;
grant execute on function public.napravi_backup(text) to authenticated;
grant execute on function public.proveri_backup(bigint) to authenticated;
grant execute on function public.sistem_info() to authenticated;
grant execute on function public.super_agencije() to authenticated;
grant execute on function public.super_postavi_agenciju(uuid, boolean, text) to authenticated;
grant execute on function public.uvezi_podatke(jsonb, boolean) to authenticated;
grant execute on function public.vrati_backup(bigint, text) to authenticated;
