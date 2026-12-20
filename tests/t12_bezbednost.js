// Bezbednost: pokušaj ubacivanja koda (XSS) kroz polja koja korisnici popunjavaju, na svim ekranima i ulogama.
const { chromium } = require('playwright');
const fs = require('fs');
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL' }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
const X = n => `"><img src=x onerror="window.__xss=(window.__xss||[]).concat('${n}')"><svg onload="window.__xss=(window.__xss||[]).concat('${n}s')"></svg>'`;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 820 } }); await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message)); let dlg = 0; p.on('dialog', d => { dlg++; d.dismiss() });
  try {
    await p.goto('http://localhost:8090/'); await p.click('#uvod-kreni'); await p.waitForSelector('.lg-card');
    await p.click('.lg-tabs >> text=Nova agencija'); await p.fill('#lg_a', 'ZPM' + X('agencija')); await p.fill('#lg_i', 'Saša' + X('ime')); await p.fill('#lg_m', 's@zpm.rs'); await p.fill('#lg_p', 'lozinka123'); await p.fill('#lg_p2', 'lozinka123'); await p.click('button:has-text("Registruj se")');
    await p.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await p.waitForTimeout(2800); await p.evaluate(() => closeM());
    // zameni X funkcijom u stranici
    await p.evaluate(src => { window.Xf = new Function('n', 'return ' + src) }, '`"><img src=x onerror="window.__xss=(window.__xss||[]).concat(\'${n}\')"><svg onload="window.__xss=(window.__xss||[]).concat(\'${n}s\')"></svg>\'`');
    await p.evaluate(() => {
      const X = window.Xf, S = __rp7.S, T = todayISO();
      S.owners.push({ id: 'o1', name: 'Petar' + X('vlasnik'), email: 'p@p.rs', phone: X('tel'), active: true });
      S.apts.push({ id: 'a1', code: '028', building: 'Binis' + X('objekat'), m2: 38, ownerId: 'o1', cap: 4 });
      S.contracts.push({ id: 'k1', aptId: 'a1', version: 1, from: '2026-01-01', paket: 'full', pct: 35, base: 'bruto', minFee: 0, kombinovano: true });
      S.bookings.push({ id: 'b1', code: 'R-0001', aptId: 'a1', from: T, to: addD(T, 3), channel: 'Direktno', guests: 2, price: 30000, platformFee: 0, paid: 0, status: 'potvrdjena', type: 'gost', guestName: 'Gost' + X('gost'), extId: X('ext'), note: X('napomena'), payVia: 'agencija', platformConfirmed: true, etur: 'nije prijavljen', cAt: new Date().toISOString(), cBy: 'Danka' + X('cby') });
      S.incidents.push({ id: 'i1', aptId: 'a1', ts: nowStamp(), desc: 'Kvar' + X('kvar'), status: 'otvoren', by: X('by') });
      S.expenses.push({ id: 'e1', aptId: 'a1', date: T, desc: 'Trošak' + X('trosak'), amount: 1000, receipt: false, status: 'odobren', source: 'agencija' });
      acc('a1').wifi = X('wifi'); acc('a1').street = X('ulica'); acc('a1').cene = { [addD(T, 5)]: 9000 };
      S.prep.a1 = { heat: false, temp: 21, boiler: false, zal: { ['Kafa' + X('zal')]: { q: 0, min: 1, j: X('jed') } } };
      S.notifs.unshift({ id: 'n1', ts: nowStamp(), kind: 'in', aptId: 'a1', bookingId: 'b1', text: X('notif'), read: false });
      log('Test' + X('log'), X('logd')); save();
    });
    await p.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 15000 });
    const ekrani = ['pregled', 'kalendar', 'rezervacije', 'vlasnici', 'apartmani', 'finansije', 'cenovnik', 'clean', 'recepcija', 'smart', 'dokumentacija', 'podesavanja'];
    for (const e of ekrani) { await p.evaluate(v => go(v), e); await p.waitForTimeout(250) }
    const dijalozi = ["editBooking('b1')", "openApt('a1')", "editContract('a1')", "danMeni('a1',todayISO())", "editZal('a1')", "openNotifs()", "editCene('a1')", "zpNew('a1','preuzimanje')", "openFC('a1')", "Cloud._nove && Cloud._javi(__rp7.S.bookings[0])"];
    for (const d of dijalozi) { await p.evaluate(d => { try { closeM(); U.zp = null; U.fc = null; eval(d) } catch (e) { } }, d); await p.waitForTimeout(300) }
    await p.evaluate(() => { closeM(); U.zp = null; U.fc = null; openRep(['a1'], perOf(todayISO())) }); await p.waitForTimeout(500);
    await p.evaluate(() => { U.rep = null; render() });
    const x = await p.evaluate(() => window.__xss || []);
    ok('Admin: ubačen kod se nigde ne izvršava (12 ekrana, 11 prozora, izveštaj)', !x.length && !dlg, JSON.stringify(x));
    ok('Ubačen tekst se prikazuje kao običan tekst', await p.evaluate(() => { go('rezervacije'); return document.body.innerText.includes('<img src=x') }));
    // vlasnik
    await p.evaluate(() => Cloud.nalogVlasnika('o1', 'lozinka123')); await p.waitForTimeout(700);
    const V = await ctx.newPage(); V.on('pageerror', e => err.push(e.message)); V.on('dialog', d => { dlg++; d.dismiss() });
    await V.goto('http://localhost:8090/'); await V.click('#uvod-vlasnik'); await V.waitForSelector('#lg_m'); await V.fill('#lg_m', 'p@p.rs'); await V.fill('#lg_p', 'lozinka123'); await V.click('button[type=submit]');
    await V.waitForFunction(() => Cloud._stanje().faza === 'app', null, { timeout: 20000 });
    for (const t of ['home', 'kal', 'fin', 'et', 'briga']) { await V.evaluate(t => { closeM(); U.tab = t; render() }, t); await V.waitForTimeout(300) }
    const xv = await V.evaluate(() => window.__xss || []);
    ok('Vlasnik: ubačen kod se nigde ne izvršava', !xv.length && !dlg, JSON.stringify(xv));
    // prava: vlasnik ne može da menja cenu rezervacije ni ugovor
    const r1 = await V.evaluate(async () => { const b = __rp7.S.bookings[0]; b.price = 1; save(); await new Promise(r => setTimeout(r, 1500)); return __rp7.S.bookings[0].price });
    ok('Vlasnik ne može da promeni cenu rezervacije (server vraća staru)', r1 === 30000, String(r1));
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
