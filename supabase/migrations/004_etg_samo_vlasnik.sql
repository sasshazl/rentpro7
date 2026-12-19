-- RENT PRO 7 CLOUD v1.0 · migracija 004: lične podatke gostiju (eTurista) vidi samo vlasnik
alter type public.uloga add value if not exists 'ciscenje';   -- (izvršeno pre 002, ovde radi kompletnosti)
alter type public.uloga add value if not exists 'recepcija';
create policy "etg samo vlasnik" on public.zapisi as restrictive for select to authenticated
  using (vrsta not in ('etg','etAcc') or (select private.moja_uloga()) = 'vlasnik');
