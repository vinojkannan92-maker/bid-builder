const path = require('path');
const express = require('express');
const helmet = require('helmet');
const multer = require('multer');
const cfg = require('./config');
const store = require('./db');
const A = require('./access');
const auth = require('./auth');
const claude = require('./claude');
const { extractText } = require('./extract');

// ---- startup checks
const problems = [];
if (!cfg.sessionSecret || cfg.sessionSecret.length < 24) problems.push('SESSION_SECRET must be set to a long random string (24+ characters).');
if (cfg.authMode === 'oidc' && (!cfg.oidc.issuer || !cfg.oidc.clientId || !cfg.oidc.clientSecret)) problems.push('AUTH_MODE=oidc needs OIDC_ISSUER, OIDC_CLIENT_ID and OIDC_CLIENT_SECRET.');
if (!['oidc', 'dev'].includes(cfg.authMode)) problems.push('AUTH_MODE must be "oidc" or "dev".');
if (!cfg.anthropicApiKey && !cfg.mock) console.warn('[bid-builder] ANTHROPIC_API_KEY is not set: Claude features will show "not set up" until it is added.');
if (cfg.mock) console.warn('[bid-builder] CLAUDE_MOCK=true: Claude answers are canned demo data.');
if (problems.length) { console.error('[bid-builder] Cannot start:\n - ' + problems.join('\n - ')); process.exit(1); }

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'blob:'],
      connectSrc: ["'self'"],
      formAction: ["'self'", ...(cfg.oidc.issuer ? [new URL(cfg.oidc.issuer).origin] : [])],
      frameAncestors: ["'none'"],
    },
  },
}));
app.use(express.json({ limit: '8mb' }));
app.use(express.urlencoded({ extended: false }));
app.use(auth.sessionMiddleware());

app.get('/healthz', (req, res) => res.json({ ok: true }));
auth.routes(app);

const api = express.Router();
api.use(auth.requireUser);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// ---- me
api.get('/me', (req, res) => {
  const u = req.user, ws = u.ws;
  res.json({
    email: u.email, name: u.name, isAdmin: u.isAdmin, personId: u.person ? u.person.id : null,
    authMode: cfg.authMode, allowSelfJoin: cfg.allowSelfJoin, setupDone: !!(ws && ws.setup),
    claude: claude.status(u), mock: cfg.mock,
  });
});

// ---- workspace (org chart, sector, library paths)
api.get('/workspace', (req, res) => res.json(req.user.ws || null));
api.put('/workspace', auth.requireAdmin, (req, res) => {
  const ws = req.body;
  if (!ws || typeof ws !== 'object' || !Array.isArray(ws.people)) return res.status(400).json({ code: 'bad_request', message: 'Invalid workspace.' });
  ws.people = ws.people.map((p) => ({ id: String(p.id), name: String(p.name || '').slice(0, 120), title: String(p.title || '').slice(0, 160), email: String(p.email || '').trim().toLowerCase().slice(0, 200), parent: p.parent || null, access: ['own', 'below', 'all'].includes(p.access) ? p.access : '', claude: p.claude === true ? true : p.claude === false ? false : null, tokenLimit: p.tokenLimit === '' || p.tokenLimit == null ? null : Math.max(0, Math.floor(+p.tokenLimit) || 0) }));
  ws.updatedAt = Date.now();
  store.setWorkspace(ws);
  store.audit(req.user.email, 'workspace_saved', `${ws.people.length} people`);
  res.json(ws);
});
api.post('/join', (req, res) => {
  const u = req.user;
  if (!cfg.allowSelfJoin) return res.status(403).json({ code: 'join_disabled', message: 'Ask an admin to add you to the org chart.' });
  const ws = u.ws;
  if (!ws || !ws.setup) return res.status(409).json({ code: 'not_set_up', message: 'The workspace has not been set up yet.' });
  if (u.person) return res.json(ws);
  const parent = req.body && req.body.parent && A.personById(ws, req.body.parent) ? req.body.parent : null;
  ws.people.push({ id: 'p' + Math.random().toString(36).slice(2, 10), name: String((req.body && req.body.name) || u.name).slice(0, 120), title: String((req.body && req.body.title) || '').slice(0, 160), email: u.email, parent, access: '', claude: null, tokenLimit: null });
  ws.updatedAt = Date.now();
  store.setWorkspace(ws);
  store.audit(u.email, 'joined', parent || 'top');
  res.json(ws);
});

