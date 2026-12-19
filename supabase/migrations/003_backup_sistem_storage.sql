-- RENT PRO 7 CLOUD v1.0 · migracija 003: backup, povratak, sistem i hosting, super admin, fotografije

create table if not exists public.backupi (
  id bigserial primary key,
  agencija_id uuid not null references public.agencije(id) on delete cascade,
  napravljeno timestamptz not null default now(),
  napravio text not null default 'sistem',
  vrsta text not null default 'rucni' check (vrsta in ('rucni','automatski','pre_vracanja','uvoz')),
  opis text,
  broj_zapisa integer not null,
  velicina bigint not null,
  kontrola text not null,           -- md5 sadržaja, za proveru ispravnosti
  podaci jsonb not null
);
create index if not exists backupi_ag on public.backupi(agencija_id, napravljeno desc);
alter table public.backupi enable row level security;
create policy "backupi admin cita" on public.backupi for select to authenticated
  using (agencija_id = (select private.moja_agencija()) and (select private.je_admin()));
grant select on public.backupi to authenticated;

create or replace function private.backup_agencije(ag uuid, vr text, op text, ko text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare sadrzaj jsonb; bid bigint;
begin
  select coalesce(jsonb_agg(jsonb_build_object('vrsta', vrsta, 'id', id, 'apt_id', apt_id, 'owner_id', owner_id, 'podaci', podaci) order by vrsta, id), '[]'::jsonb)
    into sadrzaj from public.zapisi where agencija_id = ag;
  insert into public.backupi(agencija_id, napravio, vrsta, opis, broj_zapisa, velicina, kontrola, podaci)
  values (ag, ko, vr, op, jsonb_array_length(sadrzaj), length(sadrzaj::text), md5(sadrzaj::text), sadrzaj)
  returning id into bid;
  -- čuvamo poslednjih 7 automatskih i 20 ostalih
  delete from public.backupi where agencija_id = ag and vrsta = 'automatski'
    and id not in (select id from public.backupi where agencija_id = ag and vrsta = 'automatski' order by napravljeno desc limit 7);
  delete from public.backupi where agencija_id = ag and vrsta <> 'automatski'
    and id not in (select id from public.backupi where agencija_id = ag and vrsta <> 'automatski' order by napravljeno desc limit 20);
  return bid;
end $$;

create or replace function public.napravi_backup(opis text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ag uuid := (select private.moja_agencija()); bid bigint; ime text;
begin
  if ag is null or not (select private.je_admin()) then raise exception 'NEMA_PRISTUPA'; end if;
  select coalesce(nullif(p.ime,''), p.email) into ime from public.profili p where p.id = auth.uid();
  bid := private.backup_agencije(ag, 'rucni', opis, ime);
  return (select jsonb_build_object('id', id, 'napravljeno', napravljeno, 'broj_zapisa', broj_zapisa, 'velicina', velicina, 'kontrola', kontrola)
            from public.backupi where id = bid);
end $$;

-- provera ispravnosti: kontrolni zbir se računa ponovo i poredi
create or replace function public.proveri_backup(bid bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b record; ag uuid := (select private.moja_agencija());
begin
  if ag is null or not (select private.je_admin()) then raise exception 'NEMA_PRISTUPA'; end if;
  select * into b from public.backupi where id = bid and agencija_id = ag;
  if not found then raise exception 'Backup ne postoji'; end if;
  return jsonb_build_object('ispravan', md5(b.podaci::text) = b.kontrola and jsonb_array_length(b.podaci) = b.broj_zapisa,
    'broj_zapisa', jsonb_array_length(b.podaci), 'vrste', (select jsonb_object_agg(v, c) from (
       select e->>'vrsta' v, count(*) c from jsonb_array_elements(b.podaci) e group by 1) x));
end $$;

-- povratak: prvo sigurnosna kopija trenutnog stanja, pa zamena zapisa
create or replace function public.vrati_backup(bid bigint, potvrda text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b record; ag uuid := (select private.moja_agencija()); sig bigint; ime text;
begin
  if ag is null or not (select private.je_admin()) then raise exception 'NEMA_PRISTUPA'; end if;
  if potvrda is distinct from 'VRATI' then raise exception 'Potrebna je potvrda (upišite VRATI)'; end if;
  select * into b from public.backupi where id = bid and agencija_id = ag;
  if not found then raise exception 'Backup ne postoji'; end if;
  if md5(b.podaci::text) <> b.kontrola then raise exception 'Backup nije ispravan (kontrolni zbir se ne poklapa)'; end if;
  select coalesce(nullif(p.ime,''), p.email) into ime from public.profili p where p.id = auth.uid();
  sig := private.backup_agencije(ag, 'pre_vracanja', 'Automatski pre vraćanja backupa #' || bid, ime);
  perform set_config('rp7.bez_provere', 'da', true);
  delete from public.zapisi where agencija_id = ag;
  insert into public.zapisi(agencija_id, vrsta, id, apt_id, owner_id, podaci)
  select ag, e->>'vrsta', e->>'id', e->>'apt_id', e->>'owner_id', e->'podaci' from jsonb_array_elements(b.podaci) e;
  perform set_config('rp7.bez_provere', '', true);
  return jsonb_build_object('vraceno', b.broj_zapisa, 'sigurnosna_kopija', sig);
end $$;

-- uvoz postojećih podataka (iz pregledača ili JSON fajla) – samo u praznu agenciju ili uz potvrdu zamene
create or replace function public.uvezi_podatke(zapisi_ jsonb, zameni boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ag uuid := (select private.moja_agencija()); postoji int; sig bigint; ime text;
begin
  if ag is null or not (select private.je_admin()) then raise exception 'NEMA_PRISTUPA'; end if;
  select count(*) into postoji from public.zapisi where agencija_id = ag and vrsta <> 'stanje';
  if postoji > 0 and not zameni then raise exception 'VEC_POSTOJE_PODACI: agencija već ima % zapisa', postoji; end if;
  select coalesce(nullif(p.ime,''), p.email) into ime from public.profili p where p.id = auth.uid();
  sig := private.backup_agencije(ag, 'pre_vracanja', 'Automatski pre uvoza podataka', ime);
  perform set_config('rp7.bez_provere', 'da', true);
  delete from public.zapisi where agencija_id = ag;
  insert into public.zapisi(agencija_id, vrsta, id, apt_id, owner_id, podaci)
  select ag, e->>'vrsta', e->>'id', e->>'apt_id', e->>'owner_id', e->'podaci' from jsonb_array_elements(zapisi_) e
  on conflict (agencija_id, vrsta, id) do update set podaci = excluded.podaci;
  perform set_config('rp7.bez_provere', '', true);
  return jsonb_build_object('uvezeno', jsonb_array_length(zapisi_), 'sigurnosna_kopija', sig);
end $$;

grant execute on function public.napravi_backup(text), public.proveri_backup(bigint), public.vrati_backup(bigint, text), public.uvezi_podatke(jsonb, boolean) to authenticated;

-- SISTEM I HOSTING: samo stvarno merljivi podaci
create or replace function public.sistem_info() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare ag uuid := (select private.moja_agencija());
begin
  if ag is null or not (select private.je_admin()) then raise exception 'NEMA_PRISTUPA'; end if;
  return jsonb_build_object(
    'baza_ukupno_bajta', pg_database_size(current_database()),
    'agencija_zapisi_bajta', (select coalesce(sum(pg_column_size(z.*)), 0) from public.zapisi z where z.agencija_id = ag),
    'backupi_bajta', (select coalesce(sum(velicina), 0) from public.backupi where agencija_id = ag),
    'fotografije_bajta', (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o
                           where o.bucket_id = 'dokumenti' and (storage.foldername(o.name))[1] = ag::text),
    'fotografije_ukupno_bajta', (select coalesce(sum((o.metadata->>'size')::bigint), 0) from storage.objects o),
    'fotografija', (select count(*) from storage.objects o where o.bucket_id = 'dokumenti' and (storage.foldername(o.name))[1] = ag::text),
    'korisnika_aktivnih', (select count(*) from public.profili where agencija_id = ag and aktivan),
    'prijava_30_dana', (select count(distinct korisnik) from public.prijave where agencija_id = ag and vreme > now() - interval '30 days'),
    'apartmana', (select count(*) from public.zapisi where agencija_id = ag and vrsta = 'apts'),
    'rezervacija', (select count(*) from public.zapisi where agencija_id = ag and vrsta = 'bookings'),
    'zapisa', (select count(*) from public.zapisi where agencija_id = ag),
    'poslednja_izmena', (select max(izmenjeno) from public.zapisi where agencija_id = ag),
    'poslednji_backup', (select max(napravljeno) from public.backupi where agencija_id = ag),
    'poslednji_auto_backup', (select max(napravljeno) from public.backupi where agencija_id = ag and vrsta = 'automatski'),
    'agencija', (select jsonb_build_object('naziv', naziv, 'paket', paket, 'aktivna', aktivna) from public.agencije where id = ag)
  );
end $$;
grant execute on function public.sistem_info() to authenticated;

-- SUPER ADMINISTRATOR
create or replace function public.super_agencije() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.je_super()) then raise exception 'NEMA_PRISTUPA'; end if;
  return (select coalesce(jsonb_agg(x order by x->>'kreirano'), '[]'::jsonb) from (
    select jsonb_build_object('id', a.id, 'naziv', a.naziv, 'email', a.email, 'paket', a.paket, 'aktivna', a.aktivna, 'kreirano', a.kreirano,
      'korisnika', (select count(*) from public.profili p where p.agencija_id = a.id),
      'apartmana', (select count(*) from public.zapisi z where z.agencija_id = a.id and z.vrsta = 'apts'),
      'rezervacija', (select count(*) from public.zapisi z where z.agencija_id = a.id and z.vrsta = 'bookings'),
      'poslednja_prijava', (select max(vreme) from public.prijave r where r.agencija_id = a.id)) x
    from public.agencije a) t);
end $$;
create or replace function public.super_postavi_agenciju(aid uuid, aktivna_ boolean, paket_ text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select private.je_super()) then raise exception 'NEMA_PRISTUPA'; end if;
  if aid = (select agencija_id from public.profili where id = auth.uid()) and not aktivna_ then
    raise exception 'Ne možete isključiti sopstvenu agenciju';
  end if;
  update public.agencije set aktivna = aktivna_, paket = paket_ where id = aid;
end $$;
grant execute on function public.super_agencije(), public.super_postavi_agenciju(uuid, boolean, text) to authenticated;

-- FOTOGRAFIJE I DOKUMENTA: privatni bucket, putanja = agencija/apartman/fajl
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dokumenti', 'dokumenti', false, 5242880, array['image/webp','image/jpeg','image/png','application/pdf'])
on conflict (id) do nothing;

create policy "dokumenti citanje" on storage.objects for select to authenticated
  using (bucket_id = 'dokumenti'
     and (storage.foldername(name))[1] = (select private.moja_agencija())::text
     and ((select private.moja_uloga()) <> 'vlasnik'
          or (storage.foldername(name))[2] in (select unnest(private.moji_apartmani()))));
create policy "dokumenti upis" on storage.objects for insert to authenticated
  with check (bucket_id = 'dokumenti'
     and (storage.foldername(name))[1] = (select private.moja_agencija())::text
     and (select private.moja_uloga()) in ('admin','ciscenje','recepcija'));
create policy "dokumenti brisanje" on storage.objects for delete to authenticated
  using (bucket_id = 'dokumenti'
     and (storage.foldername(name))[1] = (select private.moja_agencija())::text
     and (select private.je_admin()));

-- AUTOMATSKI BACKUP svake noći u 03:15 (UTC)
create extension if not exists pg_cron;
select cron.schedule('rp7-dnevni-backup', '15 3 * * *', $$
  select private.backup_agencije(a.id, 'automatski', 'Dnevni automatski backup', 'sistem')
    from public.agencije a where a.aktivna and exists (select 1 from public.zapisi z where z.agencija_id = a.id)
$$);
