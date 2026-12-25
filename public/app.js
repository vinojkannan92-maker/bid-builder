{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=s=>+String(s??'').replace(/[^0-9.]/g,'')||0;
const usd=n=>n>=1e6?'$'+(n/1e6).toFixed(2).replace(/\.?0+$/,'')+'M':n>=1e3?'$'+Math.round(n/1e3)+'K':'$'+Math.round(n);
const COL=['#0a2540','#ff5c8a','#3fa9e6','#7fb3d5','#c2185b','#9aa9b8','#1f6fb2'];
const AVC=['#8fd3ff','#ffd27a','#ff9db8','#9ff0c6','#c9b6ff','#ffc29b','#a9c3dd'];

const SAMPLE_REQ=`RFP 26-0412 · Case Management Platform Modernization (federal civilian agency)
Scope: migrate 85 Spring Boot 2.7 services from Java 11 to Java 21 and Spring Boot 3.x; replace deprecated javax APIs with jakarta; containerize on Red Hat OpenShift.
Must keep FedRAMP Moderate controls (NIST 800-53) in place through cutover with zero unplanned downtime.
Period of performance: 6 months. Key personnel: Technical Lead / Architect, DevSecOps Lead.
Public Trust clearance required. Past performance on similar migrations is weighted 30%. Price is weighted 30%.`;


let DOCS=[];
const FORMAT=`Write to production standard: as polished and specific as a top proposal team's work. If the answers name competitors, include a page (or a clear part of one) on why this company is the better choice, built only on facts from the files.
Return only JSON with this shape:
{"title":string,
 "sections":[{"title":string,"body":string,"evidence":[string],"chart"?:{"type":"pie"|"bar"|"line","title":string,"labels":[string],"values":[number],"unit":"$"|"%"|""}}],
   // 5-9 pages. If the folder has a current proposal template, follow its section order and style exactly; otherwise use the best-practice structure from the research.
   // Plain text, \\n for line breaks, "• " for bullets. Write each section as customer need → our feature → benefit → proof.
   // "evidence" = exact file names from the folder that support the section's claims (empty only for pages restating the requirement).
   // Include a Price page that explains, lever by lever, how the company can deliver under the estimate while keeping its margin, with the dollar saving of each lever and how it was worked out.
   // Add charts wherever a chart makes the point faster; include a cost breakdown pie that sums to the suggested price and shows the margin.
 "team":[{"name":string,"role":string,"fit":number 0-100,"why":string}],   // every person whose resume is in the folder, best fit first; role "Not proposed" if weak
 "folder_scan":[{"file":string,"verdict":"gold"|"useful"|"not relevant","picked":string}],   // EVERY file in the folder: what you took from it, or why you skipped it
 "compliance":[{"req":string,"where":string,"evidence":string,"status":"met"|"partial"|"gap"}],   // every requirement in the bid and answers
 "pricing":{"estimate":number,"suggested_price":number,"margin_pct":number,"strategies":[{"lever":string,"how":string,"saves":string,"precedent":string}],"sources":[{"title":string,"url":string}]},
   // suggested_price: realistic, under the estimate, keeps the needed margin. If the user gave a price, test it and say if it is unrealistic.
   // Each lever must be concrete and specific to THIS bid and THIS company's files (reused assets, rates, teaming partners, contract structure, schedule), never generic advice like "do testing".
   // precedent: how real winning bidders used this lever, from the research, naming who and where; if research has none, say so plainly.
 "suggestions":[{"type":"win"|"price"|"resume"|"gap","text":string}],   // 5-7 internal suggestions: win point, pricing advice, how to reword a specific resume, gaps to fix
 "outside":[{"type":"hire"|"cert"|"practice"|"market","text":string,"url"?:string}],   // 4-6 from the outside world: who to hire or search for (e.g. on LinkedIn) and with what skills, certifications to earn, proposal best practices, how to market the win
 "rationale":{"why":string,"win":[string],"risks":[string]}}   // why = 2-4 sentences on why the draft is built this way and why it can win
Hard rules: every fact about the company or its people must come from the folder files; never invent names, numbers, certifications, awards, clearances or quotes. Mark any figure you calculate as an estimate and show the inputs. Outside-world facts must come from the research and keep their URLs.`;

function docsText(){return allDocs().filter(d=>S.sel.includes(d.id)).map(d=>`--- FILE: ${d.name}\n${d.text}`).join('\n\n')}

function fmt(v,u){return u==='$'?usd(v):u==='%'?Math.round(v)+'%':String(Math.round(v*10)/10)}
function chartHTML(c){
  if(!c||!Array.isArray(c.values)||!c.values.length)return '';
  const L=c.labels||[],V=c.values.map(v=>+v||0),u=c.unit||'',T=`<h4>${esc(c.title)}</h4>`;
  if(c.type==='pie'){const tot=V.reduce((a,b)=>a+b,0)||1;let a=0;const r=60,C=2*Math.PI*r;
    const arcs=V.map((v,i)=>{const d=v/tot*C,s=`<circle cx="75" cy="75" r="${r}" fill="none" stroke="${COL[i%COL.length]}" stroke-width="26" stroke-dasharray="${d} ${C-d}" stroke-dashoffset="${-a}" transform="rotate(-90 75 75)"/>`;a+=d;return s}).join('');
    return `<div class="chart">${T}<div class="pie"><svg viewBox="0 0 150 150" role="img" aria-label="${esc(c.title)}">${arcs}</svg><ul>${V.map((v,i)=>`<li><i style="background:${COL[i%COL.length]}"></i>${esc(L[i])}<span>${fmt(v,u)}${u!=='%'?` · ${Math.round(v/tot*100)}%`:''}</span></li>`).join('')}</ul></div></div>`}
  if(c.type==='line'){const W=600,H=220,P=34,mx=Math.max(...V)||1,n=V.length,x=i=>P+(n>1?i*(W-2*P)/(n-1):0),y=v=>H-P-(v/mx)*(H-2*P);
    const pts=V.map((v,i)=>`${x(i)},${y(v)}`).join(' ');
    return `<div class="chart line">${T}<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(c.title)}"><line x1="${P}" y1="${H-P}" x2="${W-P}" y2="${H-P}" stroke="#c9d6e4"/><polygon points="${x(0)},${H-P} ${pts} ${x(n-1)},${H-P}" fill="#ff5c8a22"/><polyline points="${pts}" fill="none" stroke="#ff5c8a" stroke-width="3"/>${V.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="5" fill="#0a2540"/><text x="${x(i)}" y="${y(v)-12}" text-anchor="middle" font-size="14" font-weight="700" fill="#0a2540">${esc(fmt(v,u))}</text><text x="${x(i)}" y="${H-10}" text-anchor="middle" font-size="13" fill="#6a7f96">${esc(L[i])}</text>`).join('')}</svg></div>`}
  const mx=Math.max(...V)||1;
  return `<div class="chart bars">${T}${V.map((v,i)=>`<div class="b"><span>${esc(L[i])}</span><div class="t"><i style="width:${v/mx*100}%"></i></div><b>${fmt(v,u)}</b></div>`).join('')}</div>`;
}
function teamTable(t){return `<table class="team"><thead><tr><th>Person</th><th>Role</th><th>Fit</th><th>Why</th></tr></thead><tbody>${t.map(m=>{const f=Math.max(0,Math.min(100,+m.fit||0));return `<tr><td><b>${esc(m.name)}</b></td><td>${esc(m.role)}</td><td><span class="fit ${f>=85?'hi':''}"><i style="width:${f*0.5}px"></i>${f}</span></td><td>${esc(m.why)}</td></tr>`}).join('')}</tbody></table>`}
function teamIdx(p){const i=(p.sections||[]).findIndex(s=>/team|personnel|staff/i.test(s.title));return i<0?1:i}



const VIS=['Pie chart: team skill mix','Bar chart: fit score by person','Pie chart: cost breakdown','Bar chart: our price vs the estimate','Line graph: delivery projection by month','Bar chart: risk by area'];
const STATUS=['Queued','Assigned','In progress','In review','Submitted'];
const STC={Queued:'#a9c3dd','Assigned':'#8fd3ff','In progress':'#ffd27a','In review':'#c9b6ff','Submitted':'#7be0a8'};
const stCls=s=>({Queued:'st-Queued',Assigned:'st-Assigned','In progress':'st-prog','In review':'st-rev',Submitted:'st-sub'}[s]||'st-Queued');
const STAGE=['RFI document','Questions','Library','Draft'];
const SECTORS=['Government — federal','Government — state and local','Defense and aerospace','Banking and financial services','Insurance','Healthcare and life sciences','IT services and consulting','Construction and engineering','Energy and utilities','Telecommunications','Education','Manufacturing','Nonprofit and grants','Other'];
const FOLDERS=[['resumes','Resumes'],['capabilities','Company capabilities'],['past','Past performance responses'],['templates','Response templates'],['misc','Shared drive (unsorted)']];
const folderOf=d=>d.folder||'misc';
const libPath=k=>(WS&&WS.paths&&WS.paths[k])||('SharePoint › Bid Library › '+(FOLDERS.find(f=>f[0]===k)||['',''])[1]);
function progPct(r){if(r.status==='Submitted')return 100;if(r.status==='In review')return 90;if(r.prop)return Math.min(85,60+5*Math.max(0,(r.ver||1)-1));if(!r.owner)return 0;if(!r.startedAt)return 5;return [10,25,40,50][r.step||0]}
function health(r){const d=daysLeft(r.deadline),pg=progPct(r);if(r.status==='Submitted')return ['done','Submitted','#5aa9ff'];if(d!=null&&d<0)return ['late','Overdue','#ff5c8a'];if(d!=null&&d<=7&&pg<60)return ['risk','At risk','#ff5c8a'];if(d!=null&&d<=7)return ['soon','Due soon','#ffd27a'];return ['ok','On track','#4fd18b']}
function hbar(r,wide){const h=health(r),pg=progPct(r);return `<div title="${esc(h[1])} · ${pg}% done" style="display:flex;align-items:center;gap:8px;min-width:${wide?160:110}px"><div style="flex:1;height:8px;background:var(--deep);border-radius:4px;overflow:hidden"><i style="display:block;height:100%;width:${Math.max(4,pg)}%;background:${h[2]}"></i></div><small style="color:${h[2]};font-weight:600;white-space:nowrap">${esc(h[1])}</small></div>`}
const ACC={own:'Only their own bids',below:'Everything under them',all:'All bids'};

/* ---------- state ---------- */
let sample=null,mode='loading',WS=null,RF={},ME=null,memVer={},MEINFO=null,CL={enabled:false,message:''},USAGE=null,lastSync=0;
let V={view:'loading',rfi:null,tab:'work',filter:'all',q:'',verV:null,verProp:null,su:{step:0,cur:null,done:[],rootMode:false},sel:null,newRfi:false,actOnly:false};
let Q={vis:[],note:''},timer=null,pendingRender=false;

/* ---------- small helpers ---------- */
const uid=()=>Math.random().toString(36).slice(2,8)+Date.now().toString(36).slice(-4);
const pad=n=>String(n).padStart(2,'0');
const iso=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const pd=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s||'');return m?new Date(+m[1],m[2]-1,+m[3]):null};
const daysLeft=s=>{const d=pd(s);return d?Math.round((d-pd(iso()))/864e5):null};
const fdate=s=>{const d=pd(s);return d?d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'–'};
const fts=t=>t?new Date(t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'–';
const fday=t=>t?new Date(t).toLocaleDateString('en-US',{month:'short',day:'numeric'}):'–';
const ini=n=>String(n||'?').split(/\s+/).map(w=>w[0]||'').join('').slice(0,2).toUpperCase();
const avc=id=>AVC[[...String(id)].reduce((a,c)=>a+c.charCodeAt(0),0)%AVC.length];
const av=p=>`<span class="av" style="background:${p?avc(p.id):'#24507f'}">${p?esc(ini(p.name)):'–'}</span>`;
const clone=o=>JSON.parse(JSON.stringify(o??null));
function toast(t,ms=3500){const e=$('toast');e.textContent=t;e.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>e.hidden=true,ms)}
function dlChip(r){if(r.status==='Submitted')return `<span class="dl" style="color:#8ff0bb">Submitted</span>`;const d=daysLeft(r.deadline);if(d==null)return '<span class="dl">No deadline</span>';return `<span class="dl ${d<0?'late':d<=7?'soon':''}">${d<0?Math.abs(d)+' days overdue':d===0?'Due today':d+' days left'}</span>`}

/* ---------- people & access ---------- */
const P=()=>(WS&&WS.people)||[];
const person=id=>P().find(p=>p.id===id);
const kids=id=>P().filter(p=>(p.parent||null)===id&&p.id!==id);
const roots=()=>P().filter(p=>!p.parent||!person(p.parent));
function below(id){const out=[],st=[id];while(st.length){const x=st.pop();for(const k of kids(x))if(!out.includes(k.id)){out.push(k.id);st.push(k.id)}}return out}
function access(p){if(!p)return 'own';if(MEINFO&&MEINFO.isAdmin&&ME&&p.id===ME.id)return 'all';if(WS&&WS.flatAll)return 'all';return p.access||(kids(p.id).length?'below':'own')}
const canAssign=(p=ME)=>access(p)!=='own';
function scope(p=ME){const a=access(p);return a==='all'?null:a==='below'?[p.id,...below(p.id)]:[p.id]}
function canSee(r,p=ME){if(!p||!r)return false;const s=scope(p);if(!s)return true;if(!r.owner)return canAssign(p);return s.includes(r.owner)}
const canEdit=(r,p=ME)=>canSee(r,p)&&(r.owner===p.id||canAssign(p));
function assignable(p=ME){const s=scope(p);return s?s.map(person).filter(Boolean):P().slice()}
function treeOrder(){const out=[],seen=new Set();const walk=(p,d)=>{if(seen.has(p.id))return;seen.add(p.id);out.push({p,d});kids(p.id).forEach(k=>walk(k,d+1))};roots().forEach(r=>walk(r,0));P().forEach(p=>walk(p,0));return out}
const meName=()=>ME?ME.name+(ME.title?' ('+ME.title+')':''):'Workspace setup';
const visible=()=>Object.values(RF).filter(r=>canSee(r)).sort((a,b)=>(a.deadline||'9999').localeCompare(b.deadline||'9999'));
const R=()=>RF[V.rfi];

/* ---------- server calls ---------- */
async function call(method,url,body){
  const r=await fetch(url,{method,headers:body&&!(body instanceof FormData)?{'Content-Type':'application/json'}:{},body:body instanceof FormData?body:body?JSON.stringify(body):undefined,credentials:'same-origin'});
  if(r.status===401){location.href='/auth/login';throw {code:'signed_out',message:'Signed out'}}
  let data=null;try{data=await r.json()}catch(e){}
  if(!r.ok)throw Object.assign({status:r.status},data||{code:'http_'+r.status,message:'Request failed ('+r.status+')'});
  return data;
}
const queues={},tmr={},dirty={};
function q(key,fn){queues[key]=(queues[key]||Promise.resolve()).then(fn).catch(e=>saveErr(e));return queues[key]}
function saveErr(e){if(e&&e.code==='conflict'&&e.current){RF[e.current.id]=e.current;delete dirty[e.current.id];toast(e.message,6000);softRender();return}toast((e&&e.message)||'Could not save. Try again.',6000)}
function saveWs(delay=500){if(mode!=='live'||!MEINFO.isAdmin)return;dirty.ws=1;clearTimeout(tmr.ws);tmr.ws=setTimeout(()=>q('ws',async()=>{const x=await call('PUT','/api/workspace',WS);delete dirty.ws;WS.updatedAt=x.updatedAt}),delay)}
function saveRfi(r,delay=600){
  if(mode!=='live')return;r.updatedAt=Date.now();if(r.log&&r.log.length>1000)r.log=r.log.slice(-1000);if(r.chat&&r.chat.length>200)r.chat=r.chat.slice(-200);
  dirty[r.id]=1;clearTimeout(tmr[r.id]);
  tmr[r.id]=setTimeout(()=>q(r.id,async()=>{const cur=RF[r.id];if(!cur){delete dirty[r.id];return}
    if(!cur.rev){const x=await call('POST','/api/rfis',cur);cur.rev=x.rev;cur.rev_at=x.rev_at}
    else{const x=await call('PUT','/api/rfis/'+encodeURIComponent(cur.id),cur);cur.rev=x.rev;cur.rev_at=x.rev_at}
    if(!tmr[r.id+'_again'])delete dirty[r.id];}),delay);
}
function delRfi(id){const r=RF[id];delete RF[id];if(r&&r.rev)q(id,()=>call('DELETE','/api/rfis/'+encodeURIComponent(id)))}
function logR(r,kind,text,who){(r.log=r.log||[]).push({t:Date.now(),who:who||meName(),kind,text:String(text)})}
function addVersion(r,prompt,reply,by){
  r.ver=(r.ver||0)+1;(r.versions=r.versions||[]).push({v:r.ver,at:Date.now(),by:by||meName(),prompt:prompt||'',reply:reply||''});
  memVer[r.id+':'+r.ver]=clone(r.prop);const v=r.ver,body={v,at:Date.now(),by:by||meName(),prompt:prompt||'',prop:clone(r.prop)};
  q(r.id,async()=>{if(!RF[r.id]||!RF[r.id].rev)return;await call('PUT','/api/rfis/'+encodeURIComponent(r.id)+'/versions/'+v,body)});
}
async function loadVersion(r,v){const k=r.id+':'+v;if(memVer[k])return memVer[k];try{const x=await call('GET','/api/rfis/'+encodeURIComponent(r.id)+'/versions/'+v);memVer[k]=clone(x.prop);return memVer[k]}catch(e){return null}}
function startWork(r){if(!r.startedAt&&r.owner){r.startedAt=Date.now();logR(r,'Work started','Draft workspace opened')}if(r.owner&&(r.status==='Assigned'||r.status==='Queued'))r.status='In progress'}

/* ---------- Claude (through the server) ---------- */
const claudeApi={
  async json(prompt,o={}){
    try{const x=await call('POST','/api/claude',{prompt,tier:o.modelTier||'default',webSearch:!!o.webSearch,rfiId:o.rfiId||null,purpose:o.purpose||''});
      if(x.claude){CL=x.claude;drawUsageChip()}
      if(o.webSearch&&x.value&&typeof x.value==='object'&&x.sources&&x.sources.length)x.value._sources=x.sources;
      return x.value}
    catch(e){if(e&&e.claude){CL=e.claude;drawUsageChip();sample=CL.enabled?claudeApi:null}
      throw {code:e.code==='rate_limited'?'rate_limited':e.code,message:e.message||'Claude request failed.'}}
  },
  async limits(){return {webSearch:!!CL.webSearch}}
};
function noAccess(){toast(CL.message||'You don\'t have Claude access.',7000)}

/* ---------- boot ---------- */
async function loadMe(){MEINFO=await call('GET','/api/me');CL=MEINFO.claude;sample=CL.enabled?claudeApi:null}
async function syncRfis(full){
  const x=await call('GET','/api/rfis'+(full||!lastSync?'':'?since='+lastSync));
  const ids=new Set(x.ids);
  for(const id of Object.keys(RF))if(!ids.has(id)&&RF[id].rev&&!dirty[id])delete RF[id];
  for(const r of x.rfis)if(!dirty[r.id])RF[r.id]=r;
  lastSync=x.now-2000;
}
function pickMe(){ME=MEINFO&&MEINFO.personId?person(MEINFO.personId):null;if(!ME&&MEINFO&&MEINFO.isAdmin)ME={id:'__admin',name:MEINFO.name,title:'Workspace admin',email:MEINFO.email,parent:null}}
function start(){
  pickMe();
  if(!WS||!WS.setup)V.view=MEINFO.isAdmin?(V.view==='setup'?'setup':'welcome'):'waiting';
  else if(!ME)V.view='join';
  else if(['loading','setup','waiting','join'].includes(V.view))V.view='dash';
  render();
}
function softRender(){pickMe();const a=document.activeElement;if(a&&$('app').contains(a)&&(/INPUT|TEXTAREA|SELECT/.test(a.tagName)||a.isContentEditable)){pendingRender=true;return}render()}
document.addEventListener('focusout',()=>{if(pendingRender)setTimeout(()=>{const a=document.activeElement;if(!(a&&$('app').contains(a)&&(/INPUT|TEXTAREA|SELECT/.test(a.tagName)||a.isContentEditable))){pendingRender=false;render()}},50)});
async function boot(){
  render();
  try{await loadMe();const [ws,lib]=await Promise.all([call('GET','/api/workspace'),call('GET','/api/library')]);WS=ws;DOCS=lib;await syncRfis(true);mode='live';start()}
  catch(e){if(e.code==='signed_out')return;$('app').innerHTML=`<div class="card"><h2>Could not load the workspace</h2><p class="hint">${esc(e.message||'The server did not answer.')}</p><div class="row"><button data-act="reload">Try again</button></div></div>`;return}
  setInterval(async()=>{if(document.hidden)return;try{await syncRfis(false);if(V.view!=='setup'&&!dirty.ws){const ws=await call('GET','/api/workspace');if(ws&&(!WS||ws.updatedAt!==WS.updatedAt))WS=ws}softRender()}catch(e){}},12000);
  setInterval(async()=>{if(document.hidden)return;try{await loadMe();drawUsageChip()}catch(e){}},60000);
}

/* ---------- render root ---------- */
function render(){
  const a=$('app');let h='';
  $('top').hidden=!(ME&&['dash','rfi','org','pipe','usage'].includes(V.view));if(!$('top').hidden)$('top').innerHTML=topBar();
  if(V.view==='loading')h=`<div class="card" style="text-align:center;padding:60px 20px"><div class="radar" style="margin-bottom:18px"><div class="doc"><i></i><i></i><i></i><i></i></div></div><h2>Loading your workspace…</h2><p class="hint">Fetching your organization and bids.</p></div>`;
  else if(V.view==='setup')h=MEINFO&&MEINFO.isAdmin?setupView():waitingView();
  else if(V.view==='waiting')h=waitingView();
  else if(V.view==='welcome')h=MEINFO&&MEINFO.isAdmin?welcomeView():waitingView();
  else if(V.view==='join'||!ME){V.view='join';h=joinView()}
  else if(V.view==='usage')h=usageView();
  else if(V.view==='dash')h=dashView();
  else if(V.view==='org')h=orgView();
  else if(V.view==='pipe')h=pipeView();
  else if(V.view==='rfi')h=rfiView();
  a.innerHTML=h;
  if(V.view==='dash')drawTable();
  fitTree();
  drawAsst();
  const c=$('chat');if(c)c.scrollTop=c.scrollHeight;
}
function fitTree(){const o=document.querySelector('.oc[data-fit]');if(!o)return;const w=o.parentElement;o.style.zoom=1;const f=(w.clientWidth-8)/o.scrollWidth;if(f<1)o.style.zoom=Math.max(.5,f)}
function fitNow(){const o=document.querySelector('.ocwrap .oc');return o?+(o.style.zoom||1):1}
addEventListener('resize',()=>{clearTimeout(fitTree.t);fitTree.t=setTimeout(fitTree,150)});
function topBar(){
  return `<div class="wrap"><div class="brand">Bid <b>builder</b><small>${esc(WS.company||'')}${WS.sector?' · '+esc(WS.sector):''}</small></div>
  <nav class="nav" aria-label="Main"><button data-act="nav" data-v="dash" class="${V.view==='dash'||V.view==='rfi'?'on':''}">Bids</button><button data-act="nav" data-v="pipe" class="${V.view==='pipe'?'on':''}">Pipeline</button><button data-act="nav" data-v="org" class="${V.view==='org'?'on':''}">Org chart</button><button data-act="nav" data-v="usage" class="${V.view==='usage'?'on':''}">Usage</button></nav>
  <button class="uchip" data-act="nav" data-v="usage" id="uchip" title="Your Claude usage this month">${usageChip()}</button>
  <div class="me">${av(ME)}<div><b>${esc(ME.name)}</b><br><small style="color:var(--mute)">${esc(ME.title||'')}${MEINFO.isAdmin?' · Admin':''}</small></div><a class="sm btnlink" href="/auth/logout">Sign out</a></div></div>`;
}

/* ---------- first run: two ways in ---------- */
function welcomeView(){
  return `<div class="hero"><div><h1>Welcome to <b>Bid builder</b></h1><p>Signed in as ${esc(MEINFO.email)}. Choose how you want to start. You can always do the full setup later.</p></div></div>
  <div class="choose">
  <div class="card opt"><span class="tag">Option 1 · recommended for teams</span><h2>Set up your organization</h2><p class="hint">About 5 to 10 minutes. Everyone gets the right access and the agents get your company's documents.</p>
    <ul class="ul"><li><b>Org chart:</b> type it in step by step, paste it, or upload a CSV (Excel can save one).</li><li><b>Bids (RFIs):</b> how many you're working on, with deadlines and owners. Upload a CSV or add them one by one.</li><li><b>Bid library:</b> connect SharePoint folders for resumes, capabilities, past performance and templates, or upload files.</li><li><b>Sector:</b> so Claude uses the right rules and wording.</li></ul>
    <div class="row"><button class="go" data-act="goSetup">Set up my organization</button><button class="sm" data-act="tpl" data-v="people">Org chart template (CSV)</button><button class="sm" data-act="tpl" data-v="bids">Bids template (CSV)</button></div></div>
  <div class="card opt"><span class="tag">Option 2 · fastest</span><h2>Skip setup and start drafting</h2><p class="hint">Don't have the org chart or SharePoint details yet? Go straight to a drafting session. Bring the RFI and a few files; add the rest later.</p>
    <div class="grid2"><label>Your name<input type="text" id="qs-name" value="${esc(MEINFO.name||'')}"></label><label>Your role (optional)<input type="text" id="qs-title" placeholder="e.g. Proposal manager"></label>
    <label>Company (optional)<input type="text" id="qs-co"></label><label>Sector (optional)<select id="qs-sector"><option value="">Choose later</option>${SECTORS.map(x=>`<option>${esc(x)}</option>`).join('')}</select></label>
    <label>Bid name<input type="text" id="qs-bid" placeholder="e.g. Help desk modernization RFP"></label><label>Deadline (optional)<input type="date" id="qs-dl"></label></div>
    <div class="row"><button class="go" data-act="quick">Start a drafting session</button></div><div class="status err" id="qsst"></div></div>
  </div>`;
}

/* ---------- CSV import ---------- */
function parseCsv(t){const rows=[];let row=[],f='',q=false;for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"')q=true;else if(c===','){row.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);f='';if(row.some(x=>x.trim()))rows.push(row);row=[]}else f+=c}row.push(f);if(row.some(x=>x.trim()))rows.push(row);return rows.map(r=>r.map(x=>x.trim()))}
function csvObjects(t){const rows=parseCsv(t.replace(/^\uFEFF/,''));if(!rows.length)return [];const h=rows[0].map(x=>x.toLowerCase().replace(/[^a-z]/g,''));return rows.slice(1).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]||''])))}
const TPL={people:'name,title,email,reports_to\nLaura Bennett,VP Federal Programs,laura@yourcompany.com,\nRajesh Kumar,Delivery Manager,rajesh@yourcompany.com,laura@yourcompany.com\nShamir Ali,Team Lead,shamir@yourcompany.com,rajesh@yourcompany.com\nManoj Pillai,Developer,manoj@yourcompany.com,shamir@yourcompany.com\n',bids:'name,customer,deadline,estimate,owner_email,requirement\nHelp desk modernization,Federal civilian agency,2027-02-15,1800000,manoj@yourcompany.com,"Short summary of the RFI (optional)"\nClaims processing AI pilot,Federal benefits agency,2027-01-30,750000,,\n'};
function dlText(name,text,type='text/csv'){const u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
function importPeople(text){
  const rows=csvObjects(text).filter(r=>r.name);if(!rows.length)return 0;const made=[];
  for(const r of rows){const ex=P().find(p=>r.email&&(p.email||'').toLowerCase()===r.email.toLowerCase());if(ex){ex.name=r.name;ex.title=r.title||ex.title;made.push(ex)}else made.push(addPerson(r.name,r.title||'',null,r.email||''))}
  rows.forEach((r,i)=>{const m=(r.reportsto||r.manager||'').toLowerCase();if(!m)return;const pa=P().find(x=>x.id!==made[i].id&&((x.email||'').toLowerCase()===m||x.name.toLowerCase()===m));if(pa)made[i].parent=pa.id});
  saveWs();V.su.done=P().map(p=>p.id);V.su.cur=null;return rows.length;
}
function importBids(text){
  const rows=csvObjects(text).filter(r=>r.name);
  rows.forEach(r=>{const own=P().find(p=>r.owneremail&&(p.email||'').toLowerCase()===r.owneremail.toLowerCase());const x=makeRfi({name:r.name,customer:r.customer||'',deadline:/^\d{4}-\d{2}-\d{2}$/.test(r.deadline||'')?r.deadline:'',estimate:num(r.estimate),req:r.requirement||'',owner:own?own.id:null});RF[x.id]=x;saveRfi(x,50)});
  return rows.length;
}

/* ---------- setup wizard ---------- */
function ensureWs(){if(!WS)WS={company:'',shape:'',flatAll:false,setup:false,people:[],createdAt:Date.now()}}
function setupView(){
  ensureWs();const s=V.su,st=['Company','People','Who sees what','Bid library','Bids','Done'];
  let body='';
  if(s.step===0)body=`<div class="card"><h2>Let's set up your workspace</h2><p class="hint">This is a one-time setup, about five minutes. You'll describe how your people are organized and add the bids you're working on. You can change any of it later.</p>
    <div class="grid2"><label>Company name<input type="text" id="co" data-in="ws.company" value="${esc(WS.company)}" placeholder="e.g. Northwind Federal Solutions"></label>
    <label>What sector do you bid in?<select data-ch="sector"><option value="">Choose a sector</option>${SECTORS.map(x=>`<option ${WS.sector===x?'selected':''}>${esc(x)}</option>`).join('')}</select></label></div>
    <div class="grid2" style="margin-top:14px"><label>Company logo (PNG or JPG)<input type="file" accept="image/png,image/jpeg" data-logo="1" style="margin-top:6px"></label>
    <label>Main colour<input type="color" data-ch="brand.color" value="${esc((WS.brand&&WS.brand.color)||'#0a2540')}" style="margin-top:6px;width:100%;height:44px;border-radius:10px;border:1px solid var(--line);background:var(--deep)"></label>
    <label>Accent colour<input type="color" data-ch="brand.accent" value="${esc((WS.brand&&WS.brand.accent)||'#ff5c8a')}" style="margin-top:6px;width:100%;height:44px;border-radius:10px;border:1px solid var(--line);background:var(--deep)"></label></div>
    ${WS.brand&&WS.brand.logo?`<div class="row"><img src="${esc(WS.brand.logo)}" alt="Company logo" style="max-height:56px;max-width:220px;background:#fff;padding:8px 12px;border-radius:8px"><button class="sm" data-act="rmLogo">Remove logo</button></div>`:''}
    <p class="sample">Used on every PowerPoint, Word, PDF, Excel and HTML file the app makes.</p>
    <p class="sample" style="margin-top:6px">Claude adapts its questions, wording and compliance checks to the sector: FAR and clearances for federal work, HIPAA for healthcare, bonding and safety for construction, regulatory controls for banking.</p>
    <p class="lbl" style="margin-top:18px">How are the people who work on bids organized?</p>
    <div class="shapes">${[['team','Just a team','Everyone works side by side, no one in charge'],['lead','A team with a lead','One person leads, the rest report to them'],['levels','Several levels','Leads, managers and so on, up to the top'],['unsure','Not sure','Answer a few questions and we\'ll build it']].map(x=>`<button data-act="shape" data-v="${x[0]}" class="${WS.shape===x[0]?'on':''}" aria-pressed="${WS.shape===x[0]}"><b>${x[1]}</b><span>${x[2]}</span></button>`).join('')}</div>
    <div class="row"><button class="go" data-act="su" data-v="1">Next: people</button></div><div class="status err" id="sust"></div></div>`;
  if(s.step===1)body=peopleStep();
  if(s.step===2)body=accessStep();
  if(s.step===3)body=libStep();
  if(s.step===4)body=bidsStep();
  if(s.step===5){const n=P().length,b=Object.keys(RF).length;body=`<div class="card"><h2>You're all set</h2><p class="hint">${esc(WS.company||'Your company')}: ${n} ${n===1?'person':'people'}, ${b} ${b===1?'bid':'bids'}. Everyone on the team can now open this app, sign in as themselves and see the bids their role allows.</p>
    <div class="row"><button data-act="su" data-v="4">Back</button><button class="go" data-act="finish">Finish and go to sign-in</button></div></div>`}
  return `<div class="hero"><div><h1>One-time <b>setup</b></h1><p>Tell us who works on bids and how they're organized. Access follows the org chart: each person sees their own bids, and anyone with people under them sees their team's bids too.</p></div>
  <div class="steps">${st.map((x,i)=>`<span class="${i===s.step?'on':i<s.step?'done':''}">${i+1} · ${x}</span>`).join('')}</div></div>`+body;
}
function peopleStep(){
  const s=V.su,ppl=P();let ask='';
  const rootForm=`<div class="grid2" style="margin-top:10px"><label>Name<input type="text" id="gn" placeholder="e.g. Laura Bennett"></label><label>Title or role<input type="text" id="gt" placeholder="e.g. VP, Federal Programs"></label><label>Work email (their sign-in)<input type="text" id="ge" placeholder="name@company.com"></label></div>
    <div class="row"><button class="go" data-act="addRoot">Add</button>${ppl.length?'<button data-act="rootMode">Cancel</button>':''}</div>`;
  if(!ppl.length||s.rootMode)ask=`<div class="ask"><h3>${ppl.length?'Who else is at the top level?':WS.shape==='team'?'Who is on the team? Start with anyone.':'Who is at the top of the people working on bids?'}</h3><p class="hint">${WS.shape==='team'?'Add each person. Nobody needs to report to anyone.':'It could be a CEO, a VP, a manager or a team lead: whoever the bid work rolls up to.'}</p>${rootForm}</div>`;
  else if(s.cur&&person(s.cur)){const c=person(s.cur),ks=kids(c.id);
    ask=`<div class="ask"><h3>Who reports directly to ${esc(c.name)}?</h3><p class="hint">${esc(c.title||'')}${ks.length?'':' · If nobody, just say so.'}</p>
    <div class="kidlist">${ks.map(k=>`<span>${esc(k.name)}${k.title?' · '+esc(k.title):''}<button data-act="rmP" data-id="${esc(k.id)}" aria-label="Remove ${esc(k.name)}">✕</button></span>`).join('')}</div>
    <div class="grid2"><label>Name<input type="text" id="gn" placeholder="Name"></label><label>Title or role<input type="text" id="gt" placeholder="e.g. Team lead"></label><label>Work email (their sign-in)<input type="text" id="ge" placeholder="name@company.com"></label></div>
    <div class="row"><button class="go" data-act="addKid">Add under ${esc(c.name.split(' ')[0])}</button><button data-act="nextQ">${ks.length?'Done with '+esc(c.name.split(' ')[0]):'Nobody reports to '+esc(c.name.split(' ')[0])}</button></div></div>`}
  else ask=`<div class="ask"><h3>Everyone's covered</h3><p class="hint">${ppl.length} ${ppl.length===1?'person':'people'} in the chart. Click anyone in the chart to change their name, title, manager or what they can see.</p><div class="row"><button data-act="rootMode">Add someone at the top level</button><button data-act="restartQ">Go through the questions again</button></div></div>`;
  const left=s.done.length||s.cur?`<p class="sample">Asked about ${s.done.length} of ${ppl.length} people.</p>`:'';
  return `<div class="split"><div class="card">${ask}${left}
    <div class="card" style="background:var(--deep);margin-top:18px;padding:16px"><b>Have it in a spreadsheet?</b><p class="hint" style="margin:4px 0 8px">Upload a CSV with columns name, title, email, reports_to (a manager's email or name). Save from Excel as "CSV UTF-8".</p><div class="row" style="margin-top:0"><input type="file" accept=".csv,text/csv" data-csv="people" aria-label="Upload org chart CSV"><button class="sm" data-act="tpl" data-v="people">Download template</button></div></div>
    <details style="margin-top:14px"><summary style="cursor:pointer;color:var(--sky)">Or paste a list</summary><p class="hint" style="margin-top:8px">One person per line: name, title, work email, who they report to (leave blank for the top).</p>
    <textarea id="paste" rows="5" placeholder="Laura Bennett, VP Federal Programs, laura@company.com,&#10;Rajesh Kumar, Delivery Manager, rajesh@company.com, Laura Bennett"></textarea><div class="row"><button data-act="paste">Add from list</button></div></details>
    ${WS.shape==='team'||WS.shape==='lead'?`<label style="display:flex;gap:10px;align-items:center;margin-top:16px;font-size:15px"><input type="checkbox" data-ch="flatAll" ${WS.flatAll?'checked':''} style="width:20px;height:20px;accent-color:var(--pink)"> Everyone can see every bid (good for small teams)</label>`:''}
    <div class="row"><button data-act="su" data-v="0">Back</button><button class="go" data-act="su" data-v="2">Next: who sees what</button></div><div class="status err" id="sust"></div></div>
    <div class="card"><h2>Your org chart</h2><p class="hint">Click a person to edit them.</p>${ppl.length?treeHTML(true):'<p class="hint">People you add appear here.</p>'}${selPanel()}</div></div>`;
}
function treeHTML(edit){
  const walk=p=>{const ks=kids(p.id);return `<li><button class="node ${V.sel===p.id&&edit?'on':''} ${ME&&ME.id===p.id?'me':''}" ${edit?`data-act="selP" data-id="${esc(p.id)}"`:'tabindex="-1"'}>${av(p)}<span><b>${esc(p.name)}${ME&&ME.id===p.id?' (you)':''}</b><small>${esc(p.title||'')}</small></span><em>${esc(access(p)==='all'?'Sees all':access(p)==='below'?'Sees team':'Own bids')}</em></button>${ks.length?`<ul>${ks.map(walk).join('')}</ul>`:''}</li>`};
  return `<ul class="tree">${roots().map(walk).join('')}</ul>`;
}
function selPanel(){const p=person(V.sel);if(!p)return '';
  const opts=P().filter(x=>x.id!==p.id&&!below(p.id).includes(x.id));
  return `<div class="card" style="background:var(--deep);margin-top:16px"><h2 style="font-size:18px">Edit ${esc(p.name)}</h2><div class="grid2">
  <label>Name<input type="text" data-in="p.name" data-id="${esc(p.id)}" value="${esc(p.name)}"></label>
  <label>Title or role<input type="text" data-in="p.title" data-id="${esc(p.id)}" value="${esc(p.title||'')}"></label>
  <label>Work email (their sign-in)<input type="text" data-in="p.email" data-id="${esc(p.id)}" value="${esc(p.email||'')}"></label>
  <label>Reports to<select data-ch="p.parent" data-id="${esc(p.id)}"><option value="">Nobody (top level)</option>${opts.map(o=>`<option value="${esc(o.id)}" ${p.parent===o.id?'selected':''}>${esc(o.name)}</option>`).join('')}</select></label>
  <label>Can see<select data-ch="p.access" data-id="${esc(p.id)}"><option value="">Automatic (${esc(ACC[kids(p.id).length?'below':'own'])})</option>${Object.entries(ACC).map(([k,v])=>`<option value="${k}" ${p.access===k?'selected':''}>${v}</option>`).join('')}</select></label></div>
  <div class="row"><button class="sm" data-act="askAbout" data-id="${esc(p.id)}">Add people under ${esc(p.name.split(' ')[0])}</button><button class="sm" data-act="rmP" data-id="${esc(p.id)}" style="color:var(--pink)">Remove ${esc(p.name.split(' ')[0])}</button><button class="sm" data-act="selP" data-id="">Close</button></div></div>`}
