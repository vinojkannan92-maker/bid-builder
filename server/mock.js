// CLAUDE_MOCK=true: canned answers so the app can be demoed or tested without
// an API key. Token counts are estimated so budgets and usage pages still work.
const path = require('path');
const fs = require('fs');
const load = (f) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'seed', f), 'utf8'));

function respond(prompt, purpose, model) {
  let value;
  const draft = load('demo-draft.json');
  const agents = load('demo-agents.json');
  switch (purpose) {
    case 'questions': value = { questions: load('demo-questions.json') }; break;
    case 'fill_answers': { const n = (prompt.match(/^\d+\. /gm) || []).length || 8; value = { answers: Array.from({ length: n }, (_, i) => `Sample answer ${i + 1} (mock mode).`) }; break; }
    case 'rfi_analysis': value = agents.analysis; break;
    case 'agent_resumes': value = agents.resumes; break;
    case 'agent_past': value = agents.past; break;
    case 'agent_caps': value = agents.caps; break;
    case 'research': value = { precedents: [], practices: [], certs: [], talent: [] }; break;
    case 'assistant': value = { reply: 'Mock mode: I can explain the app, polish your prompts and suggest changes once a Claude API key is added.', polished: /polish/i.test(prompt) ? 'Shorten the executive summary to four sentences that lead with our past performance, price and schedule.' : '', apply: '' }; break;
    case 'questions_more': value = { questions: ['Which source and target technologies are in scope, and what versions?', 'How much data must be migrated, and what is the cutover window?', 'Which competitors are bidding, and how do you want to stand apart from them?'] }; break;
    case 'fact_check': value = { verified: 23, issues: [] }; break;
    case 'revise': value = Object.assign(draft, { reply: 'Mock mode: no real change was made. Connect a Claude API key for live revisions.' }); break;
    default: value = draft;
  }
  return {
    model: model + ' (mock)',
    stop_reason: 'end_turn',
    content: [{ type: 'text', text: JSON.stringify(value) }],
    usage: { input_tokens: Math.ceil(prompt.length / 4), output_tokens: Math.ceil(JSON.stringify(value).length / 4) },
  };
}

module.exports = { respond };
