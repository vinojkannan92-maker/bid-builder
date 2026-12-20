// Sign-in: OpenID Connect (Okta, Microsoft Entra ID, Google Workspace, any OIDC
// provider) or a dev picker for local demos. Sessions live in SQLite.
const session = require('express-session');
const { Issuer, generators } = require('openid-client');
const cfg = require('./config');
const store = require('./db');
const A = require('./access');

// ---- SQLite session store
class SqliteStore extends session.Store {
  constructor() {
    super();
    store.raw.exec('CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL)');
    setInterval(() => store.raw.prepare('DELETE FROM sessions WHERE expires < ?').run(Date.now()), 60 * 60 * 1000).unref();
  }
  get(sid, cb) {
    try { const r = store.raw.prepare('SELECT sess, expires FROM sessions WHERE sid=?').get(sid); cb(null, r && r.expires > Date.now() ? JSON.parse(r.sess) : null); } catch (e) { cb(e); }
  }
  set(sid, sess, cb) {
    try {
      const exp = sess.cookie && sess.cookie.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + 8 * 3600e3;
      store.raw.prepare('INSERT INTO sessions (sid,sess,expires) VALUES (?,?,?) ON CONFLICT(sid) DO UPDATE SET sess=excluded.sess, expires=excluded.expires').run(sid, JSON.stringify(sess), exp);
      cb && cb(null);
    } catch (e) { cb && cb(e); }
  }
  destroy(sid, cb) { try { store.raw.prepare('DELETE FROM sessions WHERE sid=?').run(sid); cb && cb(null); } catch (e) { cb && cb(e); } }
  touch(sid, sess, cb) { this.set(sid, sess, cb); }
}

function sessionMiddleware() {
  return session({
    name: 'bb.sid',
    secret: cfg.sessionSecret,
    store: new SqliteStore(),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: { httpOnly: true, sameSite: 'lax', secure: cfg.appUrl.startsWith('https://'), maxAge: 8 * 3600e3 },
  });
}

