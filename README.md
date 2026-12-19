# RENT PRO 7 CLOUD v1.0 · Zlatibor Property Management

Upravljanje apartmanima: vlasnici, apartmani, ugovori (Clean & Host / Rent / Full Management), kalendar, rezervacije, clean servis, recepcija, zapisnici, eTurista evidencija, mesečni obračuni i izveštaji vlasnicima.

- **Adresa:** https://www.rentpro7.site.rs (i https://rentpro7.pages.dev)
- **Hosting:** Cloudflare Pages (besplatno) · **Baza, prijava, fotografije:** Supabase (besplatno)
- Poslovna logika, obračuni i izgled su **isti kao u DEMO v1.0** (`tests/original/RENT_PRO_7_demonew.html`, rezervna kopija originala).

## Struktura
| Folder | Sadržaj |
|---|---|
| `public/` | aplikacija spremna za objavljivanje (index.html, app.js, cloud.js, PWA manifest, service worker, ikonice) |
| `supabase/migrations/` | SQL struktura baze i migracije 001–005 |
| `tests/` | automatski testovi (`npm test`) + rezultat SQL testa |
| `docs/` | uputstva na srpskom, izveštaj o testiranju, troškovi |
| `scripts/` | Windows skripte 01–05 |

Uputstva: `docs/01_UPUTSTVO_INSTALACIJA.md` · `docs/02_UPUTSTVO_DOMEN.md` · `docs/03_UPUTSTVO_AZURIRANJE.md` · `docs/04_TROSKOVI_I_KAPACITET.md` · `docs/05_ARHITEKTURA.md` · `docs/06_IZVESTAJ_TESTIRANJA.md`