function accessStep(){
  return `<div class="card"><h2>Who can see what</h2><p class="hint">By default, people with no one under them see only the bids assigned to them. Anyone with people under them sees their team's bids and can assign bids from the queue. Change anyone below.</p>
  ${WS.flatAll?'<p class="note">"Everyone can see every bid" is on, so everyone sees all bids.</p>':''}
  <table class="tbl"><thead><tr><th>Person</th><th class="hide">Reports to</th><th>Can see</th><th>Can assign bids</th></tr></thead><tbody>${treeOrder().map(({p,d})=>`<tr><td><div class="who" style="padding-left:${Math.min(d,6)*14}px">${av(p)}<div><b>${esc(p.name)}</b><small>${esc(p.title||'')}</small></div></div></td><td class="hide">${esc(person(p.parent)?.name||'—')}</td><td><select data-ch="p.access" data-id="${esc(p.id)}" aria-label="What ${esc(p.name)} can see" ${WS.flatAll?'disabled':''}><option value="">Automatic (${esc(ACC[kids(p.id).length?'below':'own'])})</option>${Object.entries(ACC).map(([k,v])=>`<option value="${k}" ${p.access===k?'selected':''}>${v}</option>`).join('')}</select></td><td>${canAssign(p)?'Yes':'No'}</td></tr>`).join('')}</tbody></table>
  <div class="row"><button data-act="su" data-v="1">Back</button><button class="go" data-act="su" data-v="3">Next: bid library</button></div></div>`;
}
function spPanel(){
  const c=WS.sharepoint||(WS.sharepoint={siteUrl:'',drive:'',folders:{},rfiFolder:''});c.folders=c.folders||{};
  if(!MEINFO.sharepoint)return `<div class="card" style="background:var(--deep)"><h3 style="font-size:17px">SharePoint <small style="color:var(--mute);font-weight:400">· not connected</small></h3><p class="hint" style="margin:6px 0 0">To read the library straight from SharePoint, your Microsoft 365 admin registers an app in Entra ID and you add its SHAREPOINT_TENANT_ID, SHAREPOINT_CLIENT_ID and SHAREPOINT_CLIENT_SECRET to the server's .env (the README has the steps). Until then, upload files below.</p></div>`;
  return `<div class="card" style="background:var(--deep)"><h3 style="font-size:17px">SharePoint <small style="color:#4fd18b;font-weight:400">· connected</small></h3><p class="hint" style="margin:6px 0 10px">Point each folder at a SharePoint folder. "Sync now" reads every PDF, Word, PowerPoint, Excel and text file in it (and its subfolders) into the library. Run it again whenever the folders change.</p>
  <div class="grid2"><label>Site address<input type="text" data-in="sp.siteUrl" value="${esc(c.siteUrl||'')}" placeholder="https://yourcompany.sharepoint.com/sites/Bids"></label><label>Document library (optional)<input type="text" data-in="sp.drive" value="${esc(c.drive||'')}" placeholder="Documents"></label>
  ${FOLDERS.map(([k,n])=>`<label>${esc(n)} folder<input type="text" data-in="sp.folder" data-k="${k}" value="${esc(c.folders[k]||'')}" placeholder="${esc(k==='misc'?'e.g. Shared/Unsorted (optional)':'e.g. Bid Library/'+n)}"></label>`).join('')}
  <label>RFI folder (client documents)<input type="text" data-in="sp.rfiFolder" value="${esc(c.rfiFolder||'')}" placeholder="e.g. RFIs"></label></div>
  <div class="row"><button data-act="spTest">Test connection</button><button class="go" data-act="spSync">Sync now</button>${c.lastSync?`<span class="sample">Last synced ${esc(fts(c.lastSync))}</span>`:''}</div><div class="status" id="spst"></div></div>`;
}
function libStep(){
  return `<div class="card"><h2>Your bid library</h2><p class="hint">Claude's agents read these folders on every bid: resumes, company capabilities, past performance and response templates. Connect SharePoint, upload files, or both.</p>
  ${spPanel()}
  <h3 style="font-size:17px;margin:20px 0 4px">Files in the library</h3>
  ${FOLDERS.map(([k,n])=>{const ds=DOCS.filter(d=>folderOf(d)===k);return `<div class="card" style="background:var(--deep);margin:12px 0"><h3 style="font-size:17px;margin-bottom:6px">${esc(n)} <small style="color:var(--mute);font-weight:400">· ${ds.length} files</small></h3>
  <div class="list" style="margin-top:10px;max-height:260px;overflow:auto">${ds.map(d=>`<div class="li"><span><b>${esc(d.name)}</b> <small>· ${esc(String(d.meta||'').replace(/ · "?[^·]*"?$/,''))}</small></span><button class="sm" data-act="rmLib" data-id="${esc(d.id)}" aria-label="Remove ${esc(d.name)}">Remove</button></div>`).join('')||'<p class="hint">No files yet.</p>'}</div>
  <div class="drop">Upload files: <input type="file" multiple data-lib="${k}" accept=".pdf,.docx,.txt,.md,.csv"></div></div>`}).join('')}
  <p class="hint">The client's RFI document is different for every bid, so Claude asks for it when someone starts a bid${MEINFO.sharepoint?', and can pick it from the RFI folder':''}.</p>
  <div class="row"><button data-act="su" data-v="2">Back</button><button class="go" data-act="su" data-v="4">Next: bids</button></div></div>`;
}
function bidsStep(){
  const list=Object.values(RF).sort((a,b)=>(a.deadline||'').localeCompare(b.deadline||''));
  return `<div class="split"><div class="card"><h2>Add your bids</h2><p class="hint">Add each bid (RFI) you're working on now. Assign it to someone, or leave it in the queue for a lead to assign. You can add more later.</p>${newRfiForm('su')}
    <div class="card" style="background:var(--deep);margin-top:16px;padding:16px"><b>Many bids?</b><p class="hint" style="margin:4px 0 8px">Upload a CSV with columns name, customer, deadline (YYYY-MM-DD), estimate, owner_email, requirement.</p><div class="row" style="margin-top:0"><input type="file" accept=".csv,text/csv" data-csv="bids" aria-label="Upload bids CSV"><button class="sm" data-act="tpl" data-v="bids">Download template</button></div></div>
    <details style="margin-top:14px"><summary style="cursor:pointer;color:var(--sky)">Or paste a list</summary><p class="hint" style="margin-top:8px">One bid per line: name | customer | deadline (YYYY-MM-DD) | estimate</p><textarea id="bpaste" rows="4" placeholder="Help desk modernization | Federal agency | 2027-02-15 | 1800000"></textarea><div class="row"><button data-act="bpaste">Add from list</button></div></details>
    <div class="row"><button data-act="su" data-v="3">Back</button><button class="go" data-act="su" data-v="5">Next</button></div></div>
    <div class="card"><h2>${list.length} ${list.length===1?'bid':'bids'}</h2>${list.length?`<div class="list">${list.map(r=>`<div class="li"><span><b>${esc(r.name)}</b><br><small>${esc(r.customer||'')} · due ${esc(fdate(r.deadline))} · ${esc(person(r.owner)?.name||'In queue')}</small></span><button class="sm" data-act="rmRfi" data-id="${esc(r.id)}" aria-label="Remove ${esc(r.name)}">Remove</button></div>`).join('')}</div>`:'<p class="hint">Bids you add appear here.</p>'}</div></div>`;
}
function newRfiForm(ctx){
  const who=ctx==='su'?P():canAssign()?assignable():[ME];
  return `<div class="grid2"><label>Bid name<input type="text" id="nr-name" placeholder="e.g. Help desk modernization"></label><label>Customer<input type="text" id="nr-cust" placeholder="e.g. Federal civilian agency"></label>
  <label>Deadline<input type="date" id="nr-dl"></label><label>Estimate ($)<input type="text" id="nr-est" inputmode="decimal" placeholder="e.g. 1,800,000"></label>
  <label>Assign to<select id="nr-own">${ctx!=='su'&&!canAssign()?'':'<option value="">Leave in the queue</option>'}${who.map(p=>`<option value="${esc(p.id)}">${esc(label(p))}</option>`).join('')}</select></label></div>
  <label class="lbl" for="nr-req" style="margin-top:12px">Requirement or RFP summary (optional)</label><textarea id="nr-req" rows="3"></textarea>
  <div class="row"><button class="go" data-act="addRfi" data-v="${ctx}">Add bid</button>${ctx==='dash'?'<button data-act="newRfi">Cancel</button>':''}</div>`;
}
const label=p=>p?p.name+(p.title?' · '+p.title:''):'Unassigned';
function makeRfi(o){const r={id:'r'+uid(),name:o.name,customer:o.customer||'',deadline:o.deadline||'',estimate:+o.estimate||0,req:o.req||'',owner:o.owner||null,status:o.owner?'Assigned':'Queued',createdAt:Date.now(),createdBy:meName(),startedAt:null,step:0,money:{ceiling:String(o.estimate||''),price:'',margin:'15'},qa:[],sel:DOCS.map(d=>d.id),extra:[],folder:'SharePoint › Bids › '+o.name,prop:null,research:null,ver:0,versions:[],chat:[],log:[]};
  logR(r,'Bid created',`${r.name} · ${r.customer} · due ${fdate(r.deadline)}${r.owner?' · assigned to '+(person(r.owner)?.name||''):' · in queue'}`);return r}

