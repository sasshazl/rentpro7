# Crtanje osnove

Samostalna aplikacija za crtanje osnove stana (odvojena od RENT PRO 7). Bez instalacije i bez servera: otvorite `index.html` u pregledaču.

- **Merenje** (za teren): upišite dužinu pa smer (strelica), redom oko sobe, unutrašnje mere. Vrata i prozori se unose kao komadi istog zida. „Zatvori sobu“ računa poslednji zid i raspoređuje grešku do 15 cm. Jedinica: cm, m ili mm.
- **Tačne mere**: dodirnite kotu izabranog otvora, nameštaja ili sobe i upišite broj.
- **Kosa soba**: četiri strane i dijagonala (alat Soba).
- **Soba**: prevucite od ugla do ugla ili upišite mere. **Zid**: tačka po tačka; na računaru može i kucanje dužine u cm + Enter.
- **Uglovi i kontrola u merenju**: „∠ Ugao“ (u stepenima ili metrom, preko tri mere), „Stub“, „Niša“, „Plafon“, „Kontrola“ (prava mera do početka). Na nacrtanom zidu: „+ Ugao“, „+ Stub“, „+ Niša“. Uglovi koji nisu 90° ispisani su na planu.
- **Tačne mere otvora**: razmak do ugla i do susednog prozora ili vrata, visina, parapet; prozor „Tačne mere“ (`mer`) otvara se čim se nešto postavi: crtež zida, izbor vrste sa slikama, polja, tastatura i „Potvrdi“. Isto za utičnice i ostale priključke (visina se meri do sredine).
- **Izgled otvora**: štok, pervajz, kvaka, šarke, ram, krilo, dihtung i ručka crtaju se iz `opParts` i za 3D i za izgled zida. U „Više opcija“ biraju se boja i vrsta krila.
- **Zavese** (`cuD`): garnišna plafonska ili zidna = otvor + 20 cm sa obe strane (najviše do ugla); platno bele i drapera = 2,5 × garnišna; visina = čista visina − 1,5 cm; draper iz 2 dela, bela iz 2 dela kad je garnišna duža od 2 m. „Spisak zavesa“: ekran, CSV i štampa.
- **Vidi u 3D**: pogled izbliza na izabrani otvor ili priključak; ostali nameštaj je tada providan.
- **Vrata / Prozor**: izaberite vrstu pa dodirnite plan; otvor ide na najbliži zid, na slobodno mesto (suzi se ako je zid kratak). Ili dodirnite zid pa „+ Vrata“ / „+ Prozor“. Širina, smer otvaranja, pomeranje po 1 cm, materijal, oznaka i oprema su u osobinama; poslednja mera se pamti po vrsti.
- **Nameštaj**: izaberite pa dodirnite plan. Uz zid se sam okreće; pri pomeranju se vide rastojanja do zidova.
- **Listovi**: Mere, Nameštaj, Struja, Voda i grejanje. Svaki prikazuje samo svoje; na Struji i Vodi priključci imaju brojeve, a mere se vide za izabrani komad. Zidovi, vrata i prozori su zajednički; izmena zida važi na svim listovima. Predmeti, vodovi i ručne kote pripadaju svom listu.
- **Visine**: svaki komad ima visinu i odstojanje od poda. **Izgled zida** prikazuje zid iz sobe, sa kotama koje se menjaju dodirom.
- **Bez preklapanja**: proverava se i tlocrt i visina (viseći element može iznad donjeg). Tepisi, oznake i priključci su izuzeti.
- **Po meri**: kategorija kataloga; „Od zida do zida“ širi komad do prve prepreke.
- **Kabl / Cev**: trasa tačku po tačku; spisak sabira dužine sa spuštanjem do priključaka.
- **Foto**: oznaka na planu sa slikama i beleškom. Slike su u IndexedDB (najviše 1600 px) i ulaze u fajl plana.
- **Predmer i cena**: podovi, pločice, lepak, krečenje, rušenje, otvori, instalacije, svoje stavke; otpad i cene; CSV i štampa. Bez upisanog plafona računa se 260 cm.
- **PDF za majstore** (`pages`, `pgSvg`, `mkPdf`): poseban PDF po listu ili sve zajedno, A4 položeno. Struja i voda: cela osnova sa legendom, pa svaka soba sa kotama i tabelom. Strane su slike 200 dpi, bez biblioteka.
- **Krojna lista**: delovi u mm za nameštaj „Po meri“ (korpusi, police, vrata, fioke, sokla), table, kant i okov. Pre sečenja je proverava stolar.
- **Staro i novo stanje**: zid se deli i označava „Ruši se“ (žuto) ili „Novi zid“ (crveno); otvor „Novi otvor“ ili „Zazidava se“. Prikaz se bira u Slojevima.
- **3D**: WebGL, bez spoljnih biblioteka. „+ Postavi u 3D“: priključci, vrata, prozori, kablovi i cevi dodirom na zid (`tap3`, `pick3`). Dodir na prazan zid slika zid (`wallCam`); sledeći dodir otvara sliku.
- **Otvori na nameštaju** (`cutH`): za „Po meri“ računa izreze na leđima za priključke i prozore iza komada; vidi se u merama, izgledu zida i krojnoj listi.
- **Rasveta** (`LT`): visilica, šipka, linijska, luster, šina i red spotova (broj 1–12), spotovi, plafonjera, panel. Mere do sredine lampe, dužina kabla od plafona, visina iznad stola, naziv. Kote kabla (`lnSel`, `lnSet`) menjaju se dodirom.
- **Kamera** (`camOpen`): `getUserMedia` u aplikaciji; bez nje se otvara kamera telefona ili galerija. Slika zida ima oznaku fotoaparata u 3D i na planu i svoj podsetnik (`t`).
- **FURNEX**: uvoz `.furnex` (novi plan ili izmerena soba) i izvoz sobe. Vrata, prozori i izrezi se ne prenose, jer za njih u FURNEX-u nije nađeno polje. Izvezen fajl nije isproban u samom FURNEX-u.
- **Laser**: Web Bluetooth (Chrome na Androidu i računaru). Bosch GLM 50 C po objavljenom protokolu, Leica DISTO po pretpostavci; nije isprobano na uređaju.
- Površina svake prostorije se računa sama (unutrašnje mere).
- Prečice: Ctrl+Z / Ctrl+Y, R (okreni), Ctrl+D (kopiraj), Delete, strelice (1 cm, sa Shift 10 cm), Esc.
- Planovi se čuvaju u pregledaču na tom uređaju; za prenos koristite Planovi → Sačuvaj fajl / Otvori fajl.
- **Kota**: dve tačke; linija kote se posle prevlači. Automatske kote (osnovne ili detaljne, sa otvorima) i ostali slojevi su u meniju Slojevi.
- **AutoCAD**: izvoz u DXF (R12, jedinica cm, posebni slojevi; kote su linije i tekst). Uvoz ASCII DXF-a kao podloge preko koje se crta. DWG nije podržan.
- Izvoz: PNG slika i štampa/PDF na A4 u tačnoj razmeri.

