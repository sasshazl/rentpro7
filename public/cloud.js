/* =========================================================
   RENT PRO 7 CLOUD v1.0 · sloj za cloud (Supabase)
   Aplikacija (app.js) radi nepromenjeno nad objektom S.
   Ovaj sloj: prijava, učitavanje, sinhronizacija izmena,
   rad bez interneta, izmene drugih korisnika uživo,
   fotografije u privatnom skladištu, backup i sistem.
   ========================================================= */
'use strict';
(function () {
  const SB_URL = 'https://vuwnbdsyagtmtnduzjgp.supabase.co';
  const SB_KEY = 'sb_publishable_6FSbhAvBaYDRr-tid-XJ-A_rbdv_P7Y'; // javni ključ – podatke štite pravila u bazi
  const VERZIJA = '1.0.0';
  const ARR = ['owners', 'apts', 'contracts', 'bookings', 'wos', 'expenses', 'statements', 'payouts', 'outbox', 'audit', 'jobs', 'requests', 'incidents', 'devices', 'notifs', 'zap'];
  const MAPS = ['keys', 'etg', 'prep', 'etAcc', 'acc', 'wocene'];
  const DESC = ['audit', 'jobs', 'notifs'];
  const LOKALNO = ['theme', 'cur'];          // tema i valuta su lično podešavanje svakog korisnika
  const NEAKTIVNOST_MS = 8 * 3600e3;         // automatska odjava posle 8 h neaktivnosti
  const RM = { admin: 'admin', vlasnik: 'owner', ciscenje: 'clean', recepcija: 'recepcija', osoblje: 'recepcija' };
  const ULOGA_TXT = { admin: 'Administrator agencije', vlasnik: 'Vlasnik', ciscenje: 'Clean servis', recepcija: 'Recepcija / operativa', osoblje: 'Recepcija / operativa' };
  const LIMIT = { baza: 500 * 1024 * 1024, fajlovi: 1024 * 1024 * 1024, mau: 50000 };

  let sb = null, ses = null, prof = null, ag = null, korisnici = [];
  const base = new Map();      // ključ -> {v: verzija, h: otisak sadržaja, apt, own}
  const urlMap = new Map();    // prikazni URL / data URL -> 'sb:putanja'
  const pathUrl = new Map();   // putanja -> potpisani URL
  let pend = new Set(), online = navigator.onLine, poslednjaSinh = null, sinhronizacija = false, jos = false, tajmer = null;
  let kanal = null, rtOk = false, greska = '', faza = 'uvod', ucitano = false, ucitavanje = null, seqT = 0, poslednjiPregled = null;
  let neuspesnePrijave = 0, zakljucanoDo = 0, oporavak = false;

  const C = window.Cloud = { VERZIJA };

  /* ---------- pomoćne ---------- */
  const k_ = (v, id) => v + '/' + id;
  function otisak(s) { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677) } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (h2 >>> 0).toString(36) + (h1 >>> 0).toString(36) }
  const ser = o => JSON.stringify(o, (k, v) => (typeof v === 'string' && urlMap.has(v)) ? urlMap.get(v) : v);
  C.noviId = () => 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const isAdmin = () => prof && prof.uloga === 'admin';
  const vreme = d => d ? new Date(d).toLocaleString('sr-RS', { timeZone: 'Europe/Belgrade', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
  const MB = b => (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 2 : 1).replace('.', ',') + ' MB';
  function prevedi(e) {
    const m = String(e?.message || e || '').toLowerCase();
    if (m.includes('invalid login')) return 'Pogrešan email ili lozinka.';
    if (m.includes('email not confirmed')) return 'Email još nije potvrđen. Otvorite link iz poruke koju smo poslali.';
    if (m.includes('already registered') || m.includes('already been registered')) return 'Ovaj email je već registrovan – prijavite se.';
    if (m.includes('password should be') || m.includes('at least 6')) return 'Lozinka mora imati najmanje 8 znakova.';
    if (m.includes('rate limit') || m.includes('security purposes') || m.includes('too many')) return 'Previše pokušaja. Sačekajte minut pa pokušajte ponovo.';
    if (m.includes('invalid format') || m.includes('unable to validate email')) return 'Email adresa nije ispravna.';
    if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed')) return 'Nema veze sa serverom. Proverite internet.';
    if (m.includes('nema_pristupa')) return 'Nemate pravo na ovu radnju.';
    if (m.includes('pozivnica') || m.includes('database error saving new user')) return 'Email i kod pozivnice se ne poklapaju, ili je pozivnica već iskorišćena. Proverite poruku koju ste dobili od agencije.';
    if (m.includes('email_address_not_authorized') || m.includes('not authorized')) return 'Slanje emaila na ovu adresu još nije omogućeno (podešavanje email servisa). Javite se agenciji.';
    if (m.includes('vec_postoje_podaci')) return 'Agencija već ima podatke. Uvoz bi ih zamenio – označite potvrdu zamene.';
    return e?.message || 'Došlo je do greške.';
  }
  C.prevedi = prevedi;
  const mrezna = e => /failed to fetch|network|load failed|fetch/i.test(String(e?.message || e));

  /* ---------- prazno stanje nove agencije ---------- */
  function prazno() {
    const s = { v: 4, seq: 1000, seedDate: todayISO(), settings: defSettings(), owners: [], apts: [], contracts: [], bookings: [], wos: [], expenses: [], statements: [], payouts: [], outbox: [], audit: [], jobs: [], requests: [], incidents: [], devices: [], users: [], keys: {}, notifs: [], rates: defRates(), extras: defExtras(), bseq: 0, etg: {}, prep: {}, etAcc: {}, acc: {}, zap: [], accGeo: 1 };
    s.settings.btaksa = 150;
    return s;
  }
  function dopuni() {
    ['notifs', 'zap'].forEach(k => { if (!Array.isArray(S[k])) S[k] = [] });
    ARR.forEach(k => { if (!Array.isArray(S[k])) S[k] = [] });
    MAPS.forEach(k => { if (!S[k] || typeof S[k] !== 'object') S[k] = {} });
    S.settings = Object.assign(defSettings(), S.settings || {});
    if (S.settings.btaksa == null) S.settings.btaksa = 150;
    if (!Array.isArray(S.rates) || !S.rates.length) S.rates = defRates();
    if (!Array.isArray(S.extras)) S.extras = defExtras();
    if (S.bseq == null) S.bseq = 0;
    if (S.settings.pk && S.settings.pk.rent < 30) S.settings.pk.rent = 30;   // procenat po dogovoru, najmanje 30%
    S.accGeo = 1;
  }

  /* ---------- S -> zapisi ---------- */
  function zapisi() {
    const m = new Map();
    const put = (vrsta, id, podaci, apt, own) => m.set(k_(vrsta, id), { vrsta, id: String(id), apt_id: apt ?? null, owner_id: own ?? null, podaci });
    const st = {};
    for (const k of Object.keys(S)) if (!ARR.includes(k) && !MAPS.includes(k) && k !== 'users') st[k] = S[k];
    st.settings = Object.assign({}, S.settings); LOKALNO.forEach(k => delete st.settings[k]);
    put('stanje', 'glavno', st);
    const stmt = id => S.statements.find(s => s.id === id);
    for (const v of ARR) {
      (S[v] || []).forEach(x => {
        if (!x || typeof x !== 'object' || x._stub) return;
        if (!x.id) x.id = C.noviId();
        if (x._t == null) x._t = Date.now() + (seqT++ % 1000) / 1000;
        let apt = x.aptId || null, own = null;
        if (v === 'apts') { apt = x.id; own = x.ownerId || null }
        else if (v === 'owners') own = x.id;
        else if (v === 'statements' || v === 'requests') own = x.ownerId || null;
        else if (v === 'payouts') { const s = stmt(x.stmtId); if (s) { apt = s.aptId; own = s.ownerId } }
        else if (v === 'outbox') { const s = x.stmtId && stmt(x.stmtId); apt = s ? s.aptId : null }
        put(v, x.id, x, apt, own);
      });
    }
    for (const v of MAPS) {
      const o = S[v] || {};
      for (const key of Object.keys(o)) {
        let apt = null, own = null;
        if (v === 'keys' || v === 'prep' || v === 'acc') apt = key;
        else if (v === 'etg') { const b = S.bookings.find(b => b.id === key); apt = b ? b.aptId : null }
        else if (v === 'etAcc') own = key;
        put(v, key, { v: o[key] }, apt, own);
      }
    }
    return m;
  }
  function razlike() {
    const m = zapisi(), ch = [], del = [];
    for (const [k, r] of m) {
      if (!isAdmin() && r.vrsta === 'stanje') continue;
      const j = ser(r.podaci), b = base.get(k);
      if (!b || b.h !== otisak(j) || b.apt !== r.apt_id || b.own !== r.owner_id) ch.push({ k, r, j, v: b ? b.v : 0 });
    }
    if (isAdmin()) for (const [k, b] of base) if (!m.has(k)) del.push({ k, v: b.v });
    pend = new Set([...ch.map(c => c.k), ...del.map(d => d.k)]);
    return { ch, del };
  }
  C.cekaPotvrdu = k => pend.has(k);
  C.brojNaCekanju = () => pend.size;

  /* ---------- fotografije: data URL -> privatno skladište (WebP) ---------- */
  function setajStringove(o, fn) {
    if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) { if (typeof o[i] === 'string') { const n = fn(o[i]); if (n !== undefined) o[i] = n } else if (o[i] && typeof o[i] === 'object') setajStringove(o[i], fn) } }
    else if (o && typeof o === 'object') { for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'string') { const n = fn(v); if (n !== undefined) o[k] = n } else if (v && typeof v === 'object') setajStringove(v, fn) } }
  }
  async function uWebp(dataUrl) {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = dataUrl });
    const max = 1600, s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/webp', 0.72));
    if (blob && blob.type === 'image/webp') return { blob, ext: 'webp', type: 'image/webp' };
    const j = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.72));   // stariji Safari ne pravi WebP
    return { blob: j, ext: 'jpg', type: 'image/jpeg' };
  }
  async function posaljiSlike(promene) {
    for (const c of promene) {
      const nadjene = [];
      setajStringove(c.r.podaci, s => { if (s.startsWith('data:image/') && s.length > 1500 && !urlMap.has(s)) nadjene.push(s) });
      for (const d of nadjene) {
        const { blob, ext, type } = await uWebp(d);
        const path = `${ag.id}/${c.r.apt_id || 'opste'}/${c.r.vrsta}-${c.r.id}-${otisak(d)}.${ext}`;
        const { error } = await sb.storage.from('dokumenti').upload(path, blob, { contentType: type, upsert: true });
        if (error && !/exists|duplicate/i.test(error.message)) throw error;
        urlMap.set(d, 'sb:' + path);
      }
      if (nadjene.length) c.j = ser(c.r.podaci);
    }
  }
  C.posaljiFajl = async (file, aptId, naziv) => {
    if (!sb || !ag) throw new Error('Niste prijavljeni');
    const safe = String(naziv || file.name).replace(/[^A-Za-z0-9._-]/g, '_').slice(-60);
    const path = `${ag.id}/${aptId || 'opste'}/fajl-${C.noviId()}-${safe}`;
    const { error } = await sb.storage.from('dokumenti').upload(path, file, { contentType: file.type || 'application/octet-stream' });
    if (error) throw error;
    return path;
  };
  C.otvoriFajl = async path => {
    const { data, error } = await sb.storage.from('dokumenti').createSignedUrl(path, 300);
    if (error) { toast(prevedi(error)); return }
    window.open(data.signedUrl, '_blank', 'noopener');
  };
  async function potpisi(rows) {
    const putanje = new Set();
    rows.forEach(r => setajStringove({ x: r.podaci }, s => { if (s.startsWith('sb:') && !pathUrl.has(s.slice(3))) putanje.add(s.slice(3)) }));
    const lista = [...putanje];
    for (let i = 0; i < lista.length; i += 100) {
      const deo = lista.slice(i, i + 100);
      try {
        const { data } = await sb.storage.from('dokumenti').createSignedUrls(deo, 7 * 24 * 3600);
        (data || []).forEach(d => { if (d.signedUrl) { pathUrl.set(d.path, d.signedUrl); urlMap.set(d.signedUrl, 'sb:' + d.path) } });
      } catch (e) { /* bez interneta – slike se prikazuju kad se veza vrati */ }
    }
  }
  const zaPrikaz = podaci => JSON.parse(JSON.stringify(podaci), (k, v) => (typeof v === 'string' && v.startsWith('sb:') && pathUrl.has(v.slice(3))) ? pathUrl.get(v.slice(3)) : v);

  /* ---------- zapis sa servera -> S ---------- */
  function primeni(r) {
    const k = k_(r.vrsta, r.id), p = zaPrikaz(r.podaci);
    if (r.vrsta === 'stanje') {
      const lok = {}; LOKALNO.forEach(x => { if (S.settings && S.settings[x] != null) lok[x] = S.settings[x] });
      Object.keys(p).forEach(x => { S[x] = p[x] });
      S.settings = Object.assign(defSettings(), p.settings || {}, lok);
    } else if (ARR.includes(r.vrsta)) {
      const a = S[r.vrsta], i = a.findIndex(x => x.id === r.id);
      if (i >= 0) a[i] = p; else a.push(p);
    } else if (MAPS.includes(r.vrsta)) (S[r.vrsta] = S[r.vrsta] || {})[r.id] = p.v;
    base.set(k, { v: r.verzija, h: otisak(JSON.stringify(r.podaci)), apt: r.apt_id ?? null, own: r.owner_id ?? null });
  }
  function ukloni(vrsta, id) {
    base.delete(k_(vrsta, id));
    if (ARR.includes(vrsta)) { const a = S[vrsta], i = a.findIndex(x => x.id === id); if (i >= 0) a.splice(i, 1) }
    else if (MAPS.includes(vrsta)) delete S[vrsta][id];
  }
  function poredaj() {
    ARR.forEach(v => { const d = DESC.includes(v); S[v].sort((a, b) => ((a._t || 0) - (b._t || 0)) * (d ? -1 : 1)) });
  }
  function dopuniZaUlogu() {
    if (isAdmin()) {   // cena naloga za vlasnika se seli u zaseban zapis koji osoblje za čišćenje ne preuzima
      let n = 0; (S.wos || []).forEach(w => { if (w && w.price != null) { if (S.wocene[w.id] == null) S.wocene[w.id] = w.price; delete w.price; n++ } });
      if (n) setTimeout(() => C.changed(), 0);
      return;
    }
    // osoblje ne vidi vlasnike ni ugovore – prikaz dobija samo neutralne zamene (ne šalju se serveru)
    S.apts.forEach(a => { if (a.ownerId && !S.owners.find(o => o.id === a.ownerId)) S.owners.push({ id: a.ownerId, name: 'Vlasnik', email: '', phone: '', active: true, _stub: true }) });
  }
  async function svi(upit) {
    const out = []; let od = 0; const N = 1000;
    for (;;) {
      const { data, error } = await upit().range(od, od + N - 1);
      if (error) throw error;
      out.push(...data); if (data.length < N) break; od += N;
    }
    return out;
  }

  /* ---------- lokalna kopija (rad bez interneta) – IndexedDB, bez limita od 5 MB ---------- */
  let idb = null;
  function idbOtvori() {
    if (idb) return idb;
    idb = new Promise((ok, no) => { try { const r = indexedDB.open('rentpro7', 1); r.onupgradeneeded = () => r.result.createObjectStore('kes'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) } catch (e) { no(e) } });
    return idb;
  }
  async function idbSet(k, v) { const d = await idbOtvori(); return new Promise((ok, no) => { const t = d.transaction('kes', 'readwrite'); t.objectStore('kes').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error) }) }
  async function idbGet(k) { const d = await idbOtvori(); return new Promise((ok, no) => { const r = d.transaction('kes').objectStore('kes').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) }) }
  async function idbDel(k) { try { const d = await idbOtvori(); d.transaction('kes', 'readwrite').objectStore('kes').delete(k) } catch (e) { } }
  const kesKljuc = () => 'rp7c_' + (prof ? prof.id : 'x');
  let kesT = null;
  function sacuvajKes() { clearTimeout(kesT); kesT = setTimeout(sacuvajKesSada, 400) }
  async function sacuvajKesSada() {
    if (!prof || !S) return;
    try {
      const b = {}; base.forEach((v, k) => { b[k] = v });
      const u = {}; urlMap.forEach((v, k) => { if (!k.startsWith('data:')) u[k] = v });
      await idbSet(kesKljuc(), JSON.stringify({ at: Date.now(), prof, ag, korisnici, S, base: b, urlMap: u, poslednjaSinh }));
    } catch (e) { /* bez lokalne kopije – aplikacija radi i dalje dok ima interneta */ }
  }
  async function ucitajKes(uid) {
    try {
      const c = JSON.parse((await idbGet('rp7c_' + uid)) || 'null'); if (!c) return false;
      prof = c.prof; ag = c.ag; korisnici = c.korisnici || []; S = c.S; base.clear();
      Object.keys(c.base || {}).forEach(k => base.set(k, c.base[k]));
      Object.keys(c.urlMap || {}).forEach(k => { urlMap.set(k, c.urlMap[k]); pathUrl.set(c.urlMap[k].slice(3), k) });
      poslednjaSinh = c.poslednjaSinh ? new Date(c.poslednjaSinh) : null;
      return true;
    } catch (e) { return false }
  }
  function lokalnaPodesavanja(cuvaj) {
    const kk = 'rp7_lok_' + (prof ? prof.id : 'x');
    try {
      if (cuvaj) { localStorage.setItem(kk, JSON.stringify({ theme: S.settings.theme, cur: S.settings.cur })); return }
      const l = JSON.parse(localStorage.getItem(kk) || 'null'); if (l) Object.assign(S.settings, l);
    } catch (e) { }
  }

  /* ---------- učitavanje posle prijave ---------- */
  async function ucitajSve() {
    const uid = ses.user.id;
    const { data: p, error: e1 } = await sb.from('profili').select('*').eq('id', uid).maybeSingle();
    if (e1) throw e1;
    prof = p;
    if (!prof) return 'bezprofila';
    if (!prof.aktivan) return 'iskljucen';
    const { data: a } = await sb.from('agencije').select('*').eq('id', prof.agencija_id).maybeSingle();
    ag = a;
    if (!ag || !ag.aktivna) return 'agencijaIskljucena';
    const { data: ku } = await sb.rpc('korisnici_agencije'); korisnici = ku || [];
    const rows = await svi(() => sb.from('zapisi').select('vrsta,id,apt_id,owner_id,podaci,verzija,izmenjeno').order('vrsta').order('id'));
    await potpisi(rows);
    S = prazno(); base.clear();
    rows.forEach(primeni);
    poslednjiPregled = rows.reduce((m, r) => r.izmenjeno > m ? r.izmenjeno : m, '1970-01-01');
    dopuni(); poredaj(); lokalnaPodesavanja(false); postaviKorisnike(); dopuniZaUlogu();
    poslednjaSinh = new Date(); online = true; greska = '';
    sacuvajKes();
    sb.from('prijave').insert({ agencija_id: ag.id, uredjaj: navigator.userAgent.slice(0, 200) }).then(() => { });
    return 'ok';
  }
  function postaviKorisnike() {
    S.users = korisnici.map(u => ({ id: u.id, name: u.ime || 'Korisnik', role: RM[u.uloga] || 'recepcija', ownerId: u.vlasnik_id || undefined, active: u.aktivan }));
    if (prof && !S.users.find(u => u.id === prof.id)) S.users.push({ id: prof.id, name: prof.ime || prof.email, role: RM[prof.uloga], ownerId: prof.vlasnik_id || undefined });
  }
  function postaviUlogu() {
    let staro = null; try { staro = JSON.parse(sessionStorage.getItem('rp7_u') || 'null') } catch (e) { }
    U.role = RM[prof.uloga]; U.userId = prof.id; U.ownerId = prof.uloga === 'vlasnik' ? prof.vlasnik_id : null;
    if (staro && staro.userId === prof.id) { U.view = staro.view || 'pregled'; U.tab = staro.tab || 'home'; U.aptSel = staro.aptSel || null }
    else { U.view = 'pregled'; U.tab = 'home'; U.aptSel = null }
    if (U.role === 'owner') {
      const moji = S.apts.filter(a => a.ownerId === U.ownerId);
      if (!O(U.ownerId) || !moji.length) { faza = 'vlasnikBezApartmana'; return false }
      if (!moji.find(a => a.id === U.aptSel)) U.aptSel = moji[0].id;
    }
    return true;
  }

  /* ---------- slanje izmena ---------- */
  C.changed = () => { lokalnaPodesavanja(true); clearTimeout(tajmer); tajmer = setTimeout(posalji, 500); razlike(); traka() };
  async function posalji() {
    if (!ses || !S || !prof || faza !== 'app') return;
    if (sinhronizacija) { jos = true; return }
    const { ch, del } = razlike();
    if (!ch.length && !del.length) { sacuvajKes(); traka(); return }
    if (!navigator.onLine) { online = false; sacuvajKes(); traka(); return }
    sinhronizacija = true; traka();
    try {
      await posaljiSlike(ch);
      const paket = [...ch.map(c => ({ vrsta: c.r.vrsta, id: c.r.id, apt_id: c.r.apt_id, owner_id: c.r.owner_id, podaci: JSON.parse(c.j), verzija: c.v })),
                     ...del.map(d => { const i = d.k.indexOf('/'); return { vrsta: d.k.slice(0, i), id: d.k.slice(i + 1), obrisi: true, verzija: d.v } })];
      const rez = [];
      for (let i = 0; i < paket.length; i += 300) {
        const { data, error } = await sb.rpc('sacuvaj_zapise', { promene: paket.slice(i, i + 300) });
        if (error) throw error; rez.push(...data);
      }
      const problemi = [];
      rez.forEach((r, i) => {
        const p = paket[i], k = k_(p.vrsta, p.id);
        if (r.status === 'ok') { if (p.obrisi) base.delete(k); else base.set(k, { v: r.verzija, h: otisak(JSON.stringify(p.podaci)), apt: p.apt_id ?? null, own: p.owner_id ?? null }) }
        else if (r.status === 'nema' && p.obrisi) base.delete(k);
        else problemi.push({ k, r, p });
      });
      if (problemi.length) await razresi(problemi);
      online = true; greska = ''; poslednjaSinh = new Date();
    } catch (e) {
      if (mrezna(e)) online = false; else greska = prevedi(e);
    } finally {
      sinhronizacija = false; razlike(); sacuvajKes(); traka();
      if (jos) { jos = false; clearTimeout(tajmer); tajmer = setTimeout(posalji, 300) }
    }
  }
  async function razresi(problemi) {
    const poVrsti = {};
    problemi.forEach(x => { (poVrsti[x.p.vrsta] = poVrsti[x.p.vrsta] || []).push(x.p.id) });
    const sa = new Map();
    for (const v of Object.keys(poVrsti)) {
      const ids = poVrsti[v];
      for (let i = 0; i < ids.length; i += 100) {
        const { data } = await sb.from('zapisi').select('vrsta,id,apt_id,owner_id,podaci,verzija').eq('vrsta', v).in('id', ids.slice(i, i + 100));
        (data || []).forEach(r => sa.set(k_(r.vrsta, r.id), r));
      }
    }
    await potpisi([...sa.values()]);
    const poruke = new Set();
    problemi.forEach(({ k, r, p }) => {
      const srv = sa.get(k);
      if (srv) primeni(srv); else if (!p.obrisi) ukloni(p.vrsta, p.id);
      const m = r.poruka || '';
      if (/PREKLAPANJE/.test(m)) poruke.add('Rezervacija nije sačuvana – ' + m.replace('PREKLAPANJE: ', '') + '. Proverite kalendar.');
      else if (/ZABRANJENO/.test(m) || (r.status === 'greska' && !m)) poruke.add('Nemate pravo na tu izmenu – vraćeno je stanje sa servera.');
      else if (r.status === 'sukob') poruke.add('Podatak je u međuvremenu izmenio drugi korisnik – prikazana je najnovija verzija.');
      else if (m) poruke.add('Izmena nije sačuvana: ' + m);
    });
    poredaj(); dopuniZaUlogu();
    poruke.forEach(m => toast(m));
    crtajUskoro();
  }

  /* ---------- izmene drugih korisnika uživo ---------- */
  function prijaviUzivo() {
    if (kanal) { try { sb.removeChannel(kanal) } catch (e) { } }
    kanal = sb.channel('rp7-' + ag.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'zapisi', filter: 'agencija_id=eq.' + ag.id }, uzivo)
      .subscribe(st => { rtOk = st === 'SUBSCRIBED'; traka() });
  }
  const red = [];
  function uzivo(pl) { red.push(pl); obradiRed() }
  function zauzet() { return !!document.getElementById('modal')?.innerHTML || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) }
  let redT = null;
  async function obradiRed() {
    clearTimeout(redT);
    if (zauzet()) { redT = setTimeout(obradiRed, 800); return }
    const deo = red.splice(0);
    for (const pl of deo) await uzivo1(pl);
  }
  async function uzivo1(pl) {
    if (!S || faza !== 'app') return;
    if (pl.eventType === 'DELETE') { const o = pl.old || {}; if (o.vrsta && base.has(k_(o.vrsta, o.id))) { ukloni(o.vrsta, o.id); crtajUskoro() } return }
    const r = pl.new; if (!r || !r.vrsta) return;
    const b = base.get(k_(r.vrsta, r.id));
    if (b && b.v >= r.verzija) return;            // naša sopstvena izmena
    const ja = prof && prof.id, nova = !b && r.vrsta === 'bookings' && r.izmenio !== ja;
    const pre = b && r.vrsta === 'bookings' && r.izmenio !== ja ? (S.bookings || []).find(x => x.id === r.id) : null, preSt = pre && pre.status;
    await potpisi([r]); primeni(r); if (nova) javiRezervaciju(r.podaci); else if (preSt && preSt !== 'otkazana' && r.podaci && r.podaci.status === 'otkazana') javiRezervaciju(r.podaci, 'otkazana'); if (r.izmenjeno > poslednjiPregled) poslednjiPregled = r.izmenjeno;
    poredaj(); dopuniZaUlogu(); poslednjaSinh = new Date(); sacuvajKes(); crtajUskoro();
  }
  async function dopunskiPregled() {   // kad nema veze uživo ili posle povratka interneta
    if (!ses || faza !== 'app' || !navigator.onLine) return;
    try {
      const rows = await svi(() => sb.from('zapisi').select('vrsta,id,apt_id,owner_id,podaci,verzija,izmenjeno,izmenio').gt('izmenjeno', poslednjiPregled || '1970-01-01').order('izmenjeno'));
      let promena = false;
      if (rows.length) await potpisi(rows);
      if (zauzet()) return;
      rows.forEach(r => { const b = base.get(k_(r.vrsta, r.id)); if (!b || b.v < r.verzija) { primeni(r); promena = true; if (!b && r.vrsta === 'bookings' && r.izmenio !== (prof && prof.id)) javiRezervaciju(r.podaci) } if (r.izmenjeno > poslednjiPregled) poslednjiPregled = r.izmenjeno });
      online = true; poslednjaSinh = new Date();
      if (promena) { poredaj(); dopuniZaUlogu(); sacuvajKes(); crtajUskoro() }
      traka();
    } catch (e) { if (mrezna(e)) { online = false; traka() } }
  }
  let crtajT = null;
  function crtajUskoro() {
    clearTimeout(crtajT);
    crtajT = setTimeout(() => {
      if (zauzet() || U.zp) { crtajUskoro(); return }
      if (faza === 'app' && U.role) render();
    }, 700);
  }

  /* ---------- obaveštenja o novim rezervacijama (zvuk + sistemsko obaveštenje) ---------- */
  const vidKljuc = () => 'rp7_vid_' + (prof ? prof.id : 'x');
  const zvukUklj = () => { try { return localStorage.getItem('rp7_zvuk') !== '0' } catch (e) { return true } };
  C.pecat = () => ({ cAt: new Date().toISOString(), cBy: (typeof userName === 'function' ? userName() : '') || (prof && prof.ime) || '', cById: prof ? prof.id : '' });
  let zvCtx = null;
  function otkljucajZvuk() { try { if (!zvCtx) zvCtx = new (window.AudioContext || window.webkitAudioContext)(); if (zvCtx.state === 'suspended') zvCtx.resume() } catch (e) { } }
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => window.addEventListener(ev, otkljucajZvuk, { passive: true }));
  C.zvuk = () => {   // kratak „din-don" (bez spoljnog fajla)
    try {
      otkljucajZvuk(); if (!zvCtx) return; const t0 = zvCtx.currentTime;
      [[880, 0], [1318.5, .18], [1760, .36]].forEach(([f, d]) => {
        const o = zvCtx.createOscillator(), g = zvCtx.createGain(); o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t0 + d); g.gain.linearRampToValueAtTime(.35, t0 + d + .02); g.gain.exponentialRampToValueAtTime(.001, t0 + d + .55);
        o.connect(g); g.connect(zvCtx.destination); o.start(t0 + d); o.stop(t0 + d + .6);
      });
    } catch (e) { }
    try { navigator.vibrate && navigator.vibrate([120, 60, 120]) } catch (e) { }
  };
  function opisRez(b) {
    const a = (S.apts || []).find(x => x.id === b.aptId);
    const dd = d => d ? d.slice(8, 10) + '.' + d.slice(5, 7) + '.' : '';
    const gost = b.type === 'vlasnik' ? 'Boravak vlasnika' : (b.guestName || 'Gost');
    return `${gost} · ${a ? a.code : ''} · ${dd(b.from)}–${dd(b.to)}${b.channel ? ' · ' + b.channel : ''}`;
  }
  async function sistemsko(naslov, tekst, tag) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const o = { body: tekst, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag, renotify: true, vibrate: [120, 60, 120] };
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) await reg.showNotification(naslov, o); else new Notification(naslov, o);
    } catch (e) { }
  }
  function javiRezervaciju(b, vrsta) {
    if (!b || !U.role || U.role === 'clean') return;
    if (U.role === 'owner' && !(S.apts || []).some(a => a.id === b.aptId)) return;   // vlasnik: samo svoji apartmani
    const otk = vrsta === 'otkazana', ko = !otk && b.cBy ? ` · uneo/la: ${b.cBy}` : '';
    const t = opisRez(b), nas = otk ? 'Rezervacija otkazana' : 'Nova rezervacija';
    toast(`🔔 ${nas}: ` + t + ko);
    if (zvukUklj()) C.zvuk();
    sistemsko(nas + (b.code ? ' ' + b.code : ''), t + ko, 'rez-' + (b.id || '') + (otk ? '-x' : ''));
    try { localStorage.setItem(vidKljuc(), new Date().toISOString()) } catch (e) { }
  }
  function noveOdPoslednjeg() {
    if (faza !== 'app' || !S || U.role === 'clean') return;
    let posl = null; try { posl = localStorage.getItem(vidKljuc()) } catch (e) { }
    const sad = new Date().toISOString();
    try { localStorage.setItem(vidKljuc(), sad) } catch (e) { }
    if (!posl) return;   // prvi ulazak na ovom uređaju
    const nove = (S.bookings || []).filter(b => b.cAt && b.cAt > posl && b.cById !== (prof && prof.id)).sort((a, b) => a.cAt < b.cAt ? 1 : -1);
    if (!nove.length) return;
    if (zvukUklj()) C.zvuk();
    const red = b => `<div class="nrz" onclick="closeM();editBooking('${b.id}')"><b>${esc(b.code || '')}</b> ${esc(opisRez(b))}<div class="xs muted">uneo/la ${esc(b.cBy || '—')} · ${new Date(b.cAt).toLocaleString('sr-RS', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div></div>`;
    const prikazi = () => { if (zauzet()) return setTimeout(prikazi, 800); modal(`🔔 Nove rezervacije (${nove.length})`, `<p class="sm">Od vašeg poslednjeg ulaska uneto je:</p>${nove.slice(0, 30).map(red).join('')}${nove.length > 30 ? `<p class="xs muted">…i još ${nove.length - 30}</p>` : ''}`, () => { }, { ok: 'U redu' }) };
    prikazi();
  }
  setInterval(() => { if (faza === 'app' && document.visibilityState === 'visible') try { localStorage.setItem(vidKljuc(), new Date().toISOString()) } catch (e) { } }, 60000);
  C.obavestenjaKartica = () => {
    const ima = 'Notification' in window, dozv = ima ? Notification.permission : 'nema';
    const st = !ima ? 'Ovaj pregledač ne podržava sistemska obaveštenja (na iPhone-u: prvo instalirajte aplikaciju na početni ekran).' : dozv === 'granted' ? (pushStanje === 'ok' ? '✅ Obaveštenja su uključena na ovom uređaju – stižu i kad je aplikacija zatvorena.' : pushStanje === 'greska' ? '⚠ Obaveštenja rade dok je aplikacija otvorena; prijem kad je zatvorena nije uspeo – kliknite „Uključi ponovo".' : '✅ Obaveštenja su uključena na ovom uređaju.') : dozv === 'denied' ? '⛔ Obaveštenja su blokirana u pregledaču – dozvolite ih u podešavanjima sajta (ikonica katanca pored adrese).' : 'Obaveštenja još nisu uključena na ovom uređaju.';
    return `<div class="card"><h3>🔔 Obaveštenja o rezervacijama</h3><p class="sm">${U.role === 'owner' ? 'Kad agencija unese novu rezervaciju za vaš apartman (ili je otkaže)' : 'Kad neko drugi (npr. supruga ili recepcija) unese novu rezervaciju ili je otkaže'}, na ovom uređaju se čuje zvuk i pojavi obaveštenje. Pri ulasku vidite spisak rezervacija unetih od vašeg poslednjeg ulaska.</p><p class="sm">${st}</p>
      <label class="sm" style="display:flex;gap:8px;align-items:center;margin:8px 0"><input type="checkbox" ${zvukUklj() ? 'checked' : ''} onchange="Cloud.zvukPodesi(this.checked)"> Zvuk obaveštenja</label>
      <div style="display:flex;gap:8px;flex-wrap:wrap">${ima && dozv !== 'granted' && dozv !== 'denied' ? '<button class="btn pr" onclick="Cloud.ukljuciObavestenja()">🔔 Uključi obaveštenja</button>' : ''}${dozv === 'granted' && pushStanje !== 'ok' ? '<button class="btn pr" onclick="Cloud.ukljuciObavestenja()">🔔 Uključi ponovo</button>' : ''}<button class="btn" onclick="Cloud.probaObavestenja()">🔊 Probaj zvuk i obaveštenje</button></div>
      <p class="xs muted" style="margin-top:8px">Obaveštenje stiže i kad je aplikacija zatvorena (telefon samo treba da ima internet). Uključite na svakom telefonu i računaru posebno. Na iPhone-u radi samo kad je aplikacija instalirana na početni ekran.</p></div>`;
  };
  C.zvukPodesi = v => { try { localStorage.setItem('rp7_zvuk', v ? '1' : '0') } catch (e) { } if (v) C.zvuk() };
  C.ukljuciObavestenja = async () => {
    try {
      const r = await Notification.requestPermission();
      if (r !== 'granted') { toast('Obaveštenja nisu dozvoljena.'); render(); return }
      const p = await pushPretplati(true);
      toast(p === true ? 'Obaveštenja su uključena – stižu i kad je aplikacija zatvorena.' : 'Obaveštenja su uključena dok je aplikacija otvorena. ' + (p || ''));
    } catch (e) { toast('Obaveštenja nisu dostupna u ovom pregledaču.') }
    render();
  };
  /* ---------- push (stiže i kad je aplikacija zatvorena) ---------- */
  const VAPID = 'BMOI5jLoyreALKR1y8-ZDaAZw-WwC1QjqB4ruKYMPotbHtPY0KfHwCZdMmkbvDUJy3rxiQxX5bad7DQscdQ5x8E';   // javni ključ (sme u aplikaciji)
  let pushStanje = '';
  const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)) };
  const pushPodrzan = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  async function pushPretplati(glasno) {
    if (!ses || !prof || !pushPodrzan()) { pushStanje = 'nepodrzan'; return glasno ? 'Ovaj pregledač ne podržava obaveštenja kad je aplikacija zatvorena' + (/iPhone|iPad/.test(navigator.userAgent) ? ' (na iPhone-u prvo instalirajte aplikaciju na početni ekran).' : '.') : false }
    if (Notification.permission !== 'granted') return false;
    try {
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('sw')), 8000))]);
      let sub = await reg.pushManager.getSubscription();
      if (sub && sub.options && sub.options.applicationServerKey) { const k = new Uint8Array(sub.options.applicationServerKey); const v = b64u(VAPID); if (k.length !== v.length || k.some((x, i) => x !== v[i])) { await sub.unsubscribe(); sub = null } }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID) });
      const j = sub.toJSON();
      const ua = navigator.userAgent, ur = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Uređaj';
      const { error } = await sb.rpc('push_prijavi', { endpoint_: j.endpoint, p256dh_: j.keys.p256dh, auth_: j.keys.auth, uredjaj_: ur + (instalirana() ? ' · aplikacija' : ' · pregledač') });
      if (error) throw error;
      pushStanje = 'ok'; return true;
    } catch (e) { pushStanje = 'greska'; return glasno ? '(Push nije uključen: ' + prevedi(e) + ')' : false }
  }
  async function pushOdjavi() {
    if (!pushPodrzan()) return;
    const reg = await navigator.serviceWorker.getRegistration(); const sub = reg && await reg.pushManager.getSubscription();
    if (sub) await sb.rpc('push_odjavi', { endpoint_: sub.endpoint });
  }
  C.probaObavestenja = () => { C.zvuk(); toast('🔔 Probno obaveštenje: Nova rezervacija · Marko M. · 101 · 02.01.–05.01.'); sistemsko('Nova rezervacija (proba)', 'Marko M. · 101 · 02.01.–05.01. · uneo/la: ' + ((prof && prof.ime) || ''), 'proba') };
  function pitajObavestenja() {
    try {
      if (!('Notification' in window) || Notification.permission !== 'default' || !['admin', 'recepcija', 'owner'].includes(U.role) || localStorage.getItem('rp7_pitao_ob')) return;
      if (zauzet()) return setTimeout(pitajObavestenja, 1500);
      localStorage.setItem('rp7_pitao_ob', '1');
      modal('🔔 Obaveštenja o rezervacijama', '<p>Želite li da vas ovaj uređaj obavesti zvukom i porukom kad neko drugi unese novu rezervaciju?</p><p class="xs muted">Kasnije: Podešavanja → Obaveštenja o rezervacijama.</p>', () => { C.ukljuciObavestenja() }, { ok: 'Uključi' });
    } catch (e) { }
  }
  /* ---------- meni (tri crte) ---------- */
  C.meni = v => {
    U.menu = v === undefined ? !U.menu : !!v;
    document.querySelector('.side')?.classList.toggle('open', U.menu);
    document.querySelector('.scrim')?.classList.toggle('on', U.menu);
    if (U.menu) setTimeout(() => document.querySelector('.side nav button.on')?.scrollIntoView({ block: 'nearest' }), 280);
  };
  let swX = null;
  document.addEventListener('touchstart', e => { swX = e.target.closest && e.target.closest('.side.open') ? e.touches[0].clientX : null }, { passive: true });
  document.addEventListener('touchmove', e => { if (swX != null && e.touches[0].clientX - swX < -60) { swX = null; C.meni(false) } }, { passive: true });
  C.korisnikInfo = () => {
    const ime = (prof && prof.ime) || (typeof userName === 'function' ? userName() : '') || '';
    const inic = ime.split(/\s+/).filter(Boolean).slice(0, 2).map(x => x[0].toUpperCase()).join('') || 'RP';
    return { ime, inic, uloga: (prof && ULOGA_TXT[prof.uloga]) || '', agencija: (ag && ag.naziv) || '' };
  };
  /* ---------- dugme / pokret „nazad" na telefonu: ne izlazi iz aplikacije ---------- */
  let pocTab = null, izlazT = 0;
  const cuvar = () => { try { history.pushState({ rp7: 1 }, '') } catch (e) { } };
  function pripremiNazad() {
    pocTab = U.tab;
    try { if (!history.state || !history.state.rp7) cuvar() } catch (e) { }
  }
  function korakNazad() {
    const m = document.getElementById('modal'); if (m && m.innerHTML) { closeM(); return true }
    if (U.menu) { C.meni(false); return true }
    if (U.zp) { zpClose(); return true }
    if (U.rep) { closeRep(); return true }
    if (U.fc) { closeFC(); return true }
    if (U.role === 'admin') { if (U.view && U.view !== 'pregled') { go('pregled'); return true } return false }
    if (U.tab !== pocTab) { U.tab = pocTab; render(); window.scrollTo(0, 0); return true }
    return false;
  }
  window.addEventListener('popstate', () => {
    if (faza !== 'app' || !U.role) return;
    if (korakNazad()) { cuvar(); return }
    if (Date.now() - izlazT < 2500) { history.back(); return }       // drugi put zaredom na početnoj = izlaz
    izlazT = Date.now(); toast('Prevucite nazad još jednom za izlaz iz aplikacije.'); cuvar();
  });
  C._javi = javiRezervaciju; C._nove = noveOdPoslednjeg;

  /* ---------- statusna traka ONLINE / OFFLINE ---------- */
  C.bar = () => `<div class="cbar" role="status">${trakaHtml()}</div>`;
  function trakaHtml() {
    const n = pend.size;
    const st = !online ? `<b class="cb-off">● OFFLINE</b> · izmene se čuvaju na uređaju${n ? ` · <b>${n}</b> čeka slanje` : ''}`
      : sinhronizacija ? `<b class="cb-on">● ONLINE</b> · šaljem izmene…`
      : greska ? `<b class="cb-err">● GREŠKA</b> · ${esc(greska)}`
      : `<b class="cb-on">● ONLINE</b> · ${n ? `${n} čeka slanje` : 'sve sačuvano'}`;
    const t = poslednjaSinh ? ` · sinhronizovano ${poslednjaSinh.toLocaleTimeString('sr-RS', { hour: '2-digit', minute: '2-digit' })}` : '';
    return `${st}${t}${rtOk || !online || faza !== 'app' ? '' : ' · uživo: povezujem…'}`;
  }
  function traka() { document.querySelectorAll('.cbar').forEach(e => { e.innerHTML = trakaHtml(); e.classList.toggle('off', !online) }) }
  setInterval(traka, 30000);
  window.addEventListener('online', () => { online = true; traka(); posalji().then(dopunskiPregled) });
  window.addEventListener('offline', () => { online = false; traka() });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { posalji(); dopunskiPregled() } else sacuvajKesSada() });
  window.addEventListener('pagehide', () => { sacuvajKesSada() });
  setInterval(() => { if (!rtOk) dopunskiPregled() }, 60000);

  /* ---------- neaktivnost ---------- */
  const aktivan = () => { try { localStorage.setItem('rp7_akt', String(Date.now())) } catch (e) { } };
  ['click', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, aktivan, { passive: true }));
  setInterval(() => { const t = +(localStorage.getItem('rp7_akt') || Date.now()); if (ses && Date.now() - t > NEAKTIVNOST_MS) { toast('Odjavljeni ste zbog neaktivnosti.'); C.logout() } }, 60000);

  /* ---------- POČETAK ---------- */
  C.start = function () {
    try { sb = window.__rp7Client || supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) }
    catch (e) { sb = null }
    S = prazno();
    document.documentElement.setAttribute('data-theme', 'light');
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
    if (sb) {
      sb.auth.onAuthStateChange((dog, s) => {
        if (dog === 'PASSWORD_RECOVERY') { oporavak = true; ses = s; if (faza !== 'uvod') novaLozinka() }
        if (dog === 'TOKEN_REFRESHED' || dog === 'SIGNED_IN') ses = s;
        if (dog === 'SIGNED_OUT') { ses = null }
      });
      ucitavanje = (async () => {
        const t = +(localStorage.getItem('rp7_akt') || 0);
        const { data } = await sb.auth.getSession();
        ses = data.session;
        if (ses && t && Date.now() - t > NEAKTIVNOST_MS) { await sb.auth.signOut(); ses = null }
        return ses ? await pripremi() : 'login';
      })().catch(e => { greska = prevedi(e); return 'login' });
    }
    crtaj();
  };
  async function pripremi() {
    try { return await ucitajSve() }
    catch (e) {
      if (mrezna(e) && await ucitajKes(ses.user.id)) { online = false; dopuni(); postaviKorisnike(); dopuniZaUlogu(); return 'ok' }
      throw e;
    }
  }
  async function udji() {
    if (faza === 'spremno') {
      if (!postaviUlogu()) { crtaj(); return }
      faza = 'app'; aktivan(); render(); prijaviUzivo(); razlike(); traka(); pripremiNazad();
      if (U.role === 'admin' || U.role === 'recepcija') setTimeout(() => { try { loginSummary() } catch (e) { } }, 400);
      setTimeout(noveOdPoslednjeg, 900);
      setTimeout(pitajObavestenja, 2500);
      setTimeout(() => { pushPretplati(false) }, 3500);
      if (oporavak) novaLozinka();
      posalji();
      return;
    }
    crtaj();
  }
  let nacin = 'agencija';
  C.kreni = async tip => {
    aktivan();
    if (faza !== 'uvod') return;
    nacin = tip === 'vlasnik' ? 'vlasnik' : 'agencija'; ekran = 'prijava'; poruka = '';
    faza = 'ucitavanje'; crtaj();
    let st = 'login'; try { st = ucitavanje ? await ucitavanje : 'login' } catch (e) { st = 'login' }
    faza = st === 'ok' ? 'spremno' : st;
    ucitano = true; udji();
  };
  function crtaj() {
    const app = document.getElementById('app');
    document.body.classList.remove('mob');
    if (faza === 'uvod') { app.innerHTML = vUvod(); talasi(); return }
    if (faza === 'ucitavanje') { app.innerHTML = `<div class="login"><div class="brand"><img src="${LOGO}" alt="" class="lg-logo"><div class="t">RENT PRO <span>7</span></div></div><p>Učitavam podatke…</p></div>`; return }
    if (faza === 'login') { app.innerHTML = vPrijava(); talasi(); return }
    const poruke = {
      bezprofila: ['Nalog nije povezan', 'Vaš nalog nije povezan ni sa jednom agencijom. Obratite se agenciji koja vas je pozvala.'],
      iskljucen: ['Pristup je isključen', 'Agencija je isključila vaš nalog. Obratite se agenciji.'],
      agencijaIskljucena: ['Agencija nije aktivna', 'Nalog agencije je privremeno isključen. Obratite se administratoru sistema.'],
      vlasnikBezApartmana: ['Još nema apartmana', 'Vaš nalog je napravljen, ali agencija vam još nije dodelila apartman ili je pristup ukinut. Obratite se agenciji.']
    };
    const p = poruke[faza];
    if (p) app.innerHTML = `<div class="login"><div class="brand"><img src="${LOGO}" alt="" class="lg-logo"><div class="t">RENT PRO <span>7</span></div></div><div class="rc lg-card"><h3>${p[0]}</h3><p>${p[1]}</p><button class="btn gold" onclick="Cloud.logout()">Odjava</button></div></div>`;
  }

  /* ---------- uvodni ekran sa linijama koje se njišu ---------- */
  function vUvod() {
    return `<div class="uvod"><canvas id="uvod-c"></canvas><div class="uvod-in">
      <div class="uvod-lw"><span class="uvod-ring"></span><img src="${LOGO}" alt="Zlatibor Property Management" class="uvod-logo"></div>
      <div class="uvod-t">RENT PRO <span>7</span></div><div class="uvod-s">ZLATIBOR PROPERTY MANAGEMENT</div><div class="uvod-q">Vaša nekretnina. Naša briga.</div>
      <div class="uvod-bs"><button class="btn gold uvod-b" id="uvod-kreni" onclick="Cloud.kreni('agencija')"><span class="uvod-bi">🏢</span>Prijava agencije</button>
      <button class="uvod-b uvod-b2" id="uvod-vlasnik" onclick="Cloud.kreni('vlasnik')"><span class="uvod-bi">🏠</span>Prijava vlasnika</button></div>
      <p class="uvod-n">Vlasnici: email i lozinku za prijavu dobijate od agencije.</p></div>
      <div class="uvod-v">Cloud v${VERZIJA}</div></div>`;
  }
  let talasT = null;
  function talasi() {
    const c = document.getElementById('uvod-c'); if (!c) return;
    cancelAnimationFrame(talasT);
    const g = c.getContext('2d'), mirno = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let w, h, mx = 0, cmx = 0;
    const vel = () => { const d = Math.min(devicePixelRatio || 1, 2); w = c.clientWidth; h = c.clientHeight; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0) };
    vel(); addEventListener('resize', vel);
    const pom = e => { const x = e.touches ? e.touches[0].clientX : e.clientX; mx = (x / (w || 1) - .5) * 2 };
    addEventListener('pointermove', pom, { passive: true });
    const cest = [...Array(46)].map(() => ({ x: Math.random(), y: Math.random(), r: .6 + Math.random() * 1.8, v: .004 + Math.random() * .012, f: Math.random() * 6.28 }));
    const linija = (y0, amp, f1, f2, faza, s, korak = 9) => {
      g.beginPath();
      for (let x = -12; x <= w + 12; x += korak) {
        const u = x / w, y = y0 + Math.sin(u * f1 + s + faza + cmx * .6) * amp + Math.sin(u * f2 - s * .63 + faza * 2.1) * amp * .3;
        x === -12 ? g.moveTo(x, y) : g.lineTo(x, y);
      }
    };
    const korak = t => {
      if (document.getElementById('uvod-c') !== c) { removeEventListener('resize', vel); removeEventListener('pointermove', pom); return }
      const s = t / 1000; cmx += (mx - cmx) * .03; g.clearRect(0, 0, w, h);
      // gornji, nežni talasi
      for (let i = 0; i < 14; i++) {
        const k = i / 13; linija(h * (.04 + k * .24), h * (.02 + .03 * Math.sin(k * Math.PI)), 3.4, 8, k * 2.2 + 1.3, s * .32);
        g.strokeStyle = i % 5 === 2 ? `rgba(216,190,134,${.14 + .14 * Math.sin(k * Math.PI)})` : `rgba(150,205,185,${.04 + .08 * Math.sin(k * Math.PI)})`; g.lineWidth = 1; g.stroke();
      }
      // trake (providne površine)
      for (let j = 0; j < 3; j++) {
        linija(h * (.66 + j * .1), h * (.05 + j * .015), 2.6 + j, 6 + j, j * 1.7, s * (.25 + j * .08), 14);
        g.lineTo(w + 12, h); g.lineTo(-12, h); g.closePath();
        const gr = g.createLinearGradient(0, h * .55, 0, h); gr.addColorStop(0, `rgba(33,134,107,${.10 - j * .02})`); gr.addColorStop(1, 'rgba(10,32,26,0)');
        g.fillStyle = gr; g.fill();
      }
      // glavni snop linija
      const N = 38;
      for (let i = 0; i < N; i++) {
        const k = i / (N - 1), zl = i % 7 === 3;
        linija(h * (.44 + k * .54), h * (.04 + .07 * Math.sin(k * Math.PI)), 4.6, 10.5, k * 2.6, s * .55);
        if (zl) { g.shadowColor = 'rgba(230,204,146,.8)'; g.shadowBlur = 8 }
        g.strokeStyle = zl ? `rgba(230,204,146,${.38 + .32 * Math.sin(k * Math.PI)})` : `rgba(150,205,185,${.05 + .16 * Math.sin(k * Math.PI)})`;
        g.lineWidth = zl ? 1.6 : 1; g.stroke(); g.shadowBlur = 0;
      }
      // zlatne čestice
      for (const p of cest) {
        if (!mirno) { p.y -= p.v * .016; if (p.y < -.02) { p.y = 1.02; p.x = Math.random() } }
        const a = .25 + .35 * (.5 + .5 * Math.sin(s * 1.6 + p.f));
        g.beginPath(); g.arc(p.x * w + Math.sin(s * .5 + p.f) * 6, p.y * h, p.r, 0, 6.283); g.fillStyle = `rgba(230,204,146,${a})`; g.fill();
      }
      if (!mirno) talasT = requestAnimationFrame(korak);
    };
    talasT = requestAnimationFrame(korak);
    if (faza === 'uvod') document.getElementById('uvod-kreni')?.focus();
  }
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && faza === 'uvod') C.kreni() });

  /* ---------- prijava / registracija / lozinka ---------- */
  let ekran = 'prijava', poruka = '', porukaTip = 'err';
  function vPrijava() {
    const inv = ekran === 'pozivnica';
    const msg = poruka ? `<div class="${porukaTip === 'ok' ? 'lg-ok' : 'err'}">${esc(poruka)}</div>` : '';
    const tabs = `<div class="lg-tabs"><button class="${ekran === 'prijava' ? 'on' : ''}" onclick="Cloud.ekran('prijava')">Prijava</button><button class="${ekran === 'agencija' || inv ? 'on' : ''}" onclick="Cloud.ekran('agencija')">Nova agencija</button></div>`;
    let telo;
    const vl = nacin === 'vlasnik' && ekran === 'prijava';
    if (ekran === 'prijava') telo = `${vl ? '<p class="lg-vl">Prijavite se emailom i lozinkom koje ste dobili od agencije. Videćete samo svoj apartman: rezervacije, kalendar, prihode i dokumenta.</p>' : ''}<form onsubmit="event.preventDefault();Cloud.prijava()"><input id="lg_m" type="email" autocomplete="email" placeholder="Email" required><input id="lg_p" type="password" autocomplete="current-password" placeholder="Lozinka" required>${msg}<button class="btn gold" type="submit">Prijava</button></form><button class="lg-link" onclick="Cloud.ekran('lozinka')">Zaboravljena lozinka?</button>`;
    else if (ekran === 'lozinka') telo = `<p>Upišite email naloga. Poslaćemo vam link za novu lozinku.</p><form onsubmit="event.preventDefault();Cloud.zaboravljena()"><input id="lg_m" type="email" autocomplete="email" placeholder="Email" required>${msg}<button class="btn gold" type="submit">Pošalji link</button></form><button class="lg-link" onclick="Cloud.ekran('prijava')">← Nazad na prijavu</button>`;
    else telo = `<p>${inv ? 'Upišite email i kod iz pozivnice koju ste dobili od agencije.' : '<b>Samo za otvaranje nove agencije.</b> Vlasnici, zaposleni i drugi administratori ne registruju se ovde – nalog im pravi agencija, a oni se samo prijave.'}</p>
      <form onsubmit="event.preventDefault();Cloud.registracija(${inv})">${inv ? '<input id="lg_k" placeholder="Kod pozivnice (iz poruke agencije)" required autocomplete="off" style="text-transform:uppercase">' : '<input id="lg_a" placeholder="Naziv agencije" required>'}<input id="lg_i" placeholder="Ime i prezime" required autocomplete="name"><input id="lg_m" type="email" autocomplete="email" placeholder="Email" required><input id="lg_p" type="password" autocomplete="new-password" placeholder="Lozinka (najmanje 8 znakova)" required><input id="lg_p2" type="password" autocomplete="new-password" placeholder="Ponovite lozinku" required>${msg}<button class="btn gold" type="submit">Registruj se</button></form>`;
    const nasl = ekran === 'lozinka' ? '<h3>Nova lozinka</h3>' : vl ? '<h3 class="lg-h">🏠 Prijava vlasnika</h3>' : tabs;
    return `<div class="login lg-tal"><canvas id="uvod-c" class="lg-c"></canvas>${C.bar()}<div class="brand"><img src="${LOGO}" alt="Zlatibor Property Management" class="lg-logo"><div class="t">RENT PRO <span>7</span></div><div class="s">ZLATIBOR PROPERTY MANAGEMENT</div><div class="q">Vaša nekretnina. Naša briga.</div></div>
      <div class="rc lg-card">${nasl}${telo}</div>
      <p class="sm lg-note">${vl ? 'Niste vlasnik? <button class="lg-link" onclick="Cloud.nacin(\'agencija\')">Prijava agencije</button>' : 'Vlasnici i zaposleni: email i lozinku dobijate od agencije – samo kliknite „Prijava". Svaki korisnik vidi samo podatke za koje ima pravo. <button class="lg-link" onclick="Cloud.nacin(\'vlasnik\')">Prijava vlasnika ›</button>'}</p>
      <button class="lg-link lg-pocetna" onclick="Cloud.pocetna()">← Početna</button></div>`;
  }
  C.nacin = n => { nacin = n; ekran = 'prijava'; poruka = ''; crtaj(); document.querySelector('.lg-card input')?.focus() };
  C.pocetna = () => { faza = 'uvod'; poruka = ''; crtaj() };
  C.ekran = e => { ekran = e; poruka = ''; crtaj(); document.querySelector('.lg-card input')?.focus() };   // odmah, da kursor ne „preskoči" dok korisnik kuca
  const P = id => (document.getElementById(id)?.value || '').trim();
  const javi = (m, tip = 'err') => {
    poruka = m; porukaTip = tip;
    const vr = {}; document.querySelectorAll('.lg-card input').forEach(i => { vr[i.id] = i.value });   // uneti podaci ostaju posle poruke
    crtaj();
    Object.keys(vr).forEach(id => { const i = document.getElementById(id); if (i) i.value = vr[id] });
  };
  C.prijava = async () => {
    if (Date.now() < zakljucanoDo) return javi(`Previše neuspešnih pokušaja. Pokušajte ponovo za ${Math.ceil((zakljucanoDo - Date.now()) / 1000)} s.`);
    const m = P('lg_m'), p = document.getElementById('lg_p').value;
    poruka = 'Prijavljujem…'; porukaTip = 'ok';
    const { data, error } = await sb.auth.signInWithPassword({ email: m, password: p });
    if (error) { neuspesnePrijave++; if (neuspesnePrijave >= 5) { zakljucanoDo = Date.now() + 60000 * Math.min(5, neuspesnePrijave - 4) } return javi(prevedi(error)) }
    neuspesnePrijave = 0; ses = data.session; aktivan(); faza = 'ucitavanje'; crtaj();
    let st; try { st = await pripremi() } catch (e) { faza = 'login'; return javi(prevedi(e)) }
    faza = st === 'ok' ? 'spremno' : st; ucitano = true; udji();
  };
  C.registracija = async inv => {
    const m = P('lg_m'), p = document.getElementById('lg_p').value, p2 = document.getElementById('lg_p2').value, ime = P('lg_i'), agn = inv ? '' : P('lg_a');
    if (p.length < 8) return javi('Lozinka mora imati najmanje 8 znakova.');
    if (p !== p2) return javi('Lozinke se ne poklapaju.');
    if (!inv && agn.length < 2) return javi('Upišite naziv agencije.');
    const kod = inv ? P('lg_k').toUpperCase() : '';
    if (inv && kod.length < 6) return javi('Upišite kod pozivnice iz poruke koju ste dobili od agencije.');
    const opt = { data: inv ? { ime, kod } : { ime, agencija: agn } };
    if (location.protocol.startsWith('http')) opt.emailRedirectTo = location.origin + location.pathname;
    const { data, error } = await sb.auth.signUp({ email: m, password: p, options: opt });
    if (error) return javi(prevedi(error));
    if (data.session) { ses = data.session; faza = 'ucitavanje'; crtaj(); let st; try { st = await pripremi() } catch (e) { faza = 'login'; return javi(prevedi(e)) } faza = st === 'ok' ? 'spremno' : st; ucitano = true; return udji() }
    ekran = 'prijava'; javi(`Poslali smo link za potvrdu na ${m}. Otvorite ga, pa se prijavite. Ako ne vidite poruku, pogledajte i „Spam".`, 'ok');
  };
  C.zaboravljena = async () => {
    const m = P('lg_m');
    const { error } = await sb.auth.resetPasswordForEmail(m, location.protocol.startsWith('http') ? { redirectTo: location.origin + location.pathname } : {});
    if (error) return javi(prevedi(error));
    javi(`Ako nalog postoji, link za novu lozinku je poslat na ${m}.`, 'ok');
  };
  function novaLozinka() {
    oporavak = false;
    modal('Postavite novu lozinku', `<div class="grid g2"><label class="f">Nova lozinka<input id="nl1" type="password" autocomplete="new-password"></label><label class="f">Ponovite lozinku<input id="nl2" type="password" autocomplete="new-password"></label></div>`, () => {
      const a = V('nl1'), b = V('nl2'); if (a.length < 8) return 'Lozinka mora imati najmanje 8 znakova.'; if (a !== b) return 'Lozinke se ne poklapaju.';
      sb.auth.updateUser({ password: a }).then(({ error }) => toast(error ? prevedi(error) : 'Lozinka je promenjena.'));
    }, { ok: 'Sačuvaj lozinku' });
  }
  C.promeniLozinku = novaLozinka;
  C.logout = async () => {
    try { await posalji() } catch (e) { }
    try { await pushOdjavi() } catch (e) { }
    try { if (kanal) sb.removeChannel(kanal) } catch (e) { }
    try { await sb.auth.signOut() } catch (e) { }
    try { if (prof) idbDel('rp7c_' + prof.id); sessionStorage.removeItem('rp7_u') } catch (e) { }
    ses = null; prof = null; ag = null; base.clear(); pend = new Set(); S = prazno();
    U.role = null; U.userId = null; U.ownerId = null; faza = 'login'; ekran = 'prijava'; poruka = ''; crtaj();
  };

  /* ---------- pozivnice (vlasnici i zaposleni) ---------- */
  const linkReg = () => (location.protocol.startsWith('http') ? location.origin + location.pathname : 'https://www.rentpro7.site.rs/');
  C.pozovi = async (email, ime, uloga, vlasnikId) => {
    if (!isAdmin()) return toast('Samo administrator agencije šalje pozivnice.');
    email = String(email || '').trim().toLowerCase();
    await sb.from('pozivnice').delete().eq('agencija_id', ag.id).ilike('email', email).eq('iskoriscena', false);
    const { data: pz, error } = await sb.from('pozivnice').insert({ agencija_id: ag.id, email, ime: ime || '', uloga, vlasnik_id: vlasnikId || null, kreirao: prof.id }).select('kod').single();
    if (error) { toast(navigator.onLine ? prevedi(error) : 'Pozivnica nije sačuvana – nema interneta. Pokušajte ponovo kad se veza vrati.'); return false }
    const l = linkReg(), txt = `Pozvani ste u RENT PRO 7 (${ag.naziv}). Otvorite ${l} → KRENI → Registracija → „Imam pozivnicu". Upišite email ${email} i kod pozivnice: ${pz.kod}`;
    setTimeout(() => modal('Pozivnica je sačuvana', `<p>Kod pozivnice: <b style="font-size:20px;letter-spacing:.12em">${esc(pz.kod)}</b></p><p>Pošaljite korisniku ovu poruku (Viber, SMS ili email). Kada se registruje emailom <b>${esc(email)}</b> i ovim kodom, automatski dobija ulogu <b>${esc(ULOGA_TXT[uloga])}</b>${vlasnikId ? ' i pristup svojim apartmanima' : ''}.</p><textarea id="poz_txt" class="inp" rows="4" style="width:100%">${esc(txt)}</textarea><p class="xs muted">Automatsko slanje emaila još nije povezano – poruku šaljete vi.</p>`, () => { }, { ok: 'U redu', extra: `<button class="btn" style="margin-right:auto" onclick="Cloud.kopiraj('poz_txt')">📋 Kopiraj poruku</button>` }), 50);
    return true;
  };
  C.kopiraj = id => { const e = document.getElementById(id); if (!e) return; e.select(); try { navigator.clipboard.writeText(e.value).then(() => toast('Kopirano.')) } catch (x) { document.execCommand('copy'); toast('Kopirano.') } };

  /* ---------- nalozi: admin pravi email + lozinku (serverska funkcija „nalozi") ---------- */
  C.novaLozinkaPredlog = () => { const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r = ''; const n = new Uint32Array(10); crypto.getRandomValues(n); n.forEach(x => r += a[x % a.length]); return r };
  async function funkcija(telo) {
    if (!navigator.onLine) throw new Error('Nema interneta – nalog se pravi kad se veza vrati.');
    const { data, error } = await sb.functions.invoke('nalozi', { body: telo });
    if (error) { let m = error.message; try { const j = await error.context.json(); m = j.greska || m } catch (e) { } throw new Error(m) }
    if (data && data.greska) throw new Error(data.greska);
    return data;
  }
  function porukaNaloga(ime, email, lozinka, uloga) {
    const l = linkReg(), txt = `Zdravo${ime ? ' ' + ime.split(' ')[0] : ''}, napravljen je vaš nalog u aplikaciji RENT PRO 7 (${ag.naziv}).\nOtvorite ${l} → KRENI → Prijava\nEmail: ${email}\nLozinka: ${lozinka}\nLozinku možete promeniti u aplikaciji.`;
    setTimeout(() => modal('Nalog je napravljen', `<p><b>${esc(ime || email)}</b> · ${esc(ULOGA_TXT[uloga])}</p><p>Pošaljite ovu poruku (Viber, SMS ili email):</p><textarea id="nal_txt" class="inp" rows="6" style="width:100%">${esc(txt)}</textarea>`, () => { }, { ok: 'U redu', extra: `<button class="btn" style="margin-right:auto" onclick="Cloud.kopiraj('nal_txt')">📋 Kopiraj poruku</button>` }), 60);
  }
  C.napraviNalog = async (email, ime, uloga, vlasnikId, lozinka) => {
    if (!isAdmin()) { toast('Samo administrator agencije pravi naloge.'); return false }
    try {
      await funkcija({ akcija: 'napravi', email, ime, uloga, vlasnik_id: vlasnikId || '', lozinka });
      log('Nalog napravljen', `${email} · ${ULOGA_TXT[uloga]}`); save(false);
      try { const { data: ku } = await sb.rpc('korisnici_agencije'); korisnici = ku || korisnici; postaviKorisnike() } catch (e) { }
      porukaNaloga(ime, email, lozinka, uloga); zaposleni(); return true;
    } catch (e) {
      if (/POSTOJI/.test(e.message)) toast('Nalog sa ovim emailom već postoji. Za novu lozinku: Podešavanja → Zaposleni i nalozi → Nova lozinka.');
      else toast('Nalog nije napravljen: ' + prevedi(e));
      return false;
    }
  };
  C.nalogVlasnika = async (ownerId, lozinka) => {
    await posalji();                       // vlasnik mora prvo biti sačuvan na serveru
    const o = O(ownerId); if (!o) return;
    return C.napraviNalog(o.email, o.name, 'vlasnik', o.id, lozinka);
  };
  C.nalogVlasnikaDijalog = async ownerId => {
    const o = O(ownerId); if (!o) return;
    let p = null; try { const r = await sb.from('profili').select('id,aktivan').ilike('email', o.email).maybeSingle(); p = r.data } catch (e) { }
    if (p) return C.novaLozinka(p.id, o.name, o.email, 'vlasnik');
    modal(`Nalog za prijavu · ${o.name}`, `<p class="sm">Email za prijavu: <b>${esc(o.email)}</b></p><label class="f">Lozinka (najmanje 8 znakova)<input id="nv_l" value="${C.novaLozinkaPredlog()}" autocomplete="off"></label><p class="xs muted">Vlasnik vidi samo svoje apartmane, rezervacije, prihode i obračune.</p>`, () => {
      const l = V('nv_l').trim(); if (l.length < 8) return 'Lozinka mora imati najmanje 8 znakova.';
      C.nalogVlasnika(o.id, l);
    }, { ok: 'Napravi nalog' });
  };
  C.novaLozinka = (id, ime, email, uloga) => modal(`Nova lozinka · ${ime || email}`, `<p class="sm">${esc(email || '')}</p><label class="f">Nova lozinka (najmanje 8 znakova)<input id="nl_l" value="${C.novaLozinkaPredlog()}" autocomplete="off"></label><p class="xs muted">Stara lozinka prestaje da važi odmah.</p>`, () => {
    const l = V('nl_l').trim(); if (l.length < 8) return 'Lozinka mora imati najmanje 8 znakova.';
    funkcija({ akcija: 'lozinka', id, lozinka: l }).then(() => { log('Nova lozinka postavljena', email || ime); save(false); setTimeout(() => modal('Lozinka je promenjena', `<p>Pošaljite korisniku:</p><textarea id="nl_txt" class="inp" rows="4" style="width:100%">${esc(`RENT PRO 7 – nova lozinka za ${email}: ${l}`)}</textarea>`, () => { }, { ok: 'U redu', extra: `<button class="btn" style="margin-right:auto" onclick="Cloud.kopiraj('nl_txt')">📋 Kopiraj</button>` }), 60) }).catch(e => toast(prevedi(e)));
  }, { ok: 'Postavi lozinku' });

  /* ---------- kartice u Podešavanjima ---------- */
  C.podKartice = () => {
    if (!isAdmin()) return '';
    return `<div class="card" id="cz-zap"><h3>👥 Zaposleni i nalozi</h3><div id="cz-zap-b" class="sm muted">Učitavam…</div><div class="row" style="margin-top:10px"><button class="btn pr" onclick="Cloud.noviZaposleni()">＋ Napravi nalog</button></div><p class="xs muted">Supruga / drugi administrator, clean servis i recepcija. Naloge za vlasnike pravite na strani Vlasnici (pri dodavanju vlasnika ili „🔑 Nalog za prijavu").</p></div>
      <div class="card" id="cz-bk"><h3>🛟 Rezervne kopije (backup)</h3><div id="cz-bk-b" class="sm muted">Učitavam…</div>
        <div class="row" style="margin-top:10px"><button class="btn pr" onclick="Cloud.backup()">Napravi backup sada</button><button class="btn" onclick="Cloud.izvozJson()">⬇ Izvoz JSON</button><button class="btn" onclick="Cloud.izvozCsvDijalog()">⬇ Izvoz CSV (Excel)</button></div>
        <p class="xs muted">Automatski backup svake noći oko 04:15 (čuva se 7 poslednjih). Povratak uvek prvo napravi sigurnosnu kopiju trenutnog stanja.</p></div>
      <div class="card" id="cz-uv"><h3>📥 Uvoz podataka</h3><p class="sm">Prenos postojećih podataka u cloud bez dupliranja zapisa.</p>
        <div class="row"><button class="btn" onclick="Cloud.uvozPregledac()">Iz ovog pregledača (demo verzija)</button><label class="btn">Iz JSON fajla<input type="file" accept=".json,application/json" style="display:none" onchange="Cloud.uvozFajl(this)"></label></div>
        <p class="xs muted">Uvoz u agenciju koja već ima podatke zahteva potvrdu zamene i pre toga automatski pravi backup.</p></div>
      <div class="card" id="cz-sis"><h3>🖥 Sistem i hosting</h3><div id="cz-sis-b" class="sm muted">Učitavam…</div></div>
      ${prof.super_admin ? `<div class="card" id="cz-sup" style="grid-column:1/-1"><h3>👑 Super administrator · agencije</h3><div id="cz-sup-b" class="sm muted">Učitavam…</div></div>` : ''}`;
  };
  C.podIntegracije = () => [['Supabase (baza, prijava, zaštita podataka)', 'Povezano', 'ok'], ['Cloudflare Pages (hosting, HTTPS)', 'Povezano', 'ok'], ['Email servis (pozivi, izveštaji)', 'Nije povezan – poruke šaljete ručno', 'off'], ['Mesečni obračun', 'Ručno pokretanje (Finansije)', 'off'], ['Booking / Airbnb', 'Ručni unos', 'off'], ['eTurista', 'Ručna evidencija', 'off'], ['SMART uređaji', 'Nije povezan', 'off']]
    .map(x => `<div class="li"><span class="sp">${x[0]}</span>${tag(x[1], x[2])}</div>`).join('');
  C.posleCrtanja = () => {
    if (!(U.role === 'admin' && U.view === 'podesavanja')) return;
    if (document.getElementById('cz-zap-b')?.dataset.on) return;
    ['cz-zap-b', 'cz-bk-b', 'cz-sis-b', 'cz-sup-b'].forEach(i => { const e = document.getElementById(i); if (e) e.dataset.on = '1' });
    zaposleni(); backupi(); sistem(); if (prof.super_admin) superAg();
  };
  async function zaposleni() {
    const el = document.getElementById('cz-zap-b'); if (!el) return;
    const [{ data: pr, error }, { data: pz }] = await Promise.all([sb.from('profili').select('*').order('kreirano'), sb.from('pozivnice').select('*').eq('iskoriscena', false).order('kreirano', { ascending: false })]);
    if (error) { el.innerHTML = `<span class="err">${esc(prevedi(error))}</span>`; return }
    el.innerHTML = `<div class="tw"><table><thead><tr><th>Ime</th><th>Uloga</th><th>Status</th><th></th></tr></thead><tbody>${(pr || []).map(p => `<tr><td class="sm"><b>${esc(p.ime || '—')}</b><br><span class="xs muted">${esc(p.email)}</span></td><td class="sm">${esc(ULOGA_TXT[p.uloga] || p.uloga)}${p.super_admin ? ' · 👑' : ''}</td><td>${p.aktivan ? tag('Aktivan', 'ok') : tag('Isključen', 'bad')}</td><td class="r nw">${p.id === prof.id ? '<span class="xs muted">vi</span>' : `<button class="btn sm" onclick="Cloud.izmeniNalog('${p.id}')">Izmeni</button> <button class="btn sm" onclick="Cloud.novaLozinka('${p.id}','${esc(p.ime || '')}','${esc(p.email)}')">🔑 Nova lozinka</button>`}</td></tr>`).join('')}</tbody></table></div>
      ${(pz || []).length ? `<h3 style="margin-top:12px;font-size:14px">Pozivnice na čekanju</h3>${pz.map(z => `<div class="li sm"><span class="sp">${esc(z.ime || '')} · ${esc(z.email)} · ${esc(ULOGA_TXT[z.uloga])} · kod <b>${esc(z.kod || '')}</b></span><button class="btn sm dan" onclick="Cloud.ponistiPoziv('${z.id}')">Poništi</button></div>`).join('')}` : ''}`;
    C._profili = pr || [];
  }
  C.noviZaposleni = () => modal('Napravi nalog', `<div class="grid g2"><label class="f">Ime i prezime<input id="nz_i"></label><label class="f">Email<input id="nz_m" type="email"></label><label class="f">Uloga<select id="nz_u"><option value="admin">Administrator agencije (npr. supruga)</option><option value="ciscenje">Clean servis</option><option value="recepcija">Recepcija / operativa</option></select></label><label class="f">Lozinka (najmanje 8 znakova)<input id="nz_l" value="${C.novaLozinkaPredlog()}" autocomplete="off"></label></div><p class="xs muted">Administrator vidi i menja sve. Clean servis vidi samo dodeljene naloge, bez finansija. Recepcija vidi dolaske, odlaske, ključeve i probleme.</p>`, () => {
    const i = V('nz_i').trim(), m = V('nz_m').trim(), l = V('nz_l').trim(); if (i.length < 2) return 'Unesite ime i prezime.'; if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return 'Unesite ispravan email.'; if (l.length < 8) return 'Lozinka mora imati najmanje 8 znakova.';
    C.napraviNalog(m, i, V('nz_u'), null, l);
  }, { ok: 'Napravi nalog' });
  C.izmeniNalog = id => {
    const p = (C._profili || []).find(x => x.id === id); if (!p) return;
    modal(`Nalog · ${p.ime || p.email}`, `<p class="sm">${esc(p.email)}</p><div class="grid g2"><label class="f">Ime i prezime<input id="in_i" value="${esc(p.ime || '')}"></label><label class="f">Uloga<select id="in_u">${['admin', 'ciscenje', 'recepcija', 'vlasnik'].map(u => `<option value="${u}" ${p.uloga === u ? 'selected' : ''}>${ULOGA_TXT[u]}</option>`).join('')}</select></label></div><label class="chk" style="margin-top:10px"><input type="checkbox" id="in_a" ${p.aktivan ? 'checked' : ''}><span class="sp">Nalog je aktivan (isključen korisnik ne može da uđe)</span></label>`, () => {
      const u = V('in_u'); if (u === 'vlasnik' && !p.vlasnik_id) return 'Ulogu vlasnika dobija se preko pozivnice sa strane Vlasnici (da bi nalog bio povezan sa apartmanima).';
      sb.from('profili').update({ ime: V('in_i').trim(), uloga: u, aktivan: document.getElementById('in_a').checked }).eq('id', id).then(({ error }) => { toast(error ? prevedi(error) : 'Nalog je sačuvan.'); log('Nalog korisnika izmenjen', `${p.email} · ${ULOGA_TXT[u]}`); save(false); zaposleni() });
    }, { ok: 'Sačuvaj' });
  };
  C.ponistiPoziv = id => modal('Poništi pozivnicu', '<p>Pozivnica više neće važiti.</p>', () => { sb.from('pozivnice').delete().eq('id', id).then(({ error }) => { toast(error ? prevedi(error) : 'Pozivnica poništena.'); zaposleni() }) }, { ok: 'Poništi' });

  async function backupi() {
    const el = document.getElementById('cz-bk-b'); if (!el) return;
    const { data, error } = await sb.from('backupi').select('id,napravljeno,napravio,vrsta,opis,broj_zapisa,velicina').order('napravljeno', { ascending: false }).limit(12);
    if (error) { el.innerHTML = `<span class="err">${esc(prevedi(error))}</span>`; return }
    const VR = { rucni: 'Ručni', automatski: 'Automatski', pre_vracanja: 'Sigurnosni', uvoz: 'Uvoz' };
    el.innerHTML = (data || []).length ? `<p class="sm">Poslednji uspešan backup: <b>${vreme(data[0].napravljeno)}</b></p><div class="tw" style="max-height:260px"><table><tbody>${data.map(b => `<tr><td class="xs nw">${vreme(b.napravljeno)}</td><td class="xs">${VR[b.vrsta] || b.vrsta}<br><span class="muted">${esc(b.opis || '')}</span></td><td class="xs r">${b.broj_zapisa} zap.<br>${MB(b.velicina)}</td><td class="r nw"><button class="btn sm" onclick="Cloud.proveriBackup(${b.id})">Proveri</button> <button class="btn sm" onclick="Cloud.preuzmiBackup(${b.id})">⬇</button> <button class="btn sm dan" onclick="Cloud.vratiBackup(${b.id})">Vrati</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="sm">Još nema rezervnih kopija.</p>';
  }
  C.backup = async () => {
    await posalji();
    const { data, error } = await sb.rpc('napravi_backup', { opis: 'Ručni backup' });
    if (error) return toast(prevedi(error));
    toast(`Backup napravljen: ${data.broj_zapisa} zapisa.`); log('Backup napravljen', `${data.broj_zapisa} zapisa`); save(false); backupi(); sistem();
  };
  C.proveriBackup = async id => {
    const { data, error } = await sb.rpc('proveri_backup', { bid: id });
    if (error) return toast(prevedi(error));
    modal('Provera rezervne kopije', `<p>${data.ispravan ? '✅ Kopija je ispravna – kontrolni zbir se poklapa.' : '❌ Kopija NIJE ispravna.'}</p><p class="sm">Zapisa: <b>${data.broj_zapisa}</b></p><div class="sm">${Object.entries(data.vrste || {}).map(([k, v]) => `${esc(k)}: ${v}`).join(' · ')}</div>`, () => { }, { ok: 'U redu' });
  };
  C.preuzmiBackup = async id => {
    const { data, error } = await sb.from('backupi').select('*').eq('id', id).single();
    if (error) return toast(prevedi(error));
    preuzmi(`RENT_PRO_7_backup_${data.napravljeno.slice(0, 10)}_${id}.json`, JSON.stringify({ format: 'rp7-backup', verzija: VERZIJA, agencija: ag.naziv, napravljeno: data.napravljeno, kontrola: data.kontrola, zapisi: data.podaci }, null, 1), 'application/json');
  };
  C.vratiBackup = id => modal('Povratak podataka iz backupa', `<p><b>Pažnja:</b> svi trenutni podaci agencije biće zamenjeni sadržajem ove rezervne kopije. Pre toga se automatski pravi sigurnosna kopija trenutnog stanja.</p><label class="f">Za potvrdu upišite VRATI<input id="vb_p" autocomplete="off"></label>`, () => {
    if (V('vb_p').trim() !== 'VRATI') return 'Upišite VRATI velikim slovima.';
    sb.rpc('vrati_backup', { bid: id, potvrda: 'VRATI' }).then(async ({ data, error }) => {
      if (error) return toast(prevedi(error));
      toast(`Vraćeno ${data.vraceno} zapisa. Sigurnosna kopija #${data.sigurnosna_kopija} je napravljena.`);
      await osvezi();
    });
  }, { ok: 'Vrati podatke' });
  async function osvezi() { const st = await ucitajSve(); if (st !== 'ok') { faza = st; crtaj(); return } postaviUlogu(); prijaviUzivo(); razlike(); traka(); render() }
  C.osvezi = osvezi;

  function preuzmi(ime, sadrzaj, tip) {
    const b = new Blob([sadrzaj], { type: tip }), a = document.createElement('a');
    a.href = URL.createObjectURL(b); a.download = ime; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1000);
  }
  C.izvozJson = () => {
    const z = [...zapisi().values()].map(r => ({ vrsta: r.vrsta, id: r.id, apt_id: r.apt_id, owner_id: r.owner_id, podaci: JSON.parse(ser(r.podaci)) }));
    preuzmi(`RENT_PRO_7_izvoz_${todayISO()}.json`, JSON.stringify({ format: 'rp7-backup', verzija: VERZIJA, agencija: ag.naziv, napravljeno: new Date().toISOString(), zapisi: z }, null, 1), 'application/json');
    log('Izvoz podataka (JSON)', `${z.length} zapisa`); save(false);
  };
  const CSV = {
    apts: ['Apartmani', a => ({ Sifra: a.code, Objekat: a.building, m2: a.m2, Kapacitet: a.cap, Vlasnik: O(a.ownerId)?.name || '', Status: a.status })],
    owners: ['Vlasnici', o => ({ Ime: o.name, Email: o.email, Telefon: o.phone, Racun: o.bank?.acct || '', Banka: o.bank?.bank || '', Aktivan: o.active ? 'da' : 'ne' })],
    bookings: ['Rezervacije', b => ({ Sifra: b.code, Apartman: A(b.aptId)?.code || '', Dolazak: b.from, Odlazak: b.to, Kanal: b.channel, Gost: b.guestName, Gostiju: b.guests, Cena_EUR: (b.price / 100).toFixed(2), Provizija_platforme_EUR: ((b.platformFee || 0) / 100).toFixed(2), Placeno_EUR: ((b.paid || 0) / 100).toFixed(2), Status: b.status, Tip: b.type })],
    expenses: ['Troskovi', e => ({ Datum: e.date, Apartman: A(e.aptId)?.code || '', Opis: e.desc, Iznos_EUR: (e.amount / 100).toFixed(2), Racun: e.receipt ? 'da' : 'ne', Status: e.status, Izvor: e.source })],
    statements: ['Obracuni', s => ({ Broj: s.no, Period: s.period, Apartman: A(s.aptId)?.code || '', Vlasnik: O(s.ownerId)?.name || '', Status: s.status, Za_isplatu_EUR: (s.snap.payable / 100).toFixed(2), Prihod_EUR: ((s.snap.gross + (s.snap.direct || 0)) / 100).toFixed(2), Naknada_agencije_EUR: (s.snap.agency / 100).toFixed(2) })],
    payouts: ['Isplate', p => ({ Datum: p.date, Obracun: S.statements.find(s => s.id === p.stmtId)?.no || '', Iznos_EUR: (p.amount / 100).toFixed(2), Isplatio: p.by })],
    wos: ['Radni_nalozi', w => ({ Datum: w.date, Vreme: w.time, Apartman: A(w.aptId)?.code || '', Vrsta: w.type, Status: w.status, Izvrsilac: S.users.find(u => u.id === w.workerId)?.name || '', Cena_EUR: ((w.price || 0) / 100).toFixed(2) })]
  };
  C.izvozCsvDijalog = () => modal('Izvoz tabele (CSV za Excel)', `<label class="f">Tabela<select id="cv_t">${Object.entries(CSV).map(([k, v]) => `<option value="${k}">${v[0].replace('_', ' ')}</option>`).join('')}</select></label><p class="xs muted">Fajl se otvara u Excelu (razdvojeno tačka-zarezom, srpska slova).</p>`, () => { izvozCsv(V('cv_t')) }, { ok: 'Preuzmi' });
  function izvozCsv(v) {
    const [ime, f] = CSV[v], rows = (S[v] || []).map(f); if (!rows.length) { toast('Tabela je prazna.'); return }
    const kol = Object.keys(rows[0]), q = x => { const s = String(x ?? ''); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s };
    preuzmi(`RENT_PRO_7_${ime}_${todayISO()}.csv`, '\ufeff' + [kol.join(';'), ...rows.map(r => kol.map(k => q(r[k])).join(';'))].join('\r\n'), 'text/csv;charset=utf-8');
    log('Izvoz tabele (CSV)', ime); save(false);
  }

  async function uveziS(novo, opis) {
    const staro = S; S = novo; dopuni(); poredaj();
    const z = [...zapisi().values()];      // sinhrono – S je odmah vraćen
    S = staro;
    toast('Pripremam uvoz…');
    try { await posaljiSlike(z.map(r => ({ r, j: '' }))) } catch (e) { return toast('Fotografije nisu poslate: ' + prevedi(e)) }
    const lista = z.map(r => ({ vrsta: r.vrsta, id: r.id, apt_id: r.apt_id, owner_id: r.owner_id, podaci: JSON.parse(ser(r.podaci)) }));
    await uveziZapise(lista, opis);
  }
  async function uveziZapise(lista, opis) {
    let { data, error } = await sb.rpc('uvezi_podatke', { zapisi_: lista, zameni: false });
    if (error && /VEC_POSTOJE/.test(error.message)) {
      modal('Agencija već ima podatke', `<p>${esc(prevedi(error))}</p><p>Uvoz će <b>zameniti</b> sve postojeće podatke. Pre toga se automatski pravi backup trenutnog stanja.</p><label class="f">Za potvrdu upišite ZAMENI<input id="uz_p" autocomplete="off"></label>`, () => {
        if (V('uz_p').trim() !== 'ZAMENI') return 'Upišite ZAMENI velikim slovima.';
        sb.rpc('uvezi_podatke', { zapisi_: lista, zameni: true }).then(async r => { if (r.error) return toast(prevedi(r.error)); toast(`Uvezeno ${r.data.uvezeno} zapisa (${opis}).`); await osvezi() });
      }, { ok: 'Zameni podatke' });
      return;
    }
    if (error) return toast(prevedi(error));
    toast(`Uvezeno ${data.uvezeno} zapisa (${opis}).`); await osvezi();
  }
  C.uvozPregledac = () => {
    let d = null; try { d = JSON.parse(localStorage.getItem('rentpro7_demo_v1') || 'null') } catch (e) { }
    if (!d || !Array.isArray(d.apts)) return toast('U ovom pregledaču nema podataka demo verzije (otvorite cloud verziju u istom pregledaču u kom ste koristili demo).');
    modal('Uvoz iz pregledača', `<p>Pronađeni podaci demo verzije: <b>${d.apts.length}</b> apartmana, <b>${(d.owners || []).length}</b> vlasnika, <b>${(d.bookings || []).length}</b> rezervacija.</p><p class="sm muted">Podaci se prenose bez izmena (isti obračuni, isti brojevi). Postojeći zapisi se ne dupliraju.</p>`, () => { uveziS(d, 'iz pregledača') }, { ok: 'Uvezi' });
  };
  C.uvozFajl = inp => {
    const f = inp.files[0]; inp.value = ''; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      let d; try { d = JSON.parse(r.result) } catch (e) { return toast('Fajl nije ispravan JSON.') }
      if (d && d.format === 'rp7-backup' && Array.isArray(d.zapisi)) modal('Uvoz iz backup fajla', `<p>${esc(d.agencija || '')} · ${esc(String(d.napravljeno || '').slice(0, 16).replace('T', ' '))} · <b>${d.zapisi.length}</b> zapisa</p>`, () => { uveziZapise(d.zapisi, 'iz fajla') }, { ok: 'Uvezi' });
      else if (d && Array.isArray(d.apts)) modal('Uvoz demo podataka iz fajla', `<p><b>${d.apts.length}</b> apartmana, <b>${(d.owners || []).length}</b> vlasnika.</p>`, () => { uveziS(d, 'iz fajla') }, { ok: 'Uvezi' });
      else toast('Fajl nije prepoznat kao RENT PRO 7 podaci.');
    };
    r.readAsText(f);
  };
  C.uvozDemo = () => modal('Demo podaci za probu', `<p>Učitava 30 izmišljenih apartmana i 24 vlasnika iz demo verzije, da biste probali sve funkcije.</p><p class="sm"><b>Ne koristite za prave podatke</b> – kasnije ih zamenite pravim uvozom ili povratkom backupa.</p>`, () => {
    const staro = S, su = U.role, uid = U.userId; let d;
    try { S = null; seed(); S.notifs = S.notifs || []; S.etg = {}; S.prep = {}; S.etAcc = {}; S.acc = {}; seedAcc(); zpSeed(); d = S }
    catch (e) { toast('Demo podaci nisu napravljeni: ' + e.message); return }
    finally { S = staro; U.role = su; U.userId = uid }
    d.audit = [{ ts: nowStamp(), user: userName(), role: 'admin', action: 'Demo podaci učitani', detail: '30 apartmana, 24 vlasnika. Brojevi su izmišljeni.' }];
    uveziS(d, 'demo podaci');
  }, { ok: 'Učitaj demo podatke' });

  async function sistem() {
    const el = document.getElementById('cz-sis-b'); if (!el) return;
    const { data: d, error } = await sb.rpc('sistem_info');
    if (error) { el.innerHTML = `<span class="err">${esc(prevedi(error))}</span>`; return }
    const proc = (x, max) => Math.round(x / max * 1000) / 10;
    const red = (lbl, x, max, opis) => { const p = proc(x, max), c = p >= 95 ? 'bad' : p >= 85 ? 'warn' : p >= 70 ? 'warn' : 'ok'; return `<div class="li sm"><span class="sp">${lbl}<br><span class="xs muted">${opis}</span></span><span class="r"><b>${MB(x)}</b> / ${MB(max)}<br>${tag(String(p).replace('.', ',') + '%', c)}${p >= 70 ? ` <span class="xs" style="color:var(--red)">${p >= 95 ? 'kritično – pređite na plaćeni paket' : p >= 85 ? 'blizu limita' : 'pratite rast'}</span>` : ''}</span></div>` };
    el.innerHTML = `${red('Baza podataka (ceo projekat)', d.baza_ukupno_bajta, LIMIT.baza, `vaši zapisi ${MB(d.agencija_zapisi_bajta)} · rezervne kopije ${MB(d.backupi_bajta)}`)}
      ${red('Prostor za fotografije i dokumente', d.fotografije_ukupno_bajta, LIMIT.fajlovi, `${d.fotografija} fajlova vaše agencije · ${MB(d.fotografije_bajta)}`)}
      <div class="li sm"><span class="sp">Aktivnih korisnika agencije</span><b>${d.korisnika_aktivnih}</b><span class="xs muted">&nbsp;· prijavljenih u 30 dana: ${d.prijava_30_dana}</span></div>
      <div class="li sm"><span class="sp">Apartmana · rezervacija · ukupno zapisa</span><b>${d.apartmana} · ${d.rezervacija} · ${d.zapisa}</b></div>
      <div class="li sm"><span class="sp">Sinhronizacija</span><span>${online ? tag('ONLINE', 'ok') : tag('OFFLINE', 'bad')} ${rtOk ? tag('uživo', 'ok') : tag('uživo: ne', 'off')} · ${pend.size} na čekanju · poslednja ${poslednjaSinh ? vreme(poslednjaSinh) : '—'}</span></div>
      <div class="li sm"><span class="sp">Poslednji backup · automatski</span><span>${vreme(d.poslednji_backup)} · ${vreme(d.poslednji_auto_backup)}</span></div>
      <div class="li sm"><span class="sp">Broj serverskih zahteva</span><span class="xs">nije dostupan preko besplatnog API-ja · <a href="https://supabase.com/dashboard/project/vuwnbdsyagtmtnduzjgp/reports/api-overview" target="_blank" rel="noopener">Supabase panel</a> · <a href="https://dash.cloudflare.com/" target="_blank" rel="noopener">Cloudflare panel</a></span></div>
      <div class="li sm"><span class="sp">Paket agencije</span>${tag(d.agencija.paket, 'info')}</div>
      <p class="xs muted">Besplatni limiti (Supabase Free): baza 500 MB, fajlovi 1 GB, 50.000 aktivnih korisnika mesečno, 5 GB prenosa. Upozorenja na 70%, 85% i 95%. Verzija aplikacije ${VERZIJA}.</p>`;
  }
  async function superAg() {
    const el = document.getElementById('cz-sup-b'); if (!el) return;
    const { data, error } = await sb.rpc('super_agencije');
    if (error) { el.innerHTML = `<span class="err">${esc(prevedi(error))}</span>`; return }
    C._ag = data;
    el.innerHTML = `<div class="tw"><table><thead><tr><th>Agencija</th><th>Korisnika</th><th>Apartmana</th><th>Rezervacija</th><th>Poslednja prijava</th><th>Paket</th><th>Status</th><th></th></tr></thead><tbody>${data.map(a => `<tr><td class="sm"><b>${esc(a.naziv)}</b><br><span class="xs muted">${esc(a.email || '')}</span></td><td class="sm">${a.korisnika}</td><td class="sm">${a.apartmana}</td><td class="sm">${a.rezervacija}</td><td class="xs">${vreme(a.poslednja_prijava)}</td><td class="sm">${esc(a.paket)}</td><td>${a.aktivna ? tag('Aktivna', 'ok') : tag('Isključena', 'bad')}</td><td class="r"><button class="btn sm" onclick="Cloud.superIzmeni('${a.id}')">Izmeni</button></td></tr>`).join('')}</tbody></table></div><p class="xs muted">Pretplate i naplata nisu aktivirane – paket je samo oznaka za buduće licence.</p>`;
  }
  C.superIzmeni = id => {
    const a = (C._ag || []).find(x => x.id === id); if (!a) return;
    modal(`Agencija · ${a.naziv}`, `<label class="f">Paket licence<select id="sa_p">${['DEMO', 'BASIC', 'PROFESSIONAL', 'BUSINESS', 'ENTERPRISE'].map(p => `<option ${p === a.paket ? 'selected' : ''}>${p}</option>`).join('')}</select></label><label class="chk" style="margin-top:10px"><input type="checkbox" id="sa_a" ${a.aktivna ? 'checked' : ''}><span class="sp">Agencija je aktivna (isključena agencija ne može da se prijavi)</span></label>`, () => {
      sb.rpc('super_postavi_agenciju', { aid: id, aktivna_: document.getElementById('sa_a').checked, paket_: V('sa_p') }).then(({ error }) => { toast(error ? prevedi(error) : 'Sačuvano.'); superAg() });
    }, { ok: 'Sačuvaj' });
  };

  /* ---------- instalacija aplikacije (PWA) ---------- */
  let instPrompt = null;
  const instalirana = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const iOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); instPrompt = e; document.querySelectorAll('.inst-b').forEach(b => b.hidden = false) });
  window.addEventListener('appinstalled', () => { instPrompt = null; document.querySelectorAll('.inst-b').forEach(b => b.hidden = true); toast('Aplikacija RENT PRO 7 je instalirana.') });
  const IKONA = (sz = 19) => `<svg class="ico ln" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 7.5v7M9 11.5l3 3 3-3M10.5 18.5h3"/></svg>`;
  C.dugmeInstal = vrsta => {
    if (instalirana()) return '';
    if (vrsta === 'ib') return `<button class="ib inst-b" onclick="Cloud.instaliraj()" title="Instaliraj aplikaciju" aria-label="Instaliraj aplikaciju">${IKONA(19)}</button>`;
    if (vrsta === 'side') return `<button class="inst-b inst-side" onclick="Cloud.instaliraj()"><span class="ic">${IKONA(19)}</span>Instaliraj aplikaciju</button>`;
    return `<button class="btn pr inst-b" onclick="Cloud.instaliraj()">${IKONA(18)} Instaliraj aplikaciju</button>`;
  };
  C.instalKartica = () => `<div class="card"><h3>📲 Aplikacija na telefonu i računaru</h3>${instalirana() ? '<p class="sm">✅ Aplikacija je instalirana na ovom uređaju.</p>' : `<p class="sm">Instalirajte RENT PRO 7 kao aplikaciju: ikonica na početnom ekranu, otvaranje preko celog ekrana, rad i bez interneta.</p>${C.dugmeInstal('btn')}`}<p class="xs muted" style="margin-top:8px">Isti link pošaljite vlasnicima i radnicima: <b>${esc(linkReg())}</b> – posle prijave i oni imaju dugme za instalaciju.</p></div>`;
  C.instaliraj = async () => {
    if (instPrompt) {
      instPrompt.prompt();
      const { outcome } = await instPrompt.userChoice.catch(() => ({ outcome: 'dismissed' }));
      if (outcome === 'accepted') instPrompt = null;
      return;
    }
    if (iOS()) return modal('Instalacija na iPhone / iPad', `<ol class="sm" style="padding-left:18px;line-height:1.9"><li>Otvorite <b>${esc(linkReg())}</b> u pregledaču <b>Safari</b>.</li><li>Dodirnite dugme <b>Deli</b> (kvadrat sa strelicom nagore, dole na ekranu).</li><li>Izaberite <b>„Dodaj na početni ekran"</b> (Add to Home Screen).</li><li>Dodirnite <b>Dodaj</b> – ikonica RENT PRO 7 je na početnom ekranu.</li></ol>`, () => { }, { ok: 'Razumem' });
    modal('Instalacija aplikacije', `<p class="sm">Pregledač još nije ponudio automatsku instalaciju (to se desi posle nekoliko sekundi na sajtu, samo u Chrome-u, Edge-u i Samsung Internetu). Instalirajte ručno:</p><ul class="sm" style="padding-left:18px;line-height:1.9"><li><b>Android (Chrome):</b> meni ⋮ gore desno → <b>„Instaliraj aplikaciju"</b> ili <b>„Dodaj na početni ekran"</b>.</li><li><b>Računar (Chrome / Edge):</b> ikonica <b>⊕ Instaliraj</b> desno u adresnoj traci, ili meni ⋮ → <b>„Instaliraj RENT PRO 7"</b>.</li><li><b>iPhone:</b> Safari → Deli → „Dodaj na početni ekran".</li></ul>`, () => { }, { ok: 'Razumem' });
  };

  /* ---------- test pristup ---------- */
  C._stanje = () => ({ faza, online, pend: pend.size, base: base.size, rtOk, greska, prof });
  C._posalji = posalji;
})();
