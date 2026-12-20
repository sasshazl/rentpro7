# RENT PRO 7 · Bezbednosni pregled pre puštanja u rad

Datum pregleda: 20.12.2026.
Obim: aplikacija (public/), baza i pravila pristupa (Supabase), serverske funkcije (`nalozi`, `push`), hosting (Cloudflare Pages), GitHub.

Oznake: ✅ urađeno i provereno · 🔧 ispravljeno tokom ovog pregleda · ⚠️ preporuka / zahteva vašu odluku · ➖ ne primenjuje se.

| # | Provera | Stanje | Kako je provereno / šta je urađeno |
|---|---|---|---|
| 1 | Prijava korisnika | ✅ | Supabase Auth (email + lozinka). Uloga se uzima sa servera (tabela `profili`), ne iz aplikacije. |
| 2 | Skriveni ključevi | ✅ | U aplikaciji je samo javni ključ (publishable). Administratorski ključ postoji samo u serverskim funkcijama. Push (VAPID) privatni ključ i tajna su u zaštićenoj šemi baze `private`, nisu u kodu. |
| 3 | Zaštita baze | ✅ | RLS na svim tabelama. Vlasnik vidi samo svoje apartmane, osoblje samo operativne podatke, druga agencija ništa. Provereno: neprijavljen korisnik vidi 0 zapisa, 0 profila, 0 agencija, 0 backupa, 0 fajlova (stvarna baza). |
| 4 | HTTPS | ✅ | Cloudflare Pages, HSTS zaglavlje (1 godina). Domen www.rentpro7.site.rs čeka izdavanje sertifikata. |
| 5 | Lozinke čuvane bezbedno | ✅ | Supabase čuva samo bcrypt heš. Aplikacija nikad ne vidi tuđe lozinke. |
| 6 | Provera podataka na serveru | ✅ | Preklapanje rezervacija (okidač sa zaključavanjem), verzije zapisa (sukob izmena), prava po ulozi i poljima (vlasnik ne može da menja cenu – test prolazi), procenat najmanje 30% proverava aplikacija. |
| 7 | Zaštita od ubacivanja koda (XSS) | 🔧 | Novi test ubacuje zlonamerni HTML u 15 vrsta polja i otvara 12 ekrana, 11 prozora, izveštaj i ekrane vlasnika. Pronađeno i ispravljeno: naziv objekta u padajućim menijima nije bio „očišćen". Sada test prolazi. |
| 8 | Dnevnik i praćenje | ✅ | Dnevnik izmena (ko, šta, kada) u aplikaciji; dnevni automatski backup u 03:15; Supabase čuva dnevnik prijava. |
| 9 | Zaštita administratorskih delova | ✅ | Administratorske radnje proverava baza (RLS i funkcije), ne samo izgled aplikacije. Super-admin funkcije proveravaju posebnu oznaku. |
| 10 | Bezbedni upiti | ✅ | Nema ručnog sklapanja SQL-a iz korisničkog unosa; sve ide kroz Supabase API i parametrizovane funkcije. |
| 11 | Promenljive okruženja | ✅ | Serverske funkcije čitaju `SUPABASE_SERVICE_ROLE_KEY` iz okruženja Supabase-a; u gitu nema `.env` fajlova. |
| 12 | Ograničenje pokušaja | ✅ | Supabase Auth ograničava prijave; aplikacija posle 5 neuspelih pokušaja zaključava prijavu 1–5 min. Push funkcija prihvata samo poziv sa tajnom iz baze. |
| 13 | CORS | ✅ | Baza i prijava rade samo preko Supabase API-ja; push funkcija nema CORS (zove je samo baza); CSP dozvoljava konekcije samo ka sopstvenom Supabase projektu. |
| 14 | Bezbednosna zaglavlja | ✅ | CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS. Napomena: CSP dozvoljava `unsafe-inline` jer aplikacija koristi ugrađene rukovaoce klikovima – zato je zaštita od XSS-a urađena čišćenjem svakog prikaza (tačka 7). |
| 15 | Kolačići sesije | ➖ | Sesija nije u kolačićima, već u pregledaču (token), pa napad preko kolačića ne postoji. Odjava posle 8 h neaktivnosti. |
| 16 | CSRF | ➖ | Nema kolačića za prijavu – svaki zahtev nosi token u zaglavlju, pa CSRF nije moguć. |
| 17 | Linkovi za novu lozinku ističu | ✅ | Supabase podrazumevano: link važi 1 sat i jednokratan je. |
| 18 | Tip i veličina fajlova | ✅ | Skladište: privatno, najviše 5 MB, samo WebP/JPEG/PNG/PDF; fotografije se smanjuju i pretvaraju u WebP pre slanja. |
| 19 | Cene i plaćanja | ➖ | Aplikacija ne naplaćuje karticom. Obračuni su u celim centima i provereni na 180 obračuna (identični originalu). |
| 20 | Isključen „debug" | ✅ | Nema debug režima ni ispisa tajnih podataka. |
| 21 | Ranjive zavisnosti | 🔧 | `npm audit`: 3 ranjivosti u alatu za objavljivanje (wrangler → ws). Ažurirano na wrangler 4.176.0 → 0 ranjivosti. Sama aplikacija koristi samo supabase-js 2.120.1. |
| 22 | Nekorišćeni paketi | ✅ | U projektu su samo wrangler (objava) i playwright (testovi); ne idu na sajt. |
| 23 | Izloženi fajlovi | ✅ | Na sajt ide samo folder `public/` (aplikacija, ikone, supabase.js). Nema backup-a, `.git`, ključeva ni testova na sajtu. |
| 24 | Procurele tajne u istoriji Gita | ✅ | Pretražena cela istorija: 0 tajnih ključeva (administratorski ključ, VAPID privatni ključ, push tajna). Repozitorijum je privatan. |
| 25 | Zamena kompromitovanih ključeva | ✅ | Nijedan ključ nije procureo. Postupak ako zatreba: Supabase → API Keys → novi ključ; push ključevi se menjaju u `private.podesavanja`. |
| 26 | Temeljan pregled | ✅ | Ovaj dokument + Supabase bezbednosni savetnik. 🔧 Ispravljeno: 8 funkcija baze (backup, uvoz, spisak korisnika…) više ne mogu da se pozovu bez prijave (ranije su same odbijale, sada su i zatvorene). |
| 27 | Testiranje zaštite | ✅ | Automatski testovi: prava po ulozama (36), XSS (5), vlasnik ne vidi tuđe obaveštenje, server vraća cenu na staru, preklapanje odbijeno; SQL test pravila u stvarnoj bazi (29 provera). |
| 28 | Izveštaj | ✅ | Ovaj dokument. |

## Preporuke koje zahtevaju vašu odluku

1. ⚠️ **Zaštita od procurelih lozinaka** (HaveIBeenPwned) – postoji samo u plaćenom Supabase Pro paketu (25 $/mesečno). Nije uključeno bez vašeg odobrenja.
2. ⚠️ **Minimalna dužina lozinke na serveru** – aplikacija i funkcija `nalozi` traže najmanje 8 znakova. Preporuka: u Supabase panelu → Authentication → Sign In / Providers → Email → *Minimum password length* = 8 (besplatno, jedan klik).
3. ⚠️ **„Confirm email"** – ako je isključen zbog testiranja, uključiti ga kad se poveže email servis (Brevo, besplatno do 300 poruka dnevno).
4. Preostali savet Supabase-a: proširenje `pg_net` je u šemi `public` (Supabase ga ne dozvoljava pomeriti); nije rizik jer ga koristi samo baza.
