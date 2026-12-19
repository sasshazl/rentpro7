-- RENT PRO 7 CLOUD v1.0 · migracija 005: kod pozivnice (zaštita od preuzimanja tuđe pozivnice)
alter table public.pozivnice add column if not exists kod text not null default upper(substr(md5(gen_random_uuid()::text), 1, 8));
create or replace function private.novi_korisnik() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p record; ag uuid; sup boolean; kod_ text;
begin
  sup := exists(select 1 from public.super_admini s where lower(s.email) = lower(new.email));
  kod_ := upper(trim(coalesce(new.raw_user_meta_data->>'kod', '')));
  if kod_ <> '' then
    select * into p from public.pozivnice where lower(email) = lower(new.email) and not iskoriscena and kod = kod_ order by kreirano desc limit 1;
    if not found then raise exception 'POZIVNICA: email i kod pozivnice se ne poklapaju ili je pozivnica već iskorišćena'; end if;
    insert into public.profili(id, agencija_id, ime, email, uloga, vlasnik_id, super_admin)
    values (new.id, p.agencija_id, coalesce(nullif(new.raw_user_meta_data->>'ime',''), p.ime), new.email, p.uloga, p.vlasnik_id, sup);
    update public.pozivnice set iskoriscena = true where id = p.id;
  else
    insert into public.agencije(naziv, email) values (coalesce(nullif(new.raw_user_meta_data->>'agencija',''), 'Moja agencija'), new.email) returning id into ag;
    insert into public.profili(id, agencija_id, ime, email, uloga, super_admin) values (new.id, ag, coalesce(new.raw_user_meta_data->>'ime',''), new.email, 'admin', sup);
  end if;
  return new;
end $$;
