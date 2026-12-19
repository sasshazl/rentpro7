# RENT PRO 7 CLOUD v1.0 · Uputstvo za instalaciju

Uputstvo je napisano za korisnika bez programerskog predznanja. Većina koraka je **već urađena**, a ono što ostaje radite jednom, u pregledaču.

## Šta je već podešeno

| Deo | Servis | Stanje |
|---|---|---|
| Baza podataka, prijava, fotografije | Supabase (besplatni paket) | ✅ napravljeno, tabele i zaštita aktivni |
| Hosting sajta | Cloudflare Pages (besplatno) | ✅ projekat `rentpro7` napravljen |
| Domen | ddns.rs · `www.rentpro7.site.rs` | ✅ CNAME zapis upisan |
| Kod aplikacije | GitHub `sasshazl/rentpro7` (privatno) | ✅ |

Mesečni trošak: **0 €**. Platna kartica nigde nije uneta.

## Šta treba da uradite vi (jednom)

### 1. Povežite Cloudflare sa GitHub-om (automatsko objavljivanje)
Posle ovoga se svaka nova verzija sama postavlja na sajt.
1. Otvorite **https://dash.cloudflare.com** → levo **Workers & Pages** → **Create** → kartica **Pages** → **Import an existing Git repository**.
2. Kliknite **Connect GitHub**, prijavite se na GitHub i dozvolite pristup repozitorijumu **rentpro7**.
3. Izaberite repozitorijum **rentpro7** → **Begin setup**.
4. Project name: **rentpro7** · Production branch: **main** · Framework preset: **None** · Build command: *(prazno)* · Build output directory: **public**.
5. Kliknite **Save and Deploy**.

> Ako Cloudflare javi da ime `rentpro7` već postoji, javite to Claude-u. Prazan projekat sa tim imenom se tada briše i povezivanje ponavlja.

### 2. Supabase: adresa sajta
1. Otvorite **https://supabase.com/dashboard/project/vuwnbdsyagtmtnduzjgp/auth/url-configuration**
2. **Site URL:** `https://www.rentpro7.site.rs`
3. **Redirect URLs** → **Add URL**: `https://www.rentpro7.site.rs/**` i `https://rentpro7.pages.dev/**`
4. **Save**.

### 3. Supabase: slanje emailova (potvrda registracije, zaboravljena lozinka)
Ugrađeni Supabase email šalje poruke **samo članovima vašeg Supabase tima**. Vlasnici i zaposleni zato ne bi dobili email. Postoje dva rešenja, a preporučeno je A.

**A) Besplatni email servis (preporuka za pravi rad), npr. Brevo, 300 emailova dnevno besplatno**
1. Napravite nalog na **https://www.brevo.com** i potvrdite email pošiljaoca.
2. U Brevo: **SMTP & API** → **SMTP** → kopirajte *SMTP server, port, login* i napravite *SMTP key*.
3. U Supabase: **Authentication → Emails → SMTP Settings** → **Enable custom SMTP** → upišite podatke iz Brevo → pošiljalac npr. `RENT PRO 7` → **Save**.

**B) Samo za probu: isključena potvrda emaila**
Supabase: **Authentication → Sign In / Providers → Email** → isključite **Confirm email** → **Save**.
Registracija tada radi odmah, bez emaila. Zaštita kodom pozivnice i dalje važi. Pre pravog rada uključite potvrdu ponovo i podesite A. Bez A ne radi „Zaboravljena lozinka" za vlasnike i zaposlene.

## Prvo pokretanje
1. Otvorite **https://www.rentpro7.site.rs** (ili **https://rentpro7.pages.dev**) → **KRENI** → **Registracija** → **Nova agencija**.
2. Registrujte se emailom **sasa.jakovljevic0601@gmail.com**. Taj nalog automatski dobija i ulogu **super administratora**.
3. U aplikaciji: **Vlasnici → Pozovi vlasnika** i **Podešavanja → Pozovi zaposlenog**. Za svaku pozivnicu dobijate poruku sa **kodom pozivnice** koju šaljete Viberom, SMS-om ili mailom.

## Instalacija na telefon i računar (PWA)
- **Android / Chrome:** otvorite sajt → meni ⋮ → **Instaliraj aplikaciju** (ili **Dodaj na početni ekran**).
- **iPhone / Safari:** otvorite sajt → dugme **Deli** → **Dodaj na početni ekran**.
- **Windows / Chrome ili Edge:** ikonica ⊕ u adresnoj traci → **Instaliraj**.

## Lokalno pokretanje (nije obavezno)
Treba vam samo ako želite da probate izmene na svom računaru pre objavljivanja: `scripts\01_INSTALACIJA.bat`, pa `scripts\02_POKRENI_LOKALNO.bat`. **Pažnja:** i lokalna verzija radi sa **pravom** bazom.
