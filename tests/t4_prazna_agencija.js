// Test: rad od nule (bez demo podataka) – kako će agencija stvarno početi.
// Prazna agencija → svi ekrani bez greške → vlasnik → novi apartman → adresa → ugovor → rezervacija →
// preklapanje odbijeno u dijalogu → vlasnik se registruje kodom i vidi svoj apartman.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const OUT = process.env.RP7_OUT || path.join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL', det: d }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); p.setDefaultTimeout(60000); await p.setViewportSize({ width: 1366, height: 820 });
  const err = []; p.on('pageerror', e => err.push(e.message));
  await p.goto('http://localhost:8090/'); await p.click('#uvod-kreni'); await p.click('.lg-tabs >> text=Nova agencija');
  await p.fill('#lg_a', 'Zlatibor Property Management'); await p.fill('#lg_i', 'Saša'); await p.fill('#lg_m', 'sasa@zpm.rs'); await p.fill('#lg_p', 'lozinka123'); await p.fill('#lg_p2', 'lozinka123');
  await p.click('button:has-text("Registruj se")'); await p.waitForFunction(() => Cloud._stanje().faza === 'app');
  const views = ['pregled', 'kalendar', 'rezervacije', 'vlasnici', 'apartmani', 'finansije', 'cenovnik', 'clean', 'recepcija', 'smart', 'dokumentacija', 'podesavanja'];
  for (const v of views) { await p.evaluate(v => { closeM(); go(v) }, v); await p.waitForTimeout(250) }
  ok('Prazna agencija: svih 12 ekrana se otvara bez greške', err.length === 0, err.slice(0, 3).join(' | '));
  await p.evaluate(() => go('apartmani')); await p.waitForTimeout(200); await p.screenshot({ path: OUT + '70-prazno-apartmani.png' });
  ok('Prazna strana Apartmani objašnjava prve korake', (await p.textContent('.view')).includes('Još nema apartmana'));
  // novi apartman bez vlasnika -> upućuje na vlasnike
  await p.click('button:has-text("Novi apartman") >> nth=0'); await p.waitForSelector('#modal .mbd');
  ok('Novi apartman bez vlasnika: traži prvo vlasnika', (await p.textContent('#modal .mbd')).includes('Prvo dodajte vlasnika')); await p.click('#mok');
  // vlasnik
  await p.click('text=＋ Novi vlasnik'); await p.fill('#n_name', 'Petar Petrović'); await p.fill('#n_mail', 'petar@mail.rs'); await p.fill('#n_tel', '+381 64 123 4567'); await p.fill('#n_acct', '160-0000000123456-78'); await p.fill('#n_loz', 'petar1234'); await p.click('#mok');
  await p.waitForSelector('#nal_txt'); const poruka = await p.inputValue('#nal_txt');
  ok('Vlasnik dodat i odmah napravljen nalog (email + lozinka)', poruka.includes('Email: petar@mail.rs') && poruka.includes('Lozinka: petar1234'), poruka.split('\n')[0]);
  await p.click('#mok');
  // novi apartman
  await p.evaluate(() => go('apartmani')); await p.click('button:has-text("Novi apartman") >> nth=0'); await p.waitForSelector('#na_c');
  await p.fill('#na_c', '101'); await p.fill('#na_b', 'Vila Zlatibor'); await p.fill('#na_m', '38'); await p.fill('#na_k', '4'); await p.selectOption('#na_p', 'full');
  await p.screenshot({ path: OUT + '71-novi-apartman.png' }); await p.click('#mok'); await p.waitForTimeout(300);
  const a = await p.evaluate(() => { const a = __rp7.S.apts[0]; const c = contractFor(a.id, todayISO()); return { id: a.id, code: a.code, m2: a.m2, owner: O(a.ownerId)?.name, pk: c && c.paket, pct: c && c.pct, min: c && c.minFee, clean: cleanPrice(a, todayISO(), '') } });
  ok('Novi apartman sa ugovorom po cenovniku (Full 35%, min 35 €, smena 30 € za 38 m²)', a.code === '101' && a.owner === 'Petar Petrović' && a.pk === 'full' && a.pct === 35 && a.min === 3500 && a.clean === 3000, JSON.stringify(a));
  await p.click('button:has-text("Novi apartman") >> nth=0'); await p.fill('#na_c', '101'); await p.fill('#na_b', 'Vila Zlatibor'); await p.fill('#na_m', '38'); await p.fill('#na_k', '4'); await p.click('#mok');
  ok('Dupla šifra apartmana je odbijena', (await p.textContent('#merr')).includes('već postoji')); await p.evaluate(() => closeM());
  await p.click('button:has-text("Novi apartman") >> nth=0'); await p.fill('#na_c', '102'); await p.fill('#na_b', 'Vila Zlatibor'); await p.fill('#na_m', '95'); await p.fill('#na_k', '8'); await p.click('#mok');
  ok('Preko 80 m² bez cene smene je odbijeno (po dogovoru)', (await p.textContent('#merr')).includes('po dogovoru')); await p.fill('#na_cc', '55'); await p.click('#mok'); await p.waitForTimeout(300);
  ok('Apartman preko 80 m² sa unetom cenom smene (55 €)', await p.evaluate(() => { const a = __rp7.S.apts.find(x => x.code === '102'); return cleanPrice(a, todayISO(), '') === 5500 }));
  await p.screenshot({ path: OUT + '72-apartmani.png' });
  // adresa i pristup
  await p.evaluate(id => editAcc(id), a.id); await p.waitForSelector('#ac_st'); await p.fill('#ac_st', 'Ribnička'); await p.fill('#ac_no', '23'); await p.click('#mok'); await p.waitForTimeout(300);
  ok('Adresa bez ključeva: traži bar jedan ključ', (await p.textContent('#merr')).includes('bar jedan ključ'));
  await p.fill('#ac_k_rec', '1'); await p.click('#mok'); await p.waitForTimeout(300);
  ok('Adresa apartmana sačuvana', await p.evaluate(id => addrLine(id).includes('Ribnička'), a.id));
  // ugovor nova verzija
  await p.evaluate(id => editContract(id), a.id); await p.waitForSelector('#k_pct'); await p.evaluate(() => kPick('rent')); await p.fill('#k_pct', '30'); await p.click('#mok'); await p.waitForTimeout(300);
  ok('Nova verzija ugovora (Rent 30%) sačuvana', await p.evaluate(id => __rp7.S.contracts.filter(c => c.aptId === id).length === 2, a.id));
  // rezervacija preko dijaloga
  await p.evaluate(() => go('rezervacije')); await p.click('button:has-text("Nova rezervacija")'); await p.waitForSelector('#b_apt');
  const od = await p.evaluate(() => addD(todayISO(), 10)), do_ = await p.evaluate(() => addD(todayISO(), 14));
  await p.selectOption('#b_apt', a.id); await p.fill('#b_from', od); await p.fill('#b_to', do_); await p.fill('#b_name', 'Marko M.');
  if (await p.$('#b_price')) await p.fill('#b_price', '320');
  await p.screenshot({ path: OUT + '73-rezervacija.png' }); await p.click('#mok'); await p.waitForTimeout(800);
  const br = await p.evaluate(() => __rp7.S.bookings.map(b => ({ code: b.code, g: b.guestName, price: b.price, st: b.status })));
  ok('Rezervacija uneta kroz dijalog', br.length === 1 && br[0].g === 'Marko M.' && br[0].code === 'R-0001', JSON.stringify(br));
  ok('Uz rezervaciju automatski planiran nalog čišćenja', await p.evaluate(() => __rp7.S.wos.length === 1 && __rp7.S.wos[0].type === 'ciscenje'));
  await p.click('button:has-text("Nova rezervacija")'); await p.waitForSelector('#b_apt'); await p.selectOption('#b_apt', a.id); await p.fill('#b_from', od); await p.fill('#b_to', do_); await p.fill('#b_name', 'Drugi'); if (await p.$('#b_price')) await p.fill('#b_price', '100'); await p.click('#mok'); await p.waitForTimeout(400);
  const merr = await p.textContent('#merr').catch(() => '');
  ok('Preklapanje odbijeno već u dijalogu (pre slanja)', /zauzet|preklap|termin/i.test(merr), merr.slice(0, 80)); await p.evaluate(() => closeM());
  await p.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 10000 });
  // vlasnik se registruje kodom
  const v = await ctx.newPage(); v.setDefaultTimeout(60000); await v.setViewportSize({ width: 390, height: 844 }); const verr = []; v.on('pageerror', e => verr.push(e.message));
  await v.goto('http://localhost:8090/'); await v.click('#uvod-kreni'); await v.fill('#lg_m', 'petar@mail.rs'); await v.fill('#lg_p', 'petar1234'); await v.click('button[type=submit]');
  await v.waitForFunction(() => Cloud._stanje().faza === 'app');
  ok('Vlasnik se samo prijavio (email + lozinka) i vidi svoja 2 apartmana i rezervaciju', await v.evaluate(() => __rp7.U.role === 'owner' && __rp7.S.apts.length === 2 && __rp7.S.bookings.length === 1));
  await v.waitForTimeout(500); await v.screenshot({ path: OUT + '74-vlasnik-novi.png' });
  ok('Nema grešaka u kodu', err.length === 0 && verr.length === 0, err.concat(verr).slice(0, 3).join(' | '));
  fs.writeFileSync(__dirname + '/rezultat_t4.json', JSON.stringify(R, null, 1));
  console.log(`UKUPNO: ${R.filter(x => x.r === 'PASS').length} PASS, ${R.filter(x => x.r === 'FAIL').length} FAIL`);
  await b.close();
})().catch(e => { console.error('TEST PAO', e.message); process.exit(1) });
