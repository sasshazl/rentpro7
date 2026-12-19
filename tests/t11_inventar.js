// Test: čitljiv unos inventara, prošireni spisak, katalog, slobodan unos, nove prostorije.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL' }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 412, height: 900 } }); await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
  try {
    await p.goto('http://localhost:8090/'); await p.click('#uvod-kreni'); await p.waitForSelector('.lg-card');
    await p.click('.lg-tabs >> text=Nova agencija'); await p.fill('#lg_a', 'ZPM'); await p.fill('#lg_i', 'Saša J.'); await p.fill('#lg_m', 's@zpm.rs'); await p.fill('#lg_p', 'lozinka123'); await p.fill('#lg_p2', 'lozinka123'); await p.click('button:has-text("Registruj se")');
    await p.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await p.waitForTimeout(2800); await p.evaluate(() => closeM());
    await p.evaluate(() => { const S = __rp7.S; S.owners.push({ id: 'o1', name: 'Slobodan Spasojević', email: 's@s.rs', phone: '', active: true }); S.apts.push({ id: 'a1', code: '028', building: 'Binis', m2: 38, ownerId: 'o1', cap: 4 }); S.contracts.push({ id: 'k1', aptId: 'a1', version: 1, from: '2026-01-01', paket: 'full', pct: 35, base: 'bruto', minFee: 0, kombinovano: true }); save(); zpNew('a1', 'preuzimanje') });
    await p.waitForSelector('.zp-it2');
    const sp = await p.evaluate(() => ZPD.rooms.flatMap(g => g.it.map(i => i.n)));
    ok('Prošireni spisak: vinske čaše, šolje za čaj, čaše za vodu, ćebad, peškiri za lice…', ['Vinske čaše', 'Šolje za čaj', 'Čaše za vodu', 'Šolje za kafu', 'Ćebad', 'Peškiri za lice', 'Vadičep', 'Kutija prve pomoći'].every(x => sp.includes(x)), sp.length + ' stavki');
    ok('Količine prema kapacitetu (4 osobe: 4 vinske čaše, 8 čaša za vodu)', await p.evaluate(() => { const f = n => ZPD.rooms.flatMap(g => g.it).find(i => i.n === n).q; return f('Vinske čaše') === 4 && f('Čaše za vodu') === 8 }));
    ok('Naziv predmeta je krupan i podebljan', await p.evaluate(() => { const s = getComputedStyle(document.querySelector('.zi-n')); return parseFloat(s.fontSize) >= 15 && +s.fontWeight >= 600 }));
    // + / − i stanje
    const kuh = await p.evaluate(() => ZPD.rooms.findIndex(g => /Kuhinja/.test(g.r)));
    const vin = await p.evaluate(ri => ZPD.rooms[ri].it.findIndex(i => i.n === 'Vinske čaše'), kuh);
    const red = p.locator(`.zp-room[data-room="${kuh}"] .zp-it2`).nth(vin);
    await red.scrollIntoViewIfNeeded(); await red.locator('button[aria-label="više"]').click(); await red.locator('button[aria-label="više"]').click(); await red.locator('button[aria-label="manje"]').click();
    ok('Dugmad + i − menjaju količinu', await p.evaluate(([ri, ii]) => ZPD.rooms[ri].it[ii].q === 5, [kuh, vin]));
    await red.locator('.zs-ost').click(); await red.locator('input.nt').fill('jedna napukla');
    ok('Stanje se bira dugmetom (Oštećeno) i traži napomenu', await p.evaluate(([ri, ii]) => ZPD.rooms[ri].it[ii].st === 'ost' && ZPD.rooms[ri].it[ii].note === 'jedna napukla', [kuh, vin]) && await red.evaluate(e => e.classList.contains('st-ost')));
    await red.screenshot({ path: OUT + 'E0-red.png' });
    await p.locator(`.zp-room[data-room="${kuh}"]`).screenshot({ path: OUT + 'E1-kuhinja-telefon.png' });
    // katalog
    await p.locator(`.zp-room[data-room="${kuh}"] button:has-text("Dodaj iz liste")`).click(); await p.waitForSelector('#zk_f');
    await p.fill('#zk_f', 'čaše za pivo'); await p.waitForTimeout(100);
    ok('Katalog: pretraga radi', await p.evaluate(() => [...document.querySelectorAll('#modal .zk')].filter(l => l.style.display !== 'none').length >= 1));
    await p.fill('#zk_f', ''); await p.check('#modal .zk input[value="Čaše za pivo"]'); await p.check('#modal .zk input[value="Termos"]'); await p.fill('#zk_sl', 'Aparat za palačinke');
    await p.screenshot({ path: OUT + 'E2-katalog.png' }); await p.click('#mok'); await p.waitForTimeout(300);
    const sp2 = await p.evaluate(ri => ZPD.rooms[ri].it.map(i => i.n), kuh);
    ok('Katalog + slobodan unos dodaju predmete', ['Čaše za pivo', 'Termos', 'Aparat za palačinke'].every(x => sp2.includes(x)));
    ok('Već upisani predmeti su u katalogu označeni', await p.evaluate(ri => { zpKatalog(ri); const x = document.querySelector('#modal .zk input[value="Vinske čaše"]'); const r = x && x.disabled; closeM(); return r }, kuh));
    // slobodan unos
    await p.locator(`.zp-room[data-room="${kuh}"] .zp-rt button:has-text("Slobodan unos")`).click(); await p.waitForTimeout(150); await p.keyboard.type('Sokovnik');
    ok('Slobodan unos: novi red sa kursorom u nazivu', await p.evaluate(ri => ZPD.rooms[ri].it.at(-1).n === 'Sokovnik', kuh));
    // nova prostorija
    await p.click('.zp-nr-c button:has-text("Druga spavaća soba")'); await p.waitForTimeout(200);
    ok('Brza nova prostorija sa predmetima (Druga spavaća soba)', await p.evaluate(() => { const g = ZPD.rooms.find(g => g.r === 'Druga spavaća soba'); return g && g.it.some(i => i.n === 'Dušeci') }));
    await p.click('.zp-nr-c button:has-text("Ski ostava")'); await p.waitForTimeout(200);
    ok('Prostorija bez šablona dobija prazan red za slobodan unos', await p.evaluate(() => { const g = ZPD.rooms.find(g => g.r === 'Ski ostava'); return g && g.it.length === 1 && g.it[0].n === '' }));
    await p.evaluate(() => { const g = ZPD.rooms.find(g => g.r === 'Ski ostava'); g.it[0].n = 'Držač za skije'; g.it[0].q = 4 });
    // skupljanje
    await p.locator(`.zp-room[data-room="0"] .zp-rh2`).click();
    ok('Prostorija se skuplja dodirom na naslov', await p.evaluate(() => document.querySelector('.zp-room[data-room="0"]').classList.contains('zatv')));
    await p.locator(`.zp-room[data-room="0"] .zp-rh2`).click();
    // sve dobro
    const kup = await p.evaluate(() => ZPD.rooms.findIndex(g => /Kupatilo/.test(g.r)));
    await p.evaluate(ri => { ZPD.rooms[ri].it[0].st = 'novo' }, kup); await p.locator(`.zp-room[data-room="${kup}"] button:has-text("Sve")`).click(); await p.waitForTimeout(200);
    ok('„Sve Dobro" postavlja stanje cele prostorije', await p.evaluate(ri => ZPD.rooms[ri].it.every(i => i.st === 'dobro'), kup));
    // čuvanje i pregled
    await p.evaluate(() => zpSave(false)); await p.waitForTimeout(400);
    ok('Nacrt sačuvan sa svim novim stavkama', await p.evaluate(() => { const z = __rp7.S.zap[0]; const n = z.rooms.flatMap(g => g.it.map(i => i.n)); return n.includes('Vinske čaše') && n.includes('Aparat za palačinke') && n.includes('Držač za skije') }));
    await p.evaluate(() => zpTab('pregled')); await p.waitForTimeout(400);
    ok('Pregled / PDF sadrži nove stavke', await p.evaluate(() => /Vinske čaše/.test(document.body.innerText) && /Aparat za palačinke/.test(document.body.innerText)));
    await p.evaluate(() => zpTab('unos')); await p.setViewportSize({ width: 1366, height: 820 }); await p.waitForTimeout(300);
    await p.locator(`.zp-room[data-room="${kuh}"]`).scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + 'E3-inventar-racunar.png' });
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
