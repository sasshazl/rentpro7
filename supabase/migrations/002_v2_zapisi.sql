-- RENT PRO 7 CLOUD v1.0 · migracija 002
-- Podaci aplikacije se čuvaju kao zapisi po vrstama (apartmani, rezervacije, nalozi...).
-- Svaki zapis nosi agenciju, apartman i vlasnika – na osnovu toga server proverava prava.

-- 1) dopune postojećih tabela
alter table public.profili add column if not exists vlasnik_id text;
alter table public.profili add column if not exists super_admin boolean not null default false;
alter table public.pozivnice add column if not exists vlasnik_id text;
alter table public.agencije add column if not exists aktivna boolean not null default true;
alter table public.agencije add column if not exists paket text not null default 'DEMO'
  check (paket in ('DEMO','BASIC','PROFESSIONAL','BUSINESS','ENTERPRISE'));

create table if not exists public.super_admini (email text primary key);
alter table public.super_admini enable row level security; -- niko ne čita preko API-ja
insert into public.super_admini(email) values ('sasa.jakovljevic0601@gmail.com') on conflict do nothing;

-- 2) zapisi
create table if not exists public.zapisi (
  agencija_id uuid not null references public.agencije(id) on delete cascade,
  vrsta text not null check (vrsta in (
    'stanje','owners','apts','contracts','bookings','wos','expenses','statements','payouts',
    'outbox','audit','jobs','requests','incidents','devices','notifs','zap',
    'keys','etg','prep','etAcc','acc')),
  id text not null check (length(id) between 1 and 80),
  apt_id text,
  owner_id text,
  podaci jsonb not null,
  verzija integer not null default 1,
  izmenio uuid default auth.uid(),
  izmenjeno timestamptz not null default now(),
  primary key (agencija_id, vrsta, id)
);
create index if not exists zapisi_apt on public.zapisi(agencija_id, apt_id);
create index if not exists zapisi_owner on public.zapisi(agencija_id, owner_id);
create index if not exists zapisi_izmenjeno on public.zapisi(agencija_id, izmenjeno);
alter table public.zapisi replica identity full;

-- 3) pomoćne funkcije za prava (van javnog API-ja)
create or replace function private.moja_agencija() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.agencija_id from public.profili p join public.agencije a on a.id = p.agencija_id
   where p.id = (select auth.uid()) and p.aktivan and a.aktivna
$$;
create or replace function private.moja_uloga() returns text
language sql stable security definer set search_path = '' as $$
  select p.uloga::text from public.profili p join public.agencije a on a.id = p.agencija_id
   where p.id = (select auth.uid()) and p.aktivan and a.aktivna
$$;
create or replace function private.je_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select private.moja_uloga()) = 'admin', false)
$$;
create or replace function private.je_super() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select super_admin from public.profili where id = (select auth.uid()) and aktivan), false)
$$;
-- vlasnik: samo ako je njegov zapis vlasnika aktivan (agencija može ukinuti pristup)
create or replace function private.moj_vlasnik() returns text
language sql stable security definer set search_path = '' as $$
  select p.vlasnik_id from public.profili p
   where p.id = (select auth.uid()) and p.uloga = 'vlasnik' and p.aktivan
     and exists (select 1 from public.zapisi z where z.agencija_id = p.agencija_id and z.vrsta = 'owners'
                  and z.id = p.vlasnik_id and coalesce((z.podaci->>'active')::boolean, true))
$$;
create or replace function private.moji_apartmani() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(z.id), '{}') from public.zapisi z
   where z.agencija_id = (select private.moja_agencija()) and z.vrsta = 'apts'
     and z.owner_id is not null and z.owner_id = (select private.moj_vlasnik())
$$;
grant execute on function private.moja_uloga(), private.je_super(), private.moj_vlasnik(), private.moji_apartmani() to authenticated;

-- 4) RLS
alter table public.zapisi enable row level security;

-- čitanje
create policy "zapisi admin cita" on public.zapisi for select to authenticated
  using (agencija_id = (select private.moja_agencija()) and (select private.je_admin()));
