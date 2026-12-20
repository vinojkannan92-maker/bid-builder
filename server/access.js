// Who can see and change what. The same rules run in the browser for display,
// but the server is the one that enforces them.

function people(ws) { return (ws && ws.people) || []; }
function personById(ws, id) { return people(ws).find((p) => p.id === id) || null; }
function personByEmail(ws, email) {
  if (!email) return null;
  const e = String(email).toLowerCase();
  return people(ws).find((p) => (p.email || '').toLowerCase() === e) || null;
}
function kids(ws, id) { return people(ws).filter((p) => (p.parent || null) === id && p.id !== id); }
function below(ws, id) {
  const out = [], stack = [id];
  while (stack.length) {
    const x = stack.pop();
    for (const k of kids(ws, x)) if (!out.includes(k.id)) { out.push(k.id); stack.push(k.id); }
  }
  return out;
}
function access(ws, p) {
  if (!p) return 'own';
  if (ws && ws.flatAll) return 'all';
  return p.access || (kids(ws, p.id).length ? 'below' : 'own');
}
const canAssign = (ws, p) => access(ws, p) !== 'own';
function scope(ws, p) {
  const a = access(ws, p);
  return a === 'all' ? null : a === 'below' ? [p.id, ...below(ws, p.id)] : [p.id];
}
function canSee(ws, user, r) {
  if (!r) return false;
  if (user.isAdmin) return true;
  const p = user.person;
  if (!p) return false;
  const s = scope(ws, p);
  if (!s) return true;
  if (!r.owner) return canAssign(ws, p);
  return s.includes(r.owner);
}
function canEdit(ws, user, r) {
  if (user.isAdmin) return true;
  const p = user.person;
  return !!p && canSee(ws, user, r) && (r.owner === p.id || canAssign(ws, p));
}
function canAssignTo(ws, user, personId) {
  if (!personId) return true;
  if (user.isAdmin) return true;
  const p = user.person;
  if (!p || !canAssign(ws, p)) return false;
  const s = scope(ws, p);
  return !s || s.includes(personId);
}

module.exports = { people, personById, personByEmail, kids, below, access, canAssign, scope, canSee, canEdit, canAssignTo };
