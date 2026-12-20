require('dotenv').config();

const list = (v) => String(v || '').split(',').map((s) => s.trim()).filter(Boolean);
const bool = (v, d = false) => (v == null || v === '' ? d : /^(1|true|yes|on)$/i.test(String(v)));
const int = (v, d) => (v == null || v === '' || isNaN(+v) ? d : Math.max(0, Math.floor(+v)));

const cfg = {
  port: int(process.env.PORT, 3000),
  appUrl: (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, ''),
  production: process.env.NODE_ENV === 'production',
  sessionSecret: process.env.SESSION_SECRET || '',

  // Sign-in
  authMode: (process.env.AUTH_MODE || 'oidc').toLowerCase(), // 'oidc' (Okta, Entra ID, Google, any OIDC) or 'dev'
  allowDevLoginInProduction: bool(process.env.ALLOW_DEV_LOGIN_IN_PRODUCTION),
  oidc: {
    issuer: process.env.OIDC_ISSUER || '',
    clientId: process.env.OIDC_CLIENT_ID || '',
    clientSecret: process.env.OIDC_CLIENT_SECRET || '',
    redirectUri: process.env.OIDC_REDIRECT_URI || '',
    scopes: process.env.OIDC_SCOPES || 'openid profile email groups',
    groupsClaim: process.env.OIDC_GROUPS_CLAIM || 'groups',
  },
  adminEmails: list(process.env.ADMIN_EMAILS).map((e) => e.toLowerCase()),
  adminGroups: list(process.env.ADMIN_GROUPS),
  allowSelfJoin: bool(process.env.ALLOW_SELF_JOIN, true),

  // Claude
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  anthropicBaseUrl: process.env.ANTHROPIC_BASE_URL || undefined,
  models: {
    quick: process.env.CLAUDE_MODEL_QUICK || 'claude-haiku-5-5',
    default: process.env.CLAUDE_MODEL_DEFAULT || 'claude-sonnet-5-5',
    complex: process.env.CLAUDE_MODEL_COMPLEX || 'claude-opus-5-5',
  },
  maxOutputTokens: { quick: 4000, default: int(process.env.CLAUDE_MAX_OUTPUT_TOKENS, 12000), complex: int(process.env.CLAUDE_MAX_OUTPUT_TOKENS_COMPLEX, 16000) },
  webSearch: bool(process.env.CLAUDE_WEB_SEARCH, true),
  webSearchTool: process.env.CLAUDE_WEB_SEARCH_TOOL || 'web_search_20250305',
  webSearchMaxUses: int(process.env.CLAUDE_WEB_SEARCH_MAX_USES, 5),
  mock: bool(process.env.CLAUDE_MOCK),

  // Who may use Claude, and how much
  claudeAccessMode: (process.env.CLAUDE_ACCESS_MODE || 'groups').toLowerCase(), // 'all' | 'groups' | 'manual'
  claudeAccessGroups: list(process.env.CLAUDE_ACCESS_GROUPS),
  defaultMonthlyTokenLimit: int(process.env.DEFAULT_MONTHLY_TOKEN_LIMIT, 2000000), // 0 = unlimited
  maxPromptChars: int(process.env.MAX_PROMPT_CHARS, 600000),

  // First person to sign in becomes admin when no ADMIN_EMAILS / ADMIN_GROUPS are set.
  firstUserAdmin: bool(process.env.FIRST_USER_IS_ADMIN, true),

  // SharePoint / OneDrive (Microsoft Graph, app-only). Leave blank to use uploads only.
  sharepoint: {
    tenantId: process.env.SHAREPOINT_TENANT_ID || '',
    clientId: process.env.SHAREPOINT_CLIENT_ID || '',
    clientSecret: process.env.SHAREPOINT_CLIENT_SECRET || '',
    // Commercial cloud by default. GCC High: https://graph.microsoft.us/v1.0 and https://login.microsoftonline.us
    graphBase: (process.env.SHAREPOINT_GRAPH_BASE || 'https://graph.microsoft.com/v1.0').replace(/\/$/, ''),
    loginBase: (process.env.SHAREPOINT_LOGIN_BASE || 'https://login.microsoftonline.com').replace(/\/$/, ''),
  },
};

module.exports = cfg;
