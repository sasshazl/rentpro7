// Moj Novčanik – nalozi i šifrovana sigurnosna kopija (Cloudflare Worker + D1)
// Server nikad ne vidi lozinku ni podatke: telefon šalje samo izvedeni ključ za prijavu i šifrovane podatke.
const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
async function sha(s) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(s))); }
// Ključ za prijavu (ak) telefon već izvodi sa 310.000 PBKDF2 iteracija i ima 256 bita – ovde je dovoljan heš sa solju (štedi CPU na besplatnom planu).
async function slowHash(secret, salt) { return sha('mn1|' + salt + '|' + secret); }
function same(a, b) { a = String(a || ''); b = String(b || ''); if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
const okEmail = e => typeof e === 'string' && e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const okKey = k => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k);
const okBlobKey = k => typeof k === 'string' && /^(state|p:[a-z0-9_-]{4,60})$/i.test(k);
const MAXB = 1600000; // ~1,6 MB po zapisu (base64)
const QUOTA = 300 * 1024 * 1024; // 300 MB po nalogu
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, ah TEXT NOT NULL, salt TEXT NOT NULL, rh TEXT NOT NULL, rsalt TEXT NOT NULL, wkp TEXT NOT NULL, wkr TEXT NOT NULL, created INTEGER NOT NULL, fails INTEGER NOT NULL DEFAULT 0, lock INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS sessions(th TEXT PRIMARY KEY, uid TEXT NOT NULL, dev TEXT, created INTEGER NOT NULL, last INTEGER NOT NULL, exp INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS s_uid ON sessions(uid)',
  'CREATE TABLE IF NOT EXISTS blobs(uid TEXT NOT NULL, k TEXT NOT NULL, ver INTEGER NOT NULL, size INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY(uid, k))',
  'CREATE TABLE IF NOT EXISTS resets(th TEXT PRIMARY KEY, uid TEXT NOT NULL, exp INTEGER NOT NULL)'
];
let ready = false;
async function init(db) { if (ready) return; for (const q of SCHEMA) await db.prepare(q).run(); ready = true; }
async function newSession(db, uid, dev, remember) {
  const tok = rnd(32), now = Date.now();
  await db.prepare('INSERT INTO sessions(th,uid,dev,created,last,exp) VALUES(?,?,?,?,?,?)').bind(await sha(tok), uid, String(dev || '').slice(0, 80), now, now, now + (remember ? 400 : 1) * 864e5).run();
  return tok;
}
async function auth(db, req) {
  const h = req.headers.get('Authorization') || ''; const m = h.match(/^Bearer ([0-9a-f]{64})$/); if (!m) return null;
  const th = await sha(m[1]); const s = await db.prepare('SELECT * FROM sessions WHERE th=?').bind(th).first();
  if (!s || s.exp < Date.now()) { if (s) await db.prepare('DELETE FROM sessions WHERE th=?').bind(th).run(); return null; }
  if (Date.now() - s.last > 36e5) await db.prepare('UPDATE sessions SET last=? WHERE th=?').bind(Date.now(), th).run();
  return Object.assign(s, { th });
}
async function used(db, uid) { const r = await db.prepare('SELECT COALESCE(SUM(size),0) AS n, COUNT(*) AS c FROM blobs WHERE uid=?').bind(uid).first(); return { bytes: r.n, count: r.c }; }