// ---- RFIs
const visible = (u) => store.listRfis().filter((r) => A.canSee(u.ws, u, r));
api.get('/rfis', (req, res) => {
  const since = +req.query.since || 0;
  const all = visible(req.user);
  res.json({ ids: all.map((r) => r.id), rfis: since ? all.filter((r) => (r.rev_at || 0) > since) : all, now: Date.now() });
});
api.post('/rfis', (req, res) => {
  const u = req.user, r = req.body;
  if (!r || !r.id || !r.name) return res.status(400).json({ code: 'bad_request', message: 'A bid needs a name.' });
  if (!u.isAdmin && !(u.person && A.canAssign(u.ws, u.person))) return res.status(403).json({ code: 'forbidden', message: 'Only people who lead others can create bids.' });
  if (!A.canAssignTo(u.ws, u, r.owner)) return res.status(403).json({ code: 'forbidden', message: 'You can only assign bids to people in your part of the org chart.' });
  if (store.getRfi(r.id)) return res.status(409).json({ code: 'exists', message: 'That bid already exists.' });
  r.rev = 1; r.rev_at = Date.now();
  store.putRfi(r);
  store.audit(u.email, 'rfi_created', r.name);
  res.json(r);
});
api.put('/rfis/:id', (req, res) => {
  const u = req.user, cur = store.getRfi(req.params.id), r = req.body;
  if (!cur) return res.status(404).json({ code: 'not_found', message: 'This bid no longer exists.' });
  if (!A.canEdit(u.ws, u, cur)) return res.status(403).json({ code: 'forbidden', message: 'You can\'t change this bid.' });
  if ((r.owner || null) !== (cur.owner || null) && !A.canAssignTo(u.ws, u, r.owner)) return res.status(403).json({ code: 'forbidden', message: 'You can\'t assign this bid to that person.' });
  if ((r.rev || 0) !== (cur.rev || 0)) return res.status(409).json({ code: 'conflict', message: 'Someone else changed this bid. Your view has been refreshed.', current: cur });
  r.id = cur.id; r.rev = (cur.rev || 0) + 1; r.rev_at = Date.now();
  if (Array.isArray(r.log) && r.log.length > 1000) r.log = r.log.slice(-1000);
  store.putRfi(r);
  res.json({ rev: r.rev, rev_at: r.rev_at });
});
api.delete('/rfis/:id', (req, res) => {
  const u = req.user, cur = store.getRfi(req.params.id);
  if (!cur) return res.json({ ok: true });
  if (!u.isAdmin && !(u.person && A.canAssign(u.ws, u.person) && A.canSee(u.ws, u, cur))) return res.status(403).json({ code: 'forbidden', message: 'You can\'t delete this bid.' });
  store.deleteRfi(cur.id);
  store.audit(u.email, 'rfi_deleted', cur.name);
  res.json({ ok: true });
});
api.get('/rfis/:id/versions/:v', (req, res) => {
  const u = req.user, cur = store.getRfi(req.params.id);
  if (!cur || !A.canSee(u.ws, u, cur)) return res.status(404).json({ code: 'not_found', message: 'Not found.' });
  const v = store.getVersion(cur.id, +req.params.v);
  if (!v) return res.status(404).json({ code: 'not_found', message: 'That version was not found.' });
  res.json(v);
});
api.put('/rfis/:id/versions/:v', (req, res) => {
  const u = req.user, cur = store.getRfi(req.params.id);
  if (!cur || !A.canEdit(u.ws, u, cur)) return res.status(403).json({ code: 'forbidden', message: 'You can\'t change this bid.' });
  store.putVersion(cur.id, +req.params.v, req.body);
  res.json({ ok: true });
});

