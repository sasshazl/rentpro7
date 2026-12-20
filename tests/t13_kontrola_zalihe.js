// Test: kontrola posle gosta (osoba za čišćenje), potrošni materijal, upozorenja administratoru.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL' }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
const cekaj = (p, fn, arg, ms = 10000) => p.waitForFunction(fn, arg, { timeout: ms }).then(() => true).catch(() => false);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 820 } }); await ctx.addInitScript(FAKE);
  const A = await ctx.newPage(); const err = []; A.on('pageerror', e => err.push(e.message));
  try {
    await A.goto('http://localhost:8090/'); await A.click('#uvod-kreni'); await A.waitForSelector('.lg-card');
    await A.click('.lg-tabs >> text=Nova agencija'); await A.fill('#lg_a', 'ZPM'); await A.fill('#lg_i', 'Saša J.'); await A.fill('#lg_m', 's@zpm.rs'); await A.fill('#lg_p', 'lozinka123'); await A.fill('#lg_p2', 'lozinka123'); await A.click('button:has-text("Registruj se")');
    await A.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await A.waitForTimeout(2800); await A.evaluate(() => closeM());
    await A.evaluate(() => { const S = __rp7.S; S.owners.push({ id: 'o1', name: 'Petar P.', email: 'p@p.rs', phone: '', active: true }); S.apts.push({ id: 'a1', code: '028', building: 'Binis', m2: 38, ownerId: 'o1', cap: 4 }); S.contracts.push({ id: 'k1', aptId: 'a1', version: 1, from: '2026-01-01', paket: 'full', pct: 35, base: 'bruto', minFee: 0, kombinovano: true }); save() });
    await A.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 10000 });
    // admin: potrošni materijal
    await A.evaluate(() => editZal('a1')); await A.waitForSelector('#modal .zl-r');
    ok('Admin: lista potrošnog materijala (toalet papir, kafa, šampon…)', await A.evaluate(() => ['Toalet papir', 'Kafa', 'Šampon i gel za tuširanje'].every(n => document.querySelector(`#modal .zl-r[data-n="${n}"]`))));
    await A.fill('#zl_n', 'Kapsule za veš'); await A.click('#modal button:has-text("Dodaj")');
    await A.locator('#modal .zl-r[data-n="Toalet papir"] .zq').fill('10'); await A.locator('#modal .zl-r[data-n="Kafa"] .zq').fill('3');
    await A.screenshot({ path: OUT + 'F0-zalihe-admin.png' }); await A.click('#mok'); await A.waitForTimeout(300);
    ok('Admin: zalihe sačuvane, nov artikal (slobodan unos)', await A.evaluate(() => { const z = __rp7.S.prep.a1.zal; return z['Toalet papir'].q === 10 && z['Kafa'].q === 3 && !!z['Kapsule za veš'] }));
    // clean nalog
    await A.evaluate(() => Cloud.napraviNalog('c@zpm.rs', 'Milica Clean', 'ciscenje', null, 'lozinka123')); await A.waitForTimeout(600); await A.evaluate(() => closeM());
    const C = await ctx.newPage(); C.on('pageerror', e => err.push(e.message)); await C.setViewportSize({ width: 412, height: 900 });
    await C.goto('http://localhost:8090/'); await C.click('#uvod-kreni'); await C.waitForSelector('#lg_m'); await C.fill('#lg_m', 'c@zpm.rs'); await C.fill('#lg_p', 'lozinka123'); await C.click('button[type=submit]');
    await C.waitForFunction(() => Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await C.waitForTimeout(800);
    const cid = await C.evaluate(() => __rp7.U.userId);
    const wid = await A.evaluate(cid => { const id = uid(); __rp7.S.wos.push({ id, aptId: 'a1', type: 'ciscenje', date: todayISO(), time: '10:00', status: 'dodeljen', workerId: cid, note: '', material: '', checklist: {} }); save(); return id }, cid);
    ok('Clean dobija nalog', await cekaj(C, id => __rp7.S.wos.some(w => w.id === id), wid));
    await C.evaluate(id => { U.woOpen = id; render() }, wid); await C.waitForSelector('.ko');
    ok('Nalog za čišćenje ima „Kontrola posle gosta" (čaše, peškiri, posteljina…)', await C.evaluate(() => { const t = document.querySelector('.ko').innerText; return /Čaše za vodu/.test(t) && /Vinske čaše/.test(t) && /Peškiri/.test(t) && /Posteljina/.test(t) }));
    const r = C.locator('.ko .ko-r[data-n="Vinske čaše"]'); await r.locator('button:has-text("+")').click(); await r.locator('button:has-text("+")').click();
    await C.locator('.ko .ko-z[data-n="Toalet papir"] input.q').fill('2'); await C.locator('.ko .ko-z[data-n="Kafa"] input.q').fill('1');
    await C.locator('.ko').screenshot({ path: OUT + 'F1-kontrola-clean.png' });
    await C.click('button:has-text("Sačuvaj kontrolu")'); await C.waitForTimeout(400);
    ok('Clean: kontrola sačuvana (nedostaju 2 vinske čaše)', await C.evaluate(id => { const w = __rp7.S.wos.find(x => x.id === id); return w.kontrola && w.kontrola.ned.length === 1 && w.kontrola.ned[0].k === 2 }, wid));
    await C.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 10000 });
    ok('Server prihvatio kontrolu i zalihe od osobe za čišćenje', await C.evaluate(() => Cloud._stanje().pend === 0 && __rp7.S.prep.a1.zal['Toalet papir'].q === 2));
    // admin vidi upozorenja
    ok('Admin: stiže manjak i „Dopuniti" (toalet papir 2 < 6)', await cekaj(A, () => { const t = attention().map(x => x[1]).join(' | '); return /nedostaje: 2× Vinske čaše/.test(t) && /Dopuniti potrošni materijal: .*Toalet papir/.test(t) }));
    ok('Admin: prijava kvara/manjka upisana', await A.evaluate(() => __rp7.S.incidents.some(i => /Vinske čaše/.test(i.desc))));
    await A.evaluate(() => go('pregled')); await A.waitForTimeout(400); await A.screenshot({ path: OUT + 'F2-pregled-upozorenja.png' });
    await A.evaluate(id => kontrolaPregled(id), wid); await A.click('#mok'); await A.waitForTimeout(300);
    ok('Admin: manjak označen kao rešen nestaje sa spiska', await A.evaluate(() => !attention().some(x => /Vinske čaše/.test(x[1]))));
    // grejanje ne briše zalihe
    await A.evaluate(() => editPrep('a1')); await A.waitForSelector('#pp_h'); await A.click('#mok'); await A.waitForTimeout(200);
    ok('Podešavanje grejanja ne briše zalihe', await A.evaluate(() => __rp7.S.prep.a1.zal && __rp7.S.prep.a1.zal['Kafa'].q === 1));
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