Objavljivanje: Cloudflare Pages projekat `crtanje-osnove`, root folder `crtanje-osnove/`, bez build komande. Pri svakoj izmeni povećati `CACHE` u `sw.js`.
- **Još** (list Mere): zub i niša na zidu (`zubForm`, `bump`, `unBump`), kosina, krovni prozor, stepenište, ograda, radijator, stub, dimnjak, greda, otvor u ploči. Svaki unos ide kroz isti prozor sa crtežom i tastaturom (`frm`).
- **Kosine** (`meta.ks`): zid, visina uz zid i nagib. Od njih zavise visina plafona u svakoj tački (`hAt`), površine zidova, 3D, izgled zida, upozorenja za nameštaj i strana „Presek kosine“ u PDF-u.
- **Stepenište** (`stP`, `stT`): broj visina, gazište, krak, podest ili kose stepenice, ograde; proverava visinu stepenika i pravilo 2 visine + gazište.
- **Brisanje kabla i priključka**: dodir bira najbliže prstu (`pickInst`), kanta na planu briše, „Obriši samo ovaj deo“ deli kabl.
- **Izvoz za FURNEX**: svi zidovi, zubovi, niše i stubovi idu kao zidovi; otvori i radijatori kao okvir, kosina kao tačkice (priključci sa oznakom `osn`, pri uvozu se preskaču).
- **Beleške** (`doc.notes`): dugme „Beleške“ levo iznad plana, i usred merenja. Za sve ili za jednog majstora, mogu da se zakače na plan i označe kao završene; nezavršene idu na stranu „Beleške“ u PDF-u. Tekst se čuva dok se kuca.
- **Slab signal** (`sw.js`): ako mreža ne odgovori za 2,5 s, otvara se sačuvana verzija.
- **Visine plafona po zonama** (`meta.vp`, `plafForm`): uglovi i bilo koja mesta u sobi; na izmerenoj tački važi tačno ta mera, između njih se računa (`vpH`). Komad po meri dobija najniži plafon iznad sebe (`ovH`) i dugme „Visina do plafona“. Ide na plan, izgled zida, u 3D i u PDF; u FURNEX ide najniža visina sobe.
- **Otvori bez vrata**: prolaz, lučni prolaz i portal (obložen štokom, bez krila), sa širinom, visinom i „Do plafona“; oznake O1, O2… u PDF-u.
- **Uspravni zidovi** (`wallPg`, `elKot`): PDF „Zidovi“, svaki zid na svojoj strani sa kotama otvora, nameštaja, priključaka, radijatora, kablova i cevi, malim planom i tabelom; po sobi ili sve. Na izgledu zida dugme „+ Visina plafona“ dodaje meru na dodirnutom mestu.
- **Glavna visina plafona je obavezna** (`needHp`): traži se čim se soba zatvori, a bez nje nema 3D prikaza, zidova, PDF-a, predmera, krojne liste ni izvoza za FURNEX. Zone (`meta.vp`) su odstupanja od nje; neizmereni uglovi imaju glavnu visinu i u PDF-u piše „nije meren“. Pad se vidi na izgledu zida.
