-- RENT PRO 7 · Nalozi koje pravi administrator (Edge funkcija „nalozi"), primenjeno kao v2_07.
-- Korisnik sa app_metadata.rp7_agencija (postavlja samo server) dobija profil u toj agenciji.
CREATE OR REPLACE FUNCTION private.novi_korisnik()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p record; ag uuid; sup boolean; kod_ text; am jsonb := coalesce(new.raw_app_meta_data, '{}'::jsonb);
begin
  sup := exists(select 1 from public.super_admini s where lower(s.email) = lower(new.email));
  if am ? 'rp7_agencija' then
    insert into public.profili(id, agencija_id, ime, email, uloga, vlasnik_id, super_admin)
    values (new.id, (am->>'rp7_agencija')::uuid, coalesce(am->>'rp7_ime', ''), new.email, (am->>'rp7_uloga')::public.uloga, nullif(am->>'rp7_vlasnik', ''), sup);
    return new;
  end if;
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
end $function$;
