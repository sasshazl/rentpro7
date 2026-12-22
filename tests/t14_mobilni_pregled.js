// Test: novi mobilni Pregled (Danas, nedelja, raspored, mesec, apartmani), donja traka, naslovna fotografija.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.RP7_OUT || require('path').join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL' }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
  try {
    await p.goto('http://localhost:8090/'); await p.click('#uvod-kreni'); await p.waitForSelector('.lg-card');
    await p.click('.lg-tabs >> text=Nova agencija'); await p.fill('#lg_a', 'ZPM'); await p.fill('#lg_i', 'Danka Jakovljević'); await p.fill('#lg_m', 'd@zpm.rs'); await p.fill('#lg_p', 'lozinka123'); await p.fill('#lg_p2', 'lozinka123'); await p.click('button:has-text("Registruj se")');
    await p.waitForFunction(() => window.Cloud && Cloud._stanje().faza === 'app', null, { timeout: 20000 }); await p.waitForTimeout(2800); await p.evaluate(() => closeM());
    await p.evaluate(() => Cloud.uvozDemo()); await p.click('#mok'); await p.waitForFunction(() => Cloud._stanje().base > 1000, null, { timeout: 30000 }); await p.waitForTimeout(1500);
    await p.evaluate(() => { closeM(); go('pregled'); document.getElementById('toast').innerHTML='' }); await p.waitForTimeout(3500); await p.evaluate(() => document.getElementById('toast').innerHTML='');
    const st = await p.evaluate(() => { const T = todayISO(), ev = danDogadjaji(T); return { ev: ev.length, kin: +document.querySelector('.mk-in b').textContent, in: ev.filter(e => e.k === 'in').length, mt: monthTotals(perOf(T)).g, prom: document.querySelector('.mm-p b').textContent } });
    ok('Mobilni Pregled: „Danas", pločice, raspored', await p.evaluate(() => /Danas/.test(document.querySelector('.mh h1').textContent) && document.querySelectorAll('.mk-i').length === 4 && !!document.querySelector('.mr')), JSON.stringify(st));
    ok('Brojevi su iz stvarnih podataka (dolasci i promet iz obračuna)', st.kin === st.in && st.prom === await p.evaluate(m => money(m), st.mt));
    ok('Gornja traka obične strane je sakrivena, donja traka sa ＋ postoji', await p.evaluate(() => getComputedStyle(document.querySelector('.top')).display === 'none' && !!document.querySelector('.mbn .mbn-p')));
    ok('Nema horizontalnog pomeranja', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await p.screenshot({ path: OUT + 'G0-pregled-telefon.png' });
    await p.evaluate(() => window.scrollTo(0, 820)); await p.waitForTimeout(200); await p.screenshot({ path: OUT + 'G1-pregled-telefon-2.png' });
    await p.evaluate(() => window.scrollTo(0, 1700)); await p.waitForTimeout(200); await p.screenshot({ path: OUT + 'G2-pregled-telefon-3.png' });
    await p.evaluate(() => window.scrollTo(0, 0)); const mn = p.locator('.mn'); await mn.scrollIntoViewIfNeeded(); await mn.screenshot({ path: OUT + 'G3-sledeci-dolazak.png' });
    ok('Sledeći dolazak: ime gosta u jednom redu', await p.evaluate(() => { const g = document.querySelector('.mn-g'); return g && g.getClientRects().length === 1 && g.offsetHeight < 45 }));
    await p.click('.mn-o'); ok('Dugme „Otvori rezervaciju"', await p.waitForSelector('#bk', { timeout: 3000 }).then(() => true).catch(() => false)); await p.evaluate(() => closeM());
    await p.click('.mn-s'); await p.waitForTimeout(300);
    ok('Strelica: spisak svih predstojećih rezervacija', await p.evaluate(() => /Predstojeće rezervacije/.test(document.getElementById('modal').innerText) && document.querySelectorAll('#modal .pq').length > 3));
    await p.screenshot({ path: OUT + 'G4-predstojece.png' });
    await p.locator('#modal .pq').first().click(); ok('Klik na stavku otvara rezervaciju', await p.waitForSelector('#bk', { timeout: 3000 }).then(() => true).catch(() => false)); await p.evaluate(() => closeM());
    // izbor dana
    await p.evaluate(() => window.scrollTo(0, 0)); const dan = p.locator('.mh-wk button:not(.mh-ar)').nth(0); await dan.click(); await p.waitForTimeout(200);
    ok('Klik na dan u nedelji menja raspored', await p.evaluate(() => !!U.pd && document.querySelector('.mh-wk button.on') !== null));
    await p.click('.mh-wk .mh-ar >> nth=1'); await p.waitForTimeout(200);
    ok('Strelica menja nedelju', await p.evaluate(() => U.pd && diffD(todayISO(), U.pd) >= 0));
    await p.evaluate(() => { U.pd = null; render() });
    // filter
    await p.click('.mf button:has-text("Slobodni")'); await p.waitForTimeout(150);
    ok('Filter apartmana radi', await p.evaluate(() => [...document.querySelectorAll('.ma-s')].every(x => /Spreman|Slobodan/.test(x.textContent))));
    // donja traka
    await p.click('.mbn-p'); await p.waitForSelector('#b_apt'); ok('＋ otvara novu rezervaciju', true); await p.evaluate(() => closeM());
    await p.click('.mbn button:has-text("Više")'); await p.waitForTimeout(350); ok('„Više" otvara meni sa svim delovima', await p.evaluate(() => document.querySelector('.side').classList.contains('open'))); await p.evaluate(() => Cloud.meni(false));
    await p.click('.mbn button:has-text("Recepcija")'); await p.waitForTimeout(200); ok('Donja traka: Recepcija', await p.evaluate(() => U.view === 'recepcija' && getComputedStyle(document.querySelector('.top')).display !== 'none'));
    await p.click('.mbn button:has-text("Pregled")'); await p.waitForTimeout(200);
    // naslovna fotografija
    const fid = await p.evaluate(() => { const a = danDogadjaji(todayISO())[0]?.a || __rp7.S.apts[0]; return a.id });
    await p.evaluate(id => openApt(id), fid); await p.waitForSelector('.afs');
    const slika = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 600); gr.addColorStop(0, '#c9d6df'); gr.addColorStop(1, '#8b6b4a'); g.fillStyle = gr; g.fillRect(0, 0, 800, 600); g.fillStyle = '#e9dfcf'; g.fillRect(80, 330, 420, 160); g.fillStyle = '#6d4c33'; g.fillRect(520, 380, 200, 110); g.fillStyle = '#f7f2e8'; g.fillRect(560, 70, 190, 230); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${90 + i % 80},${70 + i % 50},${50 + i % 30},.15)`; g.fillRect(Math.random() * 800, Math.random() * 600, 4, 4) } return c.toDataURL('image/png').split(',')[1] });
    await p.locator('.afs input[type=file]').setInputFiles({ name: 'dnevna.png', mimeType: 'image/png', buffer: Buffer.from(slika, 'base64') }); await p.waitForTimeout(1200);
    ok('Naslovna fotografija apartmana sačuvana', await p.evaluate(id => !!A(id).foto, fid));
    await p.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 15000 });
    ok('Fotografija ide u skladište (WebP), ne u bazu', await p.evaluate(id => { const d = JSON.parse(localStorage.__fakedb); const z = d.zapisi.find(x => x.vrsta === 'apts' && x.id === id); const t = JSON.stringify(z.podaci); return !t.includes('data:image') && /sb:.+\.webp/.test(t) }, fid));
    await p.evaluate(() => { closeM(); go('pregled') }); await p.waitForTimeout(500);
    ok('Fotografija se prikazuje u Pregledu', await p.evaluate(() => !!document.querySelector('.mr .af img, .ma .af img')));
    // računar ostaje isti
    await p.setViewportSize({ width: 1366, height: 820 }); await p.waitForTimeout(400);
    ok('Na računaru ostaje dosadašnji Pregled i bočni meni', await p.evaluate(() => !document.querySelector('.mh') && !!document.querySelector('.grid.g4') && getComputedStyle(document.querySelector('.mbn') || document.body).display !== 'grid'));
    ok('Nema grešaka', !err.length, err.join(' | '));
  } catch (e) { console.log('TEST PAO', e.message); ok('Test bez pada', false, e.message) }
  await b.close(); const f = R.filter(x => x.r === 'FAIL').length; console.log(`UKUPNO: ${R.length - f} PASS, ${f} FAIL`); process.exit(f ? 1 : 0);
})();