create policy "zapisi osoblje cita" on public.zapisi for select to authenticated
  using (agencija_id = (select private.moja_agencija())
     and (select private.moja_uloga()) in ('ciscenje','recepcija')
     and vrsta in ('stanje','apts','bookings','wos','incidents','devices','notifs','keys','prep','acc'));
create policy "zapisi vlasnik cita" on public.zapisi for select to authenticated
  using (agencija_id = (select private.moja_agencija())
     and (select private.moja_uloga()) = 'vlasnik'
     and (vrsta = 'stanje'
          or (vrsta in ('owners','apts','contracts','bookings','wos','expenses','statements','payouts',
                        'requests','incidents','devices','notifs','zap','keys','etg','prep','etAcc','acc')
              and ((owner_id is not null and owner_id = (select private.moj_vlasnik()))
                   or apt_id in (select unnest(private.moji_apartmani())))))));

-- upis: admin sve u svojoj agenciji
create policy "zapisi admin upis" on public.zapisi for insert to authenticated
  with check (agencija_id = (select private.moja_agencija()) and (select private.je_admin()));
create policy "zapisi admin izmena" on public.zapisi for update to authenticated
  using (agencija_id = (select private.moja_agencija()) and (select private.je_admin()))
  with check (agencija_id = (select private.moja_agencija()));
create policy "zapisi admin brisanje" on public.zapisi for delete to authenticated
  using (agencija_id = (select private.moja_agencija()) and (select private.je_admin()));

-- upis: osoblje (nalozi, problemi, dolasci/odlasci, ključevi, priprema, obaveštenja, log)
create policy "zapisi osoblje upis" on public.zapisi for insert to authenticated
  with check (agencija_id = (select private.moja_agencija())
     and (select private.moja_uloga()) in ('ciscenje','recepcija')
     and vrsta in ('wos','incidents','notifs','audit','expenses','keys','prep'));
create policy "zapisi osoblje izmena" on public.zapisi for update to authenticated
  using (agencija_id = (select private.moja_agencija())
     and (select private.moja_uloga()) in ('ciscenje','recepcija')
     and vrsta in ('wos','incidents','notifs','bookings','keys','prep'))
  with check (agencija_id = (select private.moja_agencija()));

-- upis: vlasnik (zahtevi, eTurista, odobrenje popravke, obaveštenja, log) – samo za svoje apartmane
create policy "zapisi vlasnik upis" on public.zapisi for insert to authenticated
  with check (agencija_id = (select private.moja_agencija())
     and (select private.moja_uloga()) = 'vlasnik'
     and (vrsta = 'audit'
          or (vrsta in ('requests','etg','etAcc','notifs')
              and ((owner_id is not null and owner_id = (select private.moj_vlasnik()))
                   or apt_id in (select unnest(private.moji_apartmani())))))));
create policy "zapisi vlasnik izmena" on public.zapisi for update to authenticated
  using (agencija_id = (select private.moja_agencija())
     and (select private.moja_uloga()) = 'vlasnik'
     and vrsta in ('requests','etg','etAcc','notifs','bookings','expenses')
     and ((owner_id is not null and owner_id = (select private.moj_vlasnik()))
          or apt_id in (select unnest(private.moji_apartmani()))))
  with check (agencija_id = (select private.moja_agencija())
     and ((owner_id is not null and owner_id = (select private.moj_vlasnik()))
          or apt_id in (select unnest(private.moji_apartmani()))));

grant select, insert, update, delete on public.zapisi to authenticated;

-- 5) serverska pravila nad sadržajem
create or replace function private.zapisi_pravila() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ul text := (select private.moja_uloga());
  dozv text[];
  aktivni text[] := array['potvrdjena','prijavljen','odjavljen'];
  sukob record;
