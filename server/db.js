// SQLite storage. Documents are stored as JSON so the data model can grow
// without migrations; usage rows are relational so they can be summed.
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const file = process.env.DATABASE_FILE || path.join(__dirname, '..', 'data', 'bidbuilder.db');
fs.mkdirSync(path.dirname(file), { recursive: true });
const db = new Database(file);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rfis (id TEXT PRIMARY KEY, json TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS versions (rfi_id TEXT NOT NULL, v INTEGER NOT NULL, json TEXT NOT NULL, PRIMARY KEY (rfi_id, v));
CREATE TABLE IF NOT EXISTS library (id TEXT PRIMARY KEY, folder TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, meta TEXT, text TEXT NOT NULL, created_at INTEGER NOT NULL, created_by TEXT);
CREATE TABLE IF NOT EXISTS usage (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  email TEXT NOT NULL,
  person_id TEXT,
  rfi_id TEXT,
  purpose TEXT,
  model TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  cache_write_tokens INTEGER NOT NULL DEFAULT 0,
  web_searches INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS usage_email_at ON usage(email, at);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, email TEXT, action TEXT NOT NULL, detail TEXT);
`);

const j = (s) => (s ? JSON.parse(s) : null);

module.exports = {
  raw: db,
  getWorkspace() { const r = db.prepare('SELECT json FROM workspace WHERE id=1').get(); return r ? j(r.json) : null; },
  setWorkspace(ws) { db.prepare('INSERT INTO workspace (id,json,updated_at) VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at').run(JSON.stringify(ws), Date.now()); },
  listRfis() { return db.prepare('SELECT json FROM rfis').all().map((r) => j(r.json)); },
  getRfi(id) { const r = db.prepare('SELECT json FROM rfis WHERE id=?').get(id); return r ? j(r.json) : null; },
  putRfi(r) { db.prepare('INSERT INTO rfis (id,json,updated_at) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at').run(r.id, JSON.stringify(r), Date.now()); },
  deleteRfi(id) { db.prepare('DELETE FROM rfis WHERE id=?').run(id); db.prepare('DELETE FROM versions WHERE rfi_id=?').run(id); },
  getVersion(id, v) { const r = db.prepare('SELECT json FROM versions WHERE rfi_id=? AND v=?').get(id, v); return r ? j(r.json) : null; },
  putVersion(id, v, body) { db.prepare('INSERT INTO versions (rfi_id,v,json) VALUES (?,?,?) ON CONFLICT(rfi_id,v) DO UPDATE SET json=excluded.json').run(id, v, JSON.stringify(body)); },
  listLibrary() { return db.prepare('SELECT id,folder,name,kind,meta,text FROM library ORDER BY folder,name').all(); },
  addLibrary(f) { db.prepare('INSERT INTO library (id,folder,name,kind,meta,text,created_at,created_by) VALUES (@id,@folder,@name,@kind,@meta,@text,@created_at,@created_by) ON CONFLICT(id) DO UPDATE SET folder=excluded.folder,name=excluded.name,kind=excluded.kind,meta=excluded.meta,text=excluded.text').run(f); },
  deleteLibrary(id) { db.prepare('DELETE FROM library WHERE id=?').run(id); },
  addUsage(u) { db.prepare('INSERT INTO usage (at,email,person_id,rfi_id,purpose,model,input_tokens,output_tokens,cache_read_tokens,cache_write_tokens,web_searches) VALUES (@at,@email,@person_id,@rfi_id,@purpose,@model,@input_tokens,@output_tokens,@cache_read_tokens,@cache_write_tokens,@web_searches)').run(u); },
  usedSince(email, since) {
    const r = db.prepare('SELECT COALESCE(SUM(input_tokens+output_tokens+cache_read_tokens+cache_write_tokens),0) AS t, COALESCE(SUM(web_searches),0) AS s, COUNT(*) AS n FROM usage WHERE lower(email)=lower(?) AND at>=?').get(email, since);
    return { tokens: r.t, searches: r.s, requests: r.n };
  },
  usageByPerson(since) {
    return db.prepare('SELECT lower(email) AS email, SUM(input_tokens) AS input, SUM(output_tokens) AS output, SUM(cache_read_tokens+cache_write_tokens) AS cache, SUM(web_searches) AS searches, COUNT(*) AS requests, MAX(at) AS last FROM usage WHERE at>=? GROUP BY lower(email)').all(since);
  },
  recentUsage(email, limit = 25) { return db.prepare('SELECT at,rfi_id,purpose,model,input_tokens,output_tokens,cache_read_tokens,cache_write_tokens,web_searches FROM usage WHERE lower(email)=lower(?) ORDER BY at DESC LIMIT ?').all(email, limit); },
  audit(email, action, detail) { db.prepare('INSERT INTO audit (at,email,action,detail) VALUES (?,?,?,?)').run(Date.now(), email || null, action, detail ? String(detail).slice(0, 2000) : null); },
};
