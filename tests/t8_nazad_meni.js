// Test: pokret/dugme „nazad" ne izbacuje iz aplikacije; novi meni (tri crte) na telefonu.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL' }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true }); await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
  const uApp = () => p.evaluate(() => Cloud._stanje().faza === 'app' && !!U.role);
  try {
    await p.goto('http://localhost:8090/'); await p.click('#uvod-kreni'); await p.waitForSelector('.lg-card');
    await p.click('.lg-tabs >> text=Nova agencija'); await p.fill('#lg_a', 'Zlatibor Property'); await p.fill('#lg_i', 'Saša Jakovljević'); await p.fill('#lg_m', 's@zpm.rs'); await p.fill('#lg_p', 'lozinka123'); await p.fill('#lg_p2', 'lozinka123'); await p.click('button:has-text("Registruj se")');
    await p.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await p.waitForTimeout(3000); await p.evaluate(() => closeM());
    // meni
    await p.click('.mbn button:has-text("Više")'); await p.waitForTimeout(400);
    ok('„Više" otvara meni (klizi sa strane)', await p.evaluate(() => document.querySelector('.side').classList.contains('open') && getComputedStyle(document.querySelector('.scrim')).opacity === '1'));
    ok('Meni prikazuje ko je prijavljen', await p.evaluate(() => /Saša Jakovljević/.test(document.querySelector('.side-u').innerText)));
    await p.screenshot({ path: OUT + 'B0-meni-telefon.png' });
    await p.click('.scrim', { position: { x: 390, y: 400 } }); await p.waitForTimeout(400);
    ok('Klik pored menija ga zatvara', await p.evaluate(() => !document.querySelector('.side').classList.contains('open')));
    await p.click('.mbn button:has-text("Više")'); await p.waitForTimeout(350); await p.click('.side nav button:has-text("Finansije")'); await p.waitForTimeout(300);
    ok('Izbor u meniju otvara stranu i zatvara meni', await p.evaluate(() => U.view === 'finansije' && !document.querySelector('.side').classList.contains('open')));
    // nazad
    await p.goBack(); await p.waitForTimeout(400);
    ok('Nazad sa Finansija vraća na Pregled (ne izlazi)', await uApp() && await p.evaluate(() => U.view === 'pregled'), await p.evaluate(() => U.view));
    await p.evaluate(() => go('rezervacije')); await p.evaluate(() => editBooking()); await p.waitForTimeout(200);
    await p.goBack(); await p.waitForTimeout(300);
    ok('Nazad zatvara otvoren prozor, strana ostaje', await p.evaluate(() => !document.getElementById('modal').innerHTML && U.view === 'rezervacije'));
    await p.click('.mbn button:has-text("Više")'); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(300);
    ok('Nazad zatvara meni', await p.evaluate(() => !document.querySelector('.side').classList.contains('open') && U.view === 'rezervacije'));
    await p.goBack(); await p.waitForTimeout(300);
    ok('Nazad sa Rezervacija vraća na Pregled', await p.evaluate(() => U.view === 'pregled'));
    await p.evaluate(() => go('kalendar')); await p.waitForTimeout(300); await p.goBack(); await p.waitForTimeout(300);
    ok('Nazad zatvara kalendar', await p.evaluate(() => U.view === 'pregled' && !document.querySelector('.bigcal')));
    await p.goBack(); await p.waitForTimeout(400);
    const t = await p.evaluate(() => document.getElementById('toast').innerText);
    ok('Na početnoj: prvi „nazad" ne izlazi, nego upozori', await uApp() && /još jednom za izlaz/.test(t), t.replace(/\n/g, ' | ').slice(-80));
    await p.screenshot({ path: OUT + 'B1-nazad-poruka.png' });
    await p.evaluate(() => go('vlasnici')); await p.goBack(); await p.waitForTimeout(300);
    ok('Posle upozorenja aplikacija i dalje normalno radi', await p.evaluate(() => U.view === 'pregled'));
    await p.setViewportSize({ width: 1366, height: 820 }); await p.waitForTimeout(200);
    ok('Na računaru meni je stalno vidljiv, bez tri crte', await p.evaluate(() => getComputedStyle(document.querySelector('.ham')).display === 'none' && document.querySelector('.side').getBoundingClientRect().left >= 0));
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
