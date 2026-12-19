# Troškovi i kapacitet · procena

**Napomena:** ovo je **procena**, ne merenje. Zasniva se na test podacima (30 apartmana, 1.028 rezervacija za 6 meseci = 3.631 zapis ≈ 1,5 MB JSON-a) i zvaničnim besplatnim limitima. Stvarna potrošnja se vidi u aplikaciji: **Podešavanja → Sistem i hosting**.

## Besplatni limiti (proverano 19.12.2026)
| Servis | Limit | Šta troši |
|---|---|---|
| Supabase baza | 500 MB | zapisi + rezervne kopije (7 automatskih + do 20 ostalih) |
| Supabase fajlovi | 1 GB | fotografije zapisnika, računi |
| Supabase prenos | 5 GB/mesec | učitavanje podataka pri otvaranju aplikacije |
| Supabase korisnici | 50.000 aktivnih mesečno | – |
| Supabase uživo (realtime) | 200 istovremenih veza, 2 mil. poruka/mesec | otvorene aplikacije |
| Cloudflare Pages | neograničen saobraćaj, 500 objavljivanja/mesec | fajlovi aplikacije |
| Pauza projekta | posle **7 dana bez aktivnosti** | podaci ostaju, vraća se jednim klikom |

## Pretpostavke po apartmanu godišnje
- ~120 rezervacija, čišćenja i troškova, 12 obračuna → oko **100 KB** podataka (u bazi komprimovano oko 40–60 KB);
- rezervne kopije: do 27 kopija sažetih podataka → oko **0,5–1 MB**;
- fotografije: 2 zapisnika × 12 fotografija × ~150 KB (WebP) → oko **3,6 MB**;
- prenos: svako otvaranje aplikacije učitava podatke agencije (oko 0,2 MB za 30 apartmana, komprimovano).

## Scenariji
| Apartmana | Baza / god. | Fotografije / god. | Prenos / mes. (procena) | Trošak | Kada preći na plaćeni paket |
|---|---|---|---|---|---|
| 20 | ~20 MB | ~70 MB | ~0,1 GB | **0 €** | nije potrebno |
| 50 | ~50 MB | ~180 MB | ~0,3 GB | **0 €** | nije potrebno (fotografije oko 1 GB posle ~5 god.) |
| 100 | ~100 MB | ~360 MB | ~0,8 GB | **0 €** | posle ~2,5–3 godine (fotografije 1 GB) |
| 500 | ~500 MB | ~1,8 GB | ~5 GB | **~25 $/mes.** (Supabase Pro) | odmah ili u prvoj godini |
| 1.000 | ~1 GB | ~3,6 GB | ~12 GB | **~25–35 $/mes.** (Pro + dodatni prostor) | odmah |

Supabase Pro paket (oko 25 $ mesečno) uključuje 8 GB baze, 100 GB fajlova i 250 GB prenosa, i dovoljan je i za 1.000 apartmana. Cloudflare Pages ostaje besplatan u svim scenarijima.

## Upozorenja u aplikaciji
**Sistem i hosting** prikazuje stvarno zauzeće baze i fajlova, sa upozorenjem na **70%**, **85%** i **95%** besplatnog limita. Broj serverskih zahteva nije dostupan preko besplatnog API-ja. Za njega postoje linkovi ka Supabase i Cloudflare panelu.

## Preporuke za rast
- Preko 300 apartmana: uvesti učitavanje samo izmena od poslednjeg otvaranja (sada se pri otvaranju učitavaju svi podaci agencije).
- Pre prvog plaćenog paketa: prvo smanjiti broj čuvanih rezervnih kopija.
