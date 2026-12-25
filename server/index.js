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
const sharepoint = require('./sharepoint');
const { FORMATS } = require('./export');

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
    claude: claude.status(u), mock: cfg.mock, sharepoint: sharepoint.configured(),
  });
});

// ---- workspace (org chart, sector, library paths)
api.get('/workspace', (req, res) => res.json(req.user.ws || null));
api.put('/workspace', auth.requireAdmin, (req, res) => {
  const ws = req.body;
  if (!ws || typeof ws !== 'object' || !Array.isArray(ws.people)) return res.status(400).json({ code: 'bad_request', message: 'Invalid workspace.' });
  ws.people = ws.people.map((p) => ({ id: String(p.id), name: String(p.name || '').slice(0, 120), title: String(p.title || '').slice(0, 160), email: String(p.email || '').trim().toLowerCase().slice(0, 200), parent: p.parent || null, access: ['own', 'below', 'all'].includes(p.access) ? p.access : '', claude: p.claude === true ? true : p.claude === false ? false : null, tokenLimit: p.tokenLimit === '' || p.tokenLimit == null ? null : Math.max(0, Math.floor(+p.tokenLimit) || 0) }));
  const prev = store.getWorkspace();
  ws.admins = Array.isArray(ws.admins) ? ws.admins.map((e) => String(e).trim().toLowerCase()).filter(Boolean) : (prev && prev.admins) || [];
  if (!ws.admins.length && !cfg.adminEmails.length && !cfg.adminGroups.length) ws.admins = [req.user.email]; // keep the first admin
  if (ws.sharepoint && typeof ws.sharepoint === 'object') ws.sharepoint = { siteUrl: String(ws.sharepoint.siteUrl || '').trim(), drive: String(ws.sharepoint.drive || '').trim(), folders: ws.sharepoint.folders || {}, rfiFolder: String(ws.sharepoint.rfiFolder || '').trim(), lastSync: ws.sharepoint.lastSync || (prev && prev.sharepoint && prev.sharepoint.lastSync) || null };
  if (ws.brand && typeof ws.brand === 'object') {
    const logo = String(ws.brand.logo || '');
    ws.brand = { color: /^#[0-9a-f]{6}$/i.test(ws.brand.color || '') ? ws.brand.color : '', accent: /^#[0-9a-f]{6}$/i.test(ws.brand.accent || '') ? ws.brand.accent : '', logo: /^data:image\/(png|jpe?g);base64,[A-Za-z0-9+/=]+$/.test(logo) && logo.length < 700000 ? logo : '' };
  }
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
  const forSelf = u.person && r.owner === u.person.id;
  if (!u.isAdmin && !forSelf && !(u.person && A.canAssign(u.ws, u.person))) return res.status(403).json({ code: 'forbidden', message: 'You can create bids for yourself; only people who lead others can create bids for someone else.' });
  if (!forSelf && !A.canAssignTo(u.ws, u, r.owner)) return res.status(403).json({ code: 'forbidden', message: 'You can only assign bids to people in your part of the org chart.' });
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

// ---- download a draft as PowerPoint / Word / PDF / Excel / HTML
api.get('/rfis/:id/export/:format', wrap(async (req, res) => {
  const u = req.user, r = store.getRfi(req.params.id), f = FORMATS[req.params.format];
  if (!r || !A.canSee(u.ws, u, r)) return res.status(404).json({ code: 'not_found', message: 'Not found.' });
  if (!f) return res.status(400).json({ code: 'bad_format', message: 'Unknown format.' });
  if (!r.prop || !Array.isArray(r.prop.sections)) return res.status(409).json({ code: 'no_draft', message: 'There is no draft to download yet.' });
  const buf = await f.fn(r, u.ws);
  const name = (String(r.prop.title || r.name).replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'proposal') + '.' + f.ext;
  store.audit(u.email, 'export_' + f.ext, r.name);
  res.setHeader('Content-Type', f.mime);
  res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
  res.send(buf);
}));

// ---- skip setup: start a drafting session right away
api.post('/quickstart', (req, res) => {
  const u = req.user, b = req.body || {};
  const cur = store.getWorkspace();
  if (cur && cur.setup) return res.status(409).json({ code: 'already_set_up', message: 'This workspace is already set up.' });
  if (!u.isAdmin) return res.status(403).json({ code: 'admin_only', message: 'Ask your admin to set up the workspace first.' });
  const me = { id: 'p' + Math.random().toString(36).slice(2, 10), name: String(b.name || u.name).slice(0, 120), title: String(b.title || '').slice(0, 160), email: u.email, parent: null, access: '', claude: null, tokenLimit: null };
  const ws = { company: String(b.company || '').slice(0, 160), sector: String(b.sector || '').slice(0, 80), shape: '', flatAll: true, setup: true, quick: true, admins: cfg.adminEmails.length || cfg.adminGroups.length ? [] : [u.email], people: [me], paths: {}, createdAt: Date.now(), updatedAt: Date.now() };
  store.setWorkspace(ws);
  const now = Date.now();
  const r = { id: 'r' + Math.random().toString(36).slice(2, 10), name: String(b.bid || 'My first bid').slice(0, 200), customer: String(b.customer || '').slice(0, 200), deadline: /^\d{4}-\d{2}-\d{2}$/.test(b.deadline || '') ? b.deadline : '', estimate: 0, req: '', owner: me.id, status: 'In progress', createdAt: now, createdBy: me.name, startedAt: now, step: 0, money: { ceiling: '', price: '', margin: '15' }, qa: [], sel: store.listLibrary().map((f) => f.id), extra: [], folder: '', rfiPath: '', prop: null, research: null, agents: null, ver: 0, versions: [], chat: [], log: [{ t: now, who: me.name, kind: 'Quick session started', text: 'Setup skipped; organization can be added later' }], rev: 1, rev_at: now };
  store.putRfi(r);
  store.audit(u.email, 'quickstart', r.name);
  res.json({ ws, rfiId: r.id });
});

// ---- SharePoint
const spFail = (res, e) => { if (e instanceof sharepoint.SpError) return res.status(e.status).json({ code: e.code, message: e.message }); throw e; };
api.post('/sharepoint/test', auth.requireAdmin, wrap(async (req, res) => {
  try {
    const { siteUrl, drive, path } = req.body || {};
    const s = await sharepoint.resolveSite(siteUrl, drive);
    const files = path ? await sharepoint.listFiles(s.driveId, path, 1) : [];
    res.json({ site: s.siteName, drive: s.driveName, drives: s.drives, files: files.length, sample: files.slice(0, 8).map((f) => f.name) });
  } catch (e) { spFail(res, e); }
}));
api.post('/sharepoint/sync', auth.requireAdmin, wrap(async (req, res) => {
  try {
    const ws = store.getWorkspace(), c = (ws && ws.sharepoint) || {};
    if (!c.siteUrl) return res.status(400).json({ code: 'sp_no_site', message: 'Add the SharePoint site address first.' });
    const s = await sharepoint.resolveSite(c.siteUrl, c.drive);
    const existing = store.listLibrary().filter((f) => f.id.startsWith('sp_'));
    const summary = { added: 0, updated: 0, unchanged: 0, removed: 0, skipped: [] , folders: {} };
    const seen = new Set();
    for (const [folder, path] of Object.entries(c.folders || {})) {
      if (!path) continue;
      const files = await sharepoint.listFiles(s.driveId, path);
      summary.folders[folder] = files.length;
      for (const f of files) {
        const id = 'sp_' + f.id; seen.add(id);
        if (!f.readable) { summary.skipped.push(f.name + ' (file type)'); continue; }
        const old = existing.find((x) => x.id === id);
        if (old && old.meta && old.meta.includes(f.eTag || '~')) { summary.unchanged++; continue; }
        try {
          const text = (await sharepoint.fileText(s.driveId, f)).slice(0, 200000);
          store.addLibrary({ id, folder, name: f.name, kind: folder === 'resumes' ? 'resume' : ['capabilities', 'past'].includes(folder) ? 'company' : 'other', meta: `SharePoint · ${(f.path || '/')} · ${Math.max(1, Math.round((f.size || 0) / 1024))} KB · ${f.eTag || ''}`, text, created_at: Date.now(), created_by: 'sharepoint' });
          old ? summary.updated++ : summary.added++;
        } catch (e) { summary.skipped.push(f.name + ' (' + (e.message || 'unreadable').slice(0, 80) + ')'); }
      }
    }
    for (const f of existing) if (!seen.has(f.id)) { store.deleteLibrary(f.id); summary.removed++; }
    ws.sharepoint = { ...c, lastSync: Date.now() }; store.setWorkspace(ws);
    store.audit(req.user.email, 'sharepoint_sync', JSON.stringify(summary).slice(0, 1500));
    res.json(summary);
  } catch (e) { spFail(res, e); }
}));
api.get('/sharepoint/rfis', wrap(async (req, res) => {
  try {
    const c = (req.user.ws && req.user.ws.sharepoint) || {};
    if (!c.siteUrl || !c.rfiFolder) return res.json({ files: [] });
    const s = await sharepoint.resolveSite(c.siteUrl, c.drive);
    const files = await sharepoint.listFiles(s.driveId, c.rfiFolder, 2);
    res.json({ files: files.filter((f) => f.readable).sort((a, b) => String(b.modified).localeCompare(String(a.modified))).slice(0, 200) });
  } catch (e) { spFail(res, e); }
}));
api.post('/sharepoint/fetch', wrap(async (req, res) => {
  try {
    const b = req.body || {};
    if (b.link) return res.json(await sharepoint.fromLink(b.link));
    const c = (req.user.ws && req.user.ws.sharepoint) || {};
    const s = await sharepoint.resolveSite(c.siteUrl, c.drive);
    const text = await sharepoint.fileText(s.driveId, { id: String(b.itemId), name: String(b.name || ''), size: +b.size || 0 });
    res.json({ name: b.name, text: text.slice(0, 200000) });
  } catch (e) { spFail(res, e); }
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