// ---- OIDC client (lazy)
let oidcClient = null;
async function client() {
  if (oidcClient) return oidcClient;
  const issuer = await Issuer.discover(cfg.oidc.issuer);
  oidcClient = new issuer.Client({
    client_id: cfg.oidc.clientId,
    client_secret: cfg.oidc.clientSecret,
    redirect_uris: [cfg.oidc.redirectUri || cfg.appUrl + '/auth/callback'],
    response_types: ['code'],
  });
  return oidcClient;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const page = (title, body) => `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<style>body{margin:0;background:#0a2540;color:#fff;font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:20px;box-sizing:border-box}
.c{background:#0f3157;border:1px solid #24507f;border-radius:16px;padding:28px;max-width:560px;width:100%}h1{font-weight:300;font-size:32px;margin:0 0 8px}p{color:#a9c3dd}
a.b,button{display:inline-block;background:#ff5c8a;color:#fff;border:0;border-radius:10px;padding:12px 18px;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}
input{width:100%;box-sizing:border-box;font:inherit;padding:11px;border-radius:10px;border:1px solid #24507f;background:#061a2f;color:#fff;margin:6px 0 12px}
ul{list-style:none;padding:0;margin:12px 0;display:grid;gap:6px}li a{display:block;padding:10px 12px;border:1px solid #24507f;border-radius:10px;color:#fff;text-decoration:none}li a:hover{border-color:#8fd3ff}li small{color:#a9c3dd}
.w{background:#ffd27a22;border:1px solid #ffd27a66;color:#ffd27a;border-radius:10px;padding:10px 12px;font-size:14px}</style></head><body><div class="c">${body}</div></body></html>`;

function devAllowed() { return cfg.authMode === 'dev' && (!cfg.production || cfg.allowDevLoginInProduction); }

function routes(app) {
  app.get('/auth/login', async (req, res, next) => {
    try {
      if (cfg.authMode === 'dev') {
        if (!devAllowed()) return res.status(403).send(page('Sign-in disabled', '<h1>Sign-in is not set up</h1><p>Dev sign-in is turned off in production. Set AUTH_MODE=oidc and the OIDC_* settings.</p>'));
        const ws = store.getWorkspace();
        const ppl = A.people(ws).filter((p) => p.email);
        return res.send(page('Sign in (dev)', `<h1>Sign in</h1><p class="w">Dev sign-in: anyone can sign in as anyone. Use only for local demos. Production uses your company's single sign-on.</p>
          <form method="post" action="/auth/dev"><label>Email<input name="email" type="email" required placeholder="you@company.com"></label><label>Name<input name="name" placeholder="Your name"></label><button>Sign in</button></form>
          ${ppl.length ? `<p>Or pick someone from the org chart:</p><ul>${ppl.map((p) => `<li><a href="/auth/dev?email=${encodeURIComponent(p.email)}">${esc(p.name)} <small>· ${esc(p.title || '')} · ${esc(p.email)}</small></a></li>`).join('')}</ul>` : ''}`));
      }
      const c = await client();
      const state = generators.state(), nonce = generators.nonce(), verifier = generators.codeVerifier();
      req.session.oidc = { state, nonce, verifier, returnTo: typeof req.query.returnTo === 'string' && req.query.returnTo.startsWith('/') ? req.query.returnTo : '/' };
      res.redirect(c.authorizationUrl({ scope: cfg.oidc.scopes, state, nonce, code_challenge: generators.codeChallenge(verifier), code_challenge_method: 'S256' }));
    } catch (e) { next(e); }
  });

  app.get('/auth/callback', async (req, res, next) => {
    try {
      const c = await client();
      const saved = req.session.oidc || {};
      const params = c.callbackParams(req);
      const tokens = await c.callback(cfg.oidc.redirectUri || cfg.appUrl + '/auth/callback', params, { state: saved.state, nonce: saved.nonce, code_verifier: saved.verifier });
      const claims = tokens.claims();
      let groups = claims[cfg.oidc.groupsClaim];
      if (!groups) { try { const info = await c.userinfo(tokens.access_token); groups = info[cfg.oidc.groupsClaim]; } catch (_) { /* optional */ } }
      const email = (claims.email || claims.preferred_username || '').toLowerCase();
      if (!email) return res.status(403).send(page('No email', '<h1>No email in your sign-in</h1><p>Ask your admin to add the email claim to the app in your identity provider.</p>'));
      req.session.regenerate((err) => {
        if (err) return next(err);
        req.session.user = { email, name: claims.name || email, groups: Array.isArray(groups) ? groups : groups ? [groups] : [], idToken: tokens.id_token };
        store.audit(email, 'sign_in', 'oidc');
        res.redirect(saved.returnTo || '/');
      });
    } catch (e) { next(e); }
  });

  const devLogin = (req, res) => {
    if (!devAllowed()) return res.status(403).send('Dev sign-in is disabled');
    const email = String((req.body && req.body.email) || req.query.email || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+$/.test(email)) return res.redirect('/auth/login');
    const p = A.personByEmail(store.getWorkspace(), email);
    req.session.regenerate(() => {
      req.session.user = { email, name: (req.body && req.body.name) || (p && p.name) || email, groups: (process.env.DEV_GROUPS || '').split(',').map((s) => s.trim()).filter(Boolean) };
      store.audit(email, 'sign_in', 'dev');
      res.redirect('/');
    });
  };
  app.get('/auth/dev', devLogin);
  app.post('/auth/dev', devLogin);

  app.get('/auth/logout', async (req, res) => {
    const idToken = req.session.user && req.session.user.idToken;
    req.session.destroy(async () => {
      res.clearCookie('bb.sid');
      if (cfg.authMode === 'oidc' && idToken) {
        try { const c = await client(); return res.redirect(c.endSessionUrl({ id_token_hint: idToken, post_logout_redirect_uri: cfg.appUrl + '/' })); } catch (_) { /* fall through */ }
      }
      res.redirect('/');
    });
  });
}

// ---- Who is this request?
function resolveUser(req) {
  const s = req.session && req.session.user;
  if (!s) return null;
  const ws = store.getWorkspace();
  const person = A.personByEmail(ws, s.email);
  const groups = s.groups || [];
  const listed = (ws && Array.isArray(ws.admins) ? ws.admins : []).map((e) => String(e).toLowerCase());
  const noAdminsYet = !cfg.adminEmails.length && !cfg.adminGroups.length && !listed.length;
  const isAdmin = cfg.adminEmails.includes(s.email) || groups.some((g) => cfg.adminGroups.includes(g)) || listed.includes(s.email)
    || (cfg.firstUserAdmin && noAdminsYet && !(ws && ws.setup));
  return { email: s.email, name: s.name, groups, person, isAdmin, ws };
}

function requireUser(req, res, next) {
  const u = resolveUser(req);
  if (!u) return res.status(401).json({ code: 'signed_out', message: 'Please sign in.' });
  req.user = u;
  next();
}
function requireAdmin(req, res, next) {
  if (!req.user || !req.user.isAdmin) return res.status(403).json({ code: 'admin_only', message: 'Only workspace admins can do this.' });
  next();
}

module.exports = { sessionMiddleware, routes, resolveUser, requireUser, requireAdmin };
