// Test: cene po noći u kalendaru, automatska cena rezervacije, procenat najmanje 30%, nov izgled rezervacija.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const FAKE = fs.readFileSync(__dirname + '/fake-supabase.js', 'utf8');
const OUT = process.env.RP7_OUT || path.join(__dirname, 'snimci') + '/'; fs.mkdirSync(OUT, { recursive: true });
const R = []; const ok = (t, u, d = '') => { R.push({ t, r: u ? 'PASS' : 'FAIL', det: d }); console.log((u ? 'PASS ' : 'FAIL ') + t + (d ? ' · ' + d : '')) };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(); await ctx.addInitScript(FAKE);
  const p = await ctx.newPage(); p.setDefaultTimeout(60000); await p.setViewportSize({ width: 1440, height: 860 });
  const err = []; p.on('pageerror', e => err.push(e.message));
  await p.goto('http://localhost:8090/'); await p.click('#uvod-kreni'); await p.click('.lg-tabs >> text=Nova agencija');
  await p.fill('#lg_a', 'ZPM'); await p.fill('#lg_i', 'Saša'); await p.fill('#lg_m', 's@zpm.rs'); await p.fill('#lg_p', 'lozinka123'); await p.fill('#lg_p2', 'lozinka123');
  await p.click('button:has-text("Registruj se")'); await p.waitForFunction(() => Cloud._stanje().faza === 'app');
  await p.evaluate(() => Cloud.uvozDemo()); await p.click('#mok'); await p.waitForFunction(() => Cloud._stanje().base > 1000, null, { timeout: 30000 });
  // procenat < 30% odbijen u ugovoru
  const a38 = await p.evaluate(() => __rp7.S.apts.find(a => a.code === '038').id);
  await p.evaluate(id => editContract(id), a38); await p.waitForSelector('#k_pct'); await p.evaluate(() => kPick('rent')); await p.fill('#k_pct', '25'); await p.click('#mok');
  ok('Ugovor: procenat ispod 30% je odbijen', (await p.textContent('#merr')).includes('najmanje 30%'));
  await p.fill('#k_pct', '40'); await p.click('#mok'); await p.waitForTimeout(300);
  ok('Ugovor: procenat po dogovoru 40% prihvaćen', await p.evaluate(id => __rp7.S.contracts.filter(c => c.aptId === id).sort((a, b) => b.version - a.version)[0].pct === 40, a38));
  await p.evaluate(() => go('cenovnik')); await p.fill('#c_rent', '20'); await p.click('text=✅ Sačuvaj cenovnik'); await p.waitForTimeout(300);
  ok('Cenovnik: Rent ispod 30% odbijen', await p.evaluate(() => __rp7.S.settings.pk.rent >= 30 && document.getElementById('toast').innerText.includes('30%')));
  // cene po noći preko dijaloga – ceo objekat, sa vikend cenom
  const T = await p.evaluate(() => todayISO());
  await p.evaluate(() => { go('pregled'); editCene(__rp7.S.apts.find(a => a.code === '038').id, addD(todayISO(), 0), addD(todayISO(), 40)) });
  await p.waitForSelector('#ce_c'); await p.check('#ce_sve'); await p.fill('#ce_c', '85'); await p.fill('#ce_v', '110'); await p.screenshot({ path: OUT + '90-cene-dijalog.png' }); await p.click('#mok'); await p.waitForTimeout(400);
  const cene = await p.evaluate(() => { const a = __rp7.S.apts.find(a => a.code === '038'); const d0 = todayISO(); let pet = d0; while (dow(pet) !== 4) pet = addD(pet, 1); let pon = d0; while (dow(pon) !== 0) pon = addD(pon, 1); const isti = __rp7.S.apts.filter(x => x.building === a.building).every(x => cenaDan(x.id, pon) === 8500); return { pon: cenaDan(a.id, pon), pet: cenaDan(a.id, pet), isti } });
  ok('Cene: radni dan 85 €, petak 110 €, primenjeno na ceo objekat', cene.pon === 8500 && cene.pet === 11000 && cene.isti, JSON.stringify(cene));
  await p.waitForFunction(() => Cloud._stanje().pend === 0, null, { timeout: 15000 });
  ok('Cene su sačuvane na serveru', await p.evaluate(() => { const d = JSON.parse(localStorage.__fakedb); const a = __rp7.S.apts.find(a => a.code === '038'); const z = d.zapisi.find(x => x.vrsta === 'acc' && x.id === a.id); return !!(z && z.podaci.v.cene && Object.keys(z.podaci.v.cene).length > 30) }));
  // kalendar zauzetosti sa cenama
  await p.evaluate(() => go('kalendar')); await p.waitForTimeout(800); await p.screenshot({ path: OUT + '91-kalendar.png' });
  ok('Kalendar: cene vidljive na slobodnim danima', await p.evaluate(() => document.querySelectorAll('.bpr').length > 5), String(await p.evaluate(() => document.querySelectorAll('.bpr').length)));
  ok('Kalendar: trake obojene po kanalu', await p.evaluate(() => ['ch-booking', 'ch-airbnb', 'ch-direkt'].every(k => document.querySelector('.bb.' + k))));
  // kalendar apartmana
  await p.evaluate(id => { closeBigCal(); openFC(id) }, a38); await p.waitForTimeout(600); await p.screenshot({ path: OUT + '92-kalendar-apartmana.png' });
  ok('Kalendar apartmana: cene u danima', await p.evaluate(() => document.querySelectorAll('.fpr').length > 3));
  await p.evaluate(() => closeFC());
  // nova rezervacija – cena iz kalendara
  const slob = await p.evaluate(id => { let d = addD(todayISO(), 20); while (conflict(id, d, addD(d, 3))) d = addD(d, 1); return d }, a38);
  await p.evaluate(([id, d]) => calNew(id, d), [a38, slob]); await p.waitForSelector('#b_cena_h');
  const ocek = await p.evaluate(([id, d]) => cenaPeriod(id, d, addD(d, 3)).t, [a38, slob]);
  const upisano = await p.evaluate(() => toCents(V('b_price')));
  ok('Nova rezervacija: cena izračunata iz kalendara (3 noći)', upisano === ocek && ocek > 0, `${upisano / 100} €`);
  await p.screenshot({ path: OUT + '93-rezervacija-cena.png' }); await p.evaluate(() => closeM());
  // rezervacije – nov izgled
  await p.evaluate(() => { U.resF = { q: '', st: '', per: '', g: 'predstoje', ch: '', b: '' }; go('rezervacije') }); await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + '94-rezervacije.png' });
  ok('Rezervacije: kartice grupisane po mesecima', await p.evaluate(() => document.querySelectorAll('.rz').length > 10 && document.querySelectorAll('.rzh').length >= 1));
  await p.click('.pill-tabs.sm >> text=Airbnb'); await p.waitForTimeout(300);
  ok('Rezervacije: filter kanala (Airbnb)', await p.evaluate(() => [...document.querySelectorAll('.rz')].every(x => x.classList.contains('ch-airbnb'))));
  await p.click('.rz >> nth=0'); await p.waitForSelector('#b_apt');
  ok('Rezervacije: klik otvara rezervaciju', !!(await p.$('#b_apt'))); await p.evaluate(() => closeM());
  // telefon
  await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(() => render()); await p.waitForTimeout(400); await p.screenshot({ path: OUT + '95-rezervacije-tel.png' });
  ok('Rezervacije na telefonu: bez horizontalnog pomeranja', !(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2)));
  await p.evaluate(() => go('kalendar')); await p.waitForTimeout(500); await p.screenshot({ path: OUT + '96-kalendar-tel.png' });
  ok('Nema grešaka u kodu', err.length === 0, err.slice(0, 3).join(' | '));
  fs.writeFileSync(__dirname + '/rezultat_t5.json', JSON.stringify(R, null, 1));
  console.log(`UKUPNO: ${R.filter(x => x.r === 'PASS').length} PASS, ${R.filter(x => x.r === 'FAIL').length} FAIL`);
  await b.close();
})().catch(e => { console.error('TEST PAO', e.message); process.exit(1) });
