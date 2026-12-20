// Every Claude request goes through here. The company's API key stays on the
// server; each request is checked for access and budget, then logged against
// the signed-in user.
const Anthropic = require('@anthropic-ai/sdk');
const cfg = require('./config');
const store = require('./db');

let anthropic = null;
const api = () => (anthropic ||= new Anthropic({ apiKey: cfg.anthropicApiKey, baseURL: cfg.anthropicBaseUrl }));

function periodStart(d = new Date()) { return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); }
function periodEnd(d = new Date()) { return new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(); }

// Is this user allowed to use Claude, and how much do they have left?
function status(user) {
  const p = user.person;
  const configured = cfg.mock || !!cfg.anthropicApiKey;
  let enabled = false, reason = '';
  if (!configured) reason = 'not_configured';
  else if (p && p.claude === false) reason = 'turned_off';
  else if (user.isAdmin) enabled = true;
  else if (!p) reason = 'not_in_org';
  else if (p.claude === true) enabled = true;
  else if (cfg.claudeAccessMode === 'all') enabled = true;
  else if (cfg.claudeAccessMode === 'groups') { enabled = user.groups.some((g) => cfg.claudeAccessGroups.includes(g)); if (!enabled) reason = 'not_in_group'; }
  else reason = 'not_granted';

  const limit = p && p.tokenLimit != null && p.tokenLimit !== '' ? Math.max(0, +p.tokenLimit) : cfg.defaultMonthlyTokenLimit;
  const used = store.usedSince(user.email, periodStart());
  const left = limit ? Math.max(0, limit - used.tokens) : null;
  if (enabled && limit && left <= 0) { enabled = false; reason = 'budget_used'; }
  const messages = {
    not_configured: 'Claude is not set up for this workspace yet. An admin needs to add the company Claude API key.',
    turned_off: 'Your Claude access has been turned off by an admin.',
    not_in_org: 'You are not in the org chart yet, so Claude is not available to you. Ask an admin to add you.',
    not_in_group: 'You don\'t have Claude access. Ask your admin to add you to the Claude group in your company sign-in.',
    not_granted: 'You don\'t have Claude access. Ask an admin to turn it on for you.',
    budget_used: 'You have used all of your Claude tokens for this month. Ask an admin to raise your limit, or wait until it resets.',
  };
  return { enabled, reason, message: messages[reason] || '', limit, used: used.tokens, left, requests: used.requests, searches: used.searches, periodStart: periodStart(), resetsAt: periodEnd(), webSearch: cfg.webSearch && !cfg.mock };
}

function parseJson(text) {
  const t = String(text || '').trim();
  const tries = [t, t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')];
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a >= 0 && b > a) tries.push(t.slice(a, b + 1));
  for (const x of tries) { try { return JSON.parse(x); } catch (_) { /* next */ } }
  return undefined;
}

class ClaudeError extends Error { constructor(status, code, message, extra) { super(message); this.status = status; this.code = code; this.extra = extra; } }

async function ask(user, { prompt, tier = 'default', webSearch = false, rfiId = null, purpose = '' }) {
  const st = status(user);
  if (!st.enabled) throw new ClaudeError(st.reason === 'budget_used' ? 429 : 403, st.reason === 'budget_used' ? 'token_budget_exceeded' : 'no_claude_access', st.message, { claude: st });
  if (typeof prompt !== 'string' || !prompt.trim()) throw new ClaudeError(400, 'bad_request', 'Empty prompt.');
  if (prompt.length > cfg.maxPromptChars) throw new ClaudeError(413, 'too_large', 'This request is too large. Untick some files and try again.');
  const estimate = Math.ceil(prompt.length / 4);
  if (st.limit && estimate > st.left) throw new ClaudeError(429, 'token_budget_exceeded', `This request needs about ${estimate.toLocaleString()} tokens, but you only have ${st.left.toLocaleString()} left this month. Untick some files, or ask an admin to raise your limit.`, { claude: st });
  const t = ['quick', 'default', 'complex'].includes(tier) ? tier : 'default';
  const model = cfg.models[t];
  const useSearch = !!webSearch && cfg.webSearch && !cfg.mock;

  let msg;
  if (cfg.mock) msg = require('./mock').respond(prompt, purpose, model);
  else {
    try {
      const stream = api().messages.stream({
        model,
        max_tokens: cfg.maxOutputTokens[t],
        system: 'You are part of a bid and proposal team tool. Follow the instructions exactly. When asked for JSON, reply with one valid JSON value only: no prose, no code fences.',
        messages: [{ role: 'user', content: prompt }],
        ...(useSearch ? { tools: [{ type: cfg.webSearchTool, name: 'web_search', max_uses: cfg.webSearchMaxUses }] } : {}),
      });
      msg = await stream.finalMessage();
    } catch (e) {
      const s = e && e.status;
      if (s === 429 || s === 529) throw new ClaudeError(429, 'rate_limited', 'Claude is busy right now. Wait a minute and try again.');
      if (s === 401 || s === 403) throw new ClaudeError(502, 'api_key_rejected', 'The company Claude API key was rejected. Ask an admin to check it.');
      if (s === 400) throw new ClaudeError(502, 'api_bad_request', 'Claude could not process this request: ' + ((e.error && e.error.error && e.error.error.message) || e.message));
      throw new ClaudeError(502, 'api_error', 'Claude could not be reached. Try again.');
    }
  }

  const u = msg.usage || {};
  const row = {
    at: Date.now(), email: user.email, person_id: user.person ? user.person.id : null, rfi_id: rfiId, purpose: String(purpose || '').slice(0, 80), model: msg.model || model,
    input_tokens: u.input_tokens || 0, output_tokens: u.output_tokens || 0, cache_read_tokens: u.cache_read_input_tokens || 0, cache_write_tokens: u.cache_creation_input_tokens || 0,
    web_searches: (u.server_tool_use && u.server_tool_use.web_search_requests) || 0,
  };
  store.addUsage(row);

  const text = (msg.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('');
  const sources = [];
  for (const b of msg.content || []) {
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) if (r.url) sources.push({ url: r.url, title: r.title || r.url });
    if (b.type === 'text' && Array.isArray(b.citations)) for (const c of b.citations) if (c.url) sources.push({ url: c.url, title: c.title || c.url });
  }
  const seen = new Set();
  const uniq = sources.filter((s) => /^https:\/\//.test(s.url) && !seen.has(s.url) && seen.add(s.url));
  const value = parseJson(text);
  const tokens = row.input_tokens + row.output_tokens + row.cache_read_tokens + row.cache_write_tokens;
  if (value === undefined) throw new ClaudeError(502, 'bad_json', 'Claude\'s answer could not be read. Try again.', { text: text.slice(0, 2000), tokens, claude: status(user) });
  return { value, sources: uniq, tokens, truncated: msg.stop_reason === 'max_tokens', claude: status(user) };
}

module.exports = { status, ask, ClaudeError, periodStart };
