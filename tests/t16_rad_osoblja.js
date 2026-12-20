// Test: radnica ne vidi cenu za vlasnika; zarada 10 €; pranje posteljine i peškira; obračun rada.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL' }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
const cekaj = (p, fn, arg, ms = 12000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 820 } }); await ctx.addInitScript(FAKE);
  const A = await ctx.newPage(); const err = []; A.on('pageerror', e => err.push(e.message));
  try {
    await A.goto('http://localhost:8090/'); await A.click('#uvod-kreni'); await A.waitForSelector('.lg-card');
    await A.click('.lg-tabs >> text=Nova agencija'); await A.fill('#lg_a', 'ZPM'); await A.fill('#lg_i', 'Saša J.'); await A.fill('#lg_m', 's@zpm.rs'); await A.fill('#lg_p', 'lozinka123'); await A.fill('#lg_p2', 'lozinka123'); await A.click('button:has-text("Registruj se")');
    await A.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await A.waitForTimeout(2800); await A.evaluate(() => closeM());
    await A.evaluate(() => { const S = __rp7.S; S.owners.push({ id: 'o1', name: 'Slobodan S.', email: 's@s.rs', phone: '', active: true }); S.apts.push({ id: 'a1', code: '028', building: 'Binis', m2: 38, ownerId: 'o1', cap: 4 }); S.contracts.push({ id: 'k1', aptId: 'a1', version: 1, from: '2026-01-01', paket: 'full', pct: 35, base: 'bruto', minFee: 0, kombinovano: true }); save() });
    await A.evaluate(() => Cloud.napraviNalog('m@zpm.rs', 'Milica Radnica', 'ciscenje', null, 'lozinka123')); await A.waitForTimeout(700); await A.evaluate(() => closeM());
    // rezervacija → automatski nalog
    await A.evaluate(() => { const T = todayISO(); editBooking(null, { aptId: 'a1', from: addD(T, -3), to: T, guests: 3 }) }); await A.waitForSelector('#bk'); await A.fill('#b_name', 'Radislav P.'); await A.fill('#b_price', '270'); await A.click('#mok'); await A.waitForTimeout(400);
    const w = await A.evaluate(() => __rp7.S.wos.find(x => x.type === 'ciscenje'));
    ok('Nalog za čišćenje napravljen automatski', !!w);
    ok('Cena za vlasnika NIJE u nalogu, nego u zasebnom zapisu', await A.evaluate(id => { const w = __rp7.S.wos.find(x => x.id === id); return w.price == null && __rp7.S.wocene[id] > 0 }, w.id));
    await A.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 15000 });
    await A.evaluate(() => { __rp7.S.settings.rad = { cisc: 1000, post: 300, pesk: 80 }; save() });
    const cid = await A.evaluate(() => (__rp7.S.users.find(u => u.name === 'Milica Radnica') || {}).id);
    // admin dodeljuje nalog i upisuje zaradu 12 € i perionicu
    await A.evaluate(id => openWO(id), w.id); await A.waitForSelector('#w_z');
    ok('Admin u nalogu: zarada spremačice predložena 10 € i prikaz u RSD', await A.inputValue('#w_z') === '10,00' && /1\.172 RSD/.test(await A.evaluate(() => document.getElementById('w_zr').textContent)));
    ok('Admin u nalogu: perionica predlog (3 kompleta, 6 peškira = 13,80 €)', await A.inputValue('#w_pp') === '3' && await A.inputValue('#w_pk') === '6' && await A.inputValue('#w_pi') === '13,80');
    await A.selectOption('#w_w', cid); await A.fill('#w_z', '12'); await A.fill('#w_pk', '8'); await A.dispatchEvent('#w_pk', 'input');
    ok('Perionica: iznos se sam preračuna (8 peškira → 15,40 €)', await A.inputValue('#w_pi') === '15,40');
    await A.screenshot({ path: OUT + 'I3-nalog-admin.png' });
    await A.click('#mok'); await A.waitForTimeout(400);
    ok('Sačuvano: zarada 12 €, perionica u zasebnom zapisu', await A.evaluate(id => { const w = __rp7.S.wos.find(x => x.id === id); const p = __rp7.S.wocene[id + '_p']; return w.zarada === 1200 && w.workerId && p && p.post === 3 && p.pesk === 8 && p.iz === 1540 }, w.id));
    await A.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 15000 });
    // radnica
    const C = await ctx.newPage(); C.on('pageerror', e => err.push(e.message)); await C.setViewportSize({ width: 412, height: 900 });
    await C.goto('http://localhost:8090/'); await C.click('#uvod-kreni'); await C.waitForSelector('#lg_m'); await C.fill('#lg_m', 'm@zpm.rs'); await C.fill('#lg_p', 'lozinka123'); await C.click('button[type=submit]');
    await C.waitForFunction(() => Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await C.waitForTimeout(800); await C.evaluate(() => closeM());
    ok('Radnica dobija nalog', await cekaj(C, id => __rp7.S.wos.some(x => x.id === id), w.id));
    ok('Telefon radnice NE preuzima cenu za vlasnika ni perionicu', await C.evaluate(id => { const w = __rp7.S.wos.find(x => x.id === id); return w.price == null && !Object.keys(__rp7.S.wocene || {}).length }, w.id));
    await C.evaluate(id => { U.woOpen = id; render() }, w.id); await C.waitForSelector('.zr');
    const txt = await C.evaluate(() => document.body.innerText);
    ok('Radnica vidi svoju zaradu 12,00 € i 1.406 RSD', /12,00 €/.test(txt) && /1\.406 RSD/.test(txt), (txt.match(/Vaša zarada[\s\S]{0,60}/) || [''])[0].replace(/\n/g, ' '));
    ok('Radnica ne vidi pranje veša ni cenu za vlasnika', !/Pranje veša|Perionica|15,40|cena za vlasnika/.test(txt));
    await C.locator('.zr').scrollIntoViewIfNeeded(); await C.screenshot({ path: OUT + 'I0-nalog-radnice.png' });
    await C.evaluate(id => { const w = __rp7.S.wos.find(x => x.id === id); w.checklist = Object.fromEntries(CHECK.map(c => [c, true])); w.kontrola = { ts: nowStamp(), by: 'M', ned: [] }; save() }, w.id);
    await C.evaluate(id => finishWO(id), w.id); await C.click('#mok'); await C.waitForTimeout(400);
    ok('Završen nalog zadržava zaradu koju je upisao admin', await C.evaluate(id => { const w = __rp7.S.wos.find(x => x.id === id); return w.status === 'zavrsen' && w.zarada === 1200 }, w.id));
    await C.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 15000 });
    ok('Server prihvatio nalog radnice', await C.evaluate(() => Cloud._stanje().pend === 0));
    await C.evaluate(() => { U.tab = 'hist'; U.woOpen = null; render() }); await C.waitForTimeout(300);
    ok('Radnica vidi zaradu za mesec u € i RSD', await C.evaluate(() => /Moja zarada/.test(document.body.innerText) && /12,00/.test(document.body.innerText) && /1\.406 RSD/.test(document.body.innerText)));
    await C.screenshot({ path: OUT + 'I1-zarada-radnice.png' });
    // admin
    ok('Admin dobija završen nalog', await cekaj(A, id => __rp7.S.wos.find(x => x.id === id)?.status === 'zavrsen', w.id));
    await A.evaluate(id => { openWO(id) }, w.id); await A.waitForTimeout(300);
    ok('Admin i dalje vidi cenu za vlasnika u nalogu', await A.evaluate(() => /cena za vlasnika/.test(document.getElementById('modal').innerText)));
    await A.evaluate(id => { closeM(); verifyWO(id) }, w.id); await A.waitForTimeout(300);
    ok('Provera naloga knjiži uslugu vlasniku po staroj ceni (obračun isti)', await A.evaluate(id => { const e = __rp7.S.expenses.find(x => x.woId === id); return e && e.amount === __rp7.S.wocene[id] && e.amount > 0 }, w.id));
    await A.evaluate(() => go('clean')); await A.waitForTimeout(300);
    ok('Admin: obračun spremačica (Milica: 1 čišćenje, 12,00 € / 1.406 RSD) i perionica (3 / 8 / 15,40 €)', await A.evaluate(() => { const t = document.body.innerText; return /Zarada spremačica/.test(t) && /Milica Radnica/.test(t) && /12,00/.test(t) && /1\.406 RSD/.test(t) && /Perionica/.test(t) && /15,40/.test(t) }));
    await A.locator('.card:has-text("Zarada spremačica")').screenshot({ path: OUT + 'I2-obracun-rada.png' });
    
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
