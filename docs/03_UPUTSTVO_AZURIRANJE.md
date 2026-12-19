# Ažuriranje aplikacije bez gubitka podataka

## Zašto se podaci ne gube
Aplikacija (fajlovi u `public/`) i podaci su **odvojeni**:
- **fajlovi aplikacije** su na Cloudflare Pages; nova verzija zamenjuje samo njih;
- **podaci** (vlasnici, apartmani, rezervacije, obračuni, fotografije) su u Supabase bazi i skladištu i **ažuriranje ih ne dira**.

## Redovan put (automatski)
Posle povezivanja Cloudflare-a sa GitHub-om, svaka nova verzija koja stigne u repozitorijum `rentpro7` (grana `main`) sama se objavi za 1–2 minuta. Korisnici dobijaju novu verziju pri sledećem otvaranju aplikacije.

## Pre svakog većeg ažuriranja
1. U aplikaciji: **Podešavanja → Rezervne kopije → Napravi backup sada**.
2. Opciono: **⬇ Izvoz JSON**, pa fajl čuvajte na računaru.

## Promene baze (migracije)
Nove tabele i pravila idu kao nove numerisane migracije u `supabase/migrations/` (006, 007…). Pravila su:
- postojeće tabele i kolone se **ne brišu**, samo se dopunjuju;
- pre migracije se pravi backup;
- migracije se izvršavaju redom i samo jednom.

## Ručno objavljivanje (rezervni put)
`scripts\05_UPDATE.bat` pravi lokalnu kopiju trenutne verzije, preuzima novu sa GitHub-a i objavljuje je (`03_OBJAVI_CLOUDFLARE.bat`). Podatke ne dira.

## Povratak na prethodnu verziju
Cloudflare → **Workers & Pages → rentpro7 → Deployments** → kod prethodne verzije **⋯ → Rollback to this deployment**. Podaci ostaju netaknuti.

## Povratak podataka
**Podešavanja → Rezervne kopije → Vrati**, pa za potvrdu upišite `VRATI`. Pre povratka se uvek automatski pravi sigurnosna kopija trenutnog stanja.
