-- RENT PRO 7 · Push obaveštenja (stižu i kad je aplikacija zatvorena)
-- Ključevi (VAPID) i tajna NE stoje u ovom fajlu – upisuju se posebno u private.podesavanja.
create extension if not exists pg_net;

create table if not exists private.podesavanja (kljuc text primary key, vrednost text not null);
revoke all on private.podesavanja from public, anon, authenticated;

create table if not exists public.push_pretplate (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  agencija_id uuid not null references public.agencije(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  uredjaj text,
  kreirano timestamptz not null default now()
);
create index if not exists push_pretplate_user on public.push_pretplate(user_id);
alter table public.push_pretplate enable row level security;   -- bez polisa: pristup samo kroz funkcije ispod
revoke all on public.push_pretplate from anon, authenticated;

-- uređaj prijavljuje (ili prenosi na trenutnog korisnika) svoju push pretplatu
create or replace function public.push_prijavi(endpoint_ text, p256dh_ text, auth_ text, uredjaj_ text default null)
returns void language plpgsql security definer set search_path = public, private as $$
declare ag uuid;
begin
  select agencija_id into ag from profili where id = auth.uid() and aktivan;
  if ag is null then raise exception 'ZABRANJENO'; end if;
  if endpoint_ !~ '^https://' or length(endpoint_) > 1000 then raise exception 'Neispravna pretplata'; end if;
  insert into push_pretplate(endpoint, user_id, agencija_id, p256dh, auth, uredjaj)
  values (endpoint_, auth.uid(), ag, p256dh_, auth_, left(uredjaj_, 200))
  on conflict (endpoint) do update set user_id = excluded.user_id, agencija_id = excluded.agencija_id,
    p256dh = excluded.p256dh, auth = excluded.auth, uredjaj = excluded.uredjaj, kreirano = now();
end $$;

-- pri odjavi uređaj više ne prima obaveštenja
create or replace function public.push_odjavi(endpoint_ text)
returns void language sql security definer set search_path = public as $$
  delete from push_pretplate where endpoint = endpoint_ and user_id = auth.uid();
$$;
revoke all on function public.push_prijavi(text, text, text, text) from public, anon;
revoke all on function public.push_odjavi(text) from public, anon;
grant execute on function public.push_prijavi(text, text, text, text) to authenticated;
grant execute on function public.push_odjavi(text) to authenticated;

-- podešavanja za Edge funkciju (samo service_role)
create or replace function public.push_konfig()
returns json language sql security definer set search_path = private as $$
  select json_object_agg(kljuc, vrednost) from private.podesavanja where kljuc like 'push_%';
$$;
revoke all on function public.push_konfig() from public, anon, authenticated;
grant execute on function public.push_konfig() to service_role;

-- okidač: nova rezervacija (uneta u poslednjih 15 min, ne uvoz) ili otkazana rezervacija → Edge funkcija „push"
create or replace function private.push_okidac()
returns trigger language plpgsql security definer set search_path = public, private, extensions as $$
declare dog text; url text; tajna text;
begin
  begin
    if new.vrsta <> 'bookings' then return new; end if;
    if tg_op = 'INSERT' then
      if coalesce(new.podaci->>'cAt', '') = '' or (new.podaci->>'cAt')::timestamptz < now() - interval '15 minutes' then return new; end if;
      dog := 'nova';
    elsif coalesce(old.podaci->>'status', '') <> 'otkazana' and new.podaci->>'status' = 'otkazana' then
      dog := 'otkazana';
    else
      return new;
    end if;
    select vrednost into url from private.podesavanja where kljuc = 'push_url';
    select vrednost into tajna from private.podesavanja where kljuc = 'push_tajna';
    if url is null or tajna is null then return new; end if;
    perform net.http_post(url := url,
      body := jsonb_build_object('dogadjaj', dog, 'agencija_id', new.agencija_id, 'id', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-rp7-tajna', tajna),
      timeout_milliseconds := 8000);
  exception when others then null;   -- obaveštenje nikad ne sme da spreči čuvanje rezervacije
  end;
  return new;
end $$;
drop trigger if exists push_rezervacije on public.zapisi;
create trigger push_rezervacije after insert or update on public.zapisi
  for each row when (new.vrsta = 'bookings') execute function private.push_okidac();

-- Posle migracije (jednom, ručno, NE čuvati u gitu):
-- insert into private.podesavanja(kljuc,vrednost) values
--  ('push_url','https://<projekat>.supabase.co/functions/v1/push'),('push_tajna','<nasumična tajna>'),
--  ('push_vapid_pub','<javni VAPID ključ>'),('push_vapid_priv','<privatni VAPID ključ>'),('push_vapid_sub','mailto:<email>');
