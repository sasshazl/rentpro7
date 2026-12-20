/* Test zamena za Supabase klijent (samo za automatske testove u pregledaču).
   Ponaša se kao prava baza: ista pravila pristupa po ulogama, verzije zapisa,
   zaštita od preklapanja rezervacija, backup, realtime između kartica.
   Stanje se čuva u localStorage ('__fakedb'), deli se između kartica istog pregledača. */
(function () {
  const KEY = '__fakedb';
  const BK = window.__bk = {};   // sadržaj backupa samo u memoriji test kartice (limit localStorage-a)
  const load = () => JSON.parse(localStorage.getItem(KEY) || 'null') || { users: [], profili: [], agencije: [], pozivnice: [], zapisi: [], backupi: [], prijave: [], fajlovi: {}, seq: 1 };
  const save = db => localStorage.setItem(KEY, JSON.stringify(db));
  const uuid = () => 'u' + Math.random().toString(16).slice(2, 10) + Date.now().toString(16);
  const bc = new BroadcastChannel('fake-rt');
  const listeners = [];
  bc.onmessage = e => listeners.forEach(f => f(e.data));
  const net = () => { if (!navigator.onLine) throw new TypeError('Failed to fetch') };
  let session = JSON.parse(sessionStorage.getItem('__fakeses') || 'null');   // svaka kartica = poseban uređaj
  const authCbs = [];
  const setSes = s => { session = s; if (s) sessionStorage.setItem('__fakeses', JSON.stringify(s)); else sessionStorage.removeItem('__fakeses') };

  function me(db) { if (!session) return null; const p = db.profili.find(x => x.id === session.user.id); if (!p || !p.aktivan) return null; const a = db.agencije.find(x => x.id === p.agencija_id); if (!a || !a.aktivna) return null; return p }
  function mojVlasnik(db, p) { if (!p || p.uloga !== 'vlasnik') return null; const o = db.zapisi.find(z => z.agencija_id === p.agencija_id && z.vrsta === 'owners' && z.id === p.vlasnik_id); if (!o || o.podaci.active === false) return null; return p.vlasnik_id }
  function mojiApt(db, p) { const v = mojVlasnik(db, p); return db.zapisi.filter(z => z.agencija_id === p.agencija_id && z.vrsta === 'apts' && v && z.owner_id === v).map(z => z.id) }
  const OS = ['stanje', 'apts', 'bookings', 'wos', 'incidents', 'devices', 'notifs', 'keys', 'prep', 'acc'];
  const VL = ['owners', 'apts', 'contracts', 'bookings', 'wos', 'expenses', 'statements', 'payouts', 'requests', 'incidents', 'devices', 'notifs', 'zap', 'keys', 'etg', 'prep', 'etAcc', 'acc'];
  function vidi(db, p, z) {
    if (!p || z.agencija_id !== p.agencija_id) return false;
    if (['etg', 'etAcc'].includes(z.vrsta) && p.uloga !== 'vlasnik') return false;
    if (p.uloga === 'admin') return true;
    if (p.uloga === 'recepcija' && z.vrsta === 'wocene') return true;
    if (['ciscenje', 'recepcija'].includes(p.uloga)) return OS.includes(z.vrsta);
    if (p.uloga === 'vlasnik') { if (z.vrsta === 'stanje') return true; if (!VL.includes(z.vrsta)) return false; const v = mojVlasnik(db, p); return (z.owner_id && z.owner_id === v) || mojiApt(db, p).includes(z.apt_id) }
    return false;
  }
  function smeUpis(db, p, z, op) {
    if (!p || z.agencija_id !== p.agencija_id) return false;
    if (p.uloga === 'admin') return true;
    const svoje = () => { const v = mojVlasnik(db, p); return (z.owner_id && z.owner_id === v) || mojiApt(db, p).includes(z.apt_id) };
    if (p.uloga === 'recepcija' && z.vrsta === 'wocene' && op !== 'delete') return true;
    if (['ciscenje', 'recepcija'].includes(p.uloga)) return op === 'insert' ? ['wos', 'incidents', 'notifs', 'audit', 'expenses', 'keys', 'prep'].includes(z.vrsta) : op === 'update' ? ['wos', 'incidents', 'notifs', 'bookings', 'keys', 'prep'].includes(z.vrsta) : false;
    if (p.uloga === 'vlasnik') return op === 'insert' ? (z.vrsta === 'audit' || (['requests', 'etg', 'etAcc', 'notifs'].includes(z.vrsta) && svoje())) : op === 'update' ? (['requests', 'etg', 'etAcc', 'notifs', 'bookings', 'expenses'].includes(z.vrsta) && svoje()) : false;
    return false;
  }
  function pravila(db, p, n, o) {
    const strip = (x, ks) => { const c = Object.assign({}, x); ks.forEach(k => delete c[k]); return JSON.stringify(c) };
    if (o && p.uloga !== 'admin') {
      const dozv = ['ciscenje', 'recepcija'].includes(p.uloga) ? (n.vrsta === 'bookings' ? ['status', 'etur', 'note'] : null) : p.uloga === 'vlasnik' ? (n.vrsta === 'bookings' ? ['etur'] : n.vrsta === 'expenses' ? ['status', 'ownerDecision'] : null) : null;
      if (dozv && strip(n.podaci, dozv) !== strip(o.podaci, dozv)) throw new Error('ZABRANJENO: nemate pravo da menjate ova polja (' + n.vrsta + ')');
      if ((n.apt_id || null) !== (o.apt_id || null) || (n.owner_id || null) !== (o.owner_id || null)) throw new Error('ZABRANJENO: apartman i vlasnik zapisa se ne menjaju');
    }
    if (!o && ['ciscenje', 'recepcija'].includes(p.uloga) && n.vrsta === 'expenses' && n.podaci.source !== 'clean') throw new Error('ZABRANJENO: osoblje upisuje samo troškove čišćenja');
    const akt = ['potvrdjena', 'prijavljen', 'odjavljen'];
    if (n.vrsta === 'bookings' && akt.includes(n.podaci.status)) {
      const s = db.zapisi.find(z => z.agencija_id === n.agencija_id && z.vrsta === 'bookings' && z.id !== n.id && z.podaci.aptId === n.podaci.aptId && akt.includes(z.podaci.status) && z.podaci.from < n.podaci.to && n.podaci.from < z.podaci.to);
      if (s) throw new Error(`PREKLAPANJE: apartman je već rezervisan (${s.podaci.code} · ${s.podaci.from} – ${s.podaci.to})`);
    }
  }
  const emit = (eventType, row, old) => { const m = { eventType, new: row || {}, old: old || {} }; bc.postMessage(m); setTimeout(() => listeners.forEach(f => f(m)), 0) };

  function query(table) {
    const st = { table, f: [], ord: [], rng: null, op: 'select', single: null, vals: null };
    const exec = async () => {
      net(); const db = load(); const p = me(db);
      let rows;
      if (table === 'zapisi') rows = db.zapisi.filter(z => vidi(db, p, z));
      else if (table === 'profili') rows = db.profili.filter(x => session && (x.id === session.user.id || (p && p.uloga === 'admin' && x.agencija_id === p.agencija_id)));
      else if (table === 'agencije') rows = db.agencije.filter(x => p && x.id === p.agencija_id);
      else if (table === 'pozivnice') rows = db.pozivnice.filter(x => p && p.uloga === 'admin' && x.agencija_id === p.agencija_id);
      else if (table === 'backupi') rows = db.backupi.filter(x => p && p.uloga === 'admin' && x.agencija_id === p.agencija_id);
      else if (table === 'prijave') rows = db.prijave;
      else rows = [];
      if (st.op === 'insert') {
        const vals = Array.isArray(st.vals) ? st.vals : [st.vals];
        for (const v of vals) {
          if (table === 'pozivnice') { if (!p || p.uloga !== 'admin') return { data: null, error: { message: 'permission denied' } }; const z = Object.assign({ id: uuid(), iskoriscena: false, kreirano: new Date().toISOString(), kod: Math.random().toString(36).slice(2, 10).toUpperCase() }, v); db.pozivnice.push(z); save(db); return { data: st.single ? { kod: z.kod } : null, error: null } }
          if (table === 'prijave') db.prijave.push(Object.assign({ korisnik: session?.user.id, vreme: new Date().toISOString() }, v));
        }
        save(db); return { data: null, error: null };
      }
      const pass = r => st.f.every(([k, op, v]) => op === 'eq' ? String(r[k]) === String(v) : op === 'in' ? v.includes(r[k]) : op === 'gt' ? r[k] > v : op === 'ilike' ? String(r[k]).toLowerCase() === String(v).toLowerCase() : true);
      rows = rows.filter(pass);
      if (st.op === 'update') {
        if (table === 'profili') rows.forEach(r => { if (r.id === session.user.id && (st.vals.uloga && st.vals.uloga !== r.uloga || st.vals.aktivan === false)) return; Object.assign(r, st.vals) });
        save(db); return { data: null, error: null };
      }
      if (st.op === 'delete') {
        const ids = new Set(rows.map(r => r.id)); db[table] = db[table].filter(r => !ids.has(r.id)); save(db); return { data: null, error: null };
      }
      st.ord.forEach(([k, asc]) => rows.sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (asc ? 1 : -1)));
      if (st.rng) rows = rows.slice(st.rng[0], st.rng[1] + 1);
      rows = JSON.parse(JSON.stringify(rows));
      if (st.single) { if (!rows.length && st.single === 'one') return { data: null, error: { message: 'no rows' } }; return { data: rows[0] || null, error: null } }
      return { data: rows, error: null };
    };
    const q = {
      select() { return q }, eq(k, v) { st.f.push([k, 'eq', v]); return q }, in(k, v) { st.f.push([k, 'in', v]); return q }, gt(k, v) { st.f.push([k, 'gt', v]); return q }, ilike(k, v) { st.f.push([k, 'ilike', v]); return q },
      order(k, o) { st.ord.unshift([k, !(o && o.ascending === false)]); return q }, range(a, b) { st.rng = [a, b]; return q }, limit(n) { st.rng = [0, n - 1]; return q },
      maybeSingle() { st.single = 'maybe'; return q }, single() { st.single = 'one'; return q },
      insert(v) { st.op = 'insert'; st.vals = v; return q }, update(v) { st.op = 'update'; st.vals = v; return q }, delete() { st.op = 'delete'; return q },
      then(ok, no) { return navigator.locks.request('fakedb', () => exec()).catch(e => ({ data: null, error: e })).then(ok, no) }
    };
    return q;
  }
  function backup(db, ag, vrsta, opis, ko) {
    const z = db.zapisi.filter(x => x.agencija_id === ag).map(x => ({ vrsta: x.vrsta, id: x.id, apt_id: x.apt_id, owner_id: x.owner_id, podaci: x.podaci }));
    const s = JSON.stringify(z); const b = { id: db.seq++, agencija_id: ag, napravljeno: new Date().toISOString(), napravio: ko, vrsta, opis, broj_zapisa: z.length, velicina: s.length, kontrola: String(s.length) };
    BK[b.id] = z; db.backupi.push(b); return Object.assign({ podaci: z }, b);
  }
  function rpc(name, a) { return navigator.locks.request('fakedb', () => rpc0(name, a)) }
  async function rpc0(name, a) {
    net(); const db = load(); const p = me(db);
    const err = m => ({ data: null, error: { message: m } });
    if (name === 'korisnici_agencije') return { data: p ? db.profili.filter(x => x.agencija_id === p.agencija_id && (p.uloga === 'admin' || ['admin', 'ciscenje', 'recepcija'].includes(x.uloga) || x.id === p.id)).map(x => ({ id: x.id, ime: x.ime, uloga: x.uloga, vlasnik_id: x.vlasnik_id, aktivan: x.aktivan })) : [], error: null };
    if (!p) return err('NEMA_PRISTUPA');
    if (name === 'sacuvaj_zapise') {
      const rez = [];
      for (const c of a.promene) {
        const ex = db.zapisi.find(z => z.agencija_id === p.agencija_id && z.vrsta === c.vrsta && z.id === c.id);
        try {
          if (c.obrisi) { if (ex && p.uloga === 'admin' && (!c.verzija || ex.verzija === c.verzija)) { db.zapisi.splice(db.zapisi.indexOf(ex), 1); emit('DELETE', null, ex); rez.push({ vrsta: c.vrsta, id: c.id, status: 'ok' }) } else rez.push({ vrsta: c.vrsta, id: c.id, status: 'nema' }); continue }
          const n = { agencija_id: p.agencija_id, vrsta: c.vrsta, id: c.id, apt_id: c.apt_id || null, owner_id: c.owner_id || null, podaci: c.podaci, izmenio: p.id };
          if (!c.verzija) {
            if (ex) { rez.push({ vrsta: c.vrsta, id: c.id, status: 'sukob' }); continue }
            if (!smeUpis(db, p, n, 'insert')) throw new Error('new row violates row-level security policy');
            pravila(db, p, n, null); n.verzija = 1; n.izmenjeno = new Date().toISOString(); db.zapisi.push(n); emit('INSERT', n); rez.push({ vrsta: c.vrsta, id: c.id, status: 'ok', verzija: 1 });
          } else {
            if (!ex || !vidi(db, p, ex) || !smeUpis(db, p, ex, 'update') || ex.verzija !== c.verzija) { rez.push({ vrsta: c.vrsta, id: c.id, status: 'sukob' }); continue }
            pravila(db, p, n, ex); n.verzija = ex.verzija + 1; n.izmenjeno = new Date().toISOString(); Object.assign(ex, n); emit('UPDATE', ex); rez.push({ vrsta: c.vrsta, id: c.id, status: 'ok', verzija: n.verzija });
          }
        } catch (e) { rez.push({ vrsta: c.vrsta, id: c.id, status: 'greska', poruka: e.message }) }
      }
      save(db); return { data: rez, error: null };
    }
    if (p.uloga !== 'admin' && !['super_agencije', 'super_postavi_agenciju'].includes(name)) return err('NEMA_PRISTUPA');
    if (name === 'napravi_backup') { const b = backup(db, p.agencija_id, 'rucni', a.opis, p.ime); save(db); return { data: { id: b.id, napravljeno: b.napravljeno, broj_zapisa: b.broj_zapisa, velicina: b.velicina }, error: null } }
    if (name === 'proveri_backup') { const b = Object.assign({ podaci: BK[a.bid] }, db.backupi.find(x => x.id === a.bid)); const v = {}; b.podaci.forEach(z => v[z.vrsta] = (v[z.vrsta] || 0) + 1); return { data: { ispravan: JSON.stringify(b.podaci).length === b.velicina, broj_zapisa: b.podaci.length, vrste: v }, error: null } }
    if (name === 'vrati_backup') { if (a.potvrda !== 'VRATI') return err('Potrebna je potvrda'); const b = Object.assign({ podaci: BK[a.bid] }, db.backupi.find(x => x.id === a.bid && x.agencija_id === p.agencija_id)); const s = backup(db, p.agencija_id, 'pre_vracanja', 'pre vraćanja', p.ime); db.zapisi = db.zapisi.filter(z => z.agencija_id !== p.agencija_id).concat(b.podaci.map(z => Object.assign({ agencija_id: p.agencija_id, verzija: 1, izmenjeno: new Date().toISOString() }, z))); save(db); return { data: { vraceno: b.broj_zapisa, sigurnosna_kopija: s.id }, error: null } }
    if (name === 'uvezi_podatke') { const ima = db.zapisi.filter(z => z.agencija_id === p.agencija_id && z.vrsta !== 'stanje').length; if (ima && !a.zameni) return err('VEC_POSTOJE_PODACI: agencija već ima ' + ima + ' zapisa'); backup(db, p.agencija_id, 'pre_vracanja', 'pre uvoza', p.ime); db.zapisi = db.zapisi.filter(z => z.agencija_id !== p.agencija_id).concat(a.zapisi_.map(z => Object.assign({ agencija_id: p.agencija_id, verzija: 1, izmenjeno: new Date().toISOString() }, z))); save(db); return { data: { uvezeno: a.zapisi_.length, sigurnosna_kopija: 0 }, error: null } }
    if (name === 'sistem_info') { const z = db.zapisi.filter(x => x.agencija_id === p.agencija_id); return { data: { baza_ukupno_bajta: JSON.stringify(db).length, agencija_zapisi_bajta: JSON.stringify(z).length, backupi_bajta: 0, fotografije_bajta: 0, fotografije_ukupno_bajta: 0, fotografija: Object.keys(db.fajlovi).length, korisnika_aktivnih: db.profili.filter(x => x.agencija_id === p.agencija_id && x.aktivan).length, prijava_30_dana: 1, apartmana: z.filter(x => x.vrsta === 'apts').length, rezervacija: z.filter(x => x.vrsta === 'bookings').length, zapisa: z.length, poslednji_backup: (db.backupi.filter(b => b.agencija_id === p.agencija_id).pop() || {}).napravljeno, poslednji_auto_backup: null, agencija: { naziv: 'x', paket: 'DEMO', aktivna: true } }, error: null } }
    if (name === 'super_agencije') { if (!p.super_admin) return err('NEMA_PRISTUPA'); return { data: db.agencije.map(a => ({ id: a.id, naziv: a.naziv, email: a.email, paket: a.paket, aktivna: a.aktivna, korisnika: db.profili.filter(x => x.agencija_id === a.id).length, apartmana: 0, rezervacija: 0 })), error: null } }
    if (name === 'super_postavi_agenciju') { if (!p.super_admin) return err('NEMA_PRISTUPA'); const x = db.agencije.find(a => a.id === a.aid); return { data: null, error: null } }
    if (name === 'push_prijavi') { const db = load(), p = me(db); if (!p) return err('ZABRANJENO'); db.push = (db.push || []).filter(x => x.endpoint !== a.endpoint_); db.push.push({ endpoint: a.endpoint_, user_id: p.id }); save(db); return { data: null, error: null } }
    if (name === 'push_odjavi') { const db = load(), p = me(db); db.push = (db.push || []).filter(x => !(x.endpoint === a.endpoint_ && p && x.user_id === p.id)); save(db); return { data: null, error: null } }
    return err('nepoznata funkcija ' + name);
  }
  const auth = {
    async getSession() { return { data: { session } } },
    onAuthStateChange(cb) { authCbs.push(cb); return { data: { subscription: { unsubscribe() { } } } } },
    signInWithPassword(x) { return navigator.locks.request('fakedb', () => this['_signInWithPassword'](x)) },
    async _signInWithPassword({ email, password }) {
      net(); const db = load(); const u = db.users.find(x => x.email.toLowerCase() === email.toLowerCase() && x.password === password);
      if (!u) return { data: {}, error: { message: 'Invalid login credentials' } };
      const s = { access_token: 't', user: { id: u.id, email: u.email } }; setSes(s); authCbs.forEach(f => f('SIGNED_IN', s)); return { data: { session: s }, error: null };
    },
    signUp(x) { return navigator.locks.request('fakedb', () => this['_signUp'](x)) },
    async _signUp({ email, password, options }) {
      net(); const db = load(); if (db.users.find(x => x.email.toLowerCase() === email.toLowerCase())) return { data: {}, error: { message: 'User already registered' } };
      const id = uuid(); db.users.push({ id, email, password });
      const meta = options?.data || {}; const inv = meta.kod ? db.pozivnice.filter(x => x.email.toLowerCase() === email.toLowerCase() && !x.iskoriscena && x.kod === String(meta.kod).toUpperCase()).pop() : null;
      if (meta.kod && !inv) { db.users.pop(); return { data: {}, error: { message: 'Database error saving new user' } } }
      if (inv) { db.profili.push({ id, agencija_id: inv.agencija_id, ime: meta.ime || inv.ime, email, uloga: inv.uloga, vlasnik_id: inv.vlasnik_id, aktivan: true, super_admin: false, kreirano: new Date().toISOString() }); inv.iskoriscena = true }
      else { const ag = { id: uuid(), naziv: meta.agencija || 'Moja agencija', email, aktivna: true, paket: 'DEMO' }; db.agencije.push(ag); db.profili.push({ id, agencija_id: ag.id, ime: meta.ime || '', email, uloga: 'admin', aktivan: true, super_admin: email.startsWith('super'), kreirano: new Date().toISOString() }) }
      save(db); const s = { access_token: 't', user: { id, email } }; setSes(s); return { data: { session: s, user: s.user }, error: null };
    },
    async signOut() { setSes(null); authCbs.forEach(f => f('SIGNED_OUT', null)); return { error: null } },
    async resetPasswordForEmail() { net(); return { error: null } },
    async updateUser() { net(); return { error: null } }
  };
  const storage = {
    from() {
      return {
        async upload(path, blob) { net(); const db = load(); db.fajlovi[path] = blob.size || 1; save(db); return { data: { path }, error: null } },
        async createSignedUrls(paths) { net(); return { data: paths.map(p => ({ path: p, signedUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=#' + p })), error: null } },
        async createSignedUrl(p) { net(); return { data: { signedUrl: 'about:blank#' + p }, error: null } }
      };
    }
  };
  const functions = {
    invoke(name, { body }) {
      return navigator.locks.request('fakedb', async () => {
        net(); const db = load(); const p = me(db);
        const greska = (m, st = 400) => ({ data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { json: async () => ({ greska: m }) } } });
        if (!p || p.uloga !== 'admin') return greska('NEMA_PRISTUPA', 403);
        if (body.akcija === 'napravi') {
          const email = String(body.email).toLowerCase();
          if (body.lozinka.length < 8) return greska('Lozinka mora imati najmanje 8 znakova.');
          if (db.users.find(u => u.email === email)) return greska('POSTOJI: nalog sa ovim emailom već postoji.', 409);
          if (body.uloga === 'vlasnik' && !db.zapisi.find(z => z.agencija_id === p.agencija_id && z.vrsta === 'owners' && z.id === body.vlasnik_id)) return greska('Vlasnik ne postoji u vašoj agenciji.');
          const id = uuid(); db.users.push({ id, email, password: body.lozinka });
          db.profili.push({ id, agencija_id: p.agencija_id, ime: body.ime || '', email, uloga: body.uloga, vlasnik_id: body.vlasnik_id || null, aktivan: true, super_admin: false, kreirano: new Date().toISOString() });
          save(db); return { data: { ok: true, id }, error: null };
        }
        if (body.akcija === 'lozinka') {
          const t = db.profili.find(x => x.id === body.id); if (!t || t.agencija_id !== p.agencija_id) return greska('Korisnik nije u vašoj agenciji.', 404);
          db.users.find(u => u.id === t.id).password = body.lozinka; save(db); return { data: { ok: true }, error: null };
        }
        return greska('Nepoznata akcija.');
      });
    }
  };
  window.__rp7Client = {
    auth, rpc, from: query, storage, functions,
    channel() { const ch = { on(_, __, cb) { ch.cb = cb; return ch }, subscribe(s) { listeners.push(m => { if (!ch.cb) return; if (m.new && m.new.vrsta) { const db = load(), p = me(db); if (!p || !vidi(db, p, m.new)) return } ch.cb(m) }); setTimeout(() => s && s('SUBSCRIBED'), 10); return ch } }; return ch },
    removeChannel() { }
  };
})();