begin
  if tg_op = 'UPDATE' then
    if new.agencija_id <> old.agencija_id or new.vrsta <> old.vrsta or new.id <> old.id then
      raise exception 'ZABRANJENO: ključ zapisa se ne menja';
    end if;
    new.verzija := old.verzija + 1;
  end if;
  new.izmenjeno := now();
  new.izmenio := auth.uid();

  -- ne-admin sme da menja samo određena polja
  if ul is not null and ul <> 'admin' and tg_op = 'UPDATE' then
    if ul in ('ciscenje','recepcija') then
      dozv := case new.vrsta
        when 'bookings' then array['status','etur','note']
        else null end;
    elsif ul = 'vlasnik' then
      dozv := case new.vrsta
        when 'bookings' then array['etur']
        when 'expenses' then array['status','ownerDecision']
        else null end;
    end if;
    if dozv is not null and (new.podaci - dozv) is distinct from (old.podaci - dozv) then
      raise exception 'ZABRANJENO: nemate pravo da menjate ova polja (%)', new.vrsta;
    end if;
    if new.apt_id is distinct from old.apt_id or new.owner_id is distinct from old.owner_id then
      raise exception 'ZABRANJENO: apartman i vlasnik zapisa se ne menjaju';
    end if;
  end if;
  if ul = 'vlasnik' and new.vrsta = 'expenses' and new.podaci->>'status' not in ('odobren','odbijen','ceka_vlasnika') then
    raise exception 'ZABRANJENO: neispravan status troška';
  end if;
  if ul in ('ciscenje','recepcija') and tg_op = 'INSERT' and new.vrsta = 'expenses'
     and coalesce(new.podaci->>'source','') <> 'clean' then
    raise exception 'ZABRANJENO: osoblje upisuje samo troškove čišćenja';
  end if;

  -- zaštita od preklapanja rezervacija (isti apartman, aktivne rezervacije)
  if new.vrsta = 'bookings' and new.podaci->>'status' = any (aktivni)
     and coalesce(current_setting('rp7.bez_provere', true), '') <> 'da' then
    perform pg_advisory_xact_lock(hashtext(new.agencija_id::text || '/' || coalesce(new.podaci->>'aptId','')));
    select z.podaci->>'code' as code, z.podaci->>'from' as od, z.podaci->>'to' as do_ into sukob
      from public.zapisi z
     where z.agencija_id = new.agencija_id and z.vrsta = 'bookings' and z.id <> new.id
       and z.podaci->>'aptId' = new.podaci->>'aptId'
       and z.podaci->>'status' = any (aktivni)
       and z.podaci->>'from' < new.podaci->>'to' and new.podaci->>'from' < z.podaci->>'to'
     limit 1;
    if found then
      raise exception 'PREKLAPANJE: apartman je već rezervisan (% · % – %)', sukob.code, sukob.od, sukob.do_;
    end if;
    if not (new.podaci->>'from' < new.podaci->>'to') then
      raise exception 'NEISPRAVNO: odlazak mora biti posle dolaska';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists zapisi_pravila on public.zapisi;
create trigger zapisi_pravila before insert or update on public.zapisi
for each row execute function private.zapisi_pravila();

-- 6) RPC: snimanje više promena odjednom, sa proverom verzije (zaštita od konflikata)
create or replace function public.sacuvaj_zapise(promene jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  p jsonb; rez jsonb := '[]'::jsonb; ag uuid := (select private.moja_agencija());
  n int; v int; ocek int; poruka text;
begin
  if ag is null then raise exception 'NEMA_PRISTUPA'; end if;
  if jsonb_array_length(promene) > 500 then raise exception 'PREVISE: najviše 500 promena po zahtevu'; end if;
  for p in select * from jsonb_array_elements(promene) loop
    ocek := coalesce((p->>'verzija')::int, 0);
    begin
      if coalesce((p->>'obrisi')::boolean, false) then
        delete from public.zapisi where agencija_id = ag and vrsta = p->>'vrsta' and id = p->>'id'
          and (ocek = 0 or verzija = ocek);
        get diagnostics n = row_count;
        rez := rez || jsonb_build_object('vrsta', p->>'vrsta', 'id', p->>'id', 'status', case when n > 0 then 'ok' else 'nema' end);
      elsif ocek = 0 then
        insert into public.zapisi(agencija_id, vrsta, id, apt_id, owner_id, podaci)
        values (ag, p->>'vrsta', p->>'id', p->>'apt_id', p->>'owner_id', p->'podaci')
        on conflict do nothing returning verzija into v;
        get diagnostics n = row_count;
        rez := rez || jsonb_build_object('vrsta', p->>'vrsta', 'id', p->>'id',
                 'status', case when n > 0 then 'ok' else 'sukob' end, 'verzija', v);
      else
        update public.zapisi set podaci = p->'podaci', apt_id = p->>'apt_id', owner_id = p->>'owner_id'
         where agencija_id = ag and vrsta = p->>'vrsta' and id = p->>'id' and verzija = ocek
        returning verzija into v;
        get diagnostics n = row_count;
        rez := rez || jsonb_build_object('vrsta', p->>'vrsta', 'id', p->>'id',
                 'status', case when n > 0 then 'ok' else 'sukob' end, 'verzija', v);
      end if;
    exception when others then
      poruka := sqlerrm;
      rez := rez || jsonb_build_object('vrsta', p->>'vrsta', 'id', p->>'id', 'status', 'greska', 'poruka', poruka);
    end;
  end loop;
  return rez;
end $$;
grant execute on function public.sacuvaj_zapise(jsonb) to authenticated;

-- 7) istorija prijava
create table if not exists public.prijave (
  id bigserial primary key,
  korisnik uuid not null default auth.uid() references auth.users(id) on delete cascade,
  agencija_id uuid,
  vreme timestamptz not null default now(),
  uredjaj text
);
alter table public.prijave enable row level security;
create policy "prijave upis" on public.prijave for insert to authenticated with check (korisnik = (select auth.uid()));
create policy "prijave admin cita" on public.prijave for select to authenticated
  using (agencija_id = (select private.moja_agencija()) and (select private.je_admin()));
