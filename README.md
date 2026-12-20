# Bid Builder

A multi-user app for writing bid and RFI responses with Claude. A team signs in with the company's single sign-on, sees the bids its place in the org chart allows, and drafts each proposal with a set of Claude agents. Every version, prompt and edit is logged, and every Claude request is counted against the person who made it.

Built for government contractors first, but it works for any sector: banking, healthcare, construction, IT services and more.

## What it does

- **One-time setup** (admins): company and sector, the org chart (any shape: a flat team, one lead, or many levels), the bid library folders, and the bids.
- **Access follows the org chart.** People with no one under them see only their own bids. Anyone with people under them sees their team's bids and can assign bids from the queue. Admins see everything. The server enforces this on every request.
- **Claude agents per bid.**
  1. An intake step asks for the client's RFI document (upload a PDF or Word file, or paste the text).
  2. Claude asks clarifying questions.
  3. Agents run: an RFI analysis agent, then a resume agent, a past performance agent, a capabilities agent and (optionally) a web research agent, in parallel.
  4. A lead agent writes the draft in the company's response template.
  5. A fact-check pass compares every claim with the library files.
  6. The reviewer gives feedback until they're happy. Each round is a new version.
- **Tracking.** A dashboard, a pipeline laid out as the org chart with deadline-health colours, a flow-chart org chart, a full activity log per bid (who, when, what changed, before and after), version history with the prompt behind each version, and a downloadable session file.
- **Claude access and token budgets.** Admins decide who can use Claude and set a monthly token limit per person. Everyone sees their own usage and what's left; admins see the whole team.

## How Claude access works

Claude runs on **the company's Claude API account**. The API key lives only on the server (in `.env`) and is never sent to browsers.

> Third-party products can't use people's personal claude.ai logins or subscriptions. Anthropic's terms require API keys for apps like this one. So "the user's Claude access" here means access that the company grants inside this app, paid for by the company's API account.

On every Claude request the server:

1. Checks the user is signed in (company SSO).
2. Checks the user has Claude access. This depends on `CLAUDE_ACCESS_MODE`:
   - `all`: everyone in the org chart.
   - `groups`: only members of the SSO groups in `CLAUDE_ACCESS_GROUPS`, for example an Okta group called `BidBuilder-Claude`.
   - `manual`: only people an admin switches on.

   Admins can also switch any person on or off on the **Usage** page. If the user has no access, the request is refused with a clear message ("You don't have Claude access. Ask your admin…") and the UI shows it.
3. Checks the user's monthly token budget (`DEFAULT_MONTHLY_TOKEN_LIMIT`, or the person's own limit). If the request would go over, it's refused with how many tokens are left.
4. Checks the user may edit the bid the request is for.
5. Calls Claude, records the tokens used against that user, and returns the updated "used / left" numbers.

Users see their usage in the top bar and on the **Usage** page. Admins also see every person's usage, can switch access on or off, and can change limits.

For cost reporting on Anthropic's side, give this app its own workspace and API key in the Claude Console.

## Quick start with Docker (demo, no Okta, no API key)

```bash
git clone https://github.com/vinojkannan92-maker/bid-builder.git && cd bid-builder
printf 'SESSION_SECRET=%s\nAUTH_MODE=dev\nCLAUDE_MOCK=true\nCLAUDE_ACCESS_MODE=all\nADMIN_EMAILS=laura.bennett@northwind.example\n' "$(openssl rand -hex 32)" > .env
docker compose up -d
docker compose exec app npm run seed
```

Open http://localhost:3000 and pick a person. Laura Bennett is the admin.

## Quick start without Docker (local demo, no Okta, no API key)

```bash
git clone https://github.com/<owner>/bid-builder.git
cd bid-builder
npm install
cp .env.example .env
```

Edit `.env`:

```env
SESSION_SECRET=<paste a long random string>
AUTH_MODE=dev
CLAUDE_MOCK=true
CLAUDE_ACCESS_MODE=all
ADMIN_EMAILS=laura.bennett@northwind.example
```

Then:

```bash
npm run seed      # loads the sample company: 13 people, 11 bids, 35 library files
npm start         # http://localhost:3000
```

Pick a person on the sign-in page. Laura Bennett is the admin. Manoj Pillai is a developer who sees only his own bid. `CLAUDE_MOCK=true` returns canned answers so you can click through without an API key.

To use real Claude, set `ANTHROPIC_API_KEY` and `CLAUDE_MOCK=false`.

## Production setup

### 1. Claude API key

Create a key at https://platform.claude.com/settings/keys (ideally in a workspace just for this app) and put it in `.env` as `ANTHROPIC_API_KEY`.

### 2. Okta (or any OpenID Connect provider)

In the Okta Admin Console:

1. **Applications → Create App Integration → OIDC - OpenID Connect → Web Application.**
2. **Sign-in redirect URI:** `https://YOUR-APP-HOST/auth/callback`
3. **Sign-out redirect URI:** `https://YOUR-APP-HOST/`
4. **Assignments:** assign the people or groups who should be able to sign in.
5. **Groups claim:** on the authorization server (Security → API → Authorization Servers → default → Claims), add a claim named `groups`, included in the ID token, value type Groups, with a filter such as *Starts with* `BidBuilder-`.
6. Create two groups, for example `BidBuilder-Claude` (may use Claude) and `BidBuilder-Admins` (workspace admins), and add people.

