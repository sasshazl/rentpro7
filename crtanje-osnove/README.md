# Crtanje osnove

Samostalna aplikacija za crtanje osnove stana (odvojena od RENT PRO 7). Bez instalacije i bez servera: otvorite `index.html` u pregledaču.

- **Merenje** (za teren): upišite dužinu pa smer (strelica), redom oko sobe, unutrašnje mere. Vrata i prozori se unose kao komadi istog zida. „Zatvori sobu“ računa poslednji zid i raspoređuje grešku do 15 cm. Jedinica: cm, m ili mm.
- **Tačne mere**: dodirnite kotu izabranog otvora, nameštaja ili sobe i upišite broj.
- **Kosa soba**: četiri strane i dijagonala (alat Soba).
- **Soba**: prevucite od ugla do ugla ili upišite mere. **Zid**: tačka po tačka; na računaru može i kucanje dužine u cm + Enter.
- **Vrata / Prozor**: izaberite tip pa dodirnite zid. Pomeraju se prevlačenjem.
- **Nameštaj**: izaberite pa dodirnite plan. Uz zid se sam okreće; pri pomeranju se vide rastojanja do zidova.
- Površina svake prostorije se računa sama (unutrašnje mere).
- Prečice: Ctrl+Z / Ctrl+Y, R (okreni), Ctrl+D (kopiraj), Delete, strelice (1 cm, sa Shift 10 cm), Esc.
- Planovi se čuvaju u pregledaču na tom uređaju; za prenos koristite Planovi → Sačuvaj fajl / Otvori fajl.
- **Kota**: dve tačke; linija kote se posle prevlači. Automatske kote (osnovne ili detaljne, sa otvorima) i ostali slojevi su u meniju Slojevi.
- **AutoCAD**: izvoz u DXF (R12, jedinica cm, posebni slojevi; kote su linije i tekst). Uvoz ASCII DXF-a kao podloge preko koje se crta. DWG nije podržan.
- Izvoz: PNG slika i štampa/PDF na A4 u tačnoj razmeri.

Objavljivanje: statički folder, npr. poseban Cloudflare Pages projekat sa root folderom `crtanje-osnove/`.