/* ---------- join / waiting ---------- */
function waitingView(){return `<div class="hero"><div><h1>Almost <b>ready</b></h1><p>You're signed in as ${esc(MEINFO.email)}. An admin still needs to finish setting up the workspace: the org chart, the bid library and the bids. Check back soon.</p></div></div>`}
function joinView(){
  const t=treeOrder();
  return `<div class="hero"><div><h1>Welcome to <b>${esc(WS.company||'Bid builder')}</b></h1><p>You're signed in as <b>${esc(MEINFO.email)}</b>, but you're not in the org chart yet. Your place in the chart decides which bids you can see.</p><p class="sample"><a class="link" href="/auth/logout">Sign out</a></p></div>
  ${MEINFO.allowSelfJoin?`<div class="card"><h2>Join the team</h2><p class="hint">Pick who you report to. An admin can change it later.</p><div class="grid2"><label>Your name<input type="text" id="jn" value="${esc(MEINFO.name||'')}"></label><label>Title or role<input type="text" id="jt" placeholder="e.g. Developer"></label>
  <label>Reports to<select id="jp"><option value="">Nobody (top level)</option>${t.map(({p,d})=>`<option value="${esc(p.id)}">${'· '.repeat(d)}${esc(label(p))}</option>`).join('')}</select></label></div><div class="row"><button class="go" data-act="join">Join</button></div><div class="status err" id="jst"></div></div>`:`<div class="card"><h2>Ask an admin to add you</h2><p class="hint">Send them your email address: ${esc(MEINFO.email)}.</p></div>`}</div>`;
}

/* ---------- usage ---------- */
const fmtTok=n=>n>=1e6?(n/1e6).toFixed(n>=1e7?0:1)+'M':n>=1e3?Math.round(n/1e3)+'K':String(n||0);
function usageChip(){if(!CL)return '';if(!CL.enabled&&CL.reason!=='budget_used')return '<span class="dotx" style="background:#ff5c8a"></span>No Claude access';if(!CL.limit)return `<span class="dotx" style="background:#4fd18b"></span>${fmtTok(CL.used)} tokens used`;const pct=Math.min(100,CL.used/CL.limit*100);return `<span class="mini"><i style="width:${pct}%;background:${pct>90?'#ff5c8a':pct>70?'#ffd27a':'#4fd18b'}"></i></span>${fmtTok(CL.left)} left`}
function drawUsageChip(){const c=$('uchip');if(c)c.innerHTML=usageChip()}
function usageView(){
  const pct=CL.limit?Math.min(100,CL.used/CL.limit*100):0,col=pct>90?'#ff5c8a':pct>70?'#ffd27a':'#4fd18b';
  const mine=`<div class="card"><h2>Your Claude usage this month</h2>${CL.enabled?'':`<p class="note" style="color:var(--pink);border-color:#ff5c8a66;background:#ff5c8a1a">${esc(CL.message)}</p>`}
  <div class="kpis" style="margin-top:12px"><div class="kpi"><small>Used</small><b>${fmtTok(CL.used)}</b></div><div class="kpi"><small>Monthly limit</small><b>${CL.limit?fmtTok(CL.limit):'No limit'}</b></div><div class="kpi ${CL.limit&&pct>90?'hot':''}"><small>Left</small><b>${CL.limit?fmtTok(CL.left):'∞'}</b></div><div class="kpi"><small>Requests</small><b>${CL.requests}</b></div><div class="kpi"><small>Resets</small><b style="font-size:20px">${esc(new Date(CL.resetsAt).toLocaleDateString('en-US',{month:'short',day:'numeric'}))}</b></div></div>
  ${CL.limit?`<div class="sbar" style="height:14px"><i style="width:${pct}%;background:${col}"></i></div><p class="sample">${Math.round(pct)}% of your monthly tokens used. Tokens count everything Claude reads and writes for you: questions, agents, drafts, revisions and fact checks.</p>`:''}
  <div id="myrecent"><p class="hint">Loading recent requests…</p></div></div>`;
  const team=MEINFO.isAdmin?`<div class="card"><h2>Team usage and access</h2><p class="hint">Turn Claude on or off for anyone and set a monthly token limit. Blank uses the default.</p><div id="teamusage"><p class="hint">Loading…</p></div></div>`:'';
  setTimeout(loadUsage,0);
  return `<div class="greet"><div><h1>Usage</h1><p>Claude runs on your company's account. Every request is counted against the person who made it.</p></div></div>${mine}${team}`;
}
async function loadUsage(){
  try{const m=await call('GET','/api/usage/me');CL=m.claude;drawUsageChip();const el=$('myrecent');if(el)el.innerHTML=m.recent.length?`<h3 style="font-size:16px;margin:16px 0 6px">Recent requests</h3><table class="tbl"><thead><tr><th>When</th><th>What</th><th class="hide">Bid</th><th>Tokens</th></tr></thead><tbody>${m.recent.map(x=>`<tr><td><small>${esc(fts(x.at))}</small></td><td>${esc(PURP[x.purpose]||x.purpose||'Request')}${x.web_searches?` <small>· ${x.web_searches} searches</small>`:''}</td><td class="hide"><small>${esc(RF[x.rfi_id]?.name||'')}</small></td><td><b>${fmtTok(x.input_tokens+x.output_tokens+x.cache_read_tokens+x.cache_write_tokens)}</b></td></tr>`).join('')}</tbody></table>`:'<p class="hint" style="margin-top:12px">No Claude requests yet this month.</p>'}catch(e){}
  if(!MEINFO.isAdmin)return;
  try{const t=await call('GET','/api/usage');USAGE=t;drawTeamUsage()}catch(e){const el=$('teamusage');if(el)el.innerHTML='<p class="hint">Could not load team usage.</p>'}
}
const PURP={questions:'Clarifying questions',fill_answers:'Sample answers',rfi_analysis:'RFI agent',agent_resumes:'Resume agent',agent_past:'Past performance agent',agent_caps:'Capabilities agent',research:'Research agent',draft:'Lead agent: draft',revise:'Revision',fact_check:'Fact check'};
function drawTeamUsage(){const el=$('teamusage'),t=USAGE;if(!el||!t)return;
  const tot=t.people.reduce((a,p)=>a+p.input+p.output+p.cache,0);
  el.innerHTML=`<p class="sample">Default limit: ${t.defaultLimit?fmtTok(t.defaultLimit)+' tokens a month':'none'} · Access mode: ${esc(t.accessMode)}${t.accessGroups.length?' ('+t.accessGroups.map(esc).join(', ')+')':''} · Team total this month: <b>${fmtTok(tot)}</b> tokens</p>
  <table class="tbl"><thead><tr><th>Person</th><th>Used</th><th class="hide">Requests</th><th>Claude</th><th>Monthly limit</th></tr></thead><tbody>${t.people.map(p=>{const used=p.input+p.output+p.cache,pc=p.effectiveLimit?Math.min(100,used/p.effectiveLimit*100):0;const wp=person(p.id)||{};return `<tr><td><div class="who">${av(wp.id?wp:null)}<div><b>${esc(p.name)}</b><small>${esc(p.email||'no email')}</small></div></div></td><td><b>${fmtTok(used)}</b>${p.effectiveLimit?`<div class="mini" style="width:90px;display:block;margin-top:4px"><i style="width:${pc}%;background:${pc>90?'#ff5c8a':pc>70?'#ffd27a':'#4fd18b'}"></i></div>`:''}</td><td class="hide">${p.requests}</td>
  <td><select data-ch="pclaude" data-id="${esc(p.id)}" aria-label="Claude access for ${esc(p.name)}"><option value="" ${p.claude==null?'selected':''}>Default</option><option value="on" ${p.claude===true?'selected':''}>On</option><option value="off" ${p.claude===false?'selected':''}>Off</option></select></td>
  <td><input type="text" inputmode="numeric" data-in="plimit" data-id="${esc(p.id)}" value="${p.tokenLimit??''}" placeholder="${t.defaultLimit?fmtTok(t.defaultLimit):'none'}" aria-label="Monthly token limit for ${esc(p.name)}" style="max-width:130px"></td></tr>`}).join('')}</tbody></table>
  ${t.others.length?`<p class="sample" style="margin-top:10px">Also used Claude but not in the org chart: ${t.others.map(o=>esc(o.email)+' ('+fmtTok(o.input+o.output+o.cache)+')').join(', ')}</p>`:''}`;
}