Then in `.env`:

```env
NODE_ENV=production
APP_URL=https://YOUR-APP-HOST
AUTH_MODE=oidc
OIDC_ISSUER=https://YOUR-COMPANY.okta.com/oauth2/default
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...
OIDC_REDIRECT_URI=https://YOUR-APP-HOST/auth/callback
CLAUDE_ACCESS_MODE=groups
CLAUDE_ACCESS_GROUPS=BidBuilder-Claude
ADMIN_GROUPS=BidBuilder-Admins
```

Microsoft Entra ID and Google Workspace work the same way. Use their OIDC issuer URL and make sure the `email` claim (and `groups`, if you use group-based access) is in the ID token.

People are matched to the org chart by **email**, so enter each person's work email in the org chart during setup.

### 3. Run it

**With Docker (recommended).** No Node.js, packages or versions to install: everything is inside the image.

```bash
git clone https://github.com/vinojkannan92-maker/bid-builder.git
cd bid-builder
cp .env.example .env        # then fill in the API key, session secret and Okta settings
docker compose up -d        # pulls the prebuilt image and starts it on port 3000
docker compose exec app npm run seed   # optional: load the sample company
```

Useful commands:

```bash
docker compose logs -f      # see what the app is doing
docker compose pull && docker compose up -d   # update to the latest version
docker compose down         # stop (your data stays in the bidbuilder-data volume)
```

Without the repo at all, one command is enough:

```bash
docker run -d --name bid-builder -p 3000:3000 --env-file .env -v bidbuilder-data:/app/data ghcr.io/vinojkannan92-maker/bid-builder:latest
```

The image is built and published automatically by GitHub Actions on every push to `main` (see `.github/workflows/docker.yml`), for both Intel/AMD and ARM servers. To build it yourself instead: `docker compose up -d --build`.

Back up the `bidbuilder-data` volume: it holds the database.

**Without Docker** (Node.js 20 or newer):

```bash
npm ci --omit=dev
NODE_ENV=production npm start
```

Put it behind HTTPS (a load balancer or a reverse proxy such as nginx). Session cookies are marked secure when `APP_URL` starts with `https://`.

### 4. First sign-in

Sign in as an admin (listed in `ADMIN_EMAILS` or a member of `ADMIN_GROUPS`). The setup wizard walks through the company, sector, org chart, bid library uploads and bids. Everyone else who signs in is matched by email. People not in the chart can add themselves (`ALLOW_SELF_JOIN=true`) or ask an admin.

## Settings

All settings are in `.env`. See [`.env.example`](.env.example) for the full list with comments.

| Setting | What it does |
|---|---|
| `ANTHROPIC_API_KEY` | Company Claude API key. Server only. |
| `CLAUDE_MODEL_QUICK` / `_DEFAULT` / `_COMPLEX` | Models for light work, agents, and drafting/revisions. |
| `CLAUDE_WEB_SEARCH` | Turn the web research agent on or off. Web searches are billed per search. |
| `CLAUDE_ACCESS_MODE`, `CLAUDE_ACCESS_GROUPS` | Who may use Claude. |
| `DEFAULT_MONTHLY_TOKEN_LIMIT` | Tokens per person per calendar month (0 = no limit). |
| `AUTH_MODE` | `oidc` for SSO, `dev` for local demos (refused in production). |
| `OIDC_*` | Your identity provider's app settings. |
| `ADMIN_EMAILS`, `ADMIN_GROUPS` | Who is a workspace admin. |
| `ALLOW_SELF_JOIN` | Let signed-in people add themselves to the org chart. |
| `DATABASE_FILE` | SQLite file location. Back it up. |

## Architecture

```
Browser (public/index.html + app.js)
   │  fetch /api/*  (session cookie)
   ▼
Express server (server/)
   ├─ auth.js     OIDC sign-in (Okta, Entra, Google) or dev picker; SQLite sessions
   ├─ access.js   org-chart visibility rules (enforced on every request)
   ├─ claude.js   access + budget checks, calls Claude with the company key, logs usage
   ├─ extract.js  PDF / Word / text → plain text for the agents
   └─ db.js       SQLite: workspace, bids, versions, library, usage, audit
   │
   ▼
Claude API (api.anthropic.com)
```

- **Data:** one SQLite file (`DATABASE_FILE`). Bids are stored as JSON documents. Usage and audit rows are relational so they can be summed.
- **Prompts** are built in the browser and sent to `/api/claude`. Only signed-in users with Claude access and edit rights on that bid can send them, and each is size- and budget-checked.
- **Budget timing:** a request is checked before it runs, using an estimate from its size, so one large request can go slightly over the limit.
- **Concurrency:** every bid has a revision number. If two people save the same bid at once, the second gets a "someone else changed this" message and a refreshed view.

## Roadmap ideas

- SharePoint / Google Drive connectors for the library and RFI folders, instead of uploads.
- Export the final draft to Word using the company template.
- Email or Teams alerts for deadlines and assignments.
- Postgres option for large deployments.

## License

MIT. See [LICENSE](LICENSE).
