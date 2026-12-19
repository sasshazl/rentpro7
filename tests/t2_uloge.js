// Test: više korisnika i uređaja istovremeno (agencija, vlasnik, clean, recepcija),
// izmene uživo, zaštita od preklapanja, prava, rad bez interneta, osvežavanje, veličine ekrana.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; require('fs').mkdirSync(OUT, { recursive: true });
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const URL = 'http://localhost:8090/';
const R = [];
const ok = (t, uslov, det = '') => { R.push({ t, r: uslov ? 'PASS' : 'FAIL', det }); console.log((uslov ? 'PASS ' : 'FAIL ') + t + (det ? ' · ' + det : '')) };

async function otvori(ctx, w, h, ime) {
  const p = await ctx.newPage(); await p.setViewportSize({ width: w, height: h });
  p._err = []; p.on('pageerror', e => p._err.push(e.message)); p.on('dialog', d => d.dismiss());
  p._ime = ime; return p;
}
async function registruj(p, email, ime, agencija) {
  await p.goto(URL); await p.waitForSelector('#uvod-kreni'); await p.click('#uvod-kreni'); await p.waitForSelector('.lg-card');
  if (agencija) {
    await p.click('.lg-tabs >> text=Nova agencija'); await p.fill('#lg_a', agencija);
    await p.fill('#lg_i', ime); await p.fill('#lg_m', email); await p.fill('#lg_p', 'lozinka123'); await p.fill('#lg_p2', 'lozinka123');
    await p.click('button:has-text("Registruj se")');
  } else {
    await p.fill('#lg_m', email); await p.fill('#lg_p', 'pogresna1'); await p.click('button[type=submit]');
    await p.waitForSelector('.lg-card .err', { timeout: 20000 });
    ok('Pogrešna lozinka je odbijena (' + email + ')', (await p.textContent('.lg-card .err')).includes('Pogrešan email ili lozinka'));
    await p.fill('#lg_p', 'lozinka123'); await p.click('button[type=submit]');
  }
  try { await p.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', { timeout: 20000 }) }
  catch (e) { console.log('PRIJAVA PALA', email, JSON.stringify(await p.evaluate(() => ({ c: Cloud._stanje(), t: document.body.innerText.slice(0, 300) }))), p._err); throw e }
  await p.waitForTimeout(500);
}
const S = p => p.evaluate(() => { const S = __rp7.S; return { apts: S.apts.length, owners: S.owners.filter(o => !o._stub).length, b: S.bookings.length, st: S.statements.length, audit: S.audit.length, exp: S.expenses.length, wos: S.wos.length, role: __rp7.U.role, c: Cloud._stanje() } });
const cekaj = (p, fn, arg, ms = 8000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext(); await ctx.addInitScript(FAKE);

  // 1) agencija
  const A = await otvori(ctx, 1366, 820, 'agencija');
  await registruj(A, 'sasa@zpm.rs', 'Saša Jakovljević', 'Zlatibor Property Management');
  ok('Registracija agencije i ulazak u admin panel', (await S(A)).role === 'admin');
  await A.evaluate(() => Cloud.uvozDemo()); await A.click('#mok');
  ok('Uvoz test podataka', await cekaj(A, () => Cloud._stanje().base > 1000, null, 20000));
  const o1 = await A.evaluate(() => { const S = __rp7.S; const a = S.apts.find(a => a.code === '038'); return { owner: a.ownerId, apts: S.apts.filter(x => x.ownerId === a.ownerId).map(x => x.id), name: S.owners.find(o => o.id === a.ownerId).name } });
  // pozivnice preko korisničkog interfejsa
  await A.evaluate(() => go('podesavanja')); await A.waitForSelector('#cz-zap-b table');
  await A.click('text=＋ Napravi nalog'); await A.fill('#nz_i', 'Milica Clean'); await A.fill('#nz_m', 'clean@zpm.rs'); await A.selectOption('#nz_u', 'ciscenje'); await A.fill('#nz_l', 'lozinka123'); await A.click('#mok');
  ok('Admin pravi nalog za zaposlenog (poruka sa emailom i lozinkom)', await cekaj(A, () => document.getElementById('nal_txt')?.value.includes('Lozinka: lozinka123')));
  await A.click('#mok');
  await A.evaluate(() => Cloud.napraviNalog('recepcija@zpm.rs', 'Marko Recepcija', 'recepcija', null, 'lozinka123')); await A.waitForTimeout(500); await A.evaluate(() => closeM());
  ok('Nalog za zaposlenog vidi se u listi Zaposleni i nalozi', await cekaj(A, () => document.getElementById('cz-zap-b')?.textContent.includes('recepcija@zpm.rs')));
  await A.evaluate(id => { const o = O(id); o.email = 'vlasnik@zpm.rs'; save(false); }, o1.owner); await A.waitForTimeout(800);
  await A.evaluate(() => go('vlasnici')); await A.waitForTimeout(300);
  await A.evaluate(id => inviteOwner(id), o1.owner); await A.waitForSelector('#nv_l'); await A.fill('#nv_l', 'lozinka123'); await A.click('#mok');
  ok('Nalog za vlasnika sa strane Vlasnici („🔑 Nalog za prijavu")', await cekaj(A, () => document.getElementById('nal_txt')?.value.includes('vlasnik@zpm.rs')));
  await A.evaluate(() => closeM());

  // 2) vlasnik na telefonu
  const V = await otvori(ctx, 390, 844, 'vlasnik');
  await registruj(V, 'vlasnik@zpm.rs', o1.name);
  const sv = await S(V);
  const vlApt = await V.evaluate(() => [...new Set(__rp7.S.apts.map(a => a.ownerId))]);
  ok('Vlasnik ulazi u svoj portal', sv.role === 'owner', `apartmana ${sv.apts}`);
  ok('Vlasnik vidi samo svoje apartmane', sv.apts === o1.apts.length && vlApt.length === 1 && vlApt[0] === o1.owner);
  ok('Vlasnik ne vidi druge vlasnike ni revizijski log', sv.owners === 1 && sv.audit <= 2, `vlasnika ${sv.owners}, log ${sv.audit}`);
  ok('Vlasnik vidi samo rezervacije svojih apartmana', await V.evaluate(a => __rp7.S.bookings.every(b => a.includes(b.aptId)), o1.apts));
  for (const [tab, ime] of [['home', 'pocetna'], ['kal', 'kalendar'], ['fin', 'prihodi'], ['et', 'eturista'], ['briga', 'moj-apartman']]) {
    await V.evaluate(t => { U.tab = t; render() }, tab); await V.waitForTimeout(350);
    await V.screenshot({ path: OUT + `20-vlasnik-${ime}.png` });
  }
  // pokušaj nedozvoljene izmene cene
  const cena = await V.evaluate(a => { const b = __rp7.S.bookings.find(x => x.aptId === a && x.type === 'gost'); const st = b.price; b.price = 1; save(false); return { id: b.id, st } }, o1.apts[0]);
  await V.waitForTimeout(1500);
  ok('Server odbija vlasnikovu izmenu cene i vraća pravu vrednost', await V.evaluate(c => __rp7.S.bookings.find(b => b.id === c.id).price === c.st, cena));

  // 3) clean servis na telefonu i recepcija na tabletu
  const Cl = await otvori(ctx, 360, 740, 'clean');
  await registruj(Cl, 'clean@zpm.rs', 'Milica Clean');
  const sc = await S(Cl);
  ok('Clean servis ulazi u svoje naloge', sc.role === 'clean');
  ok('Clean ne vidi finansije (obračune, troškove, vlasnike)', sc.st === 0 && sc.exp === 0 && sc.owners === 0, `obračuna ${sc.st}, troškova ${sc.exp}`);
  const Rc = await otvori(ctx, 768, 1024, 'recepcija');
  await registruj(Rc, 'recepcija@zpm.rs', 'Marko Recepcija');
  ok('Recepcija ulazi u svoj prikaz', (await S(Rc)).role === 'recepcija');
  for (const [tab, ime] of [['home', 'danas'], ['keys', 'kljucevi'], ['prob', 'problemi']]) { await Rc.evaluate(t => { U.tab = t; render() }, tab); await Rc.waitForTimeout(300); await Rc.screenshot({ path: OUT + `30-recepcija-${ime}.png` }) }

  // 4) agencija dodeljuje nalog -> clean vidi uživo -> završava -> agencija vidi uživo
  const cleanId = await Cl.evaluate(() => __rp7.U.userId);
  const wo = await A.evaluate(cid => { const T = todayISO(); const w = __rp7.S.wos.find(x => x.type === 'ciscenje' && x.date >= T && ['planiran', 'dodeljen'].includes(x.status)); w.workerId = cid; w.status = 'dodeljen'; save(false); return w.id }, cleanId);
  ok('Clean dobija dodeljen nalog uživo (bez osvežavanja)', await cekaj(Cl, id => __rp7.S.wos.find(w => w.id === id)?.workerId === __rp7.U.userId, wo));
  await Cl.evaluate(() => { U.tab = 'home'; render() }); await Cl.waitForTimeout(800); await Cl.screenshot({ path: OUT + '31-clean-nalozi.png' });
  await Cl.evaluate(id => { startWO(id); }, wo); await Cl.waitForTimeout(300);
  await Cl.evaluate(id => { const w = __rp7.S.wos.find(x => x.id === id); CHECK.forEach((c, i) => ckItem(id, i, true)); addPhotos(id, 2); finishWO(id) }, wo); await Cl.waitForTimeout(200);
  if (await Cl.$('#mok')) await Cl.click('#mok');
  ok('Agencija vidi da je čišćenje završeno', await cekaj(A, id => __rp7.S.wos.find(w => w.id === id)?.status === 'zavrsen', wo));

  // 5) recepcija prijavljuje dolazak -> agencija vidi
  const dol = await A.evaluate(() => { const T = todayISO(); const b = __rp7.S.bookings.find(x => x.from === T && x.status === 'potvrdjena'); return b ? b.id : null });
  if (dol) {
    await Rc.evaluate(id => checkIn(id), dol);
    ok('Recepcija: dolazak gosta vidi agencija uživo', await cekaj(A, id => __rp7.S.bookings.find(b => b.id === id)?.status === 'prijavljen', dol));
  } else ok('Recepcija: dolazak gosta (nema dolaska danas u test podacima)', true, 'preskočeno');

  // 6) zaštita od preklapanja – dva uređaja istovremeno
  const A2 = await otvori(ctx, 1024, 768, 'agencija-tablet');
  await A2.goto(URL); await A2.click('#uvod-kreni'); await A2.waitForSelector('#lg_m'); await A2.fill('#lg_m', 'sasa@zpm.rs'); await A2.fill('#lg_p', 'lozinka123'); await A2.click('button[type=submit]');
  await cekaj(A2, () => Cloud._stanje().faza === 'app', null, 15000);
  ok('Isti administrator prijavljen na drugom uređaju', (await S(A2)).role === 'admin');
  const slobodno = await A.evaluate(() => { const a = __rp7.S.apts[5]; let d = addD(todayISO(), 120); while (conflict(a.id, d, addD(d, 3))) d = addD(d, 5); return { apt: a.id, from: d, to: addD(d, 3) } });
  const nova = (p, gost) => p.evaluate(([f, g]) => { const b = { id: uid(), code: 'R-' + nextBseq(), aptId: f.apt, from: f.from, to: f.to, channel: 'Direktno', guests: 2, price: 30000, platformFee: 0, paid: 0, platformConfirmed: true, status: 'potvrdjena', type: 'gost', guestName: g, extId: '', payVia: 'agencija', etur: 'nije prijavljen', note: '' }; __rp7.S.bookings.push(b); save(false); return b.id }, [slobodno, gost]);
  const [ida, idb] = await Promise.all([nova(A, 'Gost A'), nova(A2, 'Gost B')]);
  await A.waitForTimeout(2500);
  const posle = await A.evaluate(f => __rp7.S.bookings.filter(b => b.aptId === f.apt && b.from === f.from && b.status === 'potvrdjena').map(b => b.guestName), slobodno);
  const posle2 = await A2.evaluate(f => __rp7.S.bookings.filter(b => b.aptId === f.apt && b.from === f.from && b.status === 'potvrdjena').map(b => b.guestName), slobodno);
  ok('Dve istovremene rezervacije istog termina: sačuvana samo jedna', posle.length === 1 && posle2.length === 1 && posle[0] === posle2[0], `uređaj 1: ${posle} · uređaj 2: ${posle2}`);

  // 7) rad bez interneta
  await ctx.setOffline(true); await A.waitForTimeout(300);
  const off = await A.evaluate(() => { const a = __rp7.S.apts[7]; let d = addD(todayISO(), 150); while (conflict(a.id, d, addD(d, 2))) d = addD(d, 4); const b = { id: uid(), code: 'R-' + nextBseq(), aptId: a.id, from: d, to: addD(d, 2), channel: 'Direktno', guests: 2, price: 20000, platformFee: 0, paid: 0, platformConfirmed: true, status: 'potvrdjena', type: 'gost', guestName: 'Offline gost', extId: '', payVia: 'agencija', etur: 'nije prijavljen', note: '' }; __rp7.S.bookings.push(b); go('rezervacije'); save(); return b.id });
  await A.waitForTimeout(800);
  const bar = await A.evaluate(() => document.querySelector('.cbar')?.textContent || '');
  ok('Bez interneta: traka pokazuje OFFLINE i izmenu na čekanju', /OFFLINE/.test(bar) && /čeka slanje/.test(bar), bar.trim());
  ok('Bez interneta: rezervacija označena „čeka potvrdu servera"', await A.evaluate(id => Cloud.cekaPotvrdu('bookings/' + id) && payTag(__rp7.S.bookings.find(b => b.id === id)).includes('čeka potvrdu servera'), off));
  await A.screenshot({ path: OUT + '40-offline.png' });
  // u međuvremenu (dok je A bez interneta) drugi uređaj zauzme termin – upis direktno u test bazu
  const off2 = await A.evaluate(() => { const a = __rp7.S.apts[9]; let d = addD(todayISO(), 170); while (conflict(a.id, d, addD(d, 2))) d = addD(d, 4); const b = { id: uid(), code: 'R-' + nextBseq(), aptId: a.id, from: d, to: addD(d, 2), channel: 'Direktno', guests: 1, price: 10000, platformFee: 0, paid: 0, platformConfirmed: true, status: 'potvrdjena', type: 'gost', guestName: 'Offline sukob', extId: '', payVia: 'agencija', etur: 'nije prijavljen', note: '' }; __rp7.S.bookings.push(b); save(false);
    const db = JSON.parse(localStorage.getItem('__fakedb')); const did = 'drugi' + Date.now(); const z = { agencija_id: db.agencije[0].id, vrsta: 'bookings', id: did, apt_id: a.id, owner_id: null, podaci: Object.assign({}, b, { id: did, code: 'R-9999', guestName: 'Drugi uređaj', _t: Date.now() }), verzija: 1, izmenjeno: new Date().toISOString() }; db.zapisi.push(z); localStorage.setItem('__fakedb', JSON.stringify(db)); return b.id });
  await ctx.setOffline(false); await A.evaluate(() => window.dispatchEvent(new Event('online')));
  ok('Posle povratka interneta offline rezervacija je potvrđena na serveru', await cekaj(A, id => Cloud._stanje().pend === 0 && !!__rp7.S.bookings.find(b => b.id === id), off, 10000));
  ok('Offline rezervacija u sukobu je odbijena (nema dvostrukog bukiranja)', await A.evaluate(id => !__rp7.S.bookings.find(b => b.id === id), off2));
  ok('Druga kartica (tablet) dobija offline rezervaciju uživo', await cekaj(A2, id => !!__rp7.S.bookings.find(b => b.id === id), off));

  // 8) osvežavanje stranice i ponovno otvaranje
  const pre = await S(A);
  await A.reload(); await A.waitForSelector('#uvod-kreni'); await A.click('#uvod-kreni');
  const rl = await cekaj(A, n => Cloud._stanje().faza === 'app' && __rp7.S.bookings.length === n, pre.b, 15000);
  ok('Posle osvežavanja: korisnik ostaje prijavljen i podaci su isti', rl, rl ? '' : JSON.stringify(await A.evaluate(() => ({ f: Cloud._stanje().faza, b: __rp7.S.bookings.length }))) + ' pre ' + pre.b);
  ok('Posle osvežavanja: ostaje na istoj strani', await A.evaluate(() => __rp7.U.view) === 'rezervacije');

  // 9) backup i povratak preko interfejsa
  await A.evaluate(() => go('podesavanja')); await A.waitForSelector('#cz-bk-b');
  await A.click('text=Napravi backup sada');
  ok('Ručni backup napravljen i prikazan', await cekaj(A, () => document.querySelector('#cz-bk-b')?.textContent.includes('Poslednji uspešan backup'), null, 8000));
  await A.click('#cz-bk-b button:has-text("Proveri")'); await A.waitForSelector('#modal .mbd');
  ok('Provera backupa: ispravan', (await A.textContent('#modal .mbd')).includes('ispravna')); await A.evaluate(() => closeM());
  const brPre = (await S(A)).b;
  await A.evaluate(() => { __rp7.S.bookings.splice(0, 5); save(false) }); await A.waitForTimeout(1500);
  await A.click('#cz-bk-b button:has-text("Vrati")'); await A.fill('#vb_p', 'VRATI'); await A.click('#mok');
  const vr = await cekaj(A, n => __rp7.S.bookings.length === n, brPre, 10000);
  ok('Povratak iz backupa vraća obrisane podatke', vr, vr ? '' : 'sada ' + (await S(A)).b + ' očekivano ' + brPre + ' · ' + (await A.evaluate(() => document.getElementById('toast').innerText)));

  // 10) ukidanje pristupa vlasniku
  await A.evaluate(id => { O(id).active = false; save(false) }, o1.owner); await A.waitForTimeout(1200);
  await V.reload(); await V.waitForSelector('#uvod-kreni'); await V.click('#uvod-kreni'); await V.waitForTimeout(2500);
  ok('Vlasnik sa ukinutim pristupom više ne vidi podatke', await V.evaluate(() => document.body.textContent.includes('Još nema apartmana') || __rp7.S.apts.length === 0));
  await A.evaluate(id => { O(id).active = true; save(false) }, o1.owner); await A.waitForTimeout(800);

  // 11) veličine ekrana: admin na telefonu i tabletu, vlasnik na malom telefonu
  const T1 = await otvori(ctx, 390, 844, 'admin-telefon');
  await T1.goto(URL); await T1.click('#uvod-kreni'); await T1.waitForSelector('#lg_m'); await T1.fill('#lg_m', 'sasa@zpm.rs'); await T1.fill('#lg_p', 'lozinka123'); await T1.click('button[type=submit]');
  await cekaj(T1, () => Cloud._stanje().faza === 'app', null, 15000);
  for (const v of ['pregled', 'kalendar', 'rezervacije', 'finansije', 'podesavanja']) { await T1.evaluate(v => go(v), v); await T1.waitForTimeout(400); await T1.screenshot({ path: OUT + `50-admin-tel-${v}.png` }) }
  const siri = await T1.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2);
  ok('Admin na telefonu: nema horizontalnog pomeranja stranice', !siri);
  await A2.evaluate(() => go('pregled')); await A2.waitForTimeout(400); await A2.screenshot({ path: OUT + '51-admin-tablet.png' });
  await V.close();
  const V2 = await otvori(ctx, 360, 640, 'vlasnik-mali');
  await V2.goto(URL); await V2.click('#uvod-kreni'); await V2.waitForSelector('#lg_m'); await V2.fill('#lg_m', 'vlasnik@zpm.rs'); await V2.fill('#lg_p', 'lozinka123'); await V2.click('button[type=submit]');
  await cekaj(V2, () => Cloud._stanje().faza === 'app', null, 15000);
  await V2.screenshot({ path: OUT + '52-vlasnik-mali.png' });
  ok('Vlasnik na malom telefonu (360×640): nema horizontalnog pomeranja', !(await V2.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2)));

  // 12) odjava
  await A.evaluate(() => logout()); await A.waitForTimeout(800);
  ok('Odjava vraća na prijavu', !!(await A.$('.lg-card')));

  const sveGreske = [A, A2, V2, Cl, Rc, T1].flatMap(p => p._err.map(e => p._ime + ': ' + e));
  ok('Nema grešaka u kodu (JavaScript) ni u jednom prozoru', sveGreske.length === 0, sveGreske.slice(0, 5).join(' | '));
  fs.writeFileSync(__dirname + '/rezultat_t2.json', JSON.stringify(R, null, 1));
  console.log(`UKUPNO: ${R.filter(x => x.r === 'PASS').length} PASS, ${R.filter(x => x.r === 'FAIL').length} FAIL`);
  await b.close();
})().catch(e => { console.error('TEST PAO', e.message); fs.writeFileSync(__dirname + '/rezultat_t2.json', JSON.stringify(R, null, 1)); process.exit(1) });
