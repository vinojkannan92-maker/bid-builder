# Bid Builder

A multi-user app for writing bid and RFI responses with Claude. A team signs in with the company's single sign-on, sees the bids its place in the org chart allows, and drafts each proposal with a set of Claude agents. Every version, prompt and edit is logged, and every Claude request is counted against the person who made it.

Built for government contractors first, but it works for any sector: banking, healthcare, construction, IT services and more.

## Two ways to start

The first time an admin signs in, the app offers two options:

1. **Set up your organization.** A guided setup covers:
   - company and sector;
   - the org chart, typed in step by step, pasted, or uploaded as a CSV;
   - the bids, one by one or from a CSV;
   - the bid library, from SharePoint folders or uploaded files.

   CSV templates for the org chart and the bids can be downloaded from the start screen.
2. **Skip setup and start drafting.** Opens a drafting session straight away with nothing but the RFI. The org chart, library and SharePoint can be added later from the dashboard. Until then, everyone who joins sees every bid.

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
- **Any kind of document.** Bid / RFI responses, **SOWs and fixed-bid proposals**, or anything else you describe. Claude interviews the user first, in rounds: the client's goals, the technical specifics of this kind of work (for a system-of-record migration: platforms, versions, data volumes, cutover rules, and so on), how the client will choose, and **who else is bidding** and how to beat them. It asks follow-up questions until nothing important is unclear.
- **Downloads in the company's brand.** Every draft downloads as **PowerPoint, Word, PDF, Excel or a web page (HTML)**, with the company logo and colours set once in Setup. Charts come out as native PowerPoint charts. The Excel file holds the numbers, with formulas for totals.
- **Assistant, always open.** An "Ask Claude" button on every screen opens a side chat. It explains the app, polishes rough prompts before you send them, suggests what to do next, and can apply a change to the open draft with one click.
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

## Quick start (any computer, one command)

```bash
git clone https://github.com/vinojkannan92-maker/bid-builder.git
cd bid-builder
./start.sh          # Mac or Linux
```

On **Windows**, double-click **`start.cmd`**. On a **Mac**, you can also double-click **`start.command`** in Finder.

The starter asks no questions. It:

1. **Uses Docker.** It starts Docker if it's installed, or **installs it automatically** if it isn't: Docker Desktop on Mac and Windows, Docker Engine on Linux. The computer may ask for an admin password once.
2. **Falls back if Docker isn't possible.** If Docker can't be installed or started (no admin rights, blocked by IT, or Windows needs a restart first), it downloads a private copy of Node.js into `.runtime/`. Nothing is installed system-wide, so the app runs anyway.
3. **Creates `.env` in demo mode** (sample company, made-up Claude answers), starts the app and opens the browser.

To use real Claude, open `.env`, set `ANTHROPIC_API_KEY=` to the company's key, and run the starter again. Demo answers switch off by themselves.

| Command | What it does |
|---|---|
| `./start.sh` / `start.cmd` | Start (or restart) the app |
| `./start.sh stop` / `start.cmd stop` | Stop it |
| `./start.sh reset` / `start.cmd reset` | Delete all data and start fresh |
| `./start.sh --no-docker` / `start.cmd -NoDocker` | Skip Docker and use the private Node.js |

Note: Docker Desktop is free for personal use and small businesses. Larger companies (more than 250 employees or more than $10M in revenue) need a paid Docker subscription. If that's a problem, use `--no-docker`, or Docker Engine on a Linux server.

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

### 3. SharePoint (optional)

The Claude API key does **not** give the app access to SharePoint. SharePoint files are private to the company, so Microsoft has to let the app in. Pasting a SharePoint location without this step won't work. The app needs its own app registration in **Microsoft Entra ID**. Your Microsoft 365 admin does this once:

