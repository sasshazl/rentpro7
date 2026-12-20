# CHANGELOG

## 1.0.0 · 19.12.2026 · CLOUD
Prva cloud verzija, napravljena od DEMO v1.0 (`RENT_PRO_7_demonew.html`). Poslovna logika, obračuni i izgled su nepromenjeni.

**Dodato**
- Centralna baza (Supabase): podaci više nisu samo u pregledaču, isti su na računaru, telefonu i tabletu.
- Prava prijava: email + lozinka, registracija agencije, pozivnice sa **kodom pozivnice** za vlasnike i zaposlene, zaboravljena lozinka, automatska odjava posle 8 h neaktivnosti, zaključavanje posle 5 neuspešnih prijava, evidencija prijava.
- Uloge: Super administrator, Administrator agencije, Vlasnik, Clean servis, Recepcija. Sva prava se proveravaju **na serveru** (RLS i pravila u bazi), uz strogu izolaciju agencija i vlasnika.
- Zaštita od preklapanja rezervacija u bazi, sa zaključavanjem po apartmanu; zaštita od konflikata kroz verziju svakog zapisa.
- Izmene drugih korisnika uživo (realtime), uz rezervno proveravanje svakih 60 s.
- Rad bez interneta: lokalna kopija u IndexedDB, traka ONLINE/OFFLINE, broj izmena na čekanju i vreme poslednje sinhronizacije, oznaka „⏳ čeka potvrdu servera"; automatsko slanje po povratku interneta, a server odbija offline rezervaciju u sukobu.
- PWA: ikonica RENT PRO 7, instalacija na telefon i računar, rad preko celog ekrana, service worker.
- Uvodni ekran sa linijama koje se njišu → KRENI → prijava → aplikacija.
- Fotografije zapisnika i računi u privatnom skladištu (WebP, kompresija), ne kao Base64 u bazi.
- Podešavanja: Zaposleni i nalozi, Rezervne kopije (ručni i automatski noćni backup, provera, preuzimanje, povratak uz sigurnosnu kopiju), Izvoz JSON i CSV (Excel), Uvoz iz pregledača ili JSON fajla, Sistem i hosting (stvarno zauzeće, upozorenja 70/85/95%), Super administrator (agencije, paketi DEMO/BASIC/PROFESSIONAL/BUSINESS/ENTERPRISE, bez naplate).
- Lične podatke gostiju (eTurista) vidi samo vlasnik.

**Promenjeno**
- Uklonjene su oznake „DEMO" i izmišljeni brojevi prijave za eTurista; prijava se evidentira ručno, uz opcioni broj sa portala.
- Dugme „Resetuj demo podatke" je zamenjeno karticom „Moj nalog".
- Jedinstveni ID-jevi zapisa (rad sa više uređaja istovremeno), a brojač rezervacija se računa iz postojećih šifara.

## 20.12.2026
- Obaveštenja o rezervacijama: zvuk, sistemsko i push obaveštenje (i kad je aplikacija zatvorena), pregled novih pri ulasku; vlasnik samo za svoj apartman.
- Kalendar: meni za svaki dan (cena iz menija ili ručno, rezervacija, boravak vlasnika), pregledniji prikaz na telefonu.
- Nova početna strana (talasi, Prijava agencije / Prijava vlasnika); dugme „nazad" ne izbacuje iz aplikacije; novi meni.
- Kartica apartmana: klik na Paket = izmena ugovora, Kombinovani management / Samo agencija, zakazane promene.
- Inventar: čitljiv unos, prošireni katalog, slobodan unos, fotografija i cena uz predmet, procena štete.
- Kontrola posle gosta i potrošni materijal sa upozorenjem „Dopuniti".
- Bezbednost: pregled 28 tačaka (docs/07_BEZBEDNOST.md), ispravljen XSS u nazivu objekta, funkcije baze samo za prijavljene, wrangler bez ranjivosti.
