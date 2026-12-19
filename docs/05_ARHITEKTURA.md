# Arhitektura i baza podataka

```
Pregledač / PWA (telefon, tablet, računar)
  index.html + app.js (logika i izgled iz DEMO v1.0, nepromenjeni)
  cloud.js (prijava, sinhronizacija, offline, fotografije, backup, sistem)
        │  HTTPS (javni ključ; prava proverava baza)
        ▼
Supabase: Postgres + RLS · Auth · Storage (privatni bucket „dokumenti") · Realtime · pg_cron
Cloudflare Pages: statički fajlovi, HTTPS, domen www.rentpro7.site.rs
```

## Tabele
| Tabela | Namena |
|---|---|
| `agencije` | agencija (SaaS): naziv, PIB, paket licence, aktivna |
| `profili` | korisnici: uloga (admin / vlasnik / ciscenje / recepcija), veza sa vlasnikom, super administrator |
| `pozivnice` | pozivnice sa kodom, ulogom i vezom sa vlasnikom |
| `zapisi` | svi poslovni podaci, jedan red po zapisu, sa vrstom, apartmanom, vlasnikom, sadržajem (JSON) i verzijom |
| `backupi` | rezervne kopije sa kontrolnim zbirom |
| `prijave` | evidencija prijavljivanja |
| `super_admini` | email adrese super administratora |

### Vrste zapisa → tražene celine
| Celina iz zahteva | Vrsta u `zapisi` |
|---|---|
| Vlasnici apartmana | `owners` |
| Apartmani | `apts` (+ `acc` adresa i pristup, `keys` ključevi, `prep` priprema, `devices` uređaji) |
| Gosti, rezervacije, kalendar zauzetosti | `bookings` (kalendar se računa iz rezervacija), `etg` podaci gostiju za eTurista |
| Prihodi, uplate, dugovanja | `bookings` (cena, uplaćeno, provizija platforme), `payouts` isplate |
| Rashodi, održavanje | `expenses`, `incidents` |
| Čišćenje | `wos` (radni nalozi) |
| Provizije, cenovnici, sezonske cene | `contracts` (paket, %, minimum), `stanje` (cenovnik, praznični period, vanredne usluge) |
| Mesečni izveštaji | `statements` (snimak obračuna), `jobs` |
| Inventar, dokumentacija, fotografije | `zap` (zapisnici sa inventarom), fajlovi u Storage-u |
| Podešavanja | `stanje` |
| Istorija promena | `audit` + `izmenjeno`/`izmenio`/`verzija` na svakom zapisu |
| Zahtevi vlasnika, obaveštenja, red slanja | `requests`, `notifs`, `outbox` |

Novac se čuva u **centima, kao celi brojevi**, pa nema grešaka zaokruživanja (isto kao u DEMO v1.0).

## Bezbednost
- RLS na svim tabelama; pomoćne funkcije su van javnog API-ja (`private`).
- Vlasnik vidi samo svoje apartmane i njihove zapise; osoblje nema pristup finansijama i vlasnicima; agencije su potpuno izolovane.
- Pravila u bazi ograničavaju i **šta** ne-admin sme da menja: vlasnik samo eTurista status i odobrenje popravke, a osoblje samo status rezervacije i naloge.
- Preklapanje aktivnih rezervacija istog apartmana odbija baza (`PREKLAPANJE`), uz zaključavanje po apartmanu.
- U frontendu nema administratorskih ključeva, samo javni (publishable) ključ.
- Lozinke čuva Supabase Auth (bcrypt). Sesije se automatski obnavljaju; posle 8 h neaktivnosti sledi automatska odjava.
- Zaglavlja: CSP, HSTS, X-Frame-Options, nosniff (`public/_headers`).
- Zaštita od SQL injection: nema slobodnog SQL-a iz aplikacije, sve ide kroz parametrizovane API pozive i RPC. XSS: sav korisnički tekst prolazi kroz `esc()` (iz DEMO v1.0) + CSP. CSRF: prijava radi preko tokena u zaglavlju, ne preko kolačića.