1. **Entra admin center → App registrations → New registration.** Name it "Bid Builder". Single tenant. No redirect URI needed.
2. **Certificates & secrets → New client secret.** Copy the value.
3. **API permissions → Add → Microsoft Graph → Application permissions.** Choose one:
   - **`Sites.Selected`** (recommended): the app can only read sites it's explicitly granted. After admin consent, grant read access to the bids site, for example with PowerShell:
     ```powershell
     Grant-PnPAzureADAppSitePermission -AppId <client-id> -DisplayName "Bid Builder" -Site https://yourcompany.sharepoint.com/sites/Bids -Permissions Read
     ```
     You can also use the Graph API: `POST /sites/{site-id}/permissions` with role `read`.
   - **`Sites.Read.All`**: simpler, but lets the app read every site.
4. **Grant admin consent.**
5. Put the three values in `.env`:
   ```env
   SHAREPOINT_TENANT_ID=<Directory (tenant) ID>
   SHAREPOINT_CLIENT_ID=<Application (client) ID>
   SHAREPOINT_CLIENT_SECRET=<the secret value>
   ```
   For GCC High or DoD tenants, also set `SHAREPOINT_GRAPH_BASE=https://graph.microsoft.us/v1.0` and `SHAREPOINT_LOGIN_BASE=https://login.microsoftonline.us`.

Then, in the app, an admin opens **Setup → Bid library**:
1. Enter the site address, for example `https://yourcompany.sharepoint.com/sites/Bids`.
2. Enter a folder path for each library folder (Resumes, Company capabilities, Past performance, Response templates, plus an optional unsorted folder) and an **RFI folder**.
3. Click **Test connection**, then **Sync now**.

The sync reads PDF, Word, PowerPoint, Excel and text files, including subfolders. Office files that aren't .docx are converted through Microsoft's own PDF conversion. Run the sync again whenever the folders change: unchanged files are skipped, and deleted ones are removed.

When people start a bid, they can **pick the RFI from the SharePoint RFI folder** or **paste a SharePoint link** to the file, and the app reads it.

Sign-in (Okta) and SharePoint access are separate on purpose. Okta says who the person is. The Entra app registration is what lets the server read SharePoint. Access inside the app still follows the org chart.

### 4. Run it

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

### 5. First sign-in

Sign in as an admin: someone listed in `ADMIN_EMAILS`, a member of `ADMIN_GROUPS`, or, if neither is set, simply the first person to sign in. Choose **Set up your organization** or **Skip setup**. The setup wizard walks through the company, sector, org chart, bid library uploads and bids. Everyone else who signs in is matched by email. People not in the chart can add themselves (`ALLOW_SELF_JOIN=true`) or ask an admin.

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
| `FIRST_USER_IS_ADMIN` | If no admins are configured, the first person to sign in becomes admin. |
| `SHAREPOINT_*` | Entra app registration for reading SharePoint (optional). |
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
   ├─ sharepoint.js  Microsoft Graph: list folders, read files, resolve sharing links
   ├─ export.js   drafts → PowerPoint (pptxgenjs), Word (docx), PDF (pdfkit), Excel (exceljs), HTML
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

- Google Drive and Box connectors, and scheduled SharePoint syncs.
- Fill the company's own PowerPoint or Word master template (today the app applies the logo and colours to its own professional layouts).
- Email or Teams alerts for deadlines and assignments.
- Postgres option for large deployments.

## License

MIT. See [LICENSE](LICENSE).

## CSV formats

Org chart (`name,title,email,reports_to`). In `reports_to`, put the manager's email or name. Leave it blank for the top.

```csv
name,title,email,reports_to
Laura Bennett,VP Federal Programs,laura@yourcompany.com,
Rajesh Kumar,Delivery Manager,rajesh@yourcompany.com,laura@yourcompany.com
```

Bids (`name,customer,deadline,estimate,owner_email,requirement`). The deadline is YYYY-MM-DD. Leave `owner_email` blank to put the bid in the queue.

```csv
name,customer,deadline,estimate,owner_email,requirement
Help desk modernization,Federal civilian agency,2027-02-15,1800000,manoj@yourcompany.com,"24x7 service desk, 3000 users"
```

Excel: **File → Save As → CSV UTF-8**.