grant select, insert on public.prijave to authenticated;
grant usage on sequence public.prijave_id_seq to authenticated;

-- 8) pozivnice nose vezu sa vlasnikom; novi korisnik preuzima ulogu i vezu
create or replace function private.novi_korisnik() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p record; ag uuid; sup boolean;
begin
  sup := exists(select 1 from public.super_admini s where lower(s.email) = lower(new.email));
  select * into p from public.pozivnice where lower(email) = lower(new.email) and not iskoriscena
   order by kreirano desc limit 1;
  if found then
    insert into public.profili(id, agencija_id, ime, email, uloga, vlasnik_id, super_admin)
    values (new.id, p.agencija_id, coalesce(nullif(new.raw_user_meta_data->>'ime',''), p.ime), new.email, p.uloga, p.vlasnik_id, sup);
    update public.pozivnice set iskoriscena = true where id = p.id;
  else
    insert into public.agencije(naziv, email)
    values (coalesce(nullif(new.raw_user_meta_data->>'agencija',''), 'Moja agencija'), new.email)
    returning id into ag;
    insert into public.profili(id, agencija_id, ime, email, uloga, super_admin)
    values (new.id, ag, coalesce(new.raw_user_meta_data->>'ime',''), new.email, 'admin', sup);
  end if;
  return new;
end $$;

-- super_admin i vlasnik_id ne menja korisnik sam
create or replace function private.zastita_profila() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return new; end if;
  if new.id = (select auth.uid()) and (new.uloga <> old.uloga or new.agencija_id <> old.agencija_id
     or new.aktivan <> old.aktivan or new.email <> old.email or new.super_admin <> old.super_admin
     or new.vlasnik_id is distinct from old.vlasnik_id) then
    raise exception 'Ne možete menjati sopstvenu ulogu ili status';
  end if;
  if new.agencija_id <> old.agencija_id or new.super_admin <> old.super_admin then
    raise exception 'Agencija i super administrator se ne menjaju iz aplikacije';
  end if;
  return new;
end $$;

-- osoblje i vlasnici vide imena kolega u agenciji (za dodelu naloga i potpise), bez emaila/telefona preko ove funkcije
create or replace function public.korisnici_agencije()
returns table(id uuid, ime text, uloga text, vlasnik_id text, aktivan boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.ime, p.uloga::text, p.vlasnik_id, p.aktivan from public.profili p
   where p.agencija_id = (select private.moja_agencija())
     and ((select private.je_admin()) or p.uloga in ('admin','ciscenje','recepcija') or p.id = (select auth.uid()))
$$;
grant execute on function public.korisnici_agencije() to authenticated;

-- 9) realtime
do $$ begin
  alter publication supabase_realtime add table public.zapisi;
exception when duplicate_object then null; end $$;
