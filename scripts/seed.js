// Load the sample company (Northwind Federal Solutions) so the app can be
// explored right away. Run `npm run seed`; `npm run seed:reset` wipes the
// database first. Dates are shifted so the sample deadlines stay current.
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const store = require('../server/db');

const dir = path.join(__dirname, '..', 'seed');
const read = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const reset = process.argv.includes('--reset');

if (store.getWorkspace() && !reset) {
  console.log('The database already has a workspace. Use `npm run seed:reset` to wipe it and load the sample company.');
  process.exit(0);
}
if (reset) {
  store.raw.exec('DELETE FROM workspace; DELETE FROM rfis; DELETE FROM versions; DELETE FROM library; DELETE FROM usage; DELETE FROM audit;');
  console.log('Database wiped.');
}

const BASE = new Date(2026, 11, 19); // the day the sample data was written
const today = new Date(); today.setHours(0, 0, 0, 0);
const shiftDays = Math.round((today - BASE) / 864e5);
const shiftMs = shiftDays * 864e5;
const pad = (n) => String(n).padStart(2, '0');
const shiftDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return s; const d = new Date(+m[1], m[2] - 1, +m[3] + shiftDays); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const shiftT = (t) => (typeof t === 'number' && t > 1e12 ? t + shiftMs : t);

const ws = read('workspace.json');
ws.createdAt = shiftT(ws.createdAt); ws.updatedAt = Date.now();
store.setWorkspace(ws);

for (const f of read('library.json')) store.addLibrary({ ...f, created_at: Date.now(), created_by: 'seed' });

for (const r of read('rfis.json')) {
  r.deadline = shiftDate(r.deadline);
  for (const k of ['createdAt', 'startedAt', 'updatedAt', 'submittedAt']) r[k] = shiftT(r[k]);
  (r.log || []).forEach((l) => (l.t = shiftT(l.t)));
  (r.versions || []).forEach((v) => (v.at = shiftT(v.at)));
  r.rev = 1; r.rev_at = Date.now();
  store.putRfi(r);
}
for (const v of read('versions.json')) { v.body.at = shiftT(v.body.at); store.putVersion(v.rfi_id, v.v, v.body); }

console.log(`Loaded the sample company: ${ws.people.length} people, ${read('rfis.json').length} bids, ${read('library.json').length} library files.`);
console.log('Sample sign-ins (use AUTH_MODE=dev):');
for (const p of ws.people) console.log(`  ${p.email.padEnd(36)} ${p.title}`);
