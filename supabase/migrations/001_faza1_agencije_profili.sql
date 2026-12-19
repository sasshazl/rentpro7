-- RENT PRO 7 CLOUD v1.0 · migracija 001: agencije, profili, uloge, pozivnice
create schema if not exists private;
grant usage on schema private to authenticated;
create type public.uloga as enum ('admin', 'vlasnik', 'osoblje');
create table public.agencije (id uuid primary key default gen_random_uuid(), naziv text not null, pib text, adresa text, telefon text, email text, jezik text not null default 'sr', kreirano timestamptz not null default now());
create table public.profili (id uuid primary key references auth.users(id) on delete cascade, agencija_id uuid not null references public.agencije(id) on delete cascade, ime text not null default '', email text not null, telefon text, uloga public.uloga not null, aktivan boolean not null default true, kreirano timestamptz not null default now());
create index on public.profili(agencija_id);
create table public.pozivnice (id uuid primary key default gen_random_uuid(), agencija_id uuid not null references public.agencije(id) on delete cascade, email text not null, ime text not null default '', uloga public.uloga not null default 'vlasnik', iskoriscena boolean not null default false, kreirao uuid references auth.users(id) on delete set null, kreirano timestamptz not null default now());
create index on public.pozivnice(agencija_id);
create unique index pozivnice_aktivna_email on public.pozivnice (lower(email)) where not iskoriscena;
create or replace function private.moja_agencija() returns uuid language sql stable security definer set search_path = '' as $$ select agencija_id from public.profili where id = (select auth.uid()) and aktivan $$;
create or replace function private.je_admin() returns boolean language sql stable security definer set search_path = '' as $$ select exists(select 1 from public.profili where id = (select auth.uid()) and uloga = 'admin' and aktivan) $$;
grant execute on function private.moja_agencija() to authenticated;
grant execute on function private.je_admin() to authenticated;
create or replace function private.novi_korisnik() returns trigger language plpgsql security definer set search_path = '' as $$ begin return new; end $$; -- zamenjeno u 002/005
create trigger na_novog_korisnika after insert on auth.users for each row execute function private.novi_korisnik();
alter table public.agencije enable row level security;
alter table public.profili enable row level security;
alter table public.pozivnice enable row level security;
create policy "clan vidi svoju agenciju" on public.agencije for select to authenticated using (id = (select private.moja_agencija()));
create policy "admin menja agenciju" on public.agencije for update to authenticated using (id = (select private.moja_agencija()) and (select private.je_admin())) with check (id = (select private.moja_agencija()));
create policy "vidi sebe" on public.profili for select to authenticated using (id = (select auth.uid()));
create policy "admin vidi agenciju" on public.profili for select to authenticated using (agencija_id = (select private.moja_agencija()) and (select private.je_admin()));
create policy "admin menja profile agencije" on public.profili for update to authenticated using (agencija_id = (select private.moja_agencija()) and (select private.je_admin()) and id <> (select auth.uid())) with check (agencija_id = (select private.moja_agencija()));
create policy "menja svoje ime i telefon" on public.profili for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create or replace function private.zastita_profila() returns trigger language plpgsql security definer set search_path = '' as $$ begin return new; end $$; -- zamenjeno u 002
create trigger zastita_profila before update on public.profili for each row execute function private.zastita_profila();
create policy "admin vidi pozivnice" on public.pozivnice for select to authenticated using (agencija_id = (select private.moja_agencija()) and (select private.je_admin()));
create policy "admin pravi pozivnice" on public.pozivnice for insert to authenticated with check (agencija_id = (select private.moja_agencija()) and (select private.je_admin()));
create policy "admin brise pozivnice" on public.pozivnice for delete to authenticated using (agencija_id = (select private.moja_agencija()) and (select private.je_admin()));
grant select, update on public.agencije to authenticated;
grant select, update on public.profili to authenticated;
grant select, insert, delete on public.pozivnice to authenticated;
revoke execute on function public.rls_auto_enable() from anon, authenticated, public;
