-- RENT PRO 7 · Cena naloga za vlasnika u zasebnom zapisu (vrsta 'wocene'): vidi je admin i recepcija, osoblje za čišćenje ne.
alter table public.zapisi drop constraint zapisi_vrsta_check;
alter table public.zapisi add constraint zapisi_vrsta_check check (vrsta = any (array['stanje','owners','apts','contracts','bookings','wos','expenses','statements','payouts','outbox','audit','jobs','requests','incidents','devices','notifs','zap','keys','etg','prep','etAcc','acc','wocene']));
create policy "wocene recepcija cita" on public.zapisi for select to authenticated
  using (vrsta = 'wocene' and agencija_id = (select private.moja_agencija()) and (select private.moja_uloga()) = 'recepcija');
create policy "wocene recepcija upis" on public.zapisi for insert to authenticated
  with check (vrsta = 'wocene' and agencija_id = (select private.moja_agencija()) and (select private.moja_uloga()) = 'recepcija');
create policy "wocene recepcija izmena" on public.zapisi for update to authenticated
  using (vrsta = 'wocene' and agencija_id = (select private.moja_agencija()) and (select private.moja_uloga()) = 'recepcija')
  with check (vrsta = 'wocene' and agencija_id = (select private.moja_agencija()));