// ---- bid library (shared folders)
api.get('/library', (req, res) => res.json(store.listLibrary()));
api.post('/library', auth.requireAdmin, upload.array('files', 20), wrap(async (req, res) => {
  const folder = String(req.body.folder || 'misc');
  const out = [];
  for (const f of req.files || []) {
    const text = (await extractText(f)).slice(0, 200000);
    const kind = folder === 'resumes' ? 'resume' : ['capabilities', 'past'].includes(folder) ? 'company' : 'other';
    const row = { id: 'f' + Math.random().toString(36).slice(2, 10), folder, name: f.originalname, kind, meta: `${Math.max(1, Math.round(f.size / 1024))} KB · added by ${req.user.name}`, text, created_at: Date.now(), created_by: req.user.email };
    store.addLibrary(row); out.push(row);
  }
  store.audit(req.user.email, 'library_upload', out.map((f) => f.name).join(', '));
  res.json(out);
}));
api.delete('/library/:id', auth.requireAdmin, (req, res) => { store.deleteLibrary(req.params.id); store.audit(req.user.email, 'library_delete', req.params.id); res.json({ ok: true }); });
api.post('/extract', upload.single('file'), wrap(async (req, res) => {
  if (!req.file) return res.status(400).json({ code: 'bad_request', message: 'No file.' });
  res.json({ name: req.file.originalname, size: req.file.size, text: (await extractText(req.file)).slice(0, 200000) });
}));

// ---- Claude
api.post('/claude', wrap(async (req, res) => {
  const u = req.user, b = req.body || {};
  if (b.rfiId) {
    const r = store.getRfi(b.rfiId);
    if (!r || !A.canEdit(u.ws, u, r)) return res.status(403).json({ code: 'forbidden', message: 'You can\'t use Claude on this bid.' });
  }
  try {
    res.json(await claude.ask(u, { prompt: b.prompt, tier: b.tier, webSearch: !!b.webSearch, rfiId: b.rfiId || null, purpose: b.purpose }));
  } catch (e) {
    if (e instanceof claude.ClaudeError) return res.status(e.status).json({ code: e.code, message: e.message, ...(e.extra || {}) });
    throw e;
  }
}));

// ---- usage
api.get('/usage/me', (req, res) => res.json({ claude: claude.status(req.user), recent: store.recentUsage(req.user.email, 30) }));
api.get('/usage', auth.requireAdmin, (req, res) => {
  const since = claude.periodStart();
  const rows = store.usageByPerson(since);
  const ws = req.user.ws;
  const people = A.people(ws).map((p) => {
    const r = rows.find((x) => x.email === (p.email || '').toLowerCase()) || {};
    const st = claude.status({ email: p.email || '', person: p, isAdmin: false, groups: [] });
    return { id: p.id, name: p.name, title: p.title, email: p.email, claude: p.claude, tokenLimit: p.tokenLimit, effectiveLimit: st.limit, input: r.input || 0, output: r.output || 0, cache: r.cache || 0, searches: r.searches || 0, requests: r.requests || 0, last: r.last || null };
  });
  const others = rows.filter((r) => !A.personByEmail(ws, r.email));
  res.json({ since, people, others, defaultLimit: cfg.defaultMonthlyTokenLimit, accessMode: cfg.claudeAccessMode, accessGroups: cfg.claudeAccessGroups, models: cfg.models });
});

app.use('/api', api);
app.use(express.static(path.join(__dirname, '..', 'public'), { index: false, maxAge: cfg.production ? '1h' : 0 }));
app.get('/', (req, res) => {
  if (!auth.resolveUser(req)) return res.redirect('/auth/login');
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err);
  const status = err.status || 500;
  if (req.path.startsWith('/api/')) return res.status(status).json({ code: 'server_error', message: status === 500 ? 'Something went wrong on the server.' : err.message });
  res.status(status).send(status === 500 ? 'Something went wrong. Check the server log.' : err.message);
});

app.listen(cfg.port, () => console.log(`[bid-builder] listening on ${cfg.appUrl} (auth: ${cfg.authMode}${cfg.mock ? ', Claude: mock' : ''})`));
