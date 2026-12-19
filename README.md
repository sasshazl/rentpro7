# RENT PRO 7

Aplikacija za upravljanje apartmanima – Zlatibor Property Management.
React + Vite + Supabase.

## Pokretanje
```
npm install
npm run dev        # razvoj
npm run build      # gotov sajt u folderu dist/
SINGLE=1 npm run build   # jedan HTML fajl u dist-single/
```

## Faze
- [x] Faza 1 – prijava, registracija agencije, uloge (admin / vlasnik / osoblje), pozivnice, podaci agencije, moj profil
- [ ] Faza 2 – apartmani (m², Full Management 35% / Clean & Host)
- [ ] Faza 3 – rezervacije i gosti
- [ ] Faza 4 – smene i čišćenje
- [ ] Faza 5 – izveštaji vlasnicima i PDF
- [ ] Faza 6 – eTurista za vlasnike
- [ ] Faza 7 – PWA instalacija sa sajta

## Baza
Supabase projekat `vuwnbdsyagtmtnduzjgp`. Tabele: `agencije`, `profili`, `pozivnice`.
Svaka agencija vidi samo svoje podatke (RLS). Novi korisnik bez pozivnice otvara agenciju kao admin;
korisnik sa pozivnicom ulazi u agenciju sa ulogom iz pozivnice.