/* ---------- dashboard ---------- */
function dashView(){
  const vis=visible(),act=vis.filter(r=>r.status!=='Submitted'),queue=vis.filter(r=>!r.owner),mine=vis.filter(r=>r.owner===ME.id);
  const soon=act.filter(r=>{const d=daysLeft(r.deadline);return d!=null&&d>=0&&d<=7}),late=act.filter(r=>{const d=daysLeft(r.deadline);return d!=null&&d<0});
  const a=access(ME),hr=new Date().getHours(),gr=hr<12?'Good morning':hr<18?'Good afternoon':'Good evening';
  const counts=STATUS.map(s=>[s,vis.filter(r=>r.status===s).length]);
  const kp=[['Bids you can see',vis.length],['Yours',mine.length],['In progress',vis.filter(r=>r.status==='In progress').length],...(canAssign()?[['In the queue',queue.length,queue.length?'warn':'']]:[]),['Due in 7 days',soon.length,soon.length?'warn':''],['Overdue',late.length,late.length?'hot':'']];
  const team=canAssign()?assignable().map(p=>[p,vis.filter(r=>r.owner===p.id&&r.status!=='Submitted').length]).sort((x,y)=>y[1]-x[1]):[];
  const mx=Math.max(1,...team.map(x=>x[1]));
  return `<div class="greet"><div><h1>${gr}, ${esc(ME.name.split(' ')[0])}</h1><p>${a==='all'?'You can see every bid in '+esc(WS.company||'the company')+'.':a==='below'?`You can see your bids and those of the ${below(ME.id).length} ${below(ME.id).length===1?'person':'people'} under you.`:'You can see the bids assigned to you.'}</p></div><button class="go" data-act="newRfi">New bid</button></div>
  ${WS.quick&&MEINFO.isAdmin?`<div class="note">You skipped setup. When you're ready, add your org chart, bid library and SharePoint so the whole team can use it. <button class="sm" data-act="resetup" style="margin-left:8px">Set up my organization</button></div>`:''}
  ${CL.enabled?'':`<div class="note" style="color:#ffb3c7;border-color:#ff5c8a66;background:#ff5c8a1a">${esc(CL.message)} You can still view bids, edit drafts by hand and track deadlines.</div>`}
  ${V.newRfi?`<div class="card"><h2>New bid</h2>${newRfiForm('dash')}</div>`:''}
  <div class="kpis">${kp.map(k=>`<div class="kpi ${k[2]||''}"><small>${k[0]}</small><b>${k[1]}</b></div>`).join('')}</div>
  ${vis.length?`<div class="sbar" role="img" aria-label="Bids by status">${counts.filter(c=>c[1]).map(c=>`<i style="width:${c[1]/vis.length*100}%;background:${STC[c[0]]}"></i>`).join('')}</div><div class="legend" style="margin-bottom:18px">${counts.map(c=>`<span><i style="background:${STC[c[0]]}"></i>${c[0]} ${c[1]}</span>`).join('')}</div>`:''}
  <div class="dash"><div class="card"><div class="tools"><div class="chips">${[['all','All'],['mine','Mine'],...(canAssign()?[['queue','Queue']]:[]),['active','Active'],['late','Overdue']].map(f=>`<button data-act="filter" data-v="${f[0]}" class="${V.filter===f[0]?'on':''}">${f[1]}</button>`).join('')}</div><input type="text" id="srch" data-in="q" value="${esc(V.q)}" placeholder="Search bids, customers, people" aria-label="Search bids"></div><div id="tbl"></div></div>
  <aside>
  ${canAssign()?`<div class="card"><h2>Queue</h2><p class="hint">${queue.length?'Bids waiting for an owner.':'Nothing waiting. New bids without an owner land here.'}</p>${queue.map(r=>`<div class="qi"><b>${esc(r.name)}</b><small>${esc(r.customer||'')} · due ${esc(fdate(r.deadline))} · ${dlChip(r)}</small><select data-ch="assign" data-id="${esc(r.id)}" aria-label="Assign ${esc(r.name)}"><option value="">Assign to…</option>${assignable().map(p=>`<option value="${esc(p.id)}">${esc(label(p))}</option>`).join('')}</select></div>`).join('')}</div>
  <div class="card load"><h2>Team workload</h2><p class="hint">Active bids per person.</p>${team.map(([p,n])=>`<div class="b"><span>${esc(p.name)}</span><div class="t"><i style="width:${n/mx*100}%"></i></div><b>${n}</b></div>`).join('')}</div>`:''}
  <div class="card"><h2>Coming up</h2>${act.filter(r=>r.deadline).slice(0,6).map(r=>`<div class="li" style="margin-top:8px;cursor:pointer" data-act="open" data-id="${esc(r.id)}"><span><b>${esc(r.name)}</b><br><small>${esc(person(r.owner)?.name||'In queue')} · ${esc(fdate(r.deadline))}</small></span>${dlChip(r)}</div>`).join('')||'<p class="hint">No deadlines yet.</p>'}</div>
  </aside></div>`;
}
function drawTable(){
  const el=$('tbl');if(!el)return;const q=V.q.trim().toLowerCase();
  let rows=visible();
  if(V.filter==='mine')rows=rows.filter(r=>r.owner===ME.id);else if(V.filter==='queue')rows=rows.filter(r=>!r.owner);else if(V.filter==='active')rows=rows.filter(r=>r.status!=='Submitted');else if(V.filter==='late')rows=rows.filter(r=>r.status!=='Submitted'&&daysLeft(r.deadline)<0);
  if(q)rows=rows.filter(r=>[r.name,r.customer,person(r.owner)?.name,r.status].join(' ').toLowerCase().includes(q));
  el.innerHTML=rows.length?`<table class="tbl"><thead><tr><th>Bid</th><th>Owner</th><th>Status</th><th class="hide">Progress</th><th>Deadline</th><th class="hide">Last activity</th></tr></thead><tbody>${rows.map(r=>{const o=person(r.owner),lg=(r.log||[])[r.log?.length-1];return `<tr tabindex="0" data-act="open" data-id="${esc(r.id)}"><td><b>${esc(r.name)}</b><small>${esc(r.customer||'')}${r.estimate?' · '+usd(r.estimate):''}</small></td><td><div class="who">${av(o)}<span>${esc(o?o.name:'In queue')}</span></div></td><td><span class="st ${stCls(r.status)}">${esc(r.status)}</span></td><td class="hide">${hbar(r)}<small>${esc(r.prop?'Draft v'+(r.ver||1):r.startedAt?STAGE[r.step||0]:'Not started')}</small></td><td>${esc(fdate(r.deadline))}<br>${dlChip(r)}</td><td class="hide"><small>${lg?esc(fts(lg.t))+'<br>'+esc(lg.who.split(' (')[0]):'–'}</small></td></tr>`}).join('')}</tbody></table>`:`<p class="hint">${V.filter==='all'&&!q?(canAssign()?'No bids yet. Add one with New bid.':'No bids assigned to you yet. Your lead will assign one.'):'No bids match.'}</p>`;
}

/* ---------- pipeline ---------- */
function pipeView(){
  const vis=visible(),hs=vis.map(health),cnt=k=>hs.filter(h=>h[0]===k).length,owners=new Set(vis.filter(r=>r.owner).map(r=>r.owner));
  const a=access(ME),rootsFor=a==='all'?roots():[ME],col=V.pCol||[],z=V.pzoom;
  const bid=r=>{const h=health(r),pg=progPct(r),d=daysLeft(r.deadline);return `<div class="pbid" role="button" tabindex="0" data-act="open" data-id="${esc(r.id)}" title="${esc(r.name)} · ${esc(r.status)} · ${pg}% done · ${esc(h[1])}"><b>${esc(r.name)}</b><div class="pbar"><i style="width:${Math.max(4,pg)}%;background:${h[2]}"></i></div><small><span style="color:${h[2]};font-weight:600">${esc(h[1])}</span> · ${r.status==='Submitted'?'done':d==null?'no deadline':d<0?Math.abs(d)+'d late':d+'d left'}</small></div>`};
  const node=p=>{const ks=a==='own'?[]:kids(p.id),c=col.includes(p.id),mine=vis.filter(r=>r.owner===p.id),sub=below(p.id),team=vis.filter(r=>sub.includes(r.owner)&&r.status!=='Submitted'),bad=team.filter(r=>['risk','late'].includes(health(r)[0])).length;
    return `<li><div class="ocn pcard ${ks.length?'hk':''} ${ME.id===p.id?'me':''}"><div class="who" style="gap:8px;width:100%;text-align:left">${av(p)}<span style="min-width:0"><b style="display:block">${esc(p.name)}${ME.id===p.id?' (you)':''}</b><small style="display:block">${esc(p.title||'')}</small></span></div>
    ${ks.length?`<div class="tsum">Team: ${team.length} active${bad?` · <b style="color:#ff5c8a">${bad} at risk</b>`:''}</div>`:''}
    ${mine.length?mine.map(bid).join(''):`<small style="align-self:stretch;text-align:left;padding:4px 2px">${ks.length?'No bids of their own':'No bids assigned'}</small>`}
    ${ks.length?`<button class="tog" data-act="pCol" data-id="${esc(p.id)}" aria-label="${c?'Expand':'Collapse'} ${esc(p.name)}'s team">${c?'+':'–'}</button>`:''}</div>${ks.length&&!c?`<ul>${ks.map(node).join('')}</ul>`:''}</li>`};
  const q=vis.filter(r=>!r.owner);
  return `<div class="greet"><div><h1>Pipeline</h1><p>${vis.length} bids across ${owners.size} ${owners.size===1?'person':'people'}, laid out by the org chart. Bar length is progress; colour is deadline health.</p></div></div>
  <div class="kpis">${[['On track',cnt('ok'),'#4fd18b'],['Due soon',cnt('soon'),'#ffd27a'],['At risk',cnt('risk'),'#ff5c8a'],['Overdue',cnt('late'),'#ff5c8a'],['Submitted',cnt('done'),'#5aa9ff'],['In the queue',q.length,'#a9c3dd']].map(k=>`<div class="kpi"><small><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${k[2]};margin-right:6px"></i>${k[0]}</small><b style="color:${k[2]}">${k[1]}</b></div>`).join('')}</div>
  ${q.length&&canAssign()?`<div class="card"><h2>Queue · not assigned yet</h2><div class="qrow">${q.map(bid).join('')}</div></div>`:''}
  <div class="card"><div class="ocbar"><button class="sm" data-act="pzoom" data-v="-1" aria-label="Zoom out">−</button><button class="sm" data-act="pzoom" data-v="0" title="Fit to width">${z?Math.round(z*100)+'%':'Fit'}</button><button class="sm" data-act="pzoom" data-v="1" aria-label="Zoom in">+</button><button class="sm" data-act="pAll" data-v="${col.length?'open':'close'}">${col.length?'Expand all':'Collapse to managers'}</button>
  <span class="legend" style="margin-left:auto"><span><i style="background:#4fd18b"></i>On track</span><span><i style="background:#ffd27a"></i>Due soon</span><span><i style="background:#ff5c8a"></i>At risk or overdue</span><span><i style="background:#5aa9ff"></i>Submitted</span></span></div>
  <div class="ocwrap"><div class="oc" ${z?`style="zoom:${z}"`:'data-fit="1"'}><ul>${rootsFor.map(node).join('')}</ul></div></div>
  <p class="sample" style="margin:4px 0 0">At risk = due within 7 days and less than 60% done. Click a bid to open it.</p></div>`;
}

/* ---------- org chart ---------- */
function orgView(){
  const z=V.zoom,sel=person(V.ocSel),col=V.ocCol||[];
  const node=p=>{const ks=kids(p.id),mine=Object.values(RF).filter(r=>r.owner===p.id),act=mine.filter(r=>r.status!=='Submitted'),c=col.includes(p.id),sub=below(p.id).length;
    return `<li><div class="ocn ${ks.length?'hk':''} ${V.ocSel===p.id?'on':''} ${ME.id===p.id?'me':''}" role="button" tabindex="0" data-act="ocSel" data-id="${esc(p.id)}" aria-label="${esc(p.name)}, ${esc(p.title||'')}">${act.length?`<span class="cnt" title="${act.length} active bids">${act.length}</span>`:''}${av(p)}<b>${esc(p.name)}${ME.id===p.id?' (you)':''}</b><small>${esc(p.title||'')}</small><span class="acc">${esc(access(p)==='all'?'Sees all bids':access(p)==='below'?`Leads ${sub}`:'Own bids')}</span><span class="dots">${mine.map(r=>`<i title="${esc(r.name)}: ${esc(health(r)[1])}" style="background:${health(r)[2]}"></i>`).join('')}</span>${ks.length?`<button class="tog" data-act="ocCol" data-id="${esc(p.id)}" aria-label="${c?'Expand':'Collapse'} ${esc(p.name)}'s team" title="${c?'Show':'Hide'} ${ks.length} direct reports">${c?'+':'–'}</button>`:''}</div>${ks.length&&!c?`<ul>${ks.map(node).join('')}</ul>`:''}</li>`};
  const detail=sel?(()=>{const mine=Object.values(RF).filter(r=>r.owner===sel.id),mgr=person(sel.parent),chain=[];let x=mgr;while(x&&chain.length<12){chain.unshift(x.name);x=person(x.parent)}
    return `<div class="card"><div class="who" style="gap:14px">${av(sel)}<div><h2 style="margin:0">${esc(sel.name)}</h2><p class="hint" style="margin:2px 0 0">${esc(sel.title||'')} · ${esc(ACC[access(sel)])}</p></div><button class="sm" data-act="ocSel" data-id="" style="margin-left:auto">Close</button></div>
    <div class="facts"><div><small>Reports to</small><b>${esc(mgr?mgr.name:'Nobody (top)')}</b></div><div><small>Direct reports</small><b>${kids(sel.id).length}</b></div><div><small>Whole team</small><b>${below(sel.id).length}</b></div><div><small>Own bids</small><b>${mine.length}</b></div></div>
    ${chain.length?`<p class="sample" style="margin-top:12px">Reporting line: ${chain.map(esc).join(' → ')} → ${esc(sel.name)}</p>`:''}
    ${mine.length?`<div style="margin-top:12px">${mine.map(r=>`<div class="li" style="margin:6px 0;cursor:pointer;flex-wrap:wrap" ${canSee(r)?`data-act="open" data-id="${esc(r.id)}"`:''}><span style="min-width:180px"><b>${esc(r.name)}</b><br><small>${esc(r.status)} · due ${esc(fdate(r.deadline))} · ${dlChip(r)}</small></span><div style="flex:1;min-width:160px">${hbar(r,true)}</div></div>`).join('')}</div>`:'<p class="hint" style="margin-top:12px">No bids assigned.</p>'}</div>`})():'';
  return `<div class="greet"><div><h1>Org chart</h1><p>${P().length} people in ${esc(WS.company||'the company')}. Access to bids follows this chart. Click anyone to see their bids.</p></div>${MEINFO.isAdmin?'<button data-act="resetup">Edit organization</button>':''}</div>
  <div class="card"><div class="ocbar"><button class="sm" data-act="zoom" data-v="-1" aria-label="Zoom out">−</button><button class="sm" data-act="zoom" data-v="0" title="Fit to width">${z?Math.round(z*100)+'%':'Fit'}</button><button class="sm" data-act="zoom" data-v="1" aria-label="Zoom in">+</button><button class="sm" data-act="ocAll" data-v="${col.length?'open':'close'}">${col.length?'Expand all':'Collapse to managers'}</button>
  <span class="legend" style="margin-left:auto"><span><i style="background:#4fd18b"></i>On track</span><span><i style="background:#ffd27a"></i>Due soon</span><span><i style="background:#ff5c8a"></i>At risk or overdue</span><span><i style="background:#5aa9ff"></i>Submitted</span></span></div>
  <div class="ocwrap"><div class="oc" ${z?`style="zoom:${z}"`:'data-fit="1"'}><ul>${roots().map(node).join('')}</ul></div></div><p class="sample" style="margin:4px 0 0">Dots are each person's bids, coloured by deadline health. The pink badge counts active bids. Scroll sideways on a small screen.</p></div>
  ${detail}
  <div class="card"><h2>What each person can see</h2><table class="tbl"><tbody>${treeOrder().map(({p})=>{const n=Object.values(RF).filter(r=>canSee(r,p)).length;return `<tr><td><div class="who">${av(p)}<div><b>${esc(p.name)}</b><small>${esc(p.title||'')}</small></div></div></td><td><small>${esc(ACC[access(p)])}</small></td><td><b>${n}</b> <small>bids</small></td></tr>`}).join('')}</tbody></table></div>`;
}

/* ---------- RFI view ---------- */
function rfiView(){
  const r=R();if(!r)return `<div class="card"><h2>This bid no longer exists</h2><div class="row"><button data-act="nav" data-v="dash">Back to bids</button></div></div>`;
  if(!canSee(r))return `<div class="card"><h2>You don't have access to this bid</h2><p class="hint">It's assigned to someone outside your part of the org chart.</p><div class="row"><button data-act="nav" data-v="dash">Back to bids</button></div></div>`;
  const o=person(r.owner),d=daysLeft(r.deadline),ed=canEdit(r),cr=r.createdAt||Date.now(),dl=pd(r.deadline),pct=dl?Math.max(0,Math.min(100,(Date.now()-cr)/(dl.getTime()+864e5-cr)*100)):0;
  const lg=(r.log||[])[r.log?.length-1];
  return `<button class="link back" data-act="nav" data-v="dash">← All bids</button>
  <div class="card"><div class="rhead"><div><span class="st ${stCls(r.status)}">${esc(r.status)}</span><h1 style="margin-top:8px">${esc(r.name)}</h1><p class="hint" style="margin:6px 0 0">${esc(r.customer||'')}</p></div>
  <div class="ctl">${ed?`<label class="lbl">Status<select data-ch="status" style="margin-top:4px">${STATUS.map(s=>`<option ${r.status===s?'selected':''}>${s}</option>`).join('')}</select></label>`:''}${canAssign()?`<label class="lbl">Owner<select data-ch="owner" style="margin-top:4px"><option value="">In queue</option>${assignable().map(p=>`<option value="${esc(p.id)}" ${r.owner===p.id?'selected':''}>${esc(label(p))}</option>`).join('')}</select></label>`:''}</div></div>
  <div class="facts"><div><small>Owner</small><b>${esc(o?o.name:'In queue')}</b></div><div><small>Started</small><b>${esc(r.startedAt?fday(r.startedAt):'Not yet')}</b></div><div><small>Deadline</small><b>${esc(fdate(r.deadline))}</b><br>${dlChip(r)}</div><div><small>Estimate</small><b>${r.estimate?usd(r.estimate):'–'}</b></div><div><small>Draft</small><b>${r.prop?'v'+(r.ver||1):'None yet'}</b></div><div><small>Last activity</small><b style="font-size:15px">${lg?esc(fts(lg.t)):'–'}</b></div></div>
  ${dl?`<div class="track" title="Time used before the deadline"><i style="width:${pct}%"></i></div><p class="sample" style="margin:6px 0 0">${Math.round(pct)}% of the time to the deadline has passed.</p>`:''}</div>
  <div class="tabs" role="tablist">${[['work','Draft workspace'],['versions',`Versions and prompts (${(r.versions||[]).length})`],['activity',`Activity (${(r.log||[]).length})`]].map(t=>`<button role="tab" aria-selected="${V.tab===t[0]}" class="${V.tab===t[0]?'on':''}" data-act="tab" data-v="${t[0]}">${t[1]}</button>`).join('')}</div>
  ${V.tab==='work'?workTab(r,ed):V.tab==='versions'?versionsTab(r,ed):activityTab(r)}`;
}

/* ---------- document kinds and outputs ---------- */
const KINDS={bid:{label:'Bid / RFI response',noun:'bid',doc:'RFI document',ask:'Where\'s the client\'s RFI document? Give me its location, and paste or upload the text so I can read it.'},
  sow:{label:'SOW / fixed-bid proposal',noun:'deal',doc:'client request or scope notes',ask:'Tell me about the deal: who the client is, what they want done, how big it is (for example, 50 applications), the budget and the timeline. Paste or upload anything you have, such as the client\'s request, emails or scope notes.'},
  custom:{label:'Something else',noun:'document',doc:'source material',ask:'Tell me what you need to make and who it\'s for, then paste or upload any material I should use.'}};
const OUTS=[['pptx','PowerPoint'],['docx','Word'],['pdf','PDF'],['xlsx','Excel'],['html','Web page (HTML)']];
const kindOf=r=>KINDS[r.kind]?r.kind:'bid';
function kindGuide(r){const k=kindOf(r);
  if(k==='sow')return `DOCUMENT TYPE: Statement of Work / fixed-bid proposal, from the bidder to the client.
Use these pages (merge or skip ones that don't apply): Executive summary; Our understanding of your goals; Scope (in scope and out of scope, with counts such as number of applications); Approach and phases; Deliverables and milestones; Timeline (with a chart); Team and roles (from the resumes); Fixed price and payment schedule (with a cost breakdown chart); Assumptions and dependencies; Risks and how we handle them; Acceptance criteria; Why us (past results, awards, reputation from the files). Use "pricing" for the fixed-price levers. "compliance" may list the client's stated requirements.`;
  if(k==='custom')return `DOCUMENT TYPE: ${r.kindNote||'a business document'}. Choose the pages that best fit this document and audience; keep the same JSON shape.`;
  return 'DOCUMENT TYPE: Bid / RFI response.';}

/* ---------- workspace ---------- */
function allDocs(r){return DOCS.concat(r.extra||[])}
function syncSel(r){if(!r.seen)r.seen=(r.sel||[]).slice();const seen=new Set(r.seen);let ch=false;for(const d of DOCS)if(!seen.has(d.id)){r.seen.push(d.id);(r.sel=r.sel||[]).push(d.id);ch=true}const ids=new Set(allDocs(r).map(d=>d.id));const before=(r.sel||[]).length;r.sel=(r.sel||[]).filter(id=>ids.has(id));if(ch||r.sel.length!==before)saveRfi(r,900)}
function docsText(r){return allDocs(r).filter(d=>(r.sel||[]).includes(d.id)).map(d=>`--- FILE: ${d.name}\n${d.text}`).join('\n\n')}
const money=r=>({ceiling:num(r.money?.ceiling),price:num(r.money?.price),margin:num(r.money?.margin)||15});
function qaText(r){return (r.qa||[]).filter(x=>x.a&&x.a.trim()).map(x=>`Q: ${x.q}\nA: ${x.a}`).join('\n')||'(no answers given)'}
function ctx(r){const m=money(r),o=person(r.owner);return `${kindGuide(r)}\nWANTED AS: ${(r.outputs||['pptx']).map(x=>(OUTS.find(o=>o[0]===x)||[x,x])[1]).join(', ')} (write pages that read well as slides and as a document: a clear key message first, then short paragraphs or bullets)\nSECTOR: ${WS.sector||'not specified'} (use this sector's terminology, evaluation norms and compliance rules)\nBIDDER: ${WS.company||'the company'} · bid owner ${o?o.name+' ('+(o.title||'')+')':'unassigned'} · deadline ${r.deadline||'not set'}\n\nBID: ${r.name} for ${r.customer||'the customer'}\n\nBID REQUIREMENT:\n${r.req}\n\nANSWERS TO CLARIFYING QUESTIONS:\n${qaText(r)}\n\nPRICING: government estimate ${m.ceiling?usd(m.ceiling):'not given'}; ${m.price?'price the team is considering '+usd(m.price):'no price chosen yet, suggest one'}; margin needed ${m.margin}%.\n\nOUTSIDE RESEARCH (from web search):\n${r.research?JSON.stringify(r.research):'none available'}\n\nFOLDER (${r.folder||''}):\n${docsText(r)}`}

function workTab(r,ed){
  const o=person(r.owner);
  let ban='';
  if(!ed)ban=`<div class="banner">You can view this bid but not change it.</div>`;
  else if(r.owner!==ME.id)ban=`<div class="banner">You're working in ${esc(o?o.name+'\'s':'an unassigned')} bid. Anything you change or prompt is logged under your name, ${esc(ME.name)}.</div>`;
  if(ed&&!CL.enabled)ban+=`<div class="banner" style="border-color:#ff5c8a66;background:#ff5c8a1a">${esc(CL.message)}</div>`;
  const st=r.prop?3:(r.step||0);
  const steps=`<div class="ws-steps">${['1 · Requirement and price','2 · Claude\'s questions','3 · Folder','4 · Draft and refine'].map((x,i)=>`<span class="${i===st?'on':i<st?'done':''}">${x}</span>`).join('')}</div>`;
  if(st===0)return ban+steps+reqStep(r,ed);
  if(st===1)return ban+steps+qaStep(r,ed);
  if(st===2)return ban+steps+folderStep(r,ed);
  return ban+steps+draftStep(r,ed);
}
function gapLine(r){const m=money(r);return m.ceiling&&m.price?`Planned price ${usd(m.price)} against ${usd(m.ceiling)} (${Math.round((1-m.price/m.ceiling)*100)}% under), keeping ${m.margin}% margin. Claude will test whether that's realistic.`:m.ceiling?`Claude will suggest a realistic price under ${usd(m.ceiling)} that keeps your ${m.margin}% margin, and show where each saving comes from.`:''}
function reqStep(r,ed){const dis=ed?'':'disabled',K=KINDS[kindOf(r)],outs=r.outputs||['pptx'];
  return `<div class="card"><h2>What are you making?</h2>
  <div class="chips" style="margin-top:8px">${Object.entries(KINDS).map(([k,v])=>`<button data-act="kind" data-v="${k}" class="${kindOf(r)===k?'on':''}" aria-pressed="${kindOf(r)===k}" ${dis}>${esc(v.label)}</button>`).join('')}</div>
  ${kindOf(r)==='custom'?`<label class="lbl" style="margin-top:10px">Describe it<input type="text" data-in="r.kindNote" value="${esc(r.kindNote||'')}" placeholder="e.g. Capability briefing for a new client, 10 slides" ${dis}></label>`:''}
  <p class="lbl" style="margin-top:16px">Deliver it as (pick any)</p>
  <div class="chips" style="margin-top:6px">${OUTS.map(([k,n])=>`<button data-act="outfmt" data-v="${k}" class="${outs.includes(k)?'on':''}" aria-pressed="${outs.includes(k)}" ${dis}>${esc(n)}</button>`).join('')}</div>
  <p class="sample" style="margin-top:6px">Every format uses your company logo and colours${WS.brand&&WS.brand.logo?'':' (no logo yet: '+(MEINFO.isAdmin?'add one in Setup → Company':'ask an admin to add one')+')'}. You can download any format later too.</p></div>
  <div class="card"><div class="chat" style="max-height:none"><div class="msg ai"><small>Claude</small>Hi ${esc(ME.name.split(' ')[0])}. ${esc(K.ask)}</div></div>
  <div class="grid2" style="margin-top:8px"><label>${kindOf(r)==='bid'?'RFI document location':'Where the material lives (optional)'}<input type="text" data-in="r.rfiPath" value="${esc(r.rfiPath||'')}" placeholder="e.g. SharePoint › RFIs › ${esc(r.name)}.pdf" ${dis}></label></div>
  <label class="lbl" style="margin-top:12px">${kindOf(r)==='bid'?'RFI text':'Tell me about it'}<textarea rows="8" data-in="r.req" aria-label="${esc(K.doc)}" style="margin-top:6px" ${dis}>${esc(r.req||'')}</textarea></label>
  ${ed?`<div class="drop">Or upload it (PDF, Word, text): <input type="file" id="rfiup" accept=".pdf,.docx,.txt,.md"></div>`:''}
  ${ed&&MEINFO.sharepoint?`<div class="row"><button class="sm" data-act="spLink">Fetch from the SharePoint link above</button>${WS.sharepoint&&WS.sharepoint.rfiFolder?'<button class="sm" data-act="spPick">Pick from the SharePoint RFI folder</button>':''}</div>${V.spFiles?`<div class="list" style="margin-top:10px;max-height:260px;overflow:auto">${V.spFiles.length?V.spFiles.map((f,i)=>`<div class="li"><span><b>${esc(f.name)}</b><br><small>${esc(f.path||'/')} · ${esc(fts(Date.parse(f.modified)))}</small></span><button class="sm" data-act="spLoad" data-i="${i}">Use this</button></div>`).join(''):'<p class="hint">No readable files in the RFI folder.</p>'}</div>`:''}<div class="status" id="spst"></div>`:''}
  <div class="money"><label>${kindOf(r)==='bid'?'Government estimate or ceiling ($)':'Client budget or target ($), if known'}<input type="text" inputmode="decimal" data-in="r.ceiling" value="${esc(r.money?.ceiling||'')}" ${dis}></label><label>Our price ($), optional<input type="text" inputmode="decimal" data-in="r.price" value="${esc(r.money?.price||'')}" placeholder="Leave blank for Claude to suggest" ${dis}></label><label>Margin we need (%)<input type="text" inputmode="decimal" data-in="r.margin" value="${esc(r.money?.margin||'15')}" ${dis}></label><div class="gap" id="gap">${esc(gapLine(r))}</div></div>
  ${ed?`<div class="row"><button class="go" data-act="toQ">Next: Claude's questions</button>${!r.req?`<button data-act="sampleReq">Use the sample RFI</button>`:''}</div>`:''}<div class="status" id="st1"></div></div>`}
function qaStep(r,ed){const dis=ed?'':'disabled';
  return `<div class="card"><h2>Claude's questions about this ${esc(KINDS[kindOf(r)].noun)}</h2><p class="hint">Answer what you can and skip the rest. These shape what Claude looks for in the folder and how it prices the bid.</p>
  <div class="qa">${(r.qa||[]).map((x,i)=>`<label><b>${i+1}. ${esc(x.q)}</b><textarea rows="2" data-in="qa" data-i="${i}" placeholder="Your answer, or leave blank" ${dis}>${esc(x.a||'')}</textarea></label>`).join('')}</div>

  ${ed?`<div class="row"><button data-act="wsBack" data-v="0">Back</button><button data-act="moreQ">Ask me more questions</button><button data-act="fillQa">Fill sample answers</button><button class="go" data-act="toFolder">Next: choose the folder</button></div><p class="sample">"Ask me more questions" reads your answers and asks follow-ups on anything still unclear.</p>`:''}</div>`}
function folderStep(r,ed){
  if(ed)syncSel(r);
  const docs=allDocs(r),fileHTML=d=>`<div class="file" data-f="${esc(d.id)}"><div class="ic ${d.kind==='company'?'cert':d.kind==='other'?'oth':''}">${d.kind==='company'?'CERT':d.kind==='other'?'FILE':'CV'}</div><div><b>${esc(d.name)}</b><small>${esc(d.meta)}</small></div><label><input type="checkbox" data-ch="sel" data-id="${esc(d.id)}" ${(r.sel||[]).includes(d.id)?'checked':''} aria-label="Include ${esc(d.name)}" ${ed?'':'disabled'}></label></div>`;
  return `<div class="card"><h2>Your bid library</h2><p class="hint">Three specialist agents read these folders in parallel: one picks the best resumes, one finds similar past wins, one pulls the company's strengths. A lead agent then writes the draft in your template. The unsorted shared drive is scanned too, for anything useful hiding in the junk.</p>
  ${FOLDERS.map(([k,n])=>{const ds=docs.filter(d=>folderOf(d)===k);return ds.length?`<h3 style="font-size:16px;margin:18px 0 0">${esc(n)} <small style="color:var(--mute);font-weight:400">· ${esc(libPath(k))} · ${ds.length} files</small></h3><div class="files">${ds.map(fileHTML).join('')}</div>`:''}).join('')}
  ${ed?`<div class="drop">Add files for this bid only (PDF, Word, text): <input type="file" id="up" accept=".pdf,.docx,.txt,.md" multiple></div>`:''}
  ${DOCS.length?'':'<p class="note">The bid library is empty. Ask an admin to upload resumes, capabilities, past performance and templates.</p>'}
  ${ed?`<div class="row"><button data-act="wsBack" data-v="1">Back</button><button class="go" data-act="gen">Run the agents and draft the proposal</button></div>`:''}<div class="status" id="st2"></div></div>`}
function priceOf(r){const p=r.prop,pr=(p&&p.pricing)||{},m=money(r);return {price:+pr.suggested_price||m.price||0,est:m.ceiling||+pr.estimate||0,margin:+pr.margin_pct||m.margin}}
function evid(s,iss){const e=(s.evidence||[]).filter(x=>typeof x==='string'),t=String(s.title||'').toLowerCase(),f=iss.filter(x=>x.page&&t&&(String(x.page).toLowerCase().includes(t)||t.includes(String(x.page).toLowerCase())));
  return `<div style="margin-top:14px;font-size:13px;color:#6a7f96">${e.length?'Backed by: '+e.map(esc).join(' · '):'No folder file cited for this page.'}</div>${f.map(x=>`<div style="margin-top:8px;font-size:14px;background:#fff0f4;border-left:4px solid #c2185b;padding:8px 10px;border-radius:4px"><b>Fact check:</b> "${esc(x.claim)}" ${esc(x.problem)}</div>`).join('')}`}
function pagesHTML(p,r,ed,ro){
  const team=p.team||[],ti=teamIdx(p),iss=p.check&&Array.isArray(p.check.issues)?p.check.issues:[];
  const pages=(p.sections||[]).map((s,i)=>`<article class="page"><div class="pn">Page ${i+1}</div><h3 ${!ro&&ed?`contenteditable="true" data-f="title" data-i="${i}"`:''}>${esc(s.title)}</h3><div class="body" ${!ro&&ed?`contenteditable="true" data-f="body" data-i="${i}"`:''}>${esc(s.body)}</div>${i===ti&&team.length?teamTable(team):''}${chartHTML(s.chart)}${evid(s,iss)}${!ro&&ed?`<div class="ptools"><button data-act="pg" data-a="short" data-i="${i}">Shorten to 2–3 lines</button><button data-act="pg" data-a="strong" data-i="${i}">Make it stronger</button><button data-act="pg" data-a="chart" data-i="${i}">Add a chart here</button><button data-act="pg" data-a="up" data-i="${i}" ${i?'':'disabled'}>Move up</button><button class="del" data-act="pg" data-a="del" data-i="${i}">Delete page</button></div>`:''}</article>`).join('');
  const cm=(p.compliance||[]).length?`<article class="page"><div class="pn">Appendix</div><h3>Compliance matrix</h3><table class="team"><thead><tr><th>Requirement</th><th>Answered in</th><th>Proof</th><th>Status</th></tr></thead><tbody>${p.compliance.map(c=>`<tr><td>${esc(c.req)}</td><td>${esc(c.where)}</td><td>${esc(c.evidence)}</td><td><b style="color:${c.status==='met'?'#0a2540':'#c2185b'}">${esc(c.status==='met'?'Met':c.status==='partial'?'Partial':'Gap')}</b></td></tr>`).join('')}</tbody></table></article>`:'';
  return pages+cm;
}
function draftStep(r,ed){
  const p=r.prop,team=p.team||[],prop=team.filter(x=>!/not proposed/i.test(x.role)),P2=priceOf(r),fs=p.folder_scan||[],ck=p.check,iss=ck&&Array.isArray(ck.issues)?ck.issues:[];
  const kp=[['Suggested price',P2.price?usd(P2.price):'–',1],['Under the estimate',P2.est&&P2.price?Math.round((1-P2.price/P2.est)*100)+'% · '+usd(P2.est-P2.price):'–',1],['Margin kept',P2.margin+'%'+(P2.price?' · '+usd(P2.price*P2.margin/100):'')],['Files that helped',fs.length?fs.filter(f=>f.verdict!=='not relevant').length+' of '+fs.length:'–'],['People proposed',prop.length+' of '+team.length],['Fact check',ck?(iss.length?iss.length+' flagged':'All '+(ck.verified||0)+' passed'):'Not run']];
  const ra=p.rationale||{},li=(a,c,h)=>(a||[]).length?`<b style="font-size:13px;color:${c}">${h}</b><ul class="ul">${a.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:'';
  const why=ra.why?`<div class="card"><h2>Why this draft can win</h2><p style="font-size:15px;margin:6px 0 12px">${esc(ra.why)}</p>${li(ra.win,'var(--pink)','Winning reasons')}${li(ra.risks,'var(--sky)','Risks to fix')}</div>`:'';
  const pr=p.pricing||{},srcs=[...(pr.sources||[]),...((r.research&&r.research.precedents)||[]).map(x=>({title:x.who+' — '+x.what,url:x.url}))].filter(x=>x&&/^https:\/\//.test(x.url||''));
  const price=(pr.strategies||[]).length?`<div class="card"><h2>How to win at ${P2.price?esc(usd(P2.price)):'a lower price'}</h2><p class="hint">Each lever is tied to something in the folder. Savings are estimates for finance to confirm.</p>${pr.strategies.map(x=>`<div class="sug price"><b>${esc(x.lever)} · saves ${esc(x.saves)}</b>${esc(x.how)}${x.precedent?`<div style="font-size:14px;color:var(--mute);margin-top:6px">Who did this: ${esc(x.precedent)}</div>`:''}</div>`).join('')}${srcs.length?`<b style="font-size:13px;color:var(--mute)">Sources</b><ul class="ul">${srcs.map(x=>`<li><a style="color:var(--sky)" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title||x.url)}</a></li>`).join('')}</ul>`:''}</div>`:'';
  const lab={win:'Winning point',price:'Pricing advice',resume:'Resume tweak',gap:'Gap to fix'},olab={hire:'Who to hire',cert:'Certification to get',practice:'Proposal best practice',market:'How to market it'};
  const sug=(p.suggestions||[]).map((s,i)=>`<div class="sug ${s.type==='win'?'win':s.type==='price'?'price':''}"><b>${lab[s.type]||'Suggestion'}</b>${esc(s.text)}${ed?`<br><button data-act="sug" data-i="${i}">Apply to draft</button>`:''}</div>`).join('');
  const out=(p.outside||[]).length?`<div class="card"><h2>From the outside world</h2>${r.research?'':'<p class="sample">Web research was off or found nothing for this draft, so these come from the folder and general practice.</p>'}${p.outside.map((x,i)=>`<div class="sug"><b>${olab[x.type]||'Suggestion'}</b>${esc(x.text)}${/^https:\/\//.test(x.url||'')?` <a style="color:var(--sky)" href="${esc(x.url)}" target="_blank" rel="noopener">Source</a>`:''}${ed?`<br><button data-act="out" data-i="${i}">Add to draft</button>`:''}</div>`).join('')}</div>`:'';
  const vc={gold:['Gold','var(--pink)'],useful:['Useful','var(--sky)'],'not relevant':['Skipped','var(--mute)']};
  const scan=fs.length?`<div class="card"><h2>What Claude found in the folder</h2><p class="hint">${fs.filter(f=>f.verdict==='gold').length} gold, ${fs.filter(f=>f.verdict==='useful').length} useful, ${fs.filter(f=>f.verdict==='not relevant').length} skipped.</p><details><summary style="cursor:pointer;color:var(--sky);font-size:14px">Every file and why</summary><div class="log" style="margin-top:8px">${['gold','useful','not relevant'].flatMap(v=>fs.filter(f=>f.verdict===v)).map(f=>`<div><small style="color:${(vc[f.verdict]||vc.useful)[1]}">${esc((vc[f.verdict]||vc.useful)[0])}</small><b>${esc(f.file)}</b> ${esc(f.picked)}</div>`).join('')}</div></details></div>`:'';
  const chk=iss.length?`<div class="card" style="border-color:var(--pink)"><h2>Fact check flagged ${iss.length}</h2>${iss.map(x=>`<div class="sug win"><b>${esc(x.page)}</b>"${esc(x.claim)}": ${esc(x.problem)}${ed?`<br><button data-act="fix" data-k="${esc(x.claim)}">Fix this</button>`:''}</div>`).join('')}</div>`:'';
  const chat=`<div class="card"><h2>${r.owner===ME.id?'Review and give feedback':'Add a prompt'}</h2><p class="hint">Tell Claude what to fix. Every round makes a new version and is logged with your name, until you're happy with it.</p><div class="chat" id="chat">${(r.chat||[]).map(m=>`<div class="msg ${m.r==='me'?'me':'ai'}">${m.r==='me'&&m.who?`<small>${esc(m.who)}</small>`:''}${esc(m.t)}</div>`).join('')}</div>
  ${ed?`<textarea id="ask" rows="3" placeholder="e.g. Too much detail on page 3, cut it to 3 bullets" aria-label="Change request"></textarea><div class="chips" style="margin-top:8px">${['Cut every page to the key points','Add a risks and mitigation page','Make the tone more confident','Add a delivery timeline page','Explain the price in more detail'].map(c=>`<button data-act="chip" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div><div class="row"><button class="go" data-act="send">Send</button></div>`:''}</div>`;
  const ag=r.agents,agl=(n,x)=>x&&(x.picks||[]).length?`<b style="font-size:13px;color:var(--sky)">${n}</b><ul class="ul">${x.picks.map(p=>`<li><b>${esc(p.file)}</b>: ${esc(p.why)}</li>`).join('')}</ul>`:'';
  const agents=ag?`<div class="card"><h2>How the agents built this</h2>${ag.analysis&&ag.analysis.summary?`<p style="font-size:15px;margin:6px 0 10px"><b>RFI agent:</b> ${esc(ag.analysis.summary)}</p>`:''}<details><summary style="cursor:pointer;color:var(--sky);font-size:14px">What each agent picked</summary><div style="margin-top:8px">${agl('Resume agent',ag.resumes)}${agl('Past performance agent',ag.past)}${agl('Capabilities agent',ag.caps)}</div></details></div>`:'';
  const outs=r.outputs||['pptx'],order=OUTS.slice().sort((a,b)=>(outs.includes(b[0])?1:0)-(outs.includes(a[0])?1:0));
  const dlc=`<div class="card"><h2>Download</h2><p class="hint">In your company's logo and colours.${WS.brand&&WS.brand.logo?'':' No logo yet.'}</p><div class="row" style="margin-top:0">${order.map(([k,n])=>`<button class="${outs.includes(k)?'go':''} sm" data-act="export" data-v="${k}">${esc(n)}</button>`).join('')}</div>
  ${MEINFO.isAdmin&&!(WS.brand&&WS.brand.logo)?`<div class="drop">Add the company logo (PNG or JPG): <input type="file" accept="image/png,image/jpeg" data-logo="1"></div>`:''}<div class="status" id="exst"></div></div>`;
  const flow=ed?`<div class="card"><h2>Next step</h2><p class="hint">Move the bid along when the draft is ready.</p><div class="row">${r.status!=='In review'&&r.status!=='Submitted'?'<button data-act="setStatus" data-v="In review">Send for review</button>':''}${r.status!=='Submitted'?'<button class="go" data-act="setStatus" data-v="Submitted">Mark as submitted</button>':''}<button data-act="dl">Download session file</button><button data-act="redo">Start the draft over</button></div><div class="status" id="dlst"></div></div>`:'';
  return `<div class="dkpis">${kp.map(k=>`<div class="${k[2]?'hot':''}"><small>${k[0]}</small><b>${esc(k[1])}</b></div>`).join('')}</div>
  <div class="work"><div id="pages">${pagesHTML(p,r,ed,false)}${ed?'<div class="row"><button data-act="addp">Add a page…</button></div>':''}</div><aside>${dlc}${chk}${chat}${why}${agents}${price}<div class="card"><h2>Claude's suggestions</h2>${sug||'<p class="hint">No suggestions.</p>'}</div>${out}${scan}${flow}</aside></div>`;
}

/* ---------- versions & activity ---------- */
function versionsTab(r,ed){
  const vs=(r.versions||[]).slice().reverse();
  return `<div class="split" style="grid-template-columns:minmax(0,1fr) minmax(0,1.3fr)"><div><div class="card"><h2>Every version</h2><p class="hint">Each draft and the prompt that produced it, newest first.</p>${vs.map(v=>`<div class="ver ${V.verV===v.v?'on':''}"><div class="n">v${v.v}</div><div><b>${esc(v.prompt||'First draft')}</b><small>${esc(v.by)} · ${esc(fts(v.at))}</small>${v.reply?`<small style="margin-top:4px">Claude: ${esc(v.reply)}</small>`:''}</div><button class="sm" data-act="viewVer" data-v="${v.v}">${V.verV===v.v?'Viewing':'View'}</button></div>`).join('')||'<p class="hint">No versions yet. The first draft becomes v1.</p>'}</div></div>
  <div>${V.verV?(V.verProp?`<div class="row" style="margin:0 0 12px"><b style="margin-right:auto">Version ${V.verV}${V.verV===r.ver?' (current)':''}</b>${ed&&V.verV!==r.ver?`<button class="go sm" data-act="restore">Restore as a new version</button>`:''}</div>${pagesHTML(V.verProp,r,ed,true)}`:'<div class="card"><p class="hint">Loading this version…</p></div>'):'<div class="card"><p class="hint">Pick a version to read it.</p></div>'}</div></div>`;
}
function activityTab(r){
  const kinds=/requested|prompt|applied|added|fixed|edit|deleted|moved|restored|change/i;
  let rows=(r.log||[]).slice().reverse();if(V.actOnly)rows=rows.filter(l=>kinds.test(l.kind));
  return `<div class="card"><div class="tools"><h2 style="margin-right:auto">Activity</h2><div class="chips"><button data-act="actOnly" data-v="0" class="${V.actOnly?'':'on'}">Everything</button><button data-act="actOnly" data-v="1" class="${V.actOnly?'on':''}">Prompts and edits only</button></div><button data-act="dl">Download session file</button></div><div class="status" id="dlst"></div>
  ${rows.length?`<table class="tbl atbl stack"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead><tbody>${rows.map(l=>`<tr><td>${esc(fts(l.t))}</td><td>${esc(l.who)}</td><td><b>${esc(l.kind)}</b></td><td style="font-size:14px">${esc(l.text.length>400?l.text.slice(0,400)+'…':l.text)}</td></tr>`).join('')}</tbody></table>`:'<p class="hint">Nothing yet.</p>'}</div>`;
}

/* ---------- overlay ---------- */
const STAGES_GEN=['RFI agent: reading and breaking down the RFI','Resume agent: picking the best people','Past performance agent: finding similar wins','Capabilities agent: pulling strengths, even from the junk','Research agent: how similar bids were won','Lead agent: writing the draft in your template','Fact-checking every claim against the files'];
const STAGES_REV=['Reading your request','Reworking the draft','Fact-checking the changes'];
function setStage(k){[...$('ovs').children].forEach((e,j)=>e.className=j<k?'ok':j===k?'now':'')}
function showOv(stages,title,full,manual){
  $('ovh').textContent=title;$('ov').hidden=false;$('ovs').innerHTML=stages.map(s=>`<li>${esc(s)}</li>`).join('');
  $('vchips').innerHTML=VIS.map(v=>`<button data-v="${esc(v)}" class="${Q.vis.includes(v)?'on':''}" aria-pressed="${Q.vis.includes(v)}">${esc(v)}</button>`).join('');
  $('mnote').value=Q.note;drawQ();document.querySelector('.ovr').hidden=!full;
  const t0=Date.now(),li=[...$('ovs').children],files=[...document.querySelectorAll('.file')],per=stages.length>4?14:6,tau=stages.length>4?60:20;
  const tick=()=>{const s=(Date.now()-t0)/1000;$('ovel').textContent=Math.round(s)+'s · '+(stages.length>4?'usually 1–3 minutes':'usually under a minute');$('ovp').style.width=Math.min(95,100*(1-Math.exp(-s/tau)))+'%';
    if(!manual){const k=Math.min(li.length-1,Math.floor(s/per));li.forEach((e,j)=>e.className=j<k?'ok':j===k?'now':'')}files.forEach((f,j)=>f.classList.toggle('scan',Math.floor(s*2)%Math.max(1,files.length)===j))};
  tick();if(manual)setStage(0);clearInterval(timer);timer=setInterval(tick,500);
}
function hideOv(){clearInterval(timer);$('ovp').style.width='100%';[...$('ovs').children].forEach(e=>e.className='ok');setTimeout(()=>{$('ov').hidden=true},300)}
function drawQ(){const n=Q.vis.length+(Q.note.trim()?1:0);$('mq').textContent=n?`${n} addition${n>1?'s':''} will be worked in when the draft is ready.`:''}
function takeQueue(){Q.note=$('mnote').value;const parts=[];if(Q.vis.length)parts.push('Add these visuals as charts on the most fitting pages: '+Q.vis.join('; ')+'.');if(Q.note.trim())parts.push('Also include: '+Q.note.trim());Q={vis:[],note:''};return parts.join(' ')}
$('vchips').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const v=b.dataset.v;Q.vis=Q.vis.includes(v)?Q.vis.filter(x=>x!==v):[...Q.vis,v];b.classList.toggle('on');b.setAttribute('aria-pressed',Q.vis.includes(v));drawQ()});
$('mnote').addEventListener('input',e=>{Q.note=e.target.value;drawQ()});
const errText=e=>e&&e.code==='rate_limited'?'Claude is busy right now. Wait a minute and try again.':e&&e.code==='not_granted'?'Claude access was not allowed for this page.':(e&&e.message)||'Something went wrong. Try again.';

/* ---------- Claude calls ---------- */
const Q_RULES=`Ask like an experienced capture manager preparing to win against large competitors. Cover, where the text doesn't already answer it:
- the client, their real goal and pain points, and the decision makers;
- the technical specifics of THIS kind of work. For example, for a system-of-record or data migration: source and target platforms and versions, number of applications or interfaces, data volumes, downtime and cutover rules, integration points, testing and parallel runs. For other kinds of work, the equivalent specifics;
- how the client will choose (price, technical, past performance) and the contract type;
- who else is bidding (for example large system integrators) and what this company can do better: speed, senior people, price, niche expertise, references;
- staffing, locations, clearances or certifications required;
- budget, timeline and anything already promised to the client.
Make each question specific and answerable in a sentence or two. Never ask what the text already answers.`;
async function moreQuestions(r){
  if(!sample){noAccess();return}
  showOv(['Reading your answers','Finding what\'s still unclear'],'Claude is preparing follow-up questions',false);
  try{const x=await sample.json(`${Q_RULES}\n\nYou already asked the questions below and got these answers. Ask 3-6 FOLLOW-UP questions about what is still unclear, vague or missing, going deeper on the technical specifics and on how to beat the competition. Don't repeat earlier questions. Return only JSON {"questions":[string]}.\n\n${kindGuide(r)}\nWHAT THE USER GAVE:\n${r.req}\n\nQUESTIONS AND ANSWERS SO FAR:\n${(r.qa||[]).map(x=>'Q: '+x.q+'\nA: '+(x.a||'(no answer)')).join('\n')}`,{modelTier:'default',purpose:'questions_more',rfiId:r.id});
    const qs=(x&&x.questions||[]).filter(q=>typeof q==='string').slice(0,8);hideOv();
    if(!qs.length){toast('Claude has no more questions. You can move on.');return}
    r.qa=(r.qa||[]).concat(qs.map(q=>({q,a:''})));logR(r,'Claude asked follow-up questions',qs.join(' | '),'Claude');saveRfi(r);render();
    setTimeout(()=>{const t=document.querySelector('[data-in=qa][data-i="'+(r.qa.length-qs.length)+'"]');if(t){t.scrollIntoView({block:'center'});t.focus()}},50)}
  catch(e){hideOv();toast(errText(e))}
}
async function askQuestions(r){
  let qs=null;
  if(sample){showOv(['Reading what you gave me','Working out what to ask'],'Claude is getting to know the '+KINDS[kindOf(r)].noun,false);
    try{const x=await sample.json(`${Q_RULES}\n\nWrite the 6-10 most important questions. Return only JSON {"questions":[string]}.\n\n${kindGuide(r)}\nSECTOR: ${WS.sector||'not given'}\nCOMPANY: ${WS.company||'not given'}\nTITLE: ${r.name} for ${r.customer||'the client'}\nWHAT THE USER GAVE:\n${r.req}`,{modelTier:'default',purpose:'questions',rfiId:r.id});qs=(x&&x.questions||[]).filter(q=>typeof q==='string').slice(0,12)}
    catch(e){hideOv();toast(errText(e));return}
    hideOv()}
  else{noAccess();return}
  if(!qs||!qs.length){toast('No questions came back. Try again.');return}
  r.qa=qs.map(q=>({q,a:''}));logR(r,'Claude asked questions',qs.join(' | '),'Claude');r.step=1;saveRfi(r);render();
}
const RESEARCH=r=>`Search the web to help a company win this bid, then return only JSON:
{"precedents":[{"who":string,"what":string,"how_they_won":string,"url":string}],"practices":[{"text":string,"url":string}],"certs":[{"name":string,"why":string,"url":string}],"talent":[{"role":string,"skills":string,"where":string}]}
precedents: 3-5 real contract awards for similar work: who won, value, and how they priced or stood out. practices: 3-5 proposal best practices for this kind of bid from reputable capture or proposal sources. certs: certifications or company credentials evaluators value for this work. talent: hard-to-staff roles for this work and where to find them (e.g. LinkedIn searches). Only what your search actually found, with its URL; never invent awards, numbers or links.

BID: ${r.name}
REQUIREMENT:
${r.req}
Government estimate: ${money(r).ceiling?usd(money(r).ceiling):'not given'}`;
const CHECK=(r,p)=>`Fact-check this proposal draft against the source files. Check every specific claim about the company and its people: names, numbers, dates, dollar amounts, certifications, clearances, quotes, awards and past results. A claim passes only if the files say it. Calculated estimates pass if marked as estimates. Return only JSON {"verified":number,"issues":[{"page":string,"claim":string,"problem":string}]} where verified = number of claims that passed.

FILES:
${docsText(r)}

DRAFT:
${JSON.stringify((p.sections||[]).map(x=>({title:x.title,body:x.body,chart:x.chart})))}`;
async function factCheck(r,p){try{const c=await sample.json(CHECK(r,p),{modelTier:'default',purpose:'fact_check',rfiId:r.id});if(c&&Array.isArray(c.issues)){p.check=c;logR(r,'Fact check',`${c.verified||0} claims verified, ${c.issues.length} flagged${c.issues.length?': '+c.issues.map(x=>x.claim).join(' | '):''}`,'Claude')}}catch(e){}}
function logDraft(r){const p=r.prop;logR(r,'Draft v'+r.ver+' created',`${(p.sections||[]).length} pages. Team ranked: ${(p.team||[]).map(m=>m.name+' '+m.fit).join(', ')}`,'Claude');(p.suggestions||[]).forEach(s=>logR(r,'Claude suggestion ('+s.type+')',s.text,'Claude'))}

const AG=(role,task,r,an,docs)=>`You are the ${role} on a bid team. ${task}
Return only JSON {"picks":[{"file":string,"why":string,"facts":[string]}],"skipped":[{"file":string,"why":string}]}. Cover every file you were given: each is a pick or skipped. "facts" are exact facts copied from the file that the proposal can use. Never invent anything.

SECTOR: ${WS.sector||'not specified'}
RFI ANALYSIS:
${JSON.stringify(an)}

FILES:
${docs.map(d=>`--- FILE: ${d.name}\n${d.text}`).join('\n\n')||'(none)'}`;
async function generate(r){
  syncSel(r);
  if(!(r.sel||[]).length){toast('Pick at least one file.');return}
  const sel=allDocs(r).filter(d=>r.sel.includes(d.id)),in_=k=>sel.filter(d=>folderOf(d)===k);
  logR(r,'Bid library scanned',`${sel.length} files: `+FOLDERS.map(([k,n])=>`${n} ${in_(k).length}`).join(', '));startWork(r);
  showOv(STAGES_GEN,'Claude\'s agents are drafting the proposal',true,true);
  let ok=false;
  if(!sample){hideOv();noAccess();return}
  try{
    const an=await sample.json(`You are the RFI analysis agent. Read this client RFI and break it down. Return only JSON {"summary":string,"requirements":[string],"evaluation":string,"must_have_people":[string],"keywords":[string]}. Only what the RFI says.\n\nSECTOR: ${WS.sector||'not specified'}\nBID: ${r.name} for ${r.customer}\nRFI:\n${r.req}`,{modelTier:'default',purpose:'rfi_analysis',rfiId:r.id});
    logR(r,'RFI agent',(an&&an.summary)||'Analysed the RFI','Claude');setStage(1);
    let lim={};try{lim=await sample.limits()}catch(e){}
    const done=i=>x=>{const li=$('ovs').children[i];if(li)li.className='ok';return x};
    const [rs,pp,cp,rsch]=await Promise.all([
      sample.json(AG('resume agent','Pick the people (usually 3 to 6) whose resumes best fit this RFI, and say what role each should play. Flag outdated, duplicate or irrelevant resumes as skipped.',r,an,in_('resumes')),{modelTier:'default',purpose:'agent_resumes',rfiId:r.id}).then(done(1)).catch(()=>null),
      sample.json(AG('past performance agent','Find the past projects and proof (ratings, customer quotes, results) most similar to this RFI.',r,an,in_('past')),{modelTier:'default',purpose:'agent_past',rfiId:r.id}).then(done(2)).catch(()=>null),
      sample.json(AG('capabilities agent','Pull the company strengths, certifications, rates, partners and intelligence that help win this RFI. Many files are unsorted junk: skip them, but find the gold hiding there (customer intel, competitor notes, rates, teaming partners).',r,an,in_('capabilities').concat(in_('misc'))),{modelTier:'default',purpose:'agent_caps',rfiId:r.id}).then(done(3)).catch(()=>null),
      lim&&lim.webSearch?sample.json(RESEARCH(r),{webSearch:true,modelTier:'default',purpose:'research',rfiId:r.id}).then(done(4)).catch(()=>null):Promise.resolve(null).then(done(4))
    ]);
    r.agents={analysis:an,resumes:rs,past:pp,caps:cp};r.research=rsch;if(rsch&&rsch._sources){rsch.sources=rsch._sources;delete rsch._sources}
    [['Resume agent',rs],['Past performance agent',pp],['Capabilities agent',cp]].forEach(([n,x])=>logR(r,n,x?`Picked ${(x.picks||[]).map(p=>p.file).join(', ')||'nothing'}; skipped ${(x.skipped||[]).length}`:'Did not finish','Claude'));
    if(rsch)logR(r,'Research agent',`${(rsch.precedents||[]).length} similar awards, ${(rsch.practices||[]).length} best practices, ${(rsch.certs||[]).length} certifications found on the web`,'Claude');
    setStage(5);
    const p=await sample.json(`You are the lead proposal agent for a small company competing against much larger firms. Your specialist agents have analysed the request and searched the company's library; their findings are below. Use them, check them against the files, follow the response template in the library, and draft a winning proposal with a realistic price.\n\nAGENT FINDINGS:\n${JSON.stringify(r.agents)}\n\n${ctx(r)}\n\n${FORMAT}`,{modelTier:'complex',purpose:'draft',rfiId:r.id});
    if(!p||!Array.isArray(p.sections))throw {message:'The draft came back empty. Try again.'};
    setStage(6);await factCheck(r,p);r.prop=p;(r.chat=r.chat||[]).push({r:'ai',t:'Draft is ready for your review. Tell me what to change, or click a suggestion to apply it.'});ok=true;
  }catch(e){toast(errText(e),6000)}
  hideOv();if(!ok){saveRfi(r);render();return}
  r.step=3;if(r.status==='In progress'||r.status==='Assigned')r.status='In progress';addVersion(r,'First draft from the agents','',meName());logDraft(r);saveRfi(r,100);render();
  const extra=takeQueue();if(extra)revise(r,extra,'Added while Claude was working');
}
async function revise(r,instr,kind){
  if(!instr||!instr.trim())return;
  (r.chat=r.chat||[]).push({r:'me',t:instr,who:meName()});logR(r,kind||'Change requested',instr);startWork(r);
  if(!sample){r.chat.push({r:'ai',t:CL.message||'You don\'t have Claude access, so I can\'t rewrite the draft. You can still edit any page by clicking its text.'});saveRfi(r);render();noAccess();return}
  saveRfi(r);render();showOv(STAGES_REV,'Claude is updating the draft',true);
  try{
    const x=await sample.json(`You are revising a proposal document. Apply the instruction to the draft and return the full updated draft.\n\n${ctx(r)}\n\nCURRENT DRAFT (JSON):\n${JSON.stringify(r.prop)}\n\nINSTRUCTION FROM ${meName()}: ${instr}\n\n${FORMAT}\nAlso add "reply": one or two sentences telling the user what you changed. Refresh suggestions and rationale so they fit the new draft.`,{modelTier:'complex',purpose:'revise',rfiId:r.id});
    if(!x||!Array.isArray(x.sections))throw {message:'No update came back. Try again.'};
    const reply=x.reply||'Done.';delete x.reply;['rationale','team','pricing','folder_scan','compliance','outside'].forEach(k=>{if(!x[k])x[k]=r.prop[k]});
    await factCheck(r,x);r.prop=x;r.chat.push({r:'ai',t:reply});addVersion(r,instr,reply,meName());
    logR(r,'Draft v'+r.ver+' — Claude\'s change',reply,'Claude');
  }catch(e){toast(errText(e),6000)}
  hideOv();saveRfi(r,100);render();
  const extra=takeQueue();if(extra)revise(r,extra,'Added while Claude was working');
}

/* ---------- session file ---------- */
function report(r){
  const p=r.prop||{},o=person(r.owner),m=money(r),ra=p.rationale||{},P2=priceOf(r),pr=p.pricing||{},ck=p.check,ul=a=>(a||[]).length?'<ul>'+a.map(x=>`<li>${esc(x)}</li>`).join('')+'</ul>':'';
  const srcs=[...(pr.sources||[]),...((r.research&&r.research.precedents)||[]).map(x=>({title:x.who+' — '+x.what,url:x.url}))].filter(x=>x&&/^https:\/\//.test(x.url||''));
  const lab={win:'Winning point',price:'Pricing advice',resume:'Resume tweak',gap:'Gap to fix'};
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bid session — ${esc(r.name)}</title><style>
body{font:16px/1.55 system-ui,sans-serif;color:#13263d;margin:0;background:#f3f6fa}main{max-width:920px;margin:0 auto;padding:32px 20px}header{background:#0a2540;color:#fff;padding:32px 20px}header div{max-width:920px;margin:0 auto}h1{font-weight:300;font-size:34px;margin:0 0 8px;line-height:1.1}header p{margin:2px 0;color:#a9c3dd}
h2{font-size:22px;margin:34px 0 10px;color:#0a2540;border-bottom:2px solid #ff5c8a;padding-bottom:6px}.page{background:#fff;border-radius:8px;padding:22px;margin:14px 0;box-shadow:0 2px 10px #0001}.page h3{margin:0 0 8px;font-size:20px}.body{white-space:pre-wrap}
table{width:100%;border-collapse:collapse;font-size:14px;background:#fff}th,td{text-align:left;padding:8px;border-bottom:1px solid #e3eaf2;vertical-align:top}th{color:#6a7f96;font-size:13px}
.chart{margin-top:14px;padding:14px;border:1px solid #e3eaf2;border-radius:8px;background:#f7fafd}.chart h4{margin:0 0 8px}.pie{display:flex;gap:16px;align-items:center;flex-wrap:wrap}.pie svg{width:140px;height:140px}.pie ul{list-style:none;padding:0;margin:0;font-size:14px}.pie li{display:flex;gap:8px;align-items:center;padding:2px 0}.pie li i{width:12px;height:12px;border-radius:3px}.pie li span{margin-left:12px;font-weight:600}
.bars .b{display:grid;grid-template-columns:9em 1fr auto;gap:10px;align-items:center;font-size:14px;padding:3px 0}.bars .t{height:14px;background:#e3eaf2;border-radius:4px;overflow:hidden}.bars .t i{display:block;height:100%;background:#0a2540}.line svg{width:100%;height:auto}
.fit i{display:inline-block;height:8px;border-radius:4px;background:#0a2540;margin-right:6px}.sug{border-left:4px solid #0a2540;background:#fff;padding:8px 12px;margin:8px 0}.sug b{display:block;font-size:13px;color:#c2185b}.log td:first-child{white-space:nowrap;color:#6a7f96}</style></head><body>
<header><div><h1>${esc(p.title||r.name)}</h1><p>Bid session file · ${esc(r.name)} · ${esc(r.customer||'')}</p><p>${esc(WS.company||'')} · Owner: ${esc(o?o.name+' ('+(o.title||'')+')':'unassigned')} · Status: ${esc(r.status)}</p><p>Deadline ${esc(fdate(r.deadline))} · Started ${esc(r.startedAt?fday(r.startedAt):'not yet')} · File created ${esc(fts(Date.now()))} by ${esc(meName())} · Draft v${r.ver||0}</p></div></header><main>
<h2>Why this draft, and why it can win</h2><p>${esc(ra.why||'No draft yet.')}</p><h3>Winning reasons</h3>${ul(ra.win)}<h3>Risks to fix</h3>${ul(ra.risks)}
<h2>Price strategy</h2><p>Suggested price ${P2.price?usd(P2.price):'–'} against an estimate of ${P2.est?usd(P2.est):'–'}, keeping ${P2.margin}% margin. Savings are estimates.</p><table><tr><th>Lever</th><th>How</th><th>Saves</th><th>Who has done this</th></tr>${(pr.strategies||[]).map(x=>`<tr><td><b>${esc(x.lever)}</b></td><td>${esc(x.how)}</td><td>${esc(x.saves)}</td><td>${esc(x.precedent)}</td></tr>`).join('')}</table>${srcs.length?'<h3>Sources</h3><ul>'+srcs.map(x=>`<li><a href="${esc(x.url)}">${esc(x.title||x.url)}</a></li>`).join('')+'</ul>':''}
<h2>Fact check</h2><p>${ck?`${ck.verified||0} claims checked against the folder files; ${(ck.issues||[]).length} flagged.`:'Not run.'}</p>${(ck&&ck.issues||[]).map(x=>`<div class="sug"><b>${esc(x.page)}</b>"${esc(x.claim)}": ${esc(x.problem)}</div>`).join('')}
<h2>Inputs</h2><table><tr><th>Requirement</th><td style="white-space:pre-wrap">${esc(r.req)}</td></tr><tr><th>Government estimate</th><td>${m.ceiling?usd(m.ceiling):'Not given'}</td></tr><tr><th>Price the team gave</th><td>${m.price?usd(m.price):'None (Claude suggested one)'}</td></tr><tr><th>Margin needed</th><td>${m.margin}%</td></tr><tr><th>Folder</th><td>${esc(r.folder)}</td></tr></table>
<h2>Claude's questions and the answers</h2>${(r.qa||[]).length?'<table>'+r.qa.map(x=>`<tr><th>${esc(x.q)}</th><td>${esc(x.a)||'<i>No answer</i>'}</td></tr>`).join('')+'</table>':'<p>None.</p>'}
<h2>What Claude found in the folder</h2><table><tr><th>File</th><th>Verdict</th><th>What was used, or why it was skipped</th></tr>${(p.folder_scan||[]).map(f=>`<tr><td>${esc(f.file)}</td><td><b>${esc(f.verdict)}</b></td><td>${esc(f.picked)}</td></tr>`).join('')}</table>
<h2>Compliance matrix</h2><table><tr><th>Requirement</th><th>Answered in</th><th>Proof</th><th>Status</th></tr>${(p.compliance||[]).map(c=>`<tr><td>${esc(c.req)}</td><td>${esc(c.where)}</td><td>${esc(c.evidence)}</td><td>${esc(c.status)}</td></tr>`).join('')}</table>
<h2>Team fit</h2>${teamTable(p.team||[])}
<h2>Final draft</h2>${(p.sections||[]).map((s,k)=>`<div class="page"><h3>${k+1}. ${esc(s.title)}</h3><div class="body">${esc(s.body)}</div>${chartHTML(s.chart)}</div>`).join('')}
<h2>Claude's suggestions</h2>${(p.suggestions||[]).map(s=>`<div class="sug"><b>${lab[s.type]||'Suggestion'}</b>${esc(s.text)}</div>`).join('')}
<h2>Suggestions from the outside world</h2>${(p.outside||[]).map(s=>`<div class="sug"><b>${esc(s.type)}</b>${esc(s.text)}${/^https:\/\//.test(s.url||'')?` (<a href="${esc(s.url)}">source</a>)`:''}</div>`).join('')}
<h2>Versions and the prompts behind them</h2><table><tr><th>Version</th><th>By</th><th>When</th><th>Prompt</th><th>Claude's reply</th></tr>${(r.versions||[]).map(v=>`<tr><td>v${v.v}</td><td>${esc(v.by)}</td><td>${esc(fts(v.at))}</td><td>${esc(v.prompt)}</td><td>${esc(v.reply)}</td></tr>`).join('')}</table>
<h2>Full history</h2><table class="log"><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr>${(r.log||[]).map(l=>`<tr><td>${esc(fts(l.t))}</td><td>${esc(l.who)}</td><td><b>${esc(l.kind)}</b></td><td>${esc(l.text)}</td></tr>`).join('')}</table>
<h2>Conversation with Claude</h2>${(r.chat||[]).map(c=>`<p><b>${c.r==='me'?esc(c.who||'User'):'Claude'}:</b> ${esc(c.t)}</p>`).join('')}
</main></body></html>`;
}
async function download(r){
  const st=$('dlst'),name=('Bid session '+r.name).replace(/[^A-Za-z0-9 ._-]+/g,' ').replace(/\s+/g,' ').trim().slice(0,80)+'.html',html=report(r);
  logR(r,'Session file downloaded','Draft v'+(r.ver||0));saveRfi(r);
  const url=URL.createObjectURL(new Blob([html],{type:'text/html'})),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),5000);
  if(st)st.textContent='Downloaded '+name;
}
function shrinkLogo(f){return new Promise((res,rej)=>{const img=new Image(),u=URL.createObjectURL(f);img.onload=()=>{const k=Math.min(1,800/img.width,300/img.height),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(u);const d=c.toDataURL('image/png');d.length>650000?rej(new Error('That logo is too large. Use a smaller image.')):res(d)};img.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('That file is not a PNG or JPG image.'))};img.src=u})}
async function extractFile(f){const fd=new FormData();fd.append('file',f);return call('POST','/api/extract',fd)}


/* ---------- assistant (always available) ---------- */
const ASST={open:false,msgs:[],busy:false};
const ASST_HELP=`You are the built-in assistant of "Bid Builder", a web app where a company's team writes bid responses, SOWs and other proposals with Claude.
What the app does: sign-in with company SSO; an org chart decides who sees which bids; Bids page (table, queue, deadlines); Pipeline (org-chart tree with deadline-health colours); Org chart; Usage (Claude tokens used and left). Each bid has 4 steps: 1) what you're making (bid, SOW, other), output formats, the client document; 2) Claude's interview questions (with "Ask me more questions"); 3) the library folders (resumes, capabilities, past performance, templates, SharePoint); 4) the draft: edit pages directly, ask for changes, apply suggestions, fact check, versions, downloads as PowerPoint, Word, PDF, Excel or HTML in the company's logo and colours. Admins run Setup (company, logo, org chart, CSV import, library, SharePoint, bids).
Your jobs: answer questions about the app and about proposal writing; polish rough prompts into clear, specific instructions; suggest what to do next; and, when the user wants the current draft changed, write the exact instruction to apply.
Be brief, friendly and concrete. Never invent facts about the company.
Return only JSON {"reply":string,"polished":string,"apply":string}. "polished" = an improved version of the user's prompt when they ask to polish or improve wording, else "". "apply" = one precise change instruction for the current draft when the user asks for a change and a draft exists, else "".`;
function asstContext(){
  const r=V.view==='rfi'?R():null;let c=`USER: ${ME?ME.name+' ('+(ME.title||'')+')':''}${MEINFO.isAdmin?', admin':''}\nSCREEN: ${V.view}${V.view==='setup'?' step '+(V.su.step+1):''}\nCOMPANY: ${WS&&WS.company||''} · SECTOR: ${WS&&WS.sector||''}`;
  if(r){c+=`\nOPEN ${KINDS[kindOf(r)].label.toUpperCase()}: ${r.name} for ${r.customer||'?'} · status ${r.status} · step ${(r.prop?4:(r.step||0)+1)} of 4 · deadline ${r.deadline||'none'}`;
    if(r.prop)c+=`\nDRAFT v${r.ver||1} PAGES:\n`+(r.prop.sections||[]).map((x,i)=>`${i+1}. ${x.title}: ${String(x.body||'').slice(0,220).replace(/\n/g,' ')}`).join('\n');
    const d=$('ask');if(d&&d.value.trim())c+=`\nTHE USER'S UNSENT PROMPT IN THE CHANGE BOX: ${d.value.trim()}`;}
  if(V.view==='dash')c+=`\nBIDS VISIBLE: ${visible().length}`;
  return c;
}
function drawAsst(){
  let btn=$('asstBtn'),pan=$('asst');
  if(!btn){document.body.insertAdjacentHTML('beforeend',`<button id="asstBtn" aria-controls="asst" aria-expanded="false"><span aria-hidden="true">✦</span> Ask Claude</button><div id="asst" role="dialog" aria-label="Claude assistant" hidden><div class="ah"><b>Claude assistant</b><small>Help, prompt polishing, quick changes</small><button class="sm" id="asstX" aria-label="Close assistant">✕</button></div><div class="am" id="asstM"></div><div class="chips" id="asstC"></div><div class="af"><textarea id="asstI" rows="2" placeholder="Ask anything, or paste a prompt to polish"></textarea><button class="go sm" id="asstS">Send</button></div></div>`);
    btn=$('asstBtn');pan=$('asst');
    btn.onclick=()=>{ASST.open=!ASST.open;drawAsst();if(ASST.open)setTimeout(()=>$('asstI').focus(),0)};
    $('asstX').onclick=()=>{ASST.open=false;drawAsst();btn.focus()};
    $('asstS').onclick=()=>asstSend($('asstI').value);
    $('asstI').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();asstSend(e.target.value)}if(e.key==='Escape'){ASST.open=false;drawAsst();btn.focus()}});
    $('asstC').addEventListener('click',e=>{const b=e.target.closest('button');if(b)asstSend(b.dataset.q)});
    $('asstM').addEventListener('click',e=>{const b=e.target.closest('button[data-a]');if(!b)return;const m=ASST.msgs[+b.dataset.i];const r=R();
      if(b.dataset.a==='use'){const t=$('ask');if(t){t.value=m.polished;t.focus();toast('Polished prompt placed in the change box. Press Send when ready.')}else{navigator.clipboard&&navigator.clipboard.writeText(m.polished).then(()=>toast('Copied.')).catch(()=>{})}}
      if(b.dataset.a==='apply'&&r&&r.prop){ASST.open=false;drawAsst();revise(r,m.apply,'Assistant change')}});
  }
  const show=!!(ME&&MEINFO&&['dash','rfi','org','pipe','usage','setup'].includes(V.view));
  btn.hidden=!show||ASST.open;pan.hidden=!show||!ASST.open;btn.setAttribute('aria-expanded',ASST.open);
  if(!show||!ASST.open)return;
  const r=V.view==='rfi'?R():null;
  $('asstM').innerHTML=(ASST.msgs.length?'':`<div class="msg ai">Hi ${esc(ME.name.split(' ')[0])}. I can explain any part of the app, polish a prompt before you send it, or suggest what to do next${r&&r.prop?', and make quick changes to this draft':''}.</div>`)+ASST.msgs.map((m,i)=>`<div class="msg ${m.r==='me'?'me':'ai'}">${esc(m.t)}${m.polished?`<div class="pol"><small>Polished prompt</small>${esc(m.polished)}<button class="sm" data-a="use" data-i="${i}">${$('ask')?'Use this prompt':'Copy'}</button></div>`:''}${m.apply&&r&&r.prop&&canEdit(r)?`<div class="pol"><small>Change to make</small>${esc(m.apply)}<button class="sm go" data-a="apply" data-i="${i}">Apply to the draft</button></div>`:''}</div>`).join('')+(ASST.busy?'<div class="msg ai">Thinking…</div>':'');
  const chips=r&&r.prop?['Polish my prompt','What should I improve to win?','Make page 1 punchier']:r?['What should I answer here?','What should I do next?']:V.view==='setup'?['What do I need for this step?','How do I connect SharePoint?']:['What should I do next?','How do token limits work?'];
  $('asstC').innerHTML=chips.map(q=>`<button data-q="${esc(q)}">${esc(q)}</button>`).join('');
  const mm=$('asstM');mm.scrollTop=mm.scrollHeight;
}
async function asstSend(text){
  text=String(text||'').trim();if(!text||ASST.busy)return;
  if(!sample){ASST.msgs.push({r:'me',t:text},{r:'ai',t:CL.message||'You don\'t have Claude access.'});drawAsst();return}
  const r=V.view==='rfi'?R():null;
  ASST.msgs.push({r:'me',t:text});ASST.busy=true;$('asstI').value='';drawAsst();
  const hist=ASST.msgs.slice(-12,-1).map(m=>(m.r==='me'?'USER: ':'ASSISTANT: ')+m.t).join('\n');
  try{const x=await sample.json(`${ASST_HELP}\n\nCONTEXT:\n${asstContext()}\n\nCONVERSATION SO FAR:\n${hist||'(none)'}\n\nUSER: ${text}`,{modelTier:'default',purpose:'assistant',rfiId:r&&canEdit(r)?r.id:null});
    ASST.msgs.push({r:'ai',t:(x&&x.reply)||'Done.',polished:(x&&x.polished)||'',apply:(x&&x.apply)||''})}
  catch(e){ASST.msgs.push({r:'ai',t:errText(e)})}
  ASST.busy=false;drawAsst();
}

/* ---------- events ---------- */
function setupNext(to){
  const st=$('sust');
  if(V.su.step===0&&to>0&&!WS.company.trim()){if(st)st.textContent='Add your company name first.';return}
  if(V.su.step===1&&to>1&&!P().length){if(st)st.textContent='Add at least one person.';return}
  V.su.step=to;if(to===1&&!V.su.cur&&P().length&&!V.su.done.length)V.su.cur=treeOrder()[0].p.id;render();
}
function addPerson(name,title,parent,email){const p={id:'p'+uid(),name:name.trim(),title:(title||'').trim(),email:String(email||'').trim().toLowerCase(),parent:parent||null,access:'',claude:null,tokenLimit:null};WS.people.push(p);saveWs();return p}
function nextQ(){const s=V.su;if(s.cur&&!s.done.includes(s.cur))s.done.push(s.cur);const nx=treeOrder().find(({p})=>!s.done.includes(p.id));s.cur=nx?nx.p.id:null}
function rmPerson(id){const p=person(id);if(!p)return;kids(id).forEach(k=>k.parent=p.parent||null);WS.people=P().filter(x=>x.id!==id);Object.values(RF).forEach(r=>{if(r.owner===id){r.owner=null;r.status='Queued';logR(r,'Owner removed',p.name+' was removed from the org chart; bid returned to the queue');saveRfi(r)}});if(V.sel===id)V.sel=null;if(V.su.cur===id)nextQ();saveWs()}

document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]');if(!b||!$('app').contains(b)&&!$('top').contains(b))return;
  const a=b.dataset.act,id=b.dataset.id,v=b.dataset.v,r=R();
  switch(a){
  case 'nav':if(v==='usage')USAGE=null;V.view=v;V.rfi=null;V.newRfi=false;render();window.scrollTo(0,0);break;
  case 'reload':location.reload();break;
  case 'kind':r.kind=v;logR(r,'Document type set',KINDS[v].label);saveRfi(r);render();break;
  case 'outfmt':{const o=new Set(r.outputs||['pptx']);o.has(v)?o.delete(v):o.add(v);if(!o.size)o.add(v);r.outputs=OUTS.map(x=>x[0]).filter(k=>o.has(k));saveRfi(r,300);render();break}
  case 'moreQ':await moreQuestions(r);break;
  case 'export':{const st=$('exst');b.disabled=true;if(st){st.className='status';st.textContent='Building the file…'}
    try{await (queues[r.id]||Promise.resolve());const res=await fetch('/api/rfis/'+encodeURIComponent(r.id)+'/export/'+v,{credentials:'same-origin'});
      if(!res.ok){let m='Could not build the file.';try{m=(await res.json()).message||m}catch(_){}throw new Error(m)}
      const blob=await res.blob(),cd=res.headers.get('Content-Disposition')||'',name=(/filename="([^"]+)"/.exec(cd)||[])[1]||('proposal.'+v);
      const u=URL.createObjectURL(blob),a2=document.createElement('a');a2.href=u;a2.download=name;document.body.appendChild(a2);a2.click();a2.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);
      logR(r,'Downloaded',(OUTS.find(x=>x[0]===v)||[v,v])[1]+': '+name);saveRfi(r);if(st)st.textContent='Downloaded '+name}
    catch(err){if(st){st.className='status err';st.textContent=err.message}}b.disabled=false;break}
  case 'rmLogo':WS.brand=WS.brand||{};WS.brand.logo='';saveWs(0);render();break;
  case 'goSetup':V.view='setup';V.su={step:0,cur:null,done:[],rootMode:false};render();window.scrollTo(0,0);break;
  case 'tpl':dlText(v==='people'?'org-chart-template.csv':'bids-template.csv',TPL[v]);break;
  case 'quick':{b.disabled=true;try{const x=await call('POST','/api/quickstart',{name:$('qs-name').value.trim(),title:$('qs-title').value.trim(),company:$('qs-co').value.trim(),sector:$('qs-sector').value,bid:$('qs-bid').value.trim(),deadline:$('qs-dl').value});WS=x.ws;await loadMe();await syncRfis(true);pickMe();V.view='rfi';V.rfi=x.rfiId;V.tab='work';render();window.scrollTo(0,0)}catch(err){b.disabled=false;$('qsst').textContent=err.message||'Could not start.'}break}
  case 'spTest':case 'spSync':{const st=$('spst');saveWs(0);await (queues.ws||Promise.resolve());const c=WS.sharepoint||{};if(!c.siteUrl){st.className='status err';st.textContent='Add the site address first.';break}b.disabled=true;st.className='status';st.textContent=a==='spTest'?'Connecting…':'Reading SharePoint folders… this can take a few minutes for large libraries.';
    try{if(a==='spTest'){const firstPath=Object.values(c.folders||{}).find(Boolean)||c.rfiFolder||'';const x=await call('POST','/api/sharepoint/test',{siteUrl:c.siteUrl,drive:c.drive,path:firstPath});st.textContent=`Connected to "${x.site}", library "${x.drive}"${firstPath?`. "${firstPath}" has ${x.files} files`+(x.sample.length?': '+x.sample.join(', '):''):''}. Libraries on this site: ${x.drives.join(', ')}.`}
    else{const x=await call('POST','/api/sharepoint/sync');DOCS=await call('GET','/api/library');WS=await call('GET','/api/workspace');render();const s2=$('spst');if(s2)s2.textContent=`Synced: ${x.added} added, ${x.updated} updated, ${x.unchanged} unchanged, ${x.removed} removed.${x.skipped.length?' Skipped '+x.skipped.length+': '+x.skipped.slice(0,6).join('; ')+(x.skipped.length>6?'…':''):''}`}}
    catch(err){const s2=$('spst');if(s2){s2.className='status err';s2.textContent=err.message||'SharePoint request failed.'}}b.disabled=false;break}
  case 'spPick':{const st=$('spst');st.className='status';st.textContent='Loading the RFI folder…';try{const x=await call('GET','/api/sharepoint/rfis');V.spFiles=x.files;render()}catch(err){st.className='status err';st.textContent=err.message}break}
  case 'spLoad':case 'spLink':{const st=$('spst');let f=null;if(a==='spLoad')f=V.spFiles[+b.dataset.i];else if(!/^https:\/\//.test(r.rfiPath||'')){st.className='status err';st.textContent='Paste the SharePoint link to the RFI file in "RFI document location" first.';break}
    st.className='status';st.textContent='Reading the document from SharePoint…';b.disabled=true;
    try{const x=a==='spLoad'?await call('POST','/api/sharepoint/fetch',{itemId:f.id,name:f.name,size:f.size}):await call('POST','/api/sharepoint/fetch',{link:r.rfiPath});r.req=String(x.text||'').slice(0,60000);if(a==='spLoad')r.rfiPath='SharePoint › '+(WS.sharepoint.rfiFolder||'')+(f.path&&f.path!==WS.sharepoint.rfiFolder?' › '+f.path.split('/').slice(-1)[0]:'')+' › '+f.name;logR(r,'RFI document loaded from SharePoint',x.name||f.name);V.spFiles=null;saveRfi(r);render()}
    catch(err){b.disabled=false;st.className='status err';st.textContent=err.message||'Could not read that file.'}break}
  case 'join':{const n=$('jn').value.trim();if(!n){$('jst').textContent='Add your name.';return}b.disabled=true;try{WS=await call('POST','/api/join',{name:n,title:$('jt').value,parent:$('jp').value||null});await loadMe();pickMe();toast('Welcome, '+n.split(' ')[0]+'.');V.view='dash';render()}catch(err){b.disabled=false;$('jst').textContent=err.message||'Could not join.'}break}
  case 'ocSel':V.ocSel=id||null;render();if(id){const d=document.querySelector('.ocwrap');d&&d.nextElementSibling}break;
  case 'ocCol':{e.stopPropagation();const c=V.ocCol||[];V.ocCol=c.includes(id)?c.filter(x=>x!==id):[...c,id];render();break}
  case 'ocAll':V.ocCol=v==='close'?P().filter(p=>kids(p.id).length&&kids(p.id).every(k=>!kids(k.id).length)).map(p=>p.id):[];render();break;
  case 'pCol':{e.stopPropagation();const c=V.pCol||[];V.pCol=c.includes(id)?c.filter(x=>x!==id):[...c,id];render();break}
  case 'pAll':V.pCol=v==='close'?P().filter(p=>kids(p.id).length&&kids(p.id).every(k=>!kids(k.id).length)).map(p=>p.id):[];render();break;
  case 'pzoom':V.pzoom=v==='0'?null:Math.max(.5,Math.min(1.5,(V.pzoom||fitNow())+(+v)*.1));render();break;
  case 'zoom':V.zoom=v==='0'?null:Math.max(.5,Math.min(1.5,(V.zoom||fitNow())+(+v)*.1));render();break;
  case 'resetup':if(!MEINFO.isAdmin){toast('Only admins can change the setup.');break}if(WS.quick){WS.shape='';WS.flatAll=false}V.view='setup';V.su={step:0,cur:null,done:P().map(p=>p.id),rootMode:false};render();break;
  case 'shape':ensureWs();WS.shape=v;if(v==='team')WS.flatAll=true;saveWs();render();break;
  case 'su':setupNext(+v);break;
  case 'addRoot':case 'addKid':{const n=$('gn').value.trim();if(!n){$('gn').focus();return}const p=addPerson(n,$('gt').value,a==='addKid'?V.su.cur:null,$('ge')?$('ge').value:'');if(a==='addRoot'){V.su.rootMode=false;if(!V.su.cur&&WS.shape!=='team')V.su.cur=p.id;else if(WS.shape==='team'){V.su.rootMode=true;V.su.done.push(p.id)}}render();setTimeout(()=>$('gn')&&$('gn').focus(),0);break}
  case 'rootMode':V.su.rootMode=!V.su.rootMode;render();break;
  case 'nextQ':nextQ();render();break;
  case 'restartQ':V.su.done=[];V.su.cur=treeOrder()[0]?.p.id||null;render();break;
  case 'askAbout':V.su.cur=id;V.su.done=V.su.done.filter(x=>x!==id);V.su.rootMode=false;V.sel=null;render();window.scrollTo(0,0);break;
  case 'selP':V.sel=id||null;render();break;
  case 'rmP':rmPerson(id);render();break;
  case 'paste':{const lines=$('paste').value.split('\n').map(l=>l.split(',').map(x=>x.trim())).filter(x=>x[0]);const made=[];for(const [n,t,em] of lines)made.push(addPerson(n,t||'',null,em));lines.forEach(([n,t,em,m],i)=>{if(m){const pa=P().find(x=>x.name.toLowerCase()===m.toLowerCase()&&x.id!==made[i].id);if(pa)made[i].parent=pa.id}});saveWs();V.su.done=P().map(p=>p.id);V.su.cur=null;toast(made.length+' people added.');render();break}
  case 'finish':WS.setup=true;WS.quick=false;saveWs(0);await (queues.ws||Promise.resolve());await loadMe();pickMe();V.view=ME?'dash':'join';render();window.scrollTo(0,0);break;
  case 'rmLib':try{await call('DELETE','/api/library/'+encodeURIComponent(id));DOCS=DOCS.filter(d=>d.id!==id);render()}catch(err){toast(err.message)}break;
  case 'addRfi':{const n=$('nr-name').value.trim();if(!n){$('nr-name').focus();return}const x=makeRfi({name:n,customer:$('nr-cust').value.trim(),deadline:$('nr-dl').value,estimate:num($('nr-est').value),req:$('nr-req').value.trim(),owner:$('nr-own').value||null});RF[x.id]=x;saveRfi(x,50);if(v==='dash')V.newRfi=false;toast('Bid added'+(x.owner?' and assigned to '+person(x.owner).name:' to the queue')+'.');render();break}
  case 'bpaste':{const lines=$('bpaste').value.split('\n').map(l=>l.split('|').map(x=>x.trim())).filter(x=>x[0]);lines.forEach(([n,c,d,es])=>{const x=makeRfi({name:n,customer:c||'',deadline:/^\d{4}-\d{2}-\d{2}$/.test(d||'')?d:'',estimate:num(es)});RF[x.id]=x;saveRfi(x,50)});toast(lines.length+' bids added.');render();break}
  case 'rmRfi':delRfi(id);render();break;
  case 'newRfi':V.newRfi=!V.newRfi;render();break;
  case 'filter':V.filter=v;document.querySelectorAll('[data-act=filter]').forEach(x=>x.classList.toggle('on',x.dataset.v===v));drawTable();break;
  case 'open':V.view='rfi';V.rfi=id;V.tab='work';V.verV=null;V.verProp=null;render();window.scrollTo(0,0);break;
  case 'tab':V.tab=v;render();if(v==='versions'&&!V.verV&&r&&r.ver){V.verV=r.ver;V.verProp=await loadVersion(r,r.ver)||clone(r.prop);render()}break;
  case 'viewVer':V.verV=+v;V.verProp=null;render();V.verProp=await loadVersion(r,+v);if(!V.verProp)toast('That version could not be loaded.');render();break;
  case 'restore':if(V.verProp){r.prop=clone(V.verProp);addVersion(r,'Restored version '+V.verV,'',meName());logR(r,'Version restored','Restored v'+V.verV+' as v'+r.ver);saveRfi(r);V.verV=r.ver;render()}break;
  case 'actOnly':V.actOnly=v==='1';render();break;
  case 'sampleReq':r.req=SAMPLE_REQ;if(!r.rfiPath)r.rfiPath='SharePoint › RFIs › RFP-26-0412.pdf';if(!r.money.ceiling)r.money.ceiling='4000000';saveRfi(r);render();break;
  case 'toQ':if(!r.req||!r.req.trim()){toast('Paste the requirement first.');return}startWork(r);logR(r,'Bid requirement entered',r.req);logR(r,'Pricing target set',`Estimate ${money(r).ceiling?usd(money(r).ceiling):'not given'}, our price ${money(r).price?usd(money(r).price):'not set (Claude to suggest)'}, margin ${money(r).margin}%`);saveRfi(r);if(r.qa&&r.qa.length&&r.qaFor===r.req){r.step=1;saveRfi(r);render()}else{r.qaFor=r.req;await askQuestions(r)}break;
  case 'fillQa':{let ans=null;
    if(false)ans=['Recompete. The incumbent is a large business that had a failed upgrade in 2023.','Best value: technical 40%, past performance 30%, price 30%.','Small business set-aside.','Technical Lead and DevSecOps Lead are key personnel; Public Trust for all staff.','Firm-fixed price per wave.','Apex Testing Labs for QA (draft teaming agreement).','At Industry Day the CIO said caseworker downtime is their biggest fear.','U.S.-based staff only; hybrid on-site two days a week.'];
    else if(sample){b.disabled=true;b.textContent='Filling…';try{const x=await sample.json(`Write realistic sample answers, 1-2 sentences each, as the bidding company would answer these questions. Use the RFI and the company files; where they say nothing, make up a plausible answer. Return only JSON {"answers":[string]} in the same order.\n\nSECTOR: ${WS.sector||''}\nRFI:\n${r.req}\n\nQUESTIONS:\n${r.qa.map((x,i)=>(i+1)+'. '+x.q).join('\n')}\n\nFILES:\n${docsText(r)}`,{modelTier:'default',purpose:'fill_answers',rfiId:r.id});ans=x&&x.answers}catch(e){}}
    r.qa.forEach((x,i)=>{if(!x.a||!x.a.trim())x.a=Array.isArray(ans)&&typeof ans[i]==='string'&&ans[i].trim()?ans[i]:'Not known yet; assume standard terms for this kind of bid.'});logR(r,'Sample answers filled','Unanswered questions filled with sample answers');saveRfi(r);render();break}
  case 'wsBack':r.step=+v;saveRfi(r);render();break;
  case 'toFolder':{const an=(r.qa||[]).filter(x=>x.a&&x.a.trim());logR(r,'Answered Claude\'s questions',an.length?an.map(x=>`Q: ${x.q} — A: ${x.a}`).join(' | '):'Skipped all questions');r.step=2;saveRfi(r);render();break}
  case 'gen':b.disabled=true;await generate(r);break;
  case 'pg':{const i=+b.dataset.i,sec=r.prop.sections,k=b.dataset.a;
    if(k==='del'){logR(r,'Page deleted',`Page ${i+1}: ${sec[i].title}`);sec.splice(i,1);saveRfi(r);render()}
    else if(k==='up'&&i>0){logR(r,'Page moved',`"${sec[i].title}" moved above "${sec[i-1].title}"`);[sec[i-1],sec[i]]=[sec[i],sec[i-1]];saveRfi(r);render()}
    else if(k==='short')revise(r,`Shorten page ${i+1} ("${sec[i].title}") to 2–3 lines, keep the strongest facts.`);
    else if(k==='strong')revise(r,`Make page ${i+1} ("${sec[i].title}") more persuasive for evaluators, using the strongest evidence in the files.`);
    else if(k==='chart')revise(r,`Add the most useful chart to page ${i+1} ("${sec[i].title}").`);break}
  case 'addp':{const t=$('ask');if(t){t.value='Add a new page about ';t.focus()}break}
  case 'send':revise(r,$('ask').value);break;
  case 'chip':revise(r,b.dataset.c);break;
  case 'sug':revise(r,'Apply this suggestion to the draft: '+r.prop.suggestions[+b.dataset.i].text,'Applied Claude suggestion');break;
  case 'out':revise(r,'Work this outside-world suggestion into the draft where it helps, without claiming the company already has it: '+r.prop.outside[+b.dataset.i].text,'Added outside suggestion');break;
  case 'fix':revise(r,'The fact check flagged this claim: "'+b.dataset.k+'". Fix it so the draft says only what the folder files support.','Fixed fact-check flag');break;
  case 'setStatus':r.status=v;if(v==='Submitted')r.submittedAt=Date.now();logR(r,'Status changed','Now '+v);saveRfi(r);render();break;
  case 'redo':r.step=0;r.prop=null;logR(r,'Draft started over','Earlier versions are kept in Versions');saveRfi(r);render();break;
  case 'dl':download(r);break;
  }
});
document.addEventListener('keydown',e=>{
  const t=e.target;
  if((e.key==='Enter'||e.key===' ')&&t.matches&&t.matches('tr[data-act=open],.ocn,.pbid')){e.preventDefault();t.click()}
  if(e.key==='Enter'&&!e.shiftKey&&t.id==='ask'){e.preventDefault();const r=R();if(r)revise(r,t.value)}
  if(e.key==='Enter'&&(t.id==='gn'||t.id==='gt')){e.preventDefault();const b=document.querySelector('[data-act=addKid],[data-act=addRoot]');if(b)b.click()}
});
document.addEventListener('input',e=>{
  const t=e.target,k=t.dataset&&t.dataset.in;if(!k)return;const r=R();
  if(k==='ws.company'){WS.company=t.value;saveWs()}
  else if(k==='path'){WS.paths=WS.paths||{};WS.paths[t.dataset.k]=t.value;saveWs()}
  else if(k==='sp.siteUrl'||k==='sp.drive'||k==='sp.rfiFolder'){WS.sharepoint=WS.sharepoint||{folders:{}};WS.sharepoint[k.slice(3)]=t.value.trim();saveWs(800)}
  else if(k==='sp.folder'){WS.sharepoint=WS.sharepoint||{folders:{}};WS.sharepoint.folders=WS.sharepoint.folders||{};WS.sharepoint.folders[t.dataset.k]=t.value.trim();saveWs(800)}
  else if(k==='p.name'||k==='p.title'||k==='p.email'){const p=person(t.dataset.id);if(p){p[k.slice(2)]=k==='p.email'?t.value.trim().toLowerCase():t.value;saveWs()}}
  else if(k==='plimit'){const p=person(t.dataset.id);if(p){const v=t.value.replace(/[^0-9]/g,'');p.tokenLimit=v===''?null:+v;saveWs(900)}}
  else if(k==='q'){V.q=t.value;drawTable()}
  else if(r&&k==='r.req'){r.req=t.value;saveRfi(r,900)}
  else if(r&&k==='r.folder'){r.folder=t.value;saveRfi(r,900)}
  else if(r&&k==='r.rfiPath'){r.rfiPath=t.value;saveRfi(r,900)}
  else if(r&&k==='r.kindNote'){r.kindNote=t.value;saveRfi(r,900)}
  else if(r&&/^r\.(ceiling|price|margin)$/.test(k)){r.money=r.money||{};r.money[k.slice(2)]=t.value;const g=$('gap');if(g)g.textContent=gapLine(r);saveRfi(r,900)}
  else if(r&&k==='qa'){r.qa[+t.dataset.i].a=t.value;saveRfi(r,900)}
});
document.addEventListener('change',async e=>{
  const t=e.target,k=t.dataset&&t.dataset.ch,r=R();
  if(t.dataset&&t.dataset.csv&&t.files[0]){const txt=await t.files[0].text();const n=t.dataset.csv==='people'?importPeople(txt):importBids(txt);toast(n?`${n} ${t.dataset.csv==='people'?'people':'bids'} imported.`:'No rows found. Check the column names against the template.',5000);t.value='';render();return}
  if(t.dataset&&t.dataset.logo&&t.files[0]){try{WS.brand=WS.brand||{};WS.brand.logo=await shrinkLogo(t.files[0]);saveWs(0);toast('Logo saved. It will appear on every file the app makes.')}catch(err){toast(err.message||'Could not read that image.')}t.value='';render();return}
  if(t.dataset&&t.dataset.lib){const fd=new FormData();fd.append('folder',t.dataset.lib);for(const f of t.files)fd.append('files',f);try{const x=await call('POST','/api/library',fd);DOCS=DOCS.concat(x);toast(x.length+' file'+(x.length===1?'':'s')+' added.')}catch(err){toast(err.message||'Upload failed.')}t.value='';render();return}
  if(t.id==='rfiup'&&r&&t.files[0]){const f=t.files[0];let txt='';try{txt=(await extractFile(f)).text}catch(err){toast(err.message||'Could not read that file.');t.value='';return}r.req=txt.slice(0,60000);if(!r.rfiPath)r.rfiPath=f.name;logR(r,'RFI document uploaded',f.name);t.value='';saveRfi(r);render();return}
  if(t.id==='up'&&r){for(const f of t.files){let x='';try{x=(await extractFile(f)).text}catch(err){toast(err.message||'Could not read '+f.name);continue}const id='u'+uid();(r.extra=r.extra||[]).push({id,folder:'misc',kind:'other',name:f.name,meta:'Added to this bid · '+Math.max(1,Math.round(f.size/1024))+' KB',text:x.slice(0,60000)});r.sel.push(id);logR(r,'File added',f.name)}t.value='';saveRfi(r);render();return}
  if(!k)return;
  if(k==='flatAll'){WS.flatAll=t.checked;saveWs();render()}
  else if(k==='sector'){WS.sector=t.value;saveWs()}
  else if(k==='brand.color'||k==='brand.accent'){WS.brand=WS.brand||{};WS.brand[k.slice(6)]=t.value;saveWs(300)}
  else if(k==='pclaude'){const p=person(t.dataset.id);if(p){p.claude=t.value==='on'?true:t.value==='off'?false:null;saveWs(0);toast('Saved. '+p.name+'\'s Claude access: '+(t.value||'default')+'.')}}
  else if(k==='p.parent'){const p=person(t.dataset.id);if(p){p.parent=t.value||null;saveWs();render()}}
  else if(k==='p.access'){const p=person(t.dataset.id);if(p){p.access=t.value;saveWs();render()}}
  else if(k==='assign'){const x=RF[t.dataset.id];if(x&&t.value){x.owner=t.value;x.status='Assigned';logR(x,'Assigned',`Assigned to ${person(t.value).name} by ${meName()}`);saveRfi(x,50);toast(x.name+' assigned to '+person(t.value).name+'.');render()}}
  else if(k==='owner'&&r){const prev=person(r.owner);r.owner=t.value||null;r.status=r.owner?(r.startedAt?'In progress':'Assigned'):'Queued';logR(r,r.owner?'Reassigned':'Returned to queue',`${prev?prev.name:'Queue'} → ${person(r.owner)?.name||'Queue'} by ${meName()}`);saveRfi(r,50);render()}
  else if(k==='status'&&r){r.status=t.value;if(t.value==='Submitted')r.submittedAt=Date.now();logR(r,'Status changed','Now '+t.value);saveRfi(r,50);render()}
  else if(k==='sel'&&r){const id=t.dataset.id;r.sel=t.checked?[...new Set([...(r.sel||[]),id])]:(r.sel||[]).filter(x=>x!==id);saveRfi(r,900)}
});
let before='';
document.addEventListener('focusin',e=>{const el=e.target.closest&&e.target.closest('[data-f]');if(el)before=el.innerText});
document.addEventListener('focusout',e=>{const el=e.target.closest&&e.target.closest('[data-f]'),r=R();if(!el||!r||!r.prop)return;const i=+el.dataset.i,f=el.dataset.f,a=el.innerText;if(a!==before&&r.prop.sections[i]){r.prop.sections[i][f]=a;logR(r,'Manual edit',`Page ${i+1} ${f}: "${before.slice(0,160)}" → "${a.slice(0,160)}"`);saveRfi(r)}});

addEventListener('claude:export',e=>{const r=R();if(V.view==='rfi'&&r&&r.prop)e.detail.setRows('#pages',r.prop.sections.map((s,i)=>({Page:i+1,Title:s.title,Text:s.body})));else if(V.view==='dash')e.detail.setRows('#tbl',visible().map(r=>({Bid:r.name,Customer:r.customer,Owner:person(r.owner)?.name||'Queue',Status:r.status,Deadline:r.deadline})))});

boot();
}