export async function handle(req, env) {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Access-Control-Max-Age': '86400' };
  const J = (o, s) => new Response(JSON.stringify(o), { status: s || 200, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors) });
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return J({ ok: true, service: 'moj-novcanik-api' });
  const db = env.DB; await init(db);
  const p = new URL(req.url).pathname;
  const txt = await req.text(); if (txt.length > MAXB + 4000) return J({ error: 'too_big' }, 413);
  let b = {}; try { b = txt ? JSON.parse(txt) : {}; } catch (e) { return J({ error: 'bad_json' }, 400); }
  const now = Date.now();

  if (p === '/register') {
    const email = String(b.email || '').trim().toLowerCase();
    if (!okEmail(email)) return J({ error: 'email' }, 400);
    if (!okKey(b.ak) || !okKey(b.rak) || typeof b.wkp !== 'string' || typeof b.wkr !== 'string' || b.wkp.length > 200 || b.wkr.length > 200) return J({ error: 'bad' }, 400);
    if (await db.prepare('SELECT id FROM users WHERE email=?').bind(email).first()) return J({ error: 'exists' }, 409);
    const id = rnd(12), salt = rnd(16), rsalt = rnd(16);
    await db.prepare('INSERT INTO users(id,email,ah,salt,rh,rsalt,wkp,wkr,created) VALUES(?,?,?,?,?,?,?,?,?)').bind(id, email, await slowHash(b.ak, salt), salt, await slowHash(b.rak, rsalt), rsalt, b.wkp, b.wkr, now).run();
    return J({ ok: true, token: await newSession(db, id, b.dev, !!b.remember), wkp: b.wkp, email });
  }
  if (p === '/login') {
    const email = String(b.email || '').trim().toLowerCase();
    const u = okEmail(email) ? await db.prepare('SELECT * FROM users WHERE email=?').bind(email).first() : null;
    if (!u || !okKey(b.ak)) return J({ error: 'wrong' }, 401);
    if (u.lock > now) return J({ error: 'locked', wait: Math.ceil((u.lock - now) / 60000) }, 429);
    if (!same(await slowHash(b.ak, u.salt), u.ah)) {
      const f = u.fails + 1; await db.prepare('UPDATE users SET fails=?, lock=? WHERE id=?').bind(f >= 8 ? 0 : f, f >= 8 ? now + 15 * 60000 : 0, u.id).run();
      return J({ error: 'wrong' }, 401);
    }
    if (u.fails) await db.prepare('UPDATE users SET fails=0, lock=0 WHERE id=?').bind(u.id).run();
    return J({ ok: true, token: await newSession(db, u.id, b.dev, !!b.remember), wkp: u.wkp, email: u.email });
  }
  if (p === '/recover') {
    const email = String(b.email || '').trim().toLowerCase();
    const u = okEmail(email) ? await db.prepare('SELECT * FROM users WHERE email=?').bind(email).first() : null;
    if (!u || !okKey(b.rak)) return J({ error: 'wrong' }, 401);
    if (u.lock > now) return J({ error: 'locked', wait: Math.ceil((u.lock - now) / 60000) }, 429);
    if (!same(await slowHash(b.rak, u.rsalt), u.rh)) {
      const f = u.fails + 1; await db.prepare('UPDATE users SET fails=?, lock=? WHERE id=?').bind(f >= 8 ? 0 : f, f >= 8 ? now + 15 * 60000 : 0, u.id).run();
      return J({ error: 'wrong' }, 401);
    }
    const rt = rnd(32); await db.prepare('INSERT INTO resets(th,uid,exp) VALUES(?,?,?)').bind(await sha(rt), u.id, now + 15 * 60000).run();
    return J({ ok: true, reset: rt, wkr: u.wkr });
  }
  if (p === '/reset') {
    if (typeof b.reset !== 'string' || !okKey(b.ak) || typeof b.wkp !== 'string' || b.wkp.length > 200) return J({ error: 'bad' }, 400);
    const th = await sha(b.reset); const r = await db.prepare('SELECT * FROM resets WHERE th=?').bind(th).first();
    if (!r || r.exp < now) return J({ error: 'expired' }, 401);
    const salt = rnd(16);
    await db.prepare('UPDATE users SET ah=?, salt=?, wkp=?, fails=0, lock=0 WHERE id=?').bind(await slowHash(b.ak, salt), salt, b.wkp, r.uid).run();
    await db.prepare('DELETE FROM resets WHERE th=?').bind(th).run();
    await db.prepare('DELETE FROM sessions WHERE uid=?').bind(r.uid).run();
    const u = await db.prepare('SELECT email FROM users WHERE id=?').bind(r.uid).first();
    return J({ ok: true, token: await newSession(db, r.uid, b.dev, !!b.remember), email: u.email });
  }

  const s = await auth(db, req); if (!s) return J({ error: 'auth' }, 401);
  if (p === '/logout') { await db.prepare('DELETE FROM sessions WHERE th=?').bind(s.th).run(); return J({ ok: true }); }
  if (p === '/meta') {
    const st = await db.prepare("SELECT ver,size FROM blobs WHERE uid=? AND k='state'").bind(s.uid).first();
    const pg = await db.prepare("SELECT k,ver,size FROM blobs WHERE uid=? AND k LIKE 'p:%'").bind(s.uid).all();
    const u = await db.prepare('SELECT email,created FROM users WHERE id=?').bind(s.uid).first();
    const ss = await db.prepare('SELECT COUNT(*) AS c FROM sessions WHERE uid=? AND exp>?').bind(s.uid, now).first();
    return J({ ok: true, email: u.email, created: u.created, state: st || null, pages: (pg.results || []).map(x => x.k.slice(2)), used: await used(db, s.uid), quota: QUOTA, devices: ss.c });
  }
  if (p === '/get') {
    if (!okBlobKey(b.k)) return J({ error: 'bad' }, 400);
    const r = await db.prepare('SELECT ver,data FROM blobs WHERE uid=? AND k=?').bind(s.uid, b.k).first();
    return r ? J({ ok: true, ver: r.ver, data: r.data }) : J({ error: 'none' }, 404);
  }
  if (p === '/put') {
    if (!okBlobKey(b.k) || typeof b.data !== 'string' || b.data.length > MAXB || !/^[A-Za-z0-9+/=]+$/.test(b.data)) return J({ error: 'bad' }, 400);
    const cur = await db.prepare('SELECT ver,size FROM blobs WHERE uid=? AND k=?').bind(s.uid, b.k).first();
    if (b.k === 'state' && cur && b.base !== undefined && +b.base !== cur.ver && !b.force) return J({ error: 'conflict', ver: cur.ver }, 409);
    const u = await used(db, s.uid); if (u.bytes - (cur ? cur.size : 0) + b.data.length > QUOTA) return J({ error: 'quota' }, 413);
    const ver = Math.max(now, cur ? cur.ver + 1 : 0);
    await db.prepare('INSERT INTO blobs(uid,k,ver,size,data) VALUES(?,?,?,?,?) ON CONFLICT(uid,k) DO UPDATE SET ver=excluded.ver,size=excluded.size,data=excluded.data').bind(s.uid, b.k, ver, b.data.length, b.data).run();
    return J({ ok: true, ver });
  }
  if (p === '/del') {
    const ks = Array.isArray(b.ks) ? b.ks.filter(okBlobKey).filter(k => k !== 'state').slice(0, 200) : [];
    for (const k of ks) await db.prepare('DELETE FROM blobs WHERE uid=? AND k=?').bind(s.uid, k).run();
    return J({ ok: true, n: ks.length });
  }
  if (p === '/logout-all') { await db.prepare('DELETE FROM sessions WHERE uid=?').bind(s.uid).run(); return J({ ok: true }); }
  if (p === '/delete-account') {
    const u = await db.prepare('SELECT * FROM users WHERE id=?').bind(s.uid).first();
    if (!okKey(b.ak) || !same(await slowHash(b.ak, u.salt), u.ah)) return J({ error: 'wrong' }, 401);
    for (const q of ['DELETE FROM blobs WHERE uid=?', 'DELETE FROM sessions WHERE uid=?', 'DELETE FROM resets WHERE uid=?', 'DELETE FROM users WHERE id=?']) await db.prepare(q).bind(s.uid).run();
    return J({ ok: true });
  }
  return J({ error: 'not_found' }, 404);
}
export default {
  async fetch(req, env) { try { return await handle(req, env); } catch (e) { return new Response(JSON.stringify({ error: 'server' }), { status: 500, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }); } },
  async scheduled(ev, env) { try { await init(env.DB); const n = Date.now(); await env.DB.prepare('DELETE FROM sessions WHERE exp<?').bind(n).run(); await env.DB.prepare('DELETE FROM resets WHERE exp<?').bind(n).run(); } catch (e) {} }
};
