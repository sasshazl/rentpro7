# Crtanje osnove

Samostalna aplikacija za crtanje osnove stana (odvojena od RENT PRO 7). Bez instalacije i bez servera: otvorite `index.html` u pregledaču.

- **Merenje** (za teren): upišite dužinu pa smer (strelica), redom oko sobe, unutrašnje mere. Vrata i prozori se unose kao komadi istog zida. „Zatvori sobu“ računa poslednji zid i raspoređuje grešku do 15 cm. Jedinica: cm, m ili mm.
- **Tačne mere**: dodirnite kotu izabranog otvora, nameštaja ili sobe i upišite broj.
- **Kosa soba**: četiri strane i dijagonala (alat Soba).
- **Soba**: prevucite od ugla do ugla ili upišite mere. **Zid**: tačka po tačka; na računaru može i kucanje dužine u cm + Enter.
- **Vrata / Prozor**: izaberite tip pa dodirnite zid. Pomeraju se prevlačenjem.
- **Nameštaj**: izaberite pa dodirnite plan. Uz zid se sam okreće; pri pomeranju se vide rastojanja do zidova.
- **Listovi**: Nameštaj, Čista osnova, Struja, Voda i grejanje. Zidovi, vrata i prozori su zajednički; izmena zida važi na svim listovima. Predmeti, vodovi i ručne kote pripadaju svom listu.
- **Visine**: svaki komad ima visinu i odstojanje od poda. **Izgled zida** prikazuje zid iz sobe, sa kotama koje se menjaju dodirom.
- **Bez preklapanja**: proverava se i tlocrt i visina (viseći element može iznad donjeg). Tepisi, oznake i priključci su izuzeti.
- **Po meri**: kategorija kataloga; „Od zida do zida“ širi komad do prve prepreke.
- **Kabl / Cev**: trasa tačku po tačku; spisak sabira dužine sa spuštanjem do priključaka.
- Površina svake prostorije se računa sama (unutrašnje mere).
- Prečice: Ctrl+Z / Ctrl+Y, R (okreni), Ctrl+D (kopiraj), Delete, strelice (1 cm, sa Shift 10 cm), Esc.
- Planovi se čuvaju u pregledaču na tom uređaju; za prenos koristite Planovi → Sačuvaj fajl / Otvori fajl.
- **Kota**: dve tačke; linija kote se posle prevlači. Automatske kote (osnovne ili detaljne, sa otvorima) i ostali slojevi su u meniju Slojevi.
- **AutoCAD**: izvoz u DXF (R12, jedinica cm, posebni slojevi; kote su linije i tekst). Uvoz ASCII DXF-a kao podloge preko koje se crta. DWG nije podržan.
- Izvoz: PNG slika i štampa/PDF na A4 u tačnoj razmeri.

Objavljivanje: Cloudflare Pages projekat `crtanje-osnove`, root folder `crtanje-osnove/`, bez build komande. Pri svakoj izmeni povećati `CACHE` u `sw.js`.
