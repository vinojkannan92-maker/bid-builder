// SharePoint / OneDrive through Microsoft Graph, using an app registration in
// the company's Microsoft Entra ID (client credentials, app-only access).
// The Claude API key has nothing to do with SharePoint: Microsoft has to grant
// this app access to the site separately (see README → SharePoint).
const cfg = require('./config');
const { extractText } = require('./extract');

const sp = cfg.sharepoint;
const configured = () => !!(sp.tenantId && sp.clientId && sp.clientSecret);

class SpError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }

let token = null, tokenExp = 0;
async function getToken() {
  if (token && Date.now() < tokenExp - 60000) return token;
  if (!configured()) throw new SpError(400, 'sp_not_configured', 'SharePoint is not connected. An admin needs to add the SHAREPOINT_* settings to .env.');
  const body = new URLSearchParams({ client_id: sp.clientId, client_secret: sp.clientSecret, grant_type: 'client_credentials', scope: sp.graphBase.replace(/\/v1\.0\/?$/, '') + '/.default' });
  const r = await fetch(`${sp.loginBase}/${encodeURIComponent(sp.tenantId)}/oauth2/v2.0/token`, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new SpError(502, 'sp_auth_failed', 'Microsoft rejected the SharePoint app credentials: ' + (j.error_description || j.error || r.status).toString().split('\n')[0]);
  token = j.access_token; tokenExp = Date.now() + (j.expires_in || 3600) * 1000;
  return token;
}

async function graph(path, { raw = false, tries = 3 } = {}) {
  const url = path.startsWith('http') ? path : sp.graphBase + path;
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers: { Authorization: 'Bearer ' + (await getToken()) }, redirect: 'follow' });
    if ((r.status === 429 || r.status === 503) && i < tries) { await new Promise((z) => setTimeout(z, (+r.headers.get('retry-after') || 2) * 1000)); continue; }
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      const msg = (j.error && j.error.message) || r.statusText;
      if (r.status === 401 || r.status === 403) throw new SpError(403, 'sp_forbidden', 'The SharePoint app is not allowed to read this location. Ask your Microsoft 365 admin to grant it access to the site (' + msg + ').');
      if (r.status === 404) throw new SpError(404, 'sp_not_found', 'That SharePoint site or folder was not found. Check the address and folder path.');
      throw new SpError(502, 'sp_error', 'SharePoint error: ' + msg);
    }
    return raw ? r : r.json();
  }
}

// "https://contoso.sharepoint.com/sites/Bids" → { siteId, driveId }
const siteCache = new Map();
async function resolveSite(siteUrl, driveName) {
  const key = siteUrl + '|' + (driveName || '');
  if (siteCache.has(key)) return siteCache.get(key);
  let u;
  try { u = new URL(siteUrl); } catch (_) { throw new SpError(400, 'sp_bad_url', 'Enter the SharePoint site address, like https://yourcompany.sharepoint.com/sites/Bids'); }
  const sitePath = u.pathname.replace(/\/+$/, '').replace(/\/(Shared%20Documents|Shared Documents|Forms).*$/i, '');
  const site = await graph(`/sites/${u.hostname}:${sitePath || '/'}`);
  const drives = await graph(`/sites/${site.id}/drives`);
  const list = drives.value || [];
  const drive = (driveName && list.find((d) => d.name.toLowerCase() === driveName.toLowerCase())) || list.find((d) => d.name === 'Documents' || d.name === 'Shared Documents') || list[0];
  if (!drive) throw new SpError(404, 'sp_not_found', 'That site has no document library.');
  const out = { siteId: site.id, siteName: site.displayName || site.name, driveId: drive.id, driveName: drive.name, drives: list.map((d) => d.name) };
  siteCache.set(key, out);
  return out;
}

const cleanPath = (p) => String(p || '').trim().replace(/^\/+|\/+$/g, '').replace(/^(Shared Documents|Documents)\//i, '');
const OFFICE_TO_PDF = ['.doc', '.rtf', '.odt', '.pptx', '.ppt', '.xlsx', '.xls', '.odp', '.ods'];
const DIRECT = ['.pdf', '.docx', '.txt', '.md', '.csv', '.json', '.html', '.htm', '.xml'];
const extOf = (n) => { const m = /\.[^.]+$/.exec(n || ''); return m ? m[0].toLowerCase() : ''; };
const readable = (n) => DIRECT.includes(extOf(n)) || OFFICE_TO_PDF.includes(extOf(n));

// Files in a folder, including subfolders (up to `depth` levels).
async function listFiles(driveId, folderPath, depth = 3) {
  const out = [];
  async function walk(path, d) {
    const base = path ? `/drives/${driveId}/root:/${encodeURI(path)}:/children` : `/drives/${driveId}/root/children`;
    let next = base + '?$top=200&$select=id,name,size,file,folder,lastModifiedDateTime,eTag,webUrl,parentReference';
    while (next) {
      const page = await graph(next);
      for (const it of page.value || []) {
        if (it.folder && d < depth) await walk((path ? path + '/' : '') + it.name, d + 1);
        else if (it.file) out.push({ id: it.id, name: it.name, size: it.size, modified: it.lastModifiedDateTime, eTag: it.eTag, webUrl: it.webUrl, path: path, readable: readable(it.name) });
      }
      next = page['@odata.nextLink'] || null;
      if (out.length > 2000) break;
    }
  }
  await walk(cleanPath(folderPath), 0);
  return out;
}

async function fileText(driveId, item) {
  const ext = extOf(item.name);
  if (!readable(item.name)) throw new SpError(415, 'sp_unsupported', `${item.name}: this file type can't be read.`);
  if (item.size > 40 * 1024 * 1024) throw new SpError(413, 'sp_too_large', `${item.name} is larger than 40 MB.`);
  const convert = OFFICE_TO_PDF.includes(ext);
  const r = await graph(`/drives/${driveId}/items/${item.id}/content${convert ? '?format=pdf' : ''}`, { raw: true });
  const buf = Buffer.from(await r.arrayBuffer());
  return extractText({ originalname: convert ? item.name + '.pdf' : item.name, buffer: buf, size: buf.length });
}

// A sharing link or a direct file URL someone pasted.
async function fromLink(link) {
  const enc = 'u!' + Buffer.from(String(link).trim()).toString('base64').replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  const it = await graph(`/shares/${enc}/driveItem?$select=id,name,size,file,parentReference,webUrl`);
  if (!it.file) throw new SpError(400, 'sp_not_file', 'That link points to a folder. Paste a link to the RFI file itself.');
  const text = await fileText(it.parentReference.driveId, it);
  return { name: it.name, webUrl: it.webUrl, text };
}

module.exports = { configured, resolveSite, listFiles, fileText, fromLink, readable, SpError };
