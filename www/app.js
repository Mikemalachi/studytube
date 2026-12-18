(function(){
"use strict";

/* ============================================================
   STORAGE LAYER — versioned localStorage wrapper
============================================================ */
const DB_KEY = "studytube_v1";
function defaultDB(){
  return {
    channels:[],            // {id, channelId, title, handle, lastChecked, lastError, addedAt}
    videos:{},              // videoId -> {videoId, channelId, channelTitle, title, thumb, published, url, seen}
    channelIdCache:{},      // rawInput -> channelId
    history:[],             // videoIds, most recent first
    historyAt:{},           // videoId -> ms timestamp of last watch (used by sync ordering)
    favorites:[],
    watchLater:[],
    completed:[],
    notes:{},               // videoId -> [{id,text,ts,pinned,createdAt}]
    checkpoints:{},         // videoId -> [{id,label,seconds}]
    resume:{},              // videoId -> {seconds, updatedAt}
    categories:{},          // name -> [videoIds]
    loops:{}, reviews:{}, courses:{}, sessions:{}, activity:{}, matrix:{},
    goals:{}, reviewDays:{}, awards:{}, goalDays:{}, isles:{}, robots:{},
    settings:{ proxy:0, customProxy:"" }
  };
}
function loadDB(){
  const d = defaultDB();
  try{
    const raw = localStorage.getItem(DB_KEY);
    if(raw){
      const parsed = JSON.parse(raw);
      if(parsed && typeof parsed === "object"){
        Object.assign(d, parsed);
        d.settings = Object.assign({proxy:0, customProxy:""}, parsed.settings || {});
      }
    }
  }catch(e){ console.warn("DB parse failed, using defaults", e); }
  return d;
}
let DB = loadDB();
for(const k of ["loops","reviews","courses","sessions","activity","matrix","goals","reviewDays","awards","goalDays","isles","robots"]) if(!DB[k] || typeof DB[k] !== "object" || Array.isArray(DB[k])) DB[k] = {};
const DEV = (function(){ try{ let d = localStorage.getItem("studytube_dev"); if(!d){ d = Math.random().toString(36).slice(2,8) + Date.now().toString(36).slice(-3); localStorage.setItem("studytube_dev", d); } return d.replace(/[^\w-]/g,"").slice(0,16) || "dev"; }catch(e){ return "dev" + Math.random().toString(36).slice(2,6); } })();

/* ---- appearance: accent colour + background (applied before anything is drawn) ---- */
const ACCENTS = ["#B49BFF", "#22D3EE", "#38BDF8", "#818CF8", "#A78BFA", "#F472B6", "#FB7185", "#FB923C", "#FACC15", "#4ADE80", "#2DD4BF"];
const BG_THEMES = {
  dusk:{n:"Dusk", deep:"#101017",mid:"#191922",a:"#171720",b:"#232330"},
  midnight:{n:"Midnight", deep:"#060B1A", mid:"#0A1428", a:"#081226", b:"#0C1B3A"},
  black:{n:"Black", deep:"#000000", mid:"#05070D", a:"#000000", b:"#070A12"},
  slate:{n:"Slate", deep:"#0D1117", mid:"#151B23", a:"#11161D", b:"#1A212B"},
  forest:{n:"Forest", deep:"#05110D", mid:"#0A1C15", a:"#07150F", b:"#0D2A1F"},
  wine:{n:"Wine", deep:"#12060D", mid:"#1C0B15", a:"#160810", b:"#2A0F1F"},
  plum:{n:"Plum", deep:"#0D0818", mid:"#150D26", a:"#100A1F", b:"#1F1340"}
};
function hexRgb(hex){ const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgbHex(r, g, b){ return "#" + [r, g, b].map(x=>Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0")).join(""); }
function hueShift(hex, deg){
  let [r, g, b] = hexRgb(hex).map(x=>x / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let hh = 0, l = (mx + mn) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if(d){ if(mx === r) hh = ((g - b) / d + 6) % 6; else if(mx === g) hh = (b - r) / d + 2; else hh = (r - g) / d + 4; hh *= 60; }
  hh = (hh + deg + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((hh / 60) % 2 - 1)), m = l - c / 2;
  const [r1, g1, b1] = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
  return rgbHex((r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255);
}
function applyTheme(){
  const st = DB.settings || {}, root = document.documentElement.style;
  const acc = /^#[0-9a-fA-F]{6}$/.test(st.accent || "") ? st.accent : "#B49BFF";
  const bg = BG_THEMES[st.bgTheme] || BG_THEMES.dusk;
  const [r,g,b] = hexRgb(acc), sec = hueShift(acc,35), [r2,g2,b2] = hexRgb(sec);
  const lum = channels=>channels.map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
    .reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
  let ink=[r,g,b];
  while(lum(ink)<.41) ink=ink.map(c=>c+(255-c)*.13);
  root.setProperty('--ink-accent',rgbHex(...ink));
  root.setProperty("--cyan", acc); root.setProperty("--cyan-rgb", r + "," + g + "," + b); root.setProperty("--cyan-dim", "rgba(" + r + "," + g + "," + b + ",0.15)");
  root.setProperty("--blue", sec); root.setProperty("--blue-rgb", r2 + "," + g2 + "," + b2);
  root.setProperty("--on-accent", lum([r,g,b])>.2 ? "#100D1D" : "#FFFFFF");
  root.setProperty("--bg-deep", bg.deep); root.setProperty("--bg-mid", bg.mid); root.setProperty("--bg-grad-a", bg.a); root.setProperty("--bg-grad-b", bg.b);
  const m = document.querySelector('meta[name="theme-color"]'); if(m) m.setAttribute("content", bg.deep);
}
applyTheme();
function dayKey(ms){ const d = new Date(ms); return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0"); }
const SYNC_STORE = "studytube_sync_v1";
function loadSync(){
  try{
    const r = JSON.parse(localStorage.getItem(SYNC_STORE) || "null");
    if(r && typeof r.key === "string" && r.key) return {key:r.key, map:(r.map && typeof r.map==="object")?r.map:{}, rev:r.rev|0, lastSync:+r.lastSync||0, lastErr:String(r.lastErr||""),pending:!!r.pending};
  }catch(e){}
  return {key:"", map:{}, rev:0, lastSync:0, lastErr:""};
}
let SYNC = loadSync();
let saveTimer=null;
function persistLibrary(state=DB){
  try{
    localStorage.setItem(DB_KEY, JSON.stringify(state));
    byId('saveWarning').hidden=true;
    return true;
  }catch{
    byId('saveWarning').hidden=false;
    return false;
  }
}
function save(slow){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(()=>{saveTimer=null; persistLibrary();}, 150);
  markDirty(slow === true);
}
function saveNow(){ clearTimeout(saveTimer); saveTimer=null; persistLibrary(); markDirty(false); queueProgress(); }
function flushPendingSave(){
  if(saveTimer===null) return;
  clearTimeout(saveTimer);
  saveTimer=null;
  persistLibrary();
}

/* ============================================================
   UTIL
============================================================ */
function toast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(()=>t.classList.remove('show'), 2200);
}
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function timeAgo(iso){
  if(!iso) return "";
  const d = new Date(iso); const s = (Date.now()-d.getTime())/1000;
  if(s<60) return "just now";
  if(s<3600) return Math.floor(s/60)+"m ago";
  if(s<86400) return Math.floor(s/3600)+"h ago";
  if(s<86400*30) return Math.floor(s/86400)+"d ago";
  return d.toLocaleDateString();
}
function fmtSecs(sec){
  sec = Math.floor(sec||0);
  const h=Math.floor(sec/3600), m=Math.floor((sec%3600)/60), s=sec%60;
  return (h>0? h+":"+String(m).padStart(2,'0') : m) + ":" + String(s).padStart(2,'0');
}
function escapeHtml(s){
  return (s||"").replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
async function downloadBlob(filename, content, mime){
  const P = window.Capacitor && window.Capacitor.Plugins;
  if(IS_NATIVE && P && P.Filesystem && P.Share){
    try{
      const data = content instanceof Blob ? await new Promise((resolve,reject)=>{
        const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=reject;
        reader.readAsDataURL(content);
      }) : btoa(unescape(encodeURIComponent(content)));
      const r = await P.Filesystem.writeFile({path:filename, data, directory:'CACHE'});
      await P.Share.share({title:filename, url:r.uri, dialogTitle:'Save or share'});
    }catch(e){ if(!/cancel/i.test(String(e && e.message))) toast('Export failed'); }
    return;
  }
  const blob = new Blob([content], {type:mime});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 4000);
}

/* ============================================================
   CORS RELAYS — for RSS + channel page resolution
   (public YouTube pages have no CORS headers for browser fetch)
============================================================ */
const IS_NATIVE = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
// Paste your own relay here once (Cloudflare Worker URL) so every device uses it automatically.
// Example: "https://studytube-relay.yourname.workers.dev/?url={url}"
const DEFAULT_RELAY = "";

// Accepts a bare worker address and completes it, so "https://x.workers.dev" just works.
function normalizeRelay(c){
  c = (c||"").trim();
  if(!c) return "";
  if(c.includes("{url}")) return c;
  if(!/^https?:\/\//i.test(c)) c = "https://" + c;
  if(/[?&]url=$/.test(c)) return c + "{url}";
  c = c.replace(/\/+$/, "");
  return c + (c.includes("?") ? "&url={url}" : "/?url={url}");
}
function customRelayUrl(){
  return normalizeRelay((DB.settings.customProxy||"").trim() || DEFAULT_RELAY);
}
function relayBuilders(){
  const list = [];
  const custom = customRelayUrl();
  if(custom) list.push({name:"your relay", build:u=>custom.replace("{url}", encodeURIComponent(u))});
  const pub = [
    {name:"allorigins", build:u=>"https://api.allorigins.win/raw?url="+encodeURIComponent(u)},
    {name:"codetabs",   build:u=>"https://api.codetabs.com/v1/proxy/?quest="+encodeURIComponent(u)},
    {name:"corsproxy",  build:u=>"https://corsproxy.io/?url="+encodeURIComponent(u)}
  ];
  if((DB.settings.proxy||0) === 1) pub.reverse();
  return list.concat(pub);
}
async function withTimeout(promise,ms,controller){
  let timer;
  try{ return await Promise.race([promise,new Promise((_,reject)=>{
    timer=setTimeout(()=>{controller?.abort();reject(new Error('Timed out'));},ms);
  })]); }finally{clearTimeout(timer);}
}
async function fetchText(url,ms=8000){
  const ctl=new AbortController();
  return withTimeout((async()=>{
    const response=await fetch(url,{cache:'no-store',signal:ctl.signal});
    if(!response.ok) throw new Error('HTTP '+response.status);
    const text=await response.text();
    if(!text || text.trim().length<2) throw new Error('Empty response');
    return text;
  })(),ms,ctl);
}
async function proxyFetch(url, parse=x=>x){
  if(navigator.onLine===false) throw new Error('Offline');
  const failures = [];
  // Android app: CapacitorHttp makes fetch() native, so no CORS relay is needed
  if(IS_NATIVE){
    try{ return parse(await fetchText(url)); }
    catch(e){ failures.push("direct: "+(e.message||e)); }
  }
  for(const r of relayBuilders()){
    try{ return parse(await fetchText(r.build(url))); }
    catch(e){ failures.push(r.name+": "+(e.message||"failed")); }
  }
  const err = new Error("All relays failed");
  err.detail = failures.join(" · ");
  throw err;
}
// The single-video player uses its own embed. Feed lookups never depend on it.
const feeds=window.StudyTubeFeeds;
const bundledLists=Array.isArray(window.STUDYTUBE_SAVED_FEEDS)?window.STUDYTUBE_SAVED_FEEDS:[];
function savedFeed(norm){
  const sample=bundledLists.find(v=>norm.id?v.channelId===norm.id:
    norm.handle&&v.handle?.toLowerCase()===norm.handle.toLowerCase());
  if(!sample)return null;
  try{return {...feeds.parseFile(JSON.stringify(sample),parseChannelFeed),saved:true,asOf:sample.asOf};}
  catch{return null;}
}
async function trustedPage(url,parse){
  const custom=customRelayUrl();
  const urls=[];
  if(IS_NATIVE)urls.push(url);
  if(custom)urls.push(custom.replace('{url}',encodeURIComponent(url)));
  for(const target of urls){
    try{return parse(await fetchText(target,6500));}catch{}
  }
  return null;
}
async function testRelays(){
  const id='UCBR8-60-B28hp2BmDPdntcQ';
  const check=async(label,fn)=>{
    try{
      const feed=await fn();
      return label+' · '+feed.videos.length+' videos received';
    }catch{return label+' · unavailable';}
  };
  const tasks=[check('Public channel lookup',()=>feeds.resolve(feeds.input('@YouTube'))),
    check('Upload feed',()=>feeds.uploads(id))];
  if(customRelayUrl())tasks.push(check('Your relay',async()=>parseChannelFeed(await fetchText(customRelayUrl().replace('{url}',encodeURIComponent(feeds.atom(id))),8000))));
  if(IS_NATIVE)tasks.push(check('Direct',async()=>parseChannelFeed(await fetchText(feeds.atom(id),8000))));
  return Promise.all(tasks);
}

function normalizeChannelInput(raw){return feeds.input(raw);}
async function lookupChannel(raw, {refresh=false,allowSnapshot=false}={}){
  const norm=normalizeChannelInput(raw);
  if(!norm)throw new Error('Enter a YouTube handle, channel address or UC channel ID.');
  // Bundled lists are opt-in. Show their links immediately, then refresh by
  // the verified ID. Never rely on a directory search for known handles.
  if(allowSnapshot){
    const saved=savedFeed(norm);
    if(saved)return saved;
  }
  if(norm.id)return {channelId:norm.id};
  const ch=DB.channels.find(c=>feeds.valid(c.channelId) && (
    c.handle===raw || (norm.handle && feeds.input(c.handle)?.handle?.toLowerCase()===norm.handle.toLowerCase())
  ));
  if(!refresh && ch)return {channelId:ch.channelId};
  try{
    if(navigator.onLine===false)throw new Error('Offline');
    const direct=await trustedPage(norm.type==='page'?norm.url+'/videos':norm.url,html=>{
      if(norm.type==='page' && html.includes('channelMetadataRenderer'))return feeds.channelPage(html,norm);
      const id=extractChannelIdFromHtml(html);
      if(!id)throw new Error('Missing channel');
      return {channelId:id,channelTitle:norm.type==='page'?extractTitleFromHtml(html):''};
    });
    if(direct)return direct;
    return await feeds.resolve(norm);
  }catch{
    throw new Error(navigator.onLine===false?'Offline. Reconnect or choose a saved channel.':
      'Couldn’t verify this channel right now. Try again or paste a video link from the same creator.');
  }
}

async function fetchChannelFeed(channelId){
  if(!feeds.valid(channelId))throw new Error('Invalid channel');
  const fromSource=await trustedPage(feeds.atom(channelId),text=>{
    const feed=parseChannelFeed(text);
    if(feed.channelId && feed.channelId!==channelId) throw new Error('Different channel');
    return {...feed,channelId,source:IS_NATIVE?'Direct':'Your relay'};
  });
  return fromSource||feeds.uploads(channelId);
}
function mergeUploads(ch,feed){
  if(feed.channelId && feed.channelId!==ch.channelId)throw new Error('Unexpected channel');
  if(feed.channelTitle) ch.title=feed.channelTitle;
  let count=0;
  for(const v of feed.videos){
    const previous=DB.videos[v.videoId];
    if(previous?.local) continue;
    if(!previous) count++;
    const published=Date.parse(v.published)>0?v.published:previous?.published||v.published;
    DB.videos[v.videoId]={...previous,...v,published,channelId:ch.channelId,channelTitle:ch.title,seen:!!previous?.seen,single:false};
  }
  // Some channel pages omit exact dates. Preserve their original upload
  // order without inventing dates. A current feed takes precedence over a saved list.
  const ids=feed.videos.map(v=>v.videoId);
  const existing=Array.isArray(ch.uploadOrder)?ch.uploadOrder:[];
  ch.uploadOrder=[...new Set(feed.saved?[...existing,...ids]:[...ids,...existing])].slice(0,500);
  if(feed.saved){
    ch.savedAsOf=feed.asOf||'';
    ch.lastError='Saved list'+(feed.asOf?' · '+feed.asOf:'')+' · Refresh for new uploads';
    ch.lastAttempt=new Date().toISOString();
  }else{
    ch.source=feed.source||'Channel feed';
    ch.lastChecked=new Date().toISOString();ch.lastError=null;
  }
  return count;
}


function extractChannelIdFromHtml(html){
  const pats = [
    /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/,
    /feeds\/videos\.xml\?channel_id=(UC[\w-]{22})/,
    /<meta itemprop="(?:channelId|identifier)" content="(UC[\w-]{22})"/,
    /"externalId":"(UC[\w-]{22})"/,
    /"browseId":"(UC[\w-]{22})"/,
    /"channelId":"(UC[\w-]{22})"/
  ];
  for(const re of pats){ const m = html.match(re); if(m) return m[1]; }
  return null;
}
function extractTitleFromHtml(html){
  let m = html.match(/<meta property="og:title" content="([^"]+)"/);
  if(m) return decodeHtml(m[1]);
  m = html.match(/"title":"([^"]{2,120})","tags"/);
  if(m) return decodeHtml(m[1]);
  return null;
}
function decodeHtml(s){
  const ta = document.createElement('textarea');
  ta.innerHTML = s; return ta.value;
}

async function tryOembed(url){
  try{
    const data = await proxyFetch("https://www.youtube.com/oembed?url="+encodeURIComponent(url)+"&format=json", JSON.parse);
    return { title:data.title, authorName:data.author_name, channelUrl:data.author_url, thumb:data.thumbnail_url };
  }catch(e){ return null; }
}

/* ============================================================
   RSS FEED FETCH + PARSE
============================================================ */

function parseChannelFeed(xmlText){
  const doc = new DOMParser().parseFromString(xmlText, "text/xml");
  if(doc.querySelector('parsererror') || doc.documentElement.localName!=='feed') throw new Error("Feed parse error");
  const entries = Array.from(doc.getElementsByTagNameNS('*','entry'));
  const channelTitleNode = doc.getElementsByTagNameNS('*','title')[0];
  const channelTitle = channelTitleNode ? channelTitleNode.textContent : null;
  const videos = entries.map(entry=>{
    const get = (ns,tag)=> {
      const els = entry.getElementsByTagNameNS(ns,tag);
      return els.length? els[0] : null;
    };
    const videoId = get('*','videoId')?.textContent || "";
    const title = get('*','title')?.textContent || "Untitled";
    const published = get('*','published')?.textContent || new Date().toISOString();
    const url = "https://www.youtube.com/watch?v="+videoId;
    const thumb = "https://i.ytimg.com/vi/"+videoId+"/hqdefault.jpg";
    return {videoId, title, published, url, thumb};
  }).filter(v=>/^[\w-]{11}$/.test(v.videoId));
  if(entries.length && !videos.length) throw new Error('No valid video IDs');
  const channelId=Array.from(doc.documentElement.children).filter(c=>c.localName==='link').map(n=>feeds.channelId(n.getAttribute('href'))).find(Boolean);
  return {channelId,channelTitle,videos};
}

// Share the same queue for automatic refresh, manual refresh and individual retries.
const feedJobs=new Map(), feedQueue=[];
let feedWorkers=0, refreshBatch=null, feedQueuedOffline=false;
function feedStatus(){
  const total=DB.channels.length, failed=DB.channels.filter(c=>c.lastError).length;
  const live=DB.channels.filter(c=>feedJobs.has(c)).length;
  byId('feedPanel').hidden=!total;
  byId('feedMessage').textContent=navigator.onLine===false?'Offline · showing saved videos':
    live?'Updating '+live+' of '+total+' channels…':
    failed?failed+(failed===1?' channel needs a refresh':' channels need a refresh'):DB.channels.every(c=>c.lastChecked)?'All feeds up to date':'Ready to check for uploads';
  for(const id of ['checkNowBtn','checkNowBtn2','refreshAll']){
    const b=byId(id),ch=id==='checkNowBtn2'?selectedChannel():null;
    b.disabled=!!refreshBatch||!!(ch&&(feedJobs.has(ch)||archiveRequest===ch));
    b.setAttribute('aria-busy',String(b.disabled));
  }
}
function processFeeds(){
  while(feedWorkers<3 && feedQueue.length){
    const job=feedQueue.shift();
    feedWorkers++;
    updateFeed(job).then(job.finish,()=>job.finish({failed:true})).finally(()=>{
      feedJobs.delete(job.channel); feedWorkers--;
      processFeeds(); renderChannels(); if(videoChannel) renderVideoList();
    });
  }
}
function enqueueFeed(channel){
  if(feedJobs.has(channel)) return feedJobs.get(channel);
  let finish;
  const task=new Promise(resolve=>{finish=resolve;});
  feedJobs.set(channel,task);
  feedQueue.push({channel,library:DB,finish}); processFeeds();
  return task;
}
async function updateFeed({channel:ch,library}){
  const valid=()=>DB===library && DB.channels.includes(ch);
  if(!valid()) return {};
  ch.lastAttempt=new Date().toISOString();
  try{
    let feed;
    try{ feed=await fetchChannelFeed(ch.channelId); }
    catch(err){
      // A renamed handle might now belong to someone else. A refresh must keep
      // the channel the user followed, even when its old handle resolves again.
      if(!valid() || !ch.handle || ch.handle===ch.channelId || !navigator.onLine) throw err;
      const match=await lookupChannel(ch.handle,{refresh:true});
      if(match.channelId!==ch.channelId || !match.videos?.length)throw err;
      feed=match;
    }
    if(!valid()) return {};
    const count=mergeUploads(ch,feed);
    save(); renderHome(); renderVideoList();
    return {count};
  }catch(err){
    if(!valid()) return {};
    const snapshot=savedFeed({id:ch.channelId});
    if(snapshot && !Object.values(DB.videos).some(v=>v.channelId===ch.channelId)){
      mergeUploads(ch,snapshot); renderHome();renderVideoList();
    }else ch.lastError=navigator.onLine===false?'Offline':/timeout|timed out|abort/i.test(err.detail||err.message)?'Timed out':'Feed unavailable';
    save(); return {failed:true};
  }
}
async function refreshChannelGroup(channels,manual){
  if(!channels.length) return;
  if(navigator.onLine===false){
    feedQueuedOffline=true; feedStatus();
    if(manual) toast('Offline. We’ll retry when you reconnect.');
    return;
  }
  const library=DB, jobs=channels.map(enqueueFeed);
  renderChannels();
  const result=await Promise.all(jobs);
  if(library!==DB) return;
  const count=result.reduce((n,item)=>n+(item.count||0),0), failed=result.filter(item=>item.failed).length;
  flushPendingSave();
  if(manual) toast((count?count+' new video'+(count===1?'':'s'):failed?'Saved videos kept':'No new videos')+
    (failed?' · '+failed+' to retry':''));
}
async function checkAllChannels(){
  if(refreshBatch) return refreshBatch;
  if(!DB.channels.length){ openSheet('sheetAddChannel'); return; }
  refreshBatch=refreshChannelGroup(DB.channels.slice(),true); feedStatus();
  try{await refreshBatch;}finally{refreshBatch=null;feedStatus();}
}
function staleFeeds(reconnect=false){
  if(document.hidden || !navigator.onLine || !DB.channels.length || refreshBatch) return;
  const retry=reconnect && feedQueuedOffline;
  if(!retry && DB.settings.autoFeeds===false) return;
  feedQueuedOffline=false;
  const stale=DB.channels.filter(ch=>!feedJobs.has(ch) && (retry || (reconnect && ch.lastError) ||
    Date.now()-(Date.parse(ch.lastAttempt||ch.lastChecked)||0) >= (ch.lastError?15:60)*60000));
  if(stale.length) refreshChannelGroup(stale,false);
}
function initFeeds(){
  byId('refreshAll').onclick=checkAllChannels;
  byId('autoFeeds').onchange=e=>{DB.settings.autoFeeds=e.target.checked;saveNow(); if(e.target.checked) staleFeeds();};
  window.addEventListener('online',()=>{feedStatus(); staleFeeds(true);});
  window.addEventListener('offline',feedStatus);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) staleFeeds(feedQueuedOffline);});
  setTimeout(()=>staleFeeds(),1800);
  setInterval(()=>staleFeeds(),60000);
}

/* ============================================================
   ROUTER
============================================================ */
// Navigation, dialogs, and shortcuts shared by the dashboard and player.
const byId = id => document.getElementById(id);
function icon(name){
  return '<svg class="ico" aria-hidden="true"><use href="#i-'+name+'"/></svg>';
}
function selectButton(button, active){
  button.classList.toggle('active',active);
  button.setAttribute('aria-pressed',String(active));
}
function updateNavigation(){
  const page=document.querySelector('.page.active').id;
  const shortcut = page==='page-library' && matchMedia('(min-width:900px)').matches &&
    document.querySelector('.bottom-nav [data-library="'+libTab+'"]');
  document.querySelectorAll('.bottom-nav button').forEach(btn=>{
    const active=shortcut ? btn===shortcut : btn.dataset.page===page;
    btn.classList.toggle('active',active);
    if(active) btn.setAttribute('aria-current','page'); else btn.removeAttribute('aria-current');
  });
}
const focusSelector='button:not([disabled]),input:not([disabled]),select,textarea,summary,a[href],[tabindex="0"]';
function openSheet(id){
  const sheet=byId(id);
  if(sheet.classList.contains('open')) return;
  if(id==='sheetAddChannel')paintSavedChannels();
  const previous=document.querySelector('.sheet-backdrop.open');
  if(previous) closeSheet(previous.id);
  sheet._opener=document.activeElement;
  sheet.classList.add('open');
  const focus=['sheetWorkshop','sheetStorage','sheetGoal','sheetStory','sheetPlaylist','sheetAddChannel'].includes(id) ? sheet.querySelector('.sheet') : sheet.querySelector('input:not([type=hidden]),textarea') || sheet.querySelector('.sheet');
  focus.focus({preventScroll:true});
}
function closeSheet(id){
  const sheet=byId(id);
  if(!sheet.classList.contains('open')) return;
  sheet.classList.remove('open');
  if(id==='sheetScanQR') stopScan();
  if(id==='sheetPlaylist') playlists.closed();
  if(id==='sheetStory') adventures.closed();
  if(id==='sheetWorkshop') workshop.closed();
  if(id==='sheetBreak') lessonFlow.cancel();
  if(id==='sheetCourse' && libTab==='courses' && byId('page-library').classList.contains('active')) renderLibrary();
  if(sheet._opener?.isConnected) sheet._opener.focus({preventScroll:true});
}
function setupInterface(){
  matchMedia('(min-width:900px)').addEventListener?.('change',updateNavigation);
  document.querySelectorAll('.sheet-backdrop').forEach(bg=>{
    const sheet=bg.querySelector('.sheet');
    sheet.tabIndex=-1;
    sheet.setAttribute('role','dialog');
    sheet.setAttribute('aria-modal','true');
    sheet.setAttribute('aria-label',sheet.querySelector('h3')?.textContent || 'Course');
    const close=document.createElement('button');
    close.type='button';
    close.className='sheet-close icon-btn';
    close.setAttribute('aria-label','Close');
    close.innerHTML=icon('x');
    sheet.prepend(close);
    close.onclick=()=>closeSheet(bg.id);
    bg.addEventListener('click',e=>{ if(e.target===bg) closeSheet(bg.id); });
  });
  byId('openAdd').onclick=()=>openSheet('sheetAdd');
  byId('searchOpen').onclick=()=>{
    byId('globalSearch').value='';
    renderSearch();
    openSheet('sheetSearch');
  };
  byId('globalSearch').oninput=renderSearch;
  byId('globalSearch').onkeydown=e=>{
    if(e.key==='Enter') byId('searchResults').querySelector('button')?.click();
  };
  byId('libAll').onclick=()=>{
    const items=Array.from(document.querySelectorAll('#libTabs button'));
    byId('libraryMenu').innerHTML=items.map(b=>'<button class="btn sm '+(libTab===b.dataset.lib?'soft':'')+'" data-library="'+b.dataset.lib+'">'+b.textContent+'</button>').join('');
    openSheet('sheetLibrary');
  };
  byId('homeOpen').onsubmit=async e=>{
    e.preventDefault();
    const input=byId('homeLink'), btn=e.currentTarget.querySelector('button');
    if(btn.disabled) return;
    const m=input.value.match(/[?&#]t=([\dhms]+)/);
    btn.disabled=true;
    try{
      if(await openSingleVideo(input.value,m?parseTimeParam(m[1]):0)) input.value='';
      else input.focus();
    }finally{btn.disabled=false;}
  };
  document.querySelectorAll('[data-prefs]').forEach(b=>b.onclick=()=>{
    document.querySelectorAll('[data-prefs]').forEach(x=>selectButton(x,x===b));
    document.querySelectorAll('[data-group]').forEach(x=>x.hidden=x.dataset.group!==b.dataset.prefs);
    byId('page-settings').scrollTop=0;
  });
  document.addEventListener('click',e=>{
    const btn=e.target.closest('[data-action],[data-library]');
    if(!btn) return;
    if(btn.closest('.sheet-backdrop')) closeSheet(btn.closest('.sheet-backdrop').id);
    if(btn.dataset.library){ gotoLibTab(btn.dataset.library); return; }
    switch(btn.dataset.action){
      case 'add-channel': openSheet('sheetAddChannel'); break;
      case 'one': byId('qaOne').click(); break;
      case 'course': newCourse(); break;
      case 'playlist': playlists.open();break;
      case 'local': pickLocalFile(null); break;
      case 'storage': openStorage(); break;
      case 'goal': openGoal(); break;
      case 'awards': openAwards(); break;
      case 'refresh': checkAllChannels(); break;
      case 'feed': showFeed(); break;
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented || e.isComposing || inkSt || byId('imgBox').classList.contains('open')) return;
    const dialog=document.querySelector('.sheet-backdrop.open, #reviewOverlay.open');
    if(dialog){
      if(e.key==='Escape' && dialog.id!=='reviewOverlay'){ e.preventDefault(); closeSheet(dialog.id); }
      if(e.key==='Tab'){
        const items=Array.from(dialog.querySelectorAll(focusSelector)).filter(x=>x.getClientRects().length);
        const i=items.indexOf(document.activeElement);
        if(items.length && (i<0 || (e.shiftKey?i===0:i===items.length-1))){
          e.preventDefault();
          items[e.shiftKey?items.length-1:0].focus();
        }
      }
      return;
    }
    if(e.key==='Escape') closeCtlPop();
    if(e.target.closest('input,textarea,select,[contenteditable]')) return;
    if((e.key==='/' && !e.metaKey && !e.ctrlKey) || ((e.metaKey||e.ctrlKey) && e.key==='k')){
      e.preventDefault(); byId('searchOpen').click();
    }
    if((e.key==='Enter'||e.key===' ') && e.target.matches('[role="button"]:not(button)')){
      e.preventDefault(); e.target.click();
    }
  });
  byId('playerHost').addEventListener('scroll',layoutDock,{passive:true});
  byId('page-player').addEventListener('scroll',layoutDock,{passive:true});
  document.querySelectorAll('.pl-tab[data-ptab]').forEach(tab=>tab.addEventListener('click',()=>{
    document.querySelectorAll('.pl-tab[data-ptab]').forEach(t=>t.setAttribute('aria-pressed',String(t===tab)));
    byId('page-player').classList.toggle('show-cps',tab.dataset.ptab==='cps');
  }));
  document.querySelectorAll('.pl-compose-top button').forEach(b=>b.addEventListener('mousedown',e=>e.preventDefault()));
  byId('qaReview').onclick=()=>reviewDueCount() ? startReview() : gotoLibTab('review');
  byId('qaCourses').onclick=()=>gotoLibTab('courses');
  byId('playerTitle').setAttribute('role','button');
  byId('playerTitle').tabIndex=0;
  document.querySelectorAll('.page').forEach(el=>el.tabIndex=-1);
  window.addEventListener('online',()=>toast('Back online'));
  window.addEventListener('offline',()=>toast('Offline. Saved notes and local files are available.'));
  const flushSession=()=>{
    if(currentVideoId && !dockClosed){ saveResumePosition(); persistLibrary(); }
    flushPendingSave();
  };
  window.addEventListener('pagehide',flushSession);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden) flushSession();
    else if(byId('page-home').classList.contains('active')) renderHome();
  });
}
function renderSearch(){
  const raw=byId('globalSearch').value.trim(), q=raw.toLowerCase();
  const el=byId('searchResults'), results=[];
  const matches=text=>String(text||'').toLowerCase().includes(q);
  function result(glyph,title,caption,action){
    if(results.length<30) results.push({glyph,title,caption,action});
  }
  if(!q){
    for(const id of DB.history.slice(0,5)){
      const v=DB.videos[id]; if(v) result('history',v.title,'Recently watched',()=>openPlayer(id));
    }
  }else{
    if(parseVideoId(raw)) result('youtube','Open YouTube video',raw,()=>openSingleVideo(raw,parseTimeParam(raw.match(/[?&#]t=([\dhms]+)/)?.[1])));
    for(const [id,notes] of Object.entries(DB.notes)){
      const v=DB.videos[id]; if(!v) continue;
      for(const n of notes){
        if(matches(n.text)) result('notebook-text',n.text,fmtSecs(n.ts)+' · '+v.title,()=>{
          openPlayer(id,n.ts||0);
          document.querySelector('[data-ptab="notes"]').click();
          const node=Array.from(byId('noteList').children).find(el=>el.dataset.nid===n.id);
          if(node){ node.scrollIntoView({block:'nearest'}); node.classList.add('found'); }
        });
      }
    }
    for(const c of DB.channels){
      if(matches(c.title)||matches(c.handle)) result('radio',c.title||c.handle,'Channel',()=>showChannel(c));
    }
    for(const c of Object.values(DB.courses)){
      if(matches(c.name)) result('graduation-cap',c.name,'Course',()=>{ gotoLibTab('courses'); openCourse(c.id); });
    }
    for(const v of Object.values(DB.videos)){
      if(matches(v.title)||matches(v.channelTitle)) result('circle-play',v.title,v.channelTitle || 'YouTube',()=>openPlayer(v.videoId));
    }
  }
  if(!results.length){
    el.innerHTML='<p class="hint">'+(q?'No matches. Try a different title, channel or phrase.':'Find saved videos, notes, courses and channels, or paste a YouTube link.')+'</p>';
    return;
  }
  el.innerHTML=results.map(r=>'<button><span class="tile-icon lavender">'+icon(r.glyph)+'</span><span>'+escapeHtml(r.title)+'<small>'+escapeHtml(r.caption)+'</small></span>'+icon('chevron-right')+'</button>').join('');
  el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{ closeSheet('sheetSearch'); results[i].action(); });
}


function goToPage(pageId){
  if(!byId(pageId)) return;
  const next=byId(pageId);
  const same=next.classList.contains('active');
  if(onPlayerPage() && pageId!=='page-player'){
    saveResumePosition();
    lessonFlow?.cancel();
  }
  closeCtlPop();
  const leavingPlayer = document.getElementById('page-player').classList.contains('active') && pageId !== 'page-player';
  document.querySelectorAll('.page').forEach(p=>p.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');
  updateNavigation();
  if(same) next.scrollTop=0;
  if(pageId==='page-videos') renderVideoList();
  if(pageId==='page-library') renderLibrary();
  if(pageId==='page-channels') renderChannels();
  if(pageId==='page-home') renderHome();
  playerPageChanged(pageId, leavingPlayer);
  if(!same) next.focus({preventScroll:true});
}
document.querySelectorAll('.nav-btn').forEach(btn=>{
  btn.addEventListener('click', ()=>btn.dataset.page==='page-videos'&&videoChannel ? showFeed() : goToPage(btn.dataset.page));
});
document.querySelectorAll('[data-nav]').forEach(el=>{
  el.addEventListener('click', ()=>goToPage(el.dataset.nav));
});

/* ============================================================
   HOME RENDER
============================================================ */
function limitedVideos(channelId=null){
  const lim = parseInt(DB.settings.perChannelLimit, 10) || 0;
  const kws = hiddenKeywords();
  const list = Object.values(DB.videos).filter(v=>!v.single && (!channelId||v.channelId===channelId) && !hiddenByKeyword(v, kws)).sort((a,b)=> new Date(b.published)-new Date(a.published));
  if(channelId){
    const order=DB.channels.find(ch=>ch.channelId===channelId)?.uploadOrder;
    if(Array.isArray(order)){
      const ranks=new Map(order.map((id,i)=>[id,i]));
      list.sort((a,b)=>(ranks.get(a.videoId)??Infinity)-(ranks.get(b.videoId)??Infinity));
    }
    return list;
  }
  if(!lim)return list;
  const n = {};
  return list.filter(v=>{ const k = v.channelId || v.channelTitle || "?"; n[k] = (n[k]||0) + 1; return n[k] <= lim; });
}
function renderHome(){
  adventures?.home();
  const videos = limitedVideos(), unseen = videos.filter(v=>!v.seen).length;
  const now = new Date(), h = now.getHours();
  const [greeting, glyph] = h < 12 ? ['Good morning', 'sun'] : h < 18 ? ['Good afternoon','sun'] : ['Good evening','moon'];
  byId('greeting').innerHTML = greeting + icon(glyph);
  byId('homeDate').textContent = now.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric'});
  const streak = streakDays(activityByDay());
  byId('streakBtn').hidden = !streak;
  byId('streakBtn').querySelector('span').textContent = streak + '-day streak';
  showCount('statUnseen',unseen);
  const due = reviewDueCount();
  showCount('dueCount',due);
  byId('qaReviewD').textContent = due ? due + ' due today' : '';
  const queue = Object.entries(DB.resume)
    .filter(([id,r])=>r.seconds > 5 && DB.videos[id] && !DB.completed.includes(id))
    .sort((a,b)=>Date.parse(b[1].updatedAt)-Date.parse(a[1].updatedAt));
  const [first, ...next] = queue;
  byId('startSession').hidden = !!first;
  byId('resumeSession').hidden = !first;
  if(first){
    const [id, r] = first, video = DB.videos[id];
    byId('resumeTitle').textContent = video.title;
    byId('resumeSource').textContent = video.channelTitle || 'YouTube';
    byId('resumeBtn').onclick = ()=>openPlayer(id);
    byId('resumeTime').textContent = fmtSecs(r.seconds) + (r.dur ? ' / ' + fmtSecs(r.dur) : ' watched');
    const bar = document.querySelector('#resumeSession .vprog');
    bar.hidden = !r.dur;
    bar.firstElementChild.style.width = (progressPct(id) || 0) + '%';
  }
  byId('moreProgress').hidden = next.length===0;
  paintVideoList(byId('homeContinue'),next.slice(0,3).map(([id])=>DB.videos[id]));
  const skip = new Set(queue.slice(0,4).map(x=>x[0]));
  const fresh = videos.filter(v=>!skip.has(v.videoId));
  const recent = DB.history.filter(id=>DB.videos[id] && !skip.has(id)).map(id=>DB.videos[id]);
  const useHistory = !fresh.length && !!recent.length;
  byId('recentHeading').textContent = useHistory ? 'Recently watched' : 'Latest videos';
  byId('homeSeeAll').hidden = !videos.length && !useHistory;
  byId('homeSeeAll').onclick = ()=>useHistory ? gotoLibTab('history') : showFeed();
  const feed = byId('homeRecent');
  if(fresh.length || useHistory) paintVideoList(feed, (useHistory ? recent : fresh).slice(0,6));
  else feed.innerHTML = channelPrompt();
  renderWeek(now);
  paintToday();
}

function showCount(id,n){
  byId(id).hidden = !n;
  byId(id).textContent = n > 99 ? '99+' : n;
}
function channelPrompt(){
  if(!DB.channels.length) return emptyState('radio','Follow your first channel',
    'New uploads from channels you follow will appear here.', 'Add channel','add-channel');
  if(!limitedVideos().length) return emptyState('refresh-cw','No uploads to show',
    'Refresh your channels or check your filters in Settings.', 'Refresh channels','refresh');
  return emptyState('circle-check','All caught up','Your latest videos are in progress.','Browse videos','feed');
}
function emptyState(glyph,title,detail,action,key){
  return '<div class="empty-state"><div class="ei">'+icon(glyph)+'</div><div class="et">'+escapeHtml(title)+'</div><div class="es">'+escapeHtml(detail)+'</div>'+
    (action ? '<button class="btn sm soft" data-action="'+key+'">'+(key==='add-channel' ? icon('plus') : '')+escapeHtml(action)+'</button>' : '')+'</div>';
}
function renderWeek(now){
  const days = activityByDay();
  const week = Array.from({length:7},(_,i)=>{
    const d=new Date(now); d.setDate(now.getDate()-6+i);
    const rec=days[dayKey(d.getTime())] || {min:0,notes:0};
    return {label:d.toLocaleDateString('en-US',{weekday:'short'}), ...rec};
  });
  const minutes = Math.round(week.reduce((total,d)=>total+d.min,0));
  const notes = week.reduce((total,d)=>total+d.notes,0);
  const max = Math.max(1,...week.map(d=>d.min));
  const bars = week.map(d=>{
    const title=d.label+' · '+Math.round(d.min)+' min watched';
    return '<div class="day" title="'+title+'" aria-label="'+title+'"><div class="day-track"><i style="height:'+(100*d.min/max)+'%"></i></div>'+d.label+'</div>';
  }).join('');
  byId('weekReport').innerHTML =
    '<div class="week-top"><strong>'+minutes+' <span>min</span></strong><span>Last 7 days</span></div>'+
    '<div class="week-bars" role="group" aria-label="Minutes watched per day">'+bars+'</div>'+
    '<div class="week-bottom"><span>'+icon('notebook-pen')+notes+' note'+(notes===1?'':'s')+'</span><span>'+icon('circle-check')+DB.completed.length+' completed overall</span></div>';
}
function paintVideoList(el,videos){
  el.innerHTML=videos.map(v=>videoCardHtml(v)).join('');
  attachVideoCardEvents(el);
}
function videoCardHtml(v){
  if(!v) return '';
  const id = escapeHtml(v.videoId);
  const saved=DB.watchLater.includes(v.videoId), done=DB.completed.includes(v.videoId);
  const r=DB.resume[v.videoId], pp=progressPct(v.videoId);
  const hasTime=r && r.seconds>5 && !done;
  const thumbnail = !v.local && /^https?:\/\//i.test(v.thumb||'') && DB.settings.thumbMode!=='text'
    ? '<img alt="" loading="lazy" src="'+escapeHtml(v.thumb)+'">' : '';
  const title=escapeHtml(v.title||'Untitled video');
  const source=escapeHtml(v.channelTitle||'YouTube');
  const status=done ? 'Completed' : hasTime ? fmtSecs(r.seconds)+' watched' : Date.parse(v.published)>0 ? timeAgo(v.published) : '';
  return '<article class="video-card" data-vid="'+id+'">'+
    '<button class="video-main" data-act="watch" aria-label="Open '+title+'">'+
    '<span class="thumb">'+icon(v.local?'file-video':'play')+thumbnail+
    (pp && !done ? '<span class="vprog"><i style="width:'+pp+'%"></i></span>' : '')+'</span>'+
    '<span class="meta"><span class="t">'+title+'</span><span class="c">'+source+'</span>'+
    '<span class="c detail">'+(!v.seen?'<span class="new-dot">New</span>':'')+status+'</span></span></button>'+
    '<div class="row-actions"><button data-act="later" aria-pressed="'+saved+'" title="Watch later" aria-label="Watch later">'+icon(saved?'bookmark-check':'bookmark')+'</button>'+
    (v.local ? '' : '<button data-act="yt" title="Open on YouTube" aria-label="Open on YouTube">'+icon('external-link')+'</button>')+
    '</div></article>';
}
document.addEventListener('error',e=>{
  if(e.target.matches?.('.thumb img')) e.target.remove();
},true);
function attachVideoCardEvents(container){
  container.querySelectorAll('.video-card').forEach(card=>{
    const vid = card.dataset.vid;
    card.addEventListener('click',e=>{
      const btn=e.target.closest('[data-act]');
      if(!btn) return;
      const action=btn.dataset.act;
      if(action==='watch') openPlayer(vid);
      if(action==='yt') window.open(videoLink(vid),'_blank','noopener');
      if(action==='later'){
        toggleListMembership('watchLater',vid);
        const saved=DB.watchLater.includes(vid);
        document.querySelectorAll('.video-card').forEach(row=>{
          if(row.dataset.vid!==vid) return;
          const b=row.querySelector('[data-act="later"]');
          b.setAttribute('aria-pressed',String(saved));
          b.innerHTML=icon(saved?'bookmark-check':'bookmark');
        });
        if(currentVideoId===vid) updatePlayerToggleStates();
        if(libTab==='later' && byId('page-library').classList.contains('active')) renderLibrary();
        toast(saved ? 'Saved to Watch later' : 'Removed from Watch later');
      }
    });
  });
}
function toggleListMembership(listName, vid){
  const list=DB[listName], i=list.indexOf(vid);
  if(i>=0) list.splice(i,1); else list.unshift(vid);
  if(listName==='watchLater' && i>=0) delete DB.matrix[vid];
  saveNow();
}

// Video feed
let videoFilter='all';
let videoChannel='', archiveRequest=null;
const selectedChannel=()=>DB.channels.find(ch=>ch.channelId===videoChannel);
function showChannel(ch){
  videoChannel=ch.channelId;
  videoFilter='all';
  byId('videoSearch').value='';
  goToPage('page-videos');byId('page-videos').scrollTop=0;
}
function paintChannelView(ch){
  const panel=byId('channelScope');
  panel.hidden=!ch;
  if(!ch){
    byId('checkNowBtn2').disabled=!!refreshBatch;
    return;
  }
  const count=Object.values(DB.videos).filter(v=>v.channelId===ch.channelId&&!v.single).length;
  const busy=feedJobs.has(ch)||archiveRequest===ch;
  byId('scopeName').textContent=ch.title;
  byId('scopeAvatar').textContent=ch.title.slice(0,1).toUpperCase();
  const label=byId('scopeMessage');
  label.textContent=busy?(archiveRequest===ch?'Checking older uploads…':count?'Checking for new uploads…':'Loading channel videos…'):
    ch.lastError?(ch.lastError+(count?' · '+count+' saved':'')):
    ch.lastChecked?'Updated '+timeAgo(ch.lastChecked)+(ch.source?' · '+ch.source:''):'Ready to check for uploads';
  label.classList.toggle('issue',!!ch.lastError&&!busy);
  byId('scopeSaved').textContent=ch.savedAsOf && !ch.lastError?.startsWith('Saved list')?
    'Includes links saved on '+ch.savedAsOf:'';
  byId('scopeMore').hidden=!count || count>=50;
  byId('scopeMore').disabled=busy || !!archiveRequest;
  byId('scopeSave').hidden=!count;
  byId('checkNowBtn2').disabled=busy||!!refreshBatch;
}
byId('scopeClear').onclick=()=>showFeed();
byId('scopeMore').onclick=async ()=>{
  const ch=selectedChannel(),library=DB;
  if(!ch || archiveRequest)return;
  archiveRequest=ch; paintChannelView(ch);
  try{
    const feed=await feeds.older(ch.channelId);
    if(library!==DB||!DB.channels.includes(ch))return;
    const n=mergeUploads(ch,feed);saveNow();renderHome();renderChannels();
    toast(n?n+' more video'+(n===1?'':'s')+' added':'No more public uploads found');
  }catch{toast('Older uploads are unavailable. Your saved videos are safe.');}
  finally{archiveRequest=null;renderVideoList();}
};
byId('scopeSave').onclick=()=>{
  const ch=selectedChannel();if(!ch)return;
  const videos=Object.values(DB.videos).filter(v=>v.channelId===ch.channelId&&!v.single)
    .sort((a,b)=>Date.parse(b.published)-Date.parse(a.published)).slice(0,500)
    .map(v=>({id:v.videoId,title:v.title,published:v.published}));
  downloadBlob('StudyTube-'+ch.channelId+'.json',JSON.stringify({format:'StudyTubeChannel1',channelId:ch.channelId,title:ch.title,videos}),'application/json');
};

function showFeed(query=''){
  videoChannel='';videoFilter='all';
  byId('videoSearch').value=query;
  goToPage('page-videos');
}
document.querySelectorAll('[data-filter]').forEach(btn=>btn.onclick=()=>{
  videoFilter=btn.dataset.filter; renderVideoList();
});
byId('videoSearch').addEventListener('input',renderVideoList);
function renderVideoList(){
  document.querySelectorAll('[data-filter]').forEach(b=>selectButton(b,b.dataset.filter===videoFilter));
  const current=selectedChannel();
  if(!current)videoChannel='';
  paintChannelView(current);
  const all=limitedVideos(videoChannel), q=byId('videoSearch').value.trim().toLowerCase();
  const list=all.filter(v=>(videoFilter==='all'||!v.seen) && (!q || [v.title,v.channelTitle].some(t=>(t||'').toLowerCase().includes(q))));
  const el=byId('videoList');
  showCount('statUnseen',all.filter(v=>!v.seen).length);
  byId('videoSummary').textContent = list.length+' video'+(list.length===1?'':'s')+' in this view';
  if(list.length) paintVideoList(el,list);
  else if(q || (all.length && videoFilter!=='all')) el.innerHTML=emptyState('search',q?'No matches':'All caught up',q?'Try a different title or channel.':'You have seen every video in this feed.','Show all videos','feed');
  else if(current){
    const saved=Object.values(DB.videos).some(v=>v.channelId===current.channelId&&!v.single);
    el.innerHTML=feedJobs.has(current)?'<div class="channel-loading"><span class="spinner"></span> Checking for uploads…</div>':
      saved?emptyState('filter','Videos hidden','Check the hidden keywords under Preferences.'):
      emptyState('radio','No uploads loaded','Use Refresh to check this channel again. Your other channels are still available.','All channels','feed');
  }else el.innerHTML=channelPrompt();
}


/* ============================================================
   PLAYER PAGE
============================================================ */
let currentVideoId = null;
let ytPlayer = null;
let ytApiReady = false;
let resumePollTimer = null;

// lazy-load the YouTube IFrame API only once the player page is used
const PLAYER_TIMEOUT_MS = 8000;
let playerReady = false, pendingVideo = null, apiWatchdog = null, basicMode = false;
let loadToken = 0, wantPlay=false, startedToken=-1;
// On mobile a browser may require a gesture, even after a previous video
// played. Leave the next video cued with its normal controls in that case.
function playBlocked(token){
  if(token!==loadToken||!wantPlay||lessonFlow.active()||dockClosed)return;
  wantPlay=false;
  toast('Lesson ready · Tap Play on the video');
}
function tryPlay(token=loadToken){
  if(token!==loadToken||!wantPlay||!playerReady||lessonFlow.active()||dockClosed)return;
  try{ytPlayer.playVideo()?.catch?.(()=>playBlocked(token));}catch{playBlocked(token)}
}

const ytApiQueue = [];
function ensureYTApi(cb){
  if(window.YT && window.YT.Player){ ytApiReady = true; cb(); return; }
  ytApiQueue.push(cb);
  if(!document.getElementById('ytIframeApiScript')){
    const tag = document.createElement('script');
    tag.id = 'ytIframeApiScript';
    tag.src = "https://www.youtube.com/iframe_api";
    tag.onerror = ()=>{
      tag.remove(); ytApiQueue.length=0; if(!currentVideoId || DB.videos[currentVideoId]?.local || basicMode || proxyWanted()) return;   // so the next attempt can retry
      clearTimeout(apiWatchdog);
      showPlayerFallback("Couldn't load the YouTube player.", "Check your connection or any content blocker, then try again.");
    };
    document.head.appendChild(tag);
  }
  window.onYouTubeIframeAPIReady = function(){ ytApiReady = true; ytApiQueue.splice(0).forEach(f=>f()); };
}
function ensureMount(){
  const wrap = document.getElementById('playerWrap');
  let m = document.getElementById('ytMount');
  if(!m || m.tagName !== 'DIV'){
    if(m) m.remove();
    m = document.createElement('div'); m.id = 'ytMount';
    wrap.insertBefore(m, wrap.firstChild);
  }
}
function hidePlayerFallback(){ document.getElementById('playerFallback').classList.remove('show'); }
function showPlayerFallback(title, detail){
  const el = document.getElementById('playerFallback');
  el.innerHTML = '<div class="fb-title">'+escapeHtml(title)+'</div>' +
    (detail ? '<div class="fb-sub">'+escapeHtml(detail)+'</div>' : '') +
    '<div class="mini-btns"><button id="fbOpenYT">Open in YouTube</button>' +
    ((ytPlayer && ytPlayer.__remote) ? '<button id="fbDirect">Try direct player</button>' : '<button id="fbCompat">Try compatibility player</button>') +
    (basicMode ? '' : '<button id="fbBasic">Try basic player</button>') + '</div>';
  el.classList.add('show');
  const o = document.getElementById('fbOpenYT');
  if(o) o.onclick = ()=>{ if(currentVideoId) window.open("https://www.youtube.com/watch?v="+currentVideoId, '_blank'); };
  const retry = (m)=>()=>{ modeNow = m; hidePlayerFallback(); loadVideoInPlayer(currentVideoId, (DB.resume[currentVideoId] && DB.resume[currentVideoId].seconds) || 0); };
  const fd = document.getElementById('fbDirect'); if(fd) fd.onclick = retry('direct');
  const fc = document.getElementById('fbCompat'); if(fc) fc.onclick = retry('proxy');
  const bb = document.getElementById('fbBasic');
  if(bb) bb.onclick = ()=>{ basicMode = true; hidePlayerFallback(); loadVideoInPlayer(currentVideoId, (DB.resume[currentVideoId] && DB.resume[currentVideoId].seconds) || 0); };
}
function playerErrorMessage(code){
  if(code === 100) return ["This video was removed or is private.", ""];
  if(code === 101 || code === 150) return ["The owner doesn't allow this video to play outside YouTube.", "Open it in YouTube to watch."];
  if(code === 153) return ["YouTube blocked playback inside this app (error 153).", "Try the basic player, or open it in YouTube."];
  return ["Playback error (" + code + ").", "Try the basic player, or open it in YouTube."];
}
function onPlayerError(e){
  if(e?.target&&e.target!==ytPlayer)return;
  clearTimeout(apiWatchdog);
  if(e && e.data === 153 && modeIs('auto') && !autoProxy && !(ytPlayer && ytPlayer.__remote)){ autoProxy = true; toast('Switching to the compatibility player…'); loadVideoInPlayer(currentVideoId, (DB.resume[currentVideoId] && DB.resume[currentVideoId].seconds) || 0); return; }
  const m = playerErrorMessage(e && e.data);
  showPlayerFallback(m[0], m[1]);
}
function renderBasicPlayer(videoId, startAt){
  clearTimeout(apiWatchdog); clearInterval(resumePollTimer);
  if(ytPlayer){ try{ ytPlayer.destroy(); }catch(e){} ytPlayer = null; }
  playerReady = false; pendingVideo = null;
  const wrap = document.getElementById('playerWrap');
  const old = document.getElementById('ytMount'); if(old) old.remove();
  const f = document.createElement('iframe');
  f.id = 'ytMount';
  f.src = "https://www.youtube.com/embed/" + encodeURIComponent(videoId) + "?playsinline=1&rel=0&start=" + Math.floor(startAt || 0) + (wantPlay?"&autoplay=1":"");
  f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
  f.setAttribute('allowfullscreen', '');
  f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
  wrap.insertBefore(f, wrap.firstChild);
  toast('Basic player: resume and note timestamps are off');
}

/* ---- compatibility player: YouTube embedded through a page on the real site (fixes black screen / error 153 in the app) ---- */
const PROXY_DEFAULT = 'https://mikemalachi.github.io/studytube/yt.html';
let autoProxy = false, modeNow = null;
function isNativeApp(){ return !!(window.StudyTubeNative || (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform())); }
function playerMode(){ return modeNow || DB.settings.playerMode || 'auto'; }
function modeIs(m){ return (DB.settings.playerMode || 'auto') === m && !modeNow; }
function proxyWanted(){
  const m = playerMode();
  if(m === 'proxy') return true;
  if(m === 'direct') return false;
  return autoProxy || isNativeApp();
}
function proxyBase(){
  if(DB.settings.proxyUrl && /^https?:\/\//.test(DB.settings.proxyUrl)) return DB.settings.proxyUrl;
  if(/^https?:$/.test(location.protocol) && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return new URL('yt.html', location.href).href;
  return PROXY_DEFAULT;
}
function makeRemoteAdapter(iframe, origin, cb){
  const st = {s:-1, t:0, d:0, r:1, at:Date.now(), rates:[0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]};
  const post = (o)=>{ try{ iframe.contentWindow.postMessage(Object.assign({stp:1}, o), origin); }catch(e){} };
  const onMsg = (e)=>{
    if(e.source !== iframe.contentWindow || e.origin!==origin) return;
    const m = e.data; if(!m || m.stp !== 1) return;
    if(m.ev === 'tick'){ st.s = m.s; st.t = m.t; st.d = m.d; st.r = m.r; st.at = Date.now(); }
    else if(m.ev === 'ready'){ if(Array.isArray(m.rates) && m.rates.length) st.rates = m.rates.filter(x=>typeof x === 'number'); cb.ready(); }
    else if(m.ev === 'state'){ st.s = m.s; st.at = Date.now(); cb.state(m.s,m.id); }
    else if(m.ev === 'blocked')cb.blocked();
    else if(m.ev === 'error'){ cb.error(m.code); }
  };
  window.addEventListener('message', onMsg);
  return {__remote:true,
    getCurrentTime:()=>st.t + (st.s === 1 ? Math.min(2, (Date.now() - st.at) / 1000) * st.r : 0),
    getDuration:()=>st.d, getPlayerState:()=>st.s,
    seekTo:(s)=>{ st.t = Math.max(0, s); st.at = Date.now(); post({cmd:'seek', t:s}); },
    playVideo:()=>post({cmd:'play'}), pauseVideo:()=>{ st.s = 2; post({cmd:'pause'}); },
    setPlaybackRate:(r)=>{ st.r = r; post({cmd:'rate', r}); }, getPlaybackRate:()=>st.r, getAvailablePlaybackRates:()=>st.rates,
    loadVideoById:(o)=>{ st.s=-1; st.d=0; st.t = o.startSeconds || 0; st.at = Date.now(); post({cmd:'load', id:o.videoId, start:o.startSeconds || 0}); },
    destroy:()=>{ window.removeEventListener('message', onMsg); try{ iframe.remove(); }catch(e){} }};
}
function loadViaProxy(videoId, startAt){
  clearTimeout(apiWatchdog);
  apiWatchdog = setTimeout(()=>{
    if(!playerReady) showPlayerFallback("The compatibility player didn't start.", "It needs an internet connection and your StudyTube site to be published. Try the direct player, or open it in YouTube.");
  }, PLAYER_TIMEOUT_MS + 5000);
  if(ytPlayer && ytPlayer.__remote && playerReady){ ytPlayer.loadVideoById({videoId, startSeconds:startAt}); return; }
  if(ytPlayer){ try{ ytPlayer.destroy(); }catch(e){} ytPlayer = null; }
  playerReady = false; pendingVideo = null; clearInterval(resumePollTimer);
  const wrap = document.getElementById('playerWrap'), old = document.getElementById('ytMount'); if(old) old.remove();
  const base = proxyBase(), u = new URL(base);
  u.searchParams.set('v', videoId); u.searchParams.set('start', String(Math.floor(startAt || 0)));
  const f = document.createElement('iframe');
  f.id = 'ytMount'; f.src = u.href;
  f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
  f.setAttribute('allowfullscreen', ''); f.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
  wrap.insertBefore(f, wrap.firstChild);
  ytPlayer = makeRemoteAdapter(f, u.origin, {
    ready:()=>{ playerReady = true; clearTimeout(apiWatchdog); hidePlayerFallback(); startResumePolling(); applyRate(); tryPlay(); },
    state:(s,id)=>{if(!id||currentVideoId===id)onPlayerStateChange({data:s});},
    blocked:()=>playBlocked(loadToken),
    error:(c)=>{ clearTimeout(apiWatchdog); const m = playerErrorMessage(c); showPlayerFallback(m[0], m[1]); }
  });
}
function loadVideoInPlayer(videoId, startAt){
  ++loadToken; pipReport(false);
  if(DB.videos[videoId] && DB.videos[videoId].local){ loadLocalVideo(videoId, startAt); return; }
  if(ytPlayer && ytPlayer.__local) teardownLocal();
  if(basicMode){ renderBasicPlayer(videoId, startAt); return; }
  if(ytPlayer && ytPlayer.__remote && !proxyWanted()){ try{ ytPlayer.destroy(); }catch(e){} ytPlayer = null; playerReady = false; }
  if(proxyWanted()){ loadViaProxy(videoId, startAt); return; }
  clearTimeout(apiWatchdog);
  apiWatchdog = setTimeout(()=>{
    if(!playerReady){
      if(modeIs('auto') && !autoProxy){ autoProxy = true; toast('Switching to the compatibility player…'); loadVideoInPlayer(currentVideoId || videoId, startAt); return; }
      showPlayerFallback("The player didn't start.", "It may be blocked on this network or app. Try the basic player, or open it in YouTube.");
    }
  }, PLAYER_TIMEOUT_MS);
  const myLoad = loadToken;
  ensureYTApi(()=>{
    if(myLoad !== loadToken) return;   // a newer video was requested while the API was loading: it wins
    if(ytPlayer && playerReady){ ytPlayer.loadVideoById({videoId, startSeconds:startAt}); return; }
    if(ytPlayer){ pendingVideo = {videoId, startAt}; return; }   // still starting up
    ensureMount();
    playerReady = false;
    ytPlayer = new YT.Player('ytMount', {
      width:'100%', height:'100%', videoId,
      playerVars:Object.assign({start:Math.floor(startAt), rel:0, playsinline:1, enablejsapi:1},
        /^https?:/.test(location.origin) ? {origin:location.origin} : {}),
      events:{
        onReady:(e)=>{
          if(e?.target&&e.target!==ytPlayer)return;
          playerReady = true; clearTimeout(apiWatchdog); hidePlayerFallback(); startResumePolling();
          if(pendingVideo){ const pv = pendingVideo; pendingVideo = null; ytPlayer.loadVideoById({videoId:pv.videoId, startSeconds:pv.startAt}); }
          else tryPlay();
        },
        onAutoplayBlocked:e=>{if(!e?.target||e.target===ytPlayer)playBlocked(loadToken);},
        onStateChange:onPlayerStateChange,
        onError:onPlayerError
      }
    });
  });
}

// Switching lessons keeps unsaved typing attached to its original video in this tab.
const drafts=new Map();
function saveComposerDraft(){
  if(!currentVideoId) return;
  if(noteInputEl.value || pendingImgs.length) drafts.set(currentVideoId,{text:noteInputEl.value,ts:pendingNoteTs,imgs:pendingImgs});
  else drafts.delete(currentVideoId);
}
function restoreComposerDraft(id){
  const draft=drafts.get(id);
  noteInputEl.value=draft?.text||'';
  noteInputEl.style.height='';
  pendingNoteTs=draft?.ts??null;
  pendingImgs=draft?.imgs||[];
  renderPendingImgs(); refreshTsChip();
}
function openPlayer(videoId, atOverride, courseId, autoplay=false){
  const v = DB.videos[videoId];
  if(!v) return;
  segClose(); lastT = 0; firedPause = null;
  if(currentVideoId===videoId) saveComposerDraft();
  if(currentVideoId!==videoId){
    if(editDraft) cancelEditNote(true);
    if(currentVideoId) saveResumePosition();
    saveComposerDraft();
  }
  lessonFlow.begin(videoId,courseId);
  wantPlay=autoplay;
  currentVideoId = videoId;
  adventures?.player(videoId);
  byId('page-player').classList.add('has-media');
  byId('btnOpenYT').hidden = !!v.local;
  byId('playerHost').scrollTop=0;
  document.querySelector('.pl-scroll').scrollTop=0;
  document.querySelector('[data-ptab="notes"]').click();
  v.seen = true;
  if(!DB.history.includes(videoId)) DB.history.unshift(videoId);
  else { DB.history.splice(DB.history.indexOf(videoId),1); DB.history.unshift(videoId); }
  DB.history = DB.history.slice(0,300);
  DB.historyAt[videoId] = Date.now();
  saveNow();

  document.getElementById('playerTitle').textContent = v.title;
  const course=lessonFlow.course();
  document.getElementById('playerChannel').textContent = course?
    'Lesson '+(course.vids.indexOf(videoId)+1)+' of '+course.vids.length+' · '+course.name:v.channelTitle || '';
  document.getElementById('miniTitle').textContent = v.title;
  document.getElementById('playerTitle').classList.remove('open');
  restoreComposerDraft(videoId);
  dockClosed = false;
  updatePlayerToggleStates();
  renderCheckpoints();
  renderNotes();

  let startAt = (DB.resume[videoId] && DB.resume[videoId].seconds) || 0;
  if(typeof atOverride === 'number' && atOverride >= 0) startAt = atOverride;
  // Only restart a completed lesson for a deliberate course replay.
  // Storage, history and relinked files retain the saved position.
  else if(autoplay && course && DB.completed.includes(videoId)) startAt=0;
  else if(startAt > 10 && DB.settings.rewind !== false){
    const idle = Date.now() - (Date.parse(DB.resume[videoId].updatedAt) || 0);
    if(idle > 15 * 60000) startAt = Math.max(0, startAt - 7);   // pick up a few seconds earlier to regain context
  }
  const dur=DB.resume[videoId]?.dur;
  byId('playerProgressFill').style.width=(dur?Math.min(100,100*startAt/dur):0)+'%';
  updateLoopBtn(); renderWatchLog();
  goToPage('page-player');
  hidePlayerFallback();
  loadVideoInPlayer(videoId, startAt);
}
// Capacitor handles native PiP. The in-app player also works in a browser.
const nativePip=window.Capacitor?.Plugins?.StudyTubePiP;
let pipAvailable=false, pipPlaying=false;
function pipControls(){
  byId('setPipRow').style.display = pipAvailable ? '' : 'none';
  byId('btnPip').hidden=!pipAvailable || DB.settings.pip===false || (basicMode&&!DB.videos[currentVideoId]?.local);
}
async function setupPip(){
  if(!nativePip) return;
  try{
    pipAvailable=!!(await nativePip.available()).supported;
    pipControls();
    pipReport(pl()?.getPlayerState?.()===1);
    byId('btnPip').onclick=async()=>{
      if(!pipPlaying){ toast('Start playing the video first'); return; }
      try{ if((await nativePip.enter()).entered) return; }catch{}
      toast('Check picture-in-picture permission in Android settings');
    };
  }catch{ pipAvailable=false; pipControls(); }
}
function pipReport(playing){
  pipPlaying=!!(DB.settings.pip!==false && currentVideoId && !dockClosed && playing);
  pipControls();
  if(pipAvailable) nativePip.report({playing:pipPlaying}).catch(()=>{});
}
window.__stPip=active=>{
  document.body.classList.toggle('pip',!!active);
  if(!active){ updateDockMode(); requestAnimationFrame(layoutDock); }
};
function onPlayerStateChange(e){
  if(!ytPlayer || !currentVideoId || dockClosed || (e.target&&e.target!==ytPlayer))return;
  // The iframe is reused across lessons. Ignore a trailing state from the
  // previous video before the new one has actually started.
  let id;
  try{id=ytPlayer.getVideoData?.()?.video_id;}catch{}
  if(id && id!==currentVideoId)return;
  if(e.data===1){
    if(lessonFlow.active()){
      try{ytPlayer.pauseVideo();}catch{}
      return;
    }
    startedToken=loadToken;wantPlay=false;startResumePolling();applyRate();
  }
  if(e.data===0 && !ytPlayer.__local && startedToken!==loadToken)return;
  updateMiniPlayIcon(e.data);
  pipReport(e.data===1);
  if(e.data===2 || e.data===0){ queueProgress(); saveResumePosition(); segClose(); scheduleSync(6000); }
  if(e.data!==0)return;
  const loop=DB.loops[currentVideoId];
  if(loop?.b!=null&&!lessonFlow.active()){
    try{ytPlayer.seekTo(loop.a,true);ytPlayer.playVideo();}catch{}
    return;
  }
  if(!DB.completed.includes(currentVideoId))DB.completed.push(currentVideoId);
  updatePlayerToggleStates();saveNow();
  lessonFlow.finish();
}
function startResumePolling(){
  clearInterval(resumePollTimer);
  resumePollTimer = setInterval(saveResumePosition, 4000);
}
function saveResumePosition(){
  if(!ytPlayer || !currentVideoId || dockClosed || typeof ytPlayer.getCurrentTime !== 'function') return;
  try{
    if(!ytPlayer.__local && startedToken!==loadToken)return;
    if(ytPlayer.getPlayerState){ const ps = ytPlayer.getPlayerState(); if(ps === 5 || ps === -1) return; }
    const t = ytPlayer.getCurrentTime();
    const dur = ytPlayer.getDuration() || 1;
    if(!Number.isFinite(t) || (dur<=1 && t===0)) return;
    const last=DB.resume[currentVideoId];
    if(last && last.seconds===t && last.dur===Math.round(dur)) return;
    DB.resume[currentVideoId] = {seconds:t, updatedAt:new Date().toISOString()};
    if(dur > 1) DB.resume[currentVideoId].dur = Math.round(dur);
    document.getElementById('playerProgressFill').style.width = Math.min(100,(t/dur)*100)+'%';
    if(dur>1 && t/dur > 0.92 && !DB.completed.includes(currentVideoId)){
      DB.completed.push(currentVideoId); updatePlayerToggleStates();
    }
    save(true);
  }catch(e){/* player not ready */}
}
document.getElementById('btnOpenYT').addEventListener('click', ()=>{
  if(currentVideoId && !DB.videos[currentVideoId]?.local) window.open(videoLink(currentVideoId),'_blank','noopener');
});
document.getElementById('btnFav').addEventListener('click', ()=>{
  if(!currentVideoId) return;
  toggleListMembership('favorites', currentVideoId); updatePlayerToggleStates();
});
document.getElementById('btnLater').addEventListener('click', ()=>{
  if(!currentVideoId) return;
  toggleListMembership('watchLater', currentVideoId); updatePlayerToggleStates();
});
document.getElementById('btnDone').addEventListener('click', ()=>{
  if(!currentVideoId) return;
  if(lessonFlow.active())return;
  lessonFlow.resolve();
  // Reaching 92% may already have checked this lesson off. Finishing it
  // explicitly still advances exactly once, without toggling it back off.
  if(lessonFlow.enabled()){
    if(!DB.completed.includes(currentVideoId))DB.completed.push(currentVideoId);
    saveNow();lessonFlow.finish();
    return;
  }
  const i = DB.completed.indexOf(currentVideoId);
  if(i>=0) DB.completed.splice(i,1); else DB.completed.push(currentVideoId);
  saveNow(); updatePlayerToggleStates();
  if(i<0)lessonFlow.finish();
});
function updatePlayerToggleStates(){
  if(!currentVideoId) return;
  document.getElementById('btnFav').classList.toggle('on', DB.favorites.includes(currentVideoId));
  document.getElementById('btnLater').classList.toggle('on', DB.watchLater.includes(currentVideoId));
  const done=byId('btnDone'),finish=lessonFlow.enabled();
  done.classList.toggle('on',DB.completed.includes(currentVideoId));
  done.classList.toggle('finish-lesson',finish);
  done.title=finish?'Finish lesson':DB.completed.includes(currentVideoId)?'Mark unfinished':'Mark done';
  done.setAttribute('aria-label',done.title);
  done.querySelector('.lbl').textContent=finish?'Finish':'Done';
  ['btnDone','btnFav','btnLater'].forEach(id=>byId(id).setAttribute('aria-pressed',String(byId(id).classList.contains('on'))));
  if(finish)done.removeAttribute('aria-pressed');
}

/* Checkpoints */
document.getElementById('btnAddCheckpoint').addEventListener('click', ()=>{
  if(!currentVideoId) return;
  if(!ytPlayer || !playerReady){ toast('Timestamps need the standard player'); return; }
  const t = ytPlayer.getCurrentTime ? ytPlayer.getCurrentTime() : 0;
  if(!DB.checkpoints[currentVideoId]) DB.checkpoints[currentVideoId] = [];
  DB.checkpoints[currentVideoId].push({id:uid(), label:fmtSecs(t), seconds:t});
  saveNow(); renderCheckpoints(); toast('Checkpoint added at '+fmtSecs(t));
});
function renderCheckpoints(){
  const el = document.getElementById('checkpointList');
  const cps = (currentVideoId && DB.checkpoints[currentVideoId]) || [];
  updatePlayerCounts();
  renderWatchLog();
  if(cps.length===0){ el.innerHTML = '<div class="pl-empty">No checkpoints yet.<br>Use the pin button to bookmark a moment.</div>'; return; }
  el.innerHTML = cps.map(c=>`<div class="checkpoint-row"><span>${icon('map-pin')} ${escapeHtml(c.label)}${c.pause?' <small style="color:#fb923c">pauses here</small>':''}</span><span class="mini-btns"><button data-pause="${c.id}" class="${c.pause?'on':''}" title="Pause the video here to reflect" aria-label="Pause here">${icon('pause')}</button><button data-jump="${c.seconds}">Jump</button><button data-del="${c.id}" aria-label="Delete checkpoint">${icon('x')}</button></span></div>`).join('');
  el.querySelectorAll('[data-pause]').forEach(b=>b.addEventListener('click', ()=>{
    const c = DB.checkpoints[currentVideoId].find(x=>x.id===b.dataset.pause);
    if(c){ c.pause = !c.pause; if(!c.pause) delete c.pause; saveNow(); renderCheckpoints(); toast(c.pause ? 'The video will pause here' : 'Pause point removed'); }
  }));
  el.querySelectorAll('[data-jump]').forEach(b=>b.addEventListener('click', ()=>{ if(ytPlayer && ytPlayer.seekTo) ytPlayer.seekTo(parseFloat(b.dataset.jump), true); }));
  el.querySelectorAll('[data-del]').forEach(b=>b.addEventListener('click', ()=>{
    if(!confirm('Delete this checkpoint?')) return;
    DB.checkpoints[currentVideoId] = DB.checkpoints[currentVideoId].filter(c=>c.id!==b.dataset.del);
    saveNow(); renderCheckpoints();
  }));
}

/* Notes */
document.getElementById('noteAddBtn').addEventListener('click', ()=>{
  const ta = document.getElementById('noteInput');
  const text = ta.value.trim();
  if((!text && !pendingImgs.length) || !currentVideoId) return;
  const t = pendingNoteTs !== null ? pendingNoteTs : curTime();
  if(!DB.notes[currentVideoId]) DB.notes[currentVideoId] = [];
  drafts.delete(currentVideoId);
  DB.notes[currentVideoId].push({id:uid(), text, ts:t, pinned:false, createdAt:new Date().toISOString(), ...(pendingImgs.length ? {imgs:pendingImgs.slice()} : {})});
  pendingImgs = []; renderPendingImgs();
  ta.value=''; ta.style.height=''; pendingNoteTs = null; refreshTsChip();
  saveNow(); renderNotes();
  const sc = document.querySelector('#page-player .pl-scroll'); if(sc) sc.scrollTop = 0;
});
function renderNotes(){
  const el = document.getElementById('noteList');
  const notes = (currentVideoId && DB.notes[currentVideoId]) || [];
  updatePlayerCounts();
  if(notes.length===0){ el.innerHTML = '<div class="pl-empty">Start typing below to save a note at the current video time.</div>'; return; }
  el.innerHTML = notes.slice().reverse().map(n=>(editDraft && editDraft.id === n.id && editDraft.vid === currentVideoId) ? noteEditHtml(n) : `
    <div class="note-item" data-nid="${n.id}">
      <div class="n-head"><button class="n-ts" data-jump="${n.ts}">${fmtSecs(n.ts)}</button><span style="font-size:10px;color:var(--text-3);">${timeAgo(n.createdAt)}</span></div>
      ${noteBodyHtml(currentVideoId,n)}
      <div class="n-actions">
        <button data-pin="${n.id}" aria-pressed="${!!n.pinned}">${icon('pin')} ${n.pinned?'Pinned':'Pin'}</button>
        <button data-edit="${n.id}">${icon('pencil')} Edit</button>
        ${n.ink?`<button data-inkedit="${n.id}">${icon('pen-line')} Ink</button>`:''}
        <button data-link="${n.ts}">${icon('link-2')} Link</button>
        <button data-del="${n.id}" aria-label="Delete note" title="Delete note">${icon('trash-2')}</button>
      </div>
    </div>`).join('');
  el.querySelectorAll('[data-link]').forEach(b=>b.addEventListener('click', ()=>{
    const u = deepLinkFor(currentVideoId, parseFloat(b.dataset.link));
    (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(()=>toast('App link copied. It opens this moment.'), ()=>prompt('Copy this link', u));
  }));
  paintInkThumbs(el); wireNoteEdit(el);
  el.querySelectorAll('[data-inkedit]').forEach(b=>b.addEventListener('click', ()=>openInk(b.dataset.inkedit)));
  el.querySelectorAll('[data-jump]').forEach(b=>b.addEventListener('click', ()=>{ if(ytPlayer && ytPlayer.seekTo) ytPlayer.seekTo(parseFloat(b.dataset.jump), true); }));
  el.querySelectorAll('[data-pin]').forEach(b=>b.addEventListener('click', ()=>{
    const n = DB.notes[currentVideoId].find(x=>x.id===b.dataset.pin);
    if(n){ n.pinned = !n.pinned; saveNow(); renderNotes(); }
  }));
  el.querySelectorAll('[data-del]').forEach(b=>b.addEventListener('click', ()=>{
    if(!confirm('Delete this note?')) return;
    DB.notes[currentVideoId] = DB.notes[currentVideoId].filter(x=>x.id!==b.dataset.del);
    imgGc(); saveNow(); renderNotes();
  }));
}

/* Category sheet */
document.getElementById('btnCategorize').addEventListener('click', ()=>{
  if(!currentVideoId) return;
  const picker = document.getElementById('categoryPicker');
  const names = Object.keys(DB.categories);
  picker.innerHTML = names.length? names.map(name=>{
    const inCat = DB.categories[name].includes(currentVideoId);
    return `<button class="category-pill" data-cat="${escapeHtml(name)}" style="${inCat?'border-color:var(--cyan);color:var(--cyan);':''}">${inCat?'✓ ':''}${escapeHtml(name)}</button>`;
  }).join('') : '<p style="font-size:11.5px;color:var(--text-3);">No categories yet — create one below.</p>';
  picker.querySelectorAll('[data-cat]').forEach(p=>p.addEventListener('click', ()=>{
    const cat = p.dataset.cat;
    const arr = DB.categories[cat];
    const i = arr.indexOf(currentVideoId);
    if(i>=0) arr.splice(i,1); else arr.push(currentVideoId);
    saveNow();
    document.getElementById('btnCategorize').click();
  }));
  openSheet('sheetCategory');
});
document.getElementById('newCategoryBtn').addEventListener('click', ()=>{
  const input = document.getElementById('newCategoryInput');
  const name = input.value.trim();
  if(!name || !currentVideoId) return;
  if(!Object.hasOwn(DB.categories,name)) Object.defineProperty(DB.categories,name,{value:[],enumerable:true,configurable:true,writable:true});
  if(!DB.categories[name].includes(currentVideoId)) DB.categories[name].push(currentVideoId);
  input.value='';
  saveNow();
  closeSheet('sheetCategory');
  toast('Added to '+name);
});

/* ============================================================
   LIBRARY PAGE
============================================================ */
let libTab = 'history';
document.querySelectorAll('#libTabs .tab-chip').forEach(chip=>{
  chip.addEventListener('click', ()=>{
    document.querySelectorAll('#libTabs .tab-chip').forEach(c=>c.classList.remove('active'));
    chip.classList.add('active');
    libTab = chip.dataset.lib; byId('page-library').scrollTop=0;
    renderLibrary();
  });
});
function renderLibrary(){
  renderLibraryInner();
  updateNavigation();
  const items=byId('libraryContent');
  paintInkThumbs(items);
  items.dataset.section=libTab;
  items.querySelectorAll('[data-course],.n-tsl').forEach(el=>{el.tabIndex=0; el.setAttribute('role','button');});
  byId('libClearTabBtn').hidden=['progress','review','courses','matrix','stats'].includes(libTab);
  byId('libClearTabBtn').textContent=libTab==='pinned'?'Unpin all notes':'Clear this tab';
  const tabs=byId('libTabs');
  tabs.querySelectorAll('button').forEach(b=>{
    selectButton(b,b.dataset.lib===libTab);
    if(b.dataset.lib===libTab && tabs.clientWidth){
      const delta=b.getBoundingClientRect().left-tabs.getBoundingClientRect().left;
      if(delta<0 || delta+b.offsetWidth>tabs.clientWidth) tabs.scrollLeft+=delta-(tabs.clientWidth-b.offsetWidth)/2;
    }
  });
  items.querySelectorAll('.heatmap [title]').forEach(cell=>{
    cell.onclick=()=>toast(cell.title);
  });
}
function renderLibraryInner(){
  const el = document.getElementById('libraryContent');
  if(libTab==='progress'){ renderProgressTab(el); return; }
  if(libTab==='review'){ renderReviewTab(el); return; }
  if(libTab==='courses'){ renderCoursesTab(el); return; }
  if(libTab==='matrix'){ renderMatrixTab(el); return; }
  if(libTab==='stats'){ renderStatsTab(el); return; }
  let ids = [];
  if(libTab==='history') ids = DB.history;
  else if(libTab==='favorites') ids = DB.favorites;
  else if(libTab==='later') ids = DB.watchLater;
  else if(libTab==='completed') ids = DB.completed;
  else if(libTab==='pinned') ids = Object.keys(DB.notes).filter(vid=> DB.notes[vid].some(n=>n.pinned));

  if(libTab==='categories'){
    const names = Object.keys(DB.categories);
    if(names.length===0){
      el.innerHTML = '<div class="empty-state"><div class="ei">'+icon('tag')+'</div><div class="et">No categories yet</div><div class="es">Create categories from the Player page to organize videos by topic.</div></div>';
      return;
    }
    el.innerHTML = names.map(name=>{
      const vids = DB.categories[name].filter(v=>DB.videos[v]);
      return `<div class="section-title" style="margin-top:16px;">${escapeHtml(name)} <span class="badge">${vids.length}</span></div>` +
        (vids.length? vids.map(v=>videoCardHtml(DB.videos[v])).join('') : '<p style="font-size:11px;color:var(--text-3);">Empty</p>');
    }).join('');
    attachVideoCardEvents(el);
    return;
  }

  if(libTab==='notes'){
    const videoIdsWithNotes = Object.keys(DB.notes).filter(vid=> DB.notes[vid].length>0 && DB.videos[vid]);
    if(videoIdsWithNotes.length===0){
      el.innerHTML = '<div class="empty-state"><div class="ei">'+icon('notebook-text')+'</div><div class="et">No notes yet</div><div class="es">Notes you take while watching are grouped by video here.</div></div>';
      return;
    }
    el.innerHTML = videoIdsWithNotes.map(vid=>{
      const v = DB.videos[vid];
      const notes = DB.notes[vid];
      return `<div class="card" style="margin-bottom:12px;">
        <div class="row-between" style="margin-bottom:8px;"><div class="t" style="font-size:12.5px;font-weight:700;">${escapeHtml(v.title)}</div><span class="badge">${notes.length}</span></div>
        ${notes.map(n=>`<div class="note-item" style="margin-bottom:6px;"><div class="n-head"><button class="n-ts n-tsl" data-vid="${vid}" data-sec="${n.ts}">${fmtSecs(n.ts)}</button></div>${noteBodyHtml(vid,n)}</div>`).join('')}
        <button class="btn sm block" style="margin-top:6px;" data-open="${vid}">Open video</button>
      </div>`;
    }).join('');
    el.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click', ()=>openPlayer(b.dataset.open)));
    return;
  }

  const validIds = ids.filter(vid=>DB.videos[vid]);
  if(validIds.length===0){
    const labels = {history:'No watch history yet', favorites:'No favorites yet', later:'Watch Later is empty', completed:'Nothing completed yet', pinned:'No pinned notes yet'};
    el.innerHTML = `<div class="empty-state"><div class="ei">${icon('folder-open')}</div><div class="et">${labels[libTab]||'Empty'}</div><div class="es">Videos you interact with will show up in this tab.</div></div>`;
    return;
  }
  if(libTab==='pinned'){
    el.innerHTML = validIds.map(vid=>{
      const v = DB.videos[vid];
      const pinned = DB.notes[vid].filter(n=>n.pinned);
      return `<div class="card" style="margin-bottom:12px;"><div class="t" style="font-size:12.5px;font-weight:700;margin-bottom:8px;">${escapeHtml(v.title)}</div>` +
        pinned.map(n=>`<div class="note-item"><div class="n-head"><button class="n-ts n-tsl" data-vid="${vid}" data-sec="${n.ts}">${fmtSecs(n.ts)}</button></div>${noteBodyHtml(vid,n)}</div>`).join('') +
        `<button class="btn sm block" style="margin-top:6px;" data-open="${vid}">Open video</button></div>`;
    }).join('');
    el.querySelectorAll('[data-open]').forEach(b=>b.addEventListener('click', ()=>openPlayer(b.dataset.open)));
    return;
  }
  el.innerHTML = validIds.map(vid=>videoCardHtml(DB.videos[vid])).join('');
  attachVideoCardEvents(el);
}

// Stop timers, drafts and delayed media callbacks from writing into a new library.
function resetPlayback(){
  lessonFlow?.clear();wantPlay=false;
  clearTimeout(saveTimer); saveTimer=null; clearTimeout(apiWatchdog); clearInterval(resumePollTimer);
  ++loadToken;
  currentVideoId=null; pendingVideo=null; playerReady=false; seg=null; lastT=0;
  pipReport(false);
  try{ ytPlayer?.destroy?.(); }catch{}
  ytPlayer=null; teardownLocal(); hidePlayerFallback();
  dockClosed=true; miniForced=false; updateDockMode();
  drafts.clear(); editDraft=null; pendingNoteTs=null; pausedByTyping=false;
  phonePlayer.stop();byId('page-player').classList.remove('has-media');
  restoreComposerDraft(null);
  byId('playerTitle').textContent=''; byId('playerChannel').textContent='';
  byId('miniTitle').textContent='';
  byId('playerProgressFill').style.width='0%';
  renderNotes(); renderCheckpoints();
}

/* Library clear/export */
document.getElementById('libClearTabBtn').addEventListener('click', ()=>{
  if(['progress','review','courses','matrix','stats'].includes(libTab)){ toast('Nothing to clear in this tab'); return; }
  if(libTab==='pinned'){
    if(!confirm('Unpin all notes? The notes themselves will stay in your library.')) return;
    for(const notes of Object.values(DB.notes)) for(const n of notes) n.pinned=false;
    saveNow(); renderLibrary(); renderNotes(); toast('Notes unpinned'); return;
  }
  if(!confirm('Clear all items in "'+libTab+'"? This cannot be undone.')) return;
  if(libTab==='history'){ DB.history = []; DB.historyAt = {}; }
  else if(libTab==='favorites') DB.favorites = [];
  else if(libTab==='later') DB.watchLater = [];
  else if(libTab==='completed') DB.completed = [];
  else if(libTab==='notes'){ DB.notes = {}; DB.reviews={}; editDraft=null; renderNotes(); }
  else if(libTab==='categories') DB.categories = {};
  saveNow(); renderLibrary(); updatePlayerToggleStates(); renderHome(); toast('Cleared');
});
document.getElementById('libClearEmptyBtn').addEventListener('click', ()=>{
  Object.keys(DB.notes).forEach(vid=>{ if(DB.notes[vid].length===0) delete DB.notes[vid]; });
  Object.keys(DB.categories).forEach(name=>{ if(DB.categories[name].length===0) delete DB.categories[name]; });
  DB.history = DB.history.filter(v=>DB.videos[v]);
  DB.favorites = DB.favorites.filter(v=>DB.videos[v]);
  DB.watchLater = DB.watchLater.filter(v=>DB.videos[v]);
  DB.completed = DB.completed.filter(v=>DB.videos[v]);
  saveNow(); renderLibrary(); toast('Cleaned up empty entries');
});
document.getElementById('libClearAllBtn').addEventListener('click', ()=>{
  if(!confirm('Erase ALL library data (history, favorites, notes, everything)? This cannot be undone.' + (SYNC.key ? '\n\nSync is on, so this will also erase it on your other devices.' : ''))) return;
  resetPlayback();
  DB.history=[]; DB.historyAt={}; DB.favorites=[]; DB.watchLater=[]; DB.completed=[]; DB.notes={}; DB.checkpoints={}; DB.categories={}; DB.resume={}; DB.reviews={}; DB.courses={}; DB.sessions={}; DB.activity={}; DB.matrix={}; DB.loops={}; DB.reviewDays={}; DB.awards={}; DB.goalDays={}; DB.isles={}; DB.robots={}; delete DB.settings.storyCourse;
  saveNow(); renderLibrary(); renderHome(); toast('Library erased');
});

/* ============================================================
   CHANNELS PAGE
============================================================ */
function renderChannels(){
  feedStatus();
  byId('channelSummary').textContent = DB.channels.length ? DB.channels.length+' followed' : '';
  const el = document.getElementById('channelList');
  if(DB.channels.length===0){
    el.innerHTML = emptyState('radio','Your channels will appear here','Add a channel by its handle, link or ID to follow new uploads.','Add channel','add-channel');
    return;
  }
  el.innerHTML = DB.channels.map(ch=>{
    const count = Object.values(DB.videos).filter(v=>v.channelId===ch.channelId&&!v.single).length;
    const initial = (ch.title||'?').charAt(0).toUpperCase();
    return `<div class="channel-card" data-cid="${escapeHtml(ch.id)}">
      <button class="channel-main" data-channel="${escapeHtml(ch.id)}"><span class="av">${escapeHtml(initial)}</span>
      <span class="info">
        <span class="n">${escapeHtml(ch.title||'Unnamed channel')}</span>
        <span class="s">${count} video${count===1?"":"s"} · ${ch.lastChecked?'updated '+timeAgo(ch.lastChecked):'never updated'}</span>
        ${ch.lastError?'<span class="feed-error">'+escapeHtml(ch.lastError)+'</span>':''}
      </span></button>
      <button class="icon-btn feed-retry" data-retry="${escapeHtml(ch.id)}" aria-label="${ch.lastError?'Retry':'Refresh'} ${escapeHtml(ch.title)}" ${feedJobs.has(ch)?'disabled':''}>${icon('refresh-cw')}${ch.lastError?'<span>Retry</span>':''}</button>
      <button class="icon-btn" data-remove="${escapeHtml(ch.id)}"  aria-label="Remove channel" title="Remove channel">${icon('trash-2')}</button>
    </div>`; }).join('');
  el.querySelectorAll('[data-retry]').forEach(b=>b.onclick=()=>{
    const ch=DB.channels.find(c=>c.id===b.dataset.retry); if(ch) refreshChannelGroup([ch],true);
  });
  el.querySelectorAll('[data-channel]').forEach(b=>b.onclick=()=>{
    const ch=DB.channels.find(c=>c.id===b.dataset.channel); if(ch) showChannel(ch);
  });
  el.querySelectorAll('[data-remove]').forEach(b=>b.addEventListener('click', (e)=>{
    e.stopPropagation();
    if(!confirm('Remove this channel? Its videos will remain in your library.')) return;
    DB.channels = DB.channels.filter(c=>c.id!==b.dataset.remove);
    saveNow(); renderChannels(); renderHome();
  }));
}

/* Add channel sheet */

document.getElementById('addChannelBtn').addEventListener('click', ()=>openSheet('sheetAddChannel'));
document.getElementById('qaAdd').addEventListener('click', ()=>openSheet('sheetAddChannel'));

function parseChannelInputs(raw){
  const seen = new Set(), out = [];
  raw.replace(/&amp;/gi,'&').split(/[\n,;]+/).forEach(line=>{
    line = line.trim(); if(!line) return;
    const parts = line.split(/\s+/).filter(Boolean);
    const looksLike = p => /^(@|https?:\/\/|www\.|m\.youtube\.com|youtube\.com|youtu\.be)/i.test(p) || /^UC[\w-]{22}$/.test(p);
    (parts.length > 1 && parts.every(looksLike) ? parts : [line]).forEach(t=>{
      const norm=normalizeChannelInput(t);
      const k=norm?.handle?'@'+norm.handle.toLowerCase():norm?.url||t;
      if(!seen.has(k)){seen.add(k);out.push(t);}
    });
  });
  return out.slice(0, 60);
}
function subscribe(raw,result){
  const channelId=result.channelId;
  const old=DB.channels.find(c=>c.channelId===channelId);
  const channel=old||{id:uid(), channelId, title:result.channelTitle||normalizeChannelInput(raw)?.handle||channelId,
    handle:normalizeChannelInput(raw)?.url||raw, addedAt:new Date().toISOString(), lastChecked:null, lastError:null};
  if(!old)DB.channels.push(channel);
  if(result.videos?.length && !(old?.lastChecked && old.savedAsOf && result.saved && result.asOf===old.savedAsOf)){
    mergeUploads(channel,result);
  }
  saveNow();
  return {status:old?'dup':'added',title:channel.title,channel,refresh:!!result.saved||!result.videos?.length};
}
async function addOneChannel(raw){
  const library=DB;
  const found=await lookupChannel(raw,{allowSnapshot:true});
  if(DB!==library) throw new Error('The library changed. Try again.');
  return subscribe(raw,found);
}
byId('channelFileBtn').onclick=()=>byId('channelFile').click();
byId('channelFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';
  if(!file || addBusy)return;
  const msg=byId('channelResolveStatus');
  try{
    if(file.size>4*1024*1024) throw new Error('Large file');
    const result=feeds.parseFile(await file.text(),parseChannelFeed);
    if(!confirm('Add '+result.videos.length+' saved video links from '+result.channelTitle+'? Your notes and progress will be kept.'))return;
    const {channel}=subscribe(result.channelId,{...result,saved:true});
    msg.textContent=''; closeSheet('sheetAddChannel');
    renderChannels();renderHome();showChannel(channel);
  }catch{msg.textContent='Choose a YouTube Atom XML feed or a StudyTube channel JSON file under 4 MB.';}
};

// A saved list never adds a subscription until the user chooses it.
function paintSavedChannels(){
  const list=byId('savedChannels'),input=byId('channelInput');
  list.hidden=!!input.value.trim();
  if(list.hidden)return;
  list.replaceChildren();
  for(const bundle of bundledLists){
    if(!feeds.valid(bundle?.channelId))continue;
    const result=savedFeed({id:bundle.channelId});
    if(!result)continue;
    const stored=DB.channels.find(c=>c.channelId===bundle.channelId);
    const b=document.createElement('button');
    b.type='button';b.className='saved-playlist channel-choice';
    b.dataset.savedChannel=bundle.channelId;
    b.innerHTML='<span class="tile-icon lavender">'+icon('radio')+'</span><span><b>'+escapeHtml(result.channelTitle)+
      '</b><small>'+(stored?'Following · Open videos':result.videos.length+' video links · '+escapeHtml(result.asOf||'Saved list'))+
      '</small></span>'+icon(stored?'chevron-right':'plus');
    b.onclick=()=>{
      if(addBusy)return;
      if(stored){closeSheet('sheetAddChannel');showChannel(stored);return;}
      input.value=bundle.handle?'@'+bundle.handle:bundle.channelId;
      byId('channelSubmitBtn').click();
    };
    list.appendChild(b);
  }
  list.hidden=!list.childElementCount;
}
byId('channelInput').addEventListener('input',paintSavedChannels);
let addBusy = false;
document.getElementById('channelSubmitBtn').addEventListener('click', async ()=>{
  if(addBusy) return;
  const input = document.getElementById('channelInput');
  const statusEl = document.getElementById('channelResolveStatus');
  const items = parseChannelInputs(input.value);
  if(!items.length){ statusEl.textContent = 'Enter a channel URL, handle, or ID. You can paste several, one per line.'; return; }
  addBusy = true;input.readOnly=true;input.blur();byId('savedChannels').hidden=true;
  const btn = document.getElementById('channelSubmitBtn'); btn.disabled = true;
  const results = new Array(items.length);
  let done = 0, next = 0;
  const lineHtml = (r, raw)=>{
    if(!r) return '';
    if(r.status==='added') return 'Added '+escapeHtml(r.title);
    if(r.status==='dup') return 'Already following '+escapeHtml(r.title);
    return (items.length>1?escapeHtml(raw.slice(0,48))+' · ':'')+escapeHtml(r.message);
  };
  const paint = ()=>{
    const head = '<span class="spinner" style="display:inline-block;vertical-align:middle;margin-right:6px;"></span>' + (items.length>1 ? 'Finding ' + Math.min(done+1, items.length) + ' of ' + items.length + '…' : 'Finding this channel and its videos…');
    statusEl.innerHTML = head + (items.length>1 ? '<br>' + results.map((r,i)=>lineHtml(r, items[i])).filter(Boolean).join('<br>') : '');
  };
  paint();
  const worker = async ()=>{
    while(next < items.length){
      const i = next++;
      try{ results[i] = await addOneChannel(items[i]); }
      catch(e){ results[i] = {status:'error', message:(e && e.message) ? e.message.replace(/\s+/g,' ').slice(0,160) : 'Could not add this one'}; }
      done++; paint();
    }
  };
  await Promise.all(Array.from({length:Math.min(3, items.length)}, worker));
  addBusy = false; btn.disabled = false; input.readOnly=false;
  const added = results.filter(r=>r.status==='added').length;
  const failed = items.filter((_,i)=>results[i].status==='error');
  renderChannels();
  const resolved=results.filter(r=>r.channel);
  if(resolved.length){
    renderHome();
    const pending=[...new Set(resolved.filter(r=>r.refresh).map(r=>r.channel))];
    if(pending.length)refreshChannelGroup(pending,false);
  }
  if(!failed.length){
    const stillOpen=byId('sheetAddChannel').classList.contains('open');
    input.value='';statusEl.textContent=''; closeSheet('sheetAddChannel');
    if(!stillOpen){toast(added+' new channels added');return;}
    if(items.length===1)showChannel(results[0].channel);
    else {goToPage('page-channels');toast(added+' new · '+(resolved.length-added)+' already followed');}
  }else{
    input.value=failed.join('\n');
    statusEl.innerHTML=results.map((r,i)=>lineHtml(r,items[i])).filter(Boolean).join('<br>');
    if(added)toast(added+' added · '+failed.length+' to retry');
  }

});

/* ============================================================
   SETTINGS / BACKUP
============================================================ */
byId('saveExport').addEventListener('click',exportBackup);
byId('hideWarning').addEventListener('click',()=>{byId('saveWarning').hidden=true;});
function exportBackup(){
  downloadBlob('studytube-backup-'+new Date().toISOString().slice(0,10)+'.json', JSON.stringify(Object.assign({}, DB, {_images:IMG}),null,2), 'application/json');
  toast('Backup exported');
}
document.getElementById('exportBackupBtn').addEventListener('click', exportBackup);
document.getElementById('settingsExportBtn').addEventListener('click', exportBackup);
document.getElementById('settingsImportBtn').addEventListener('click', ()=>document.getElementById('importFile').click());
document.getElementById('importFile').addEventListener('change', (e)=>{
  const file = e.target.files[0];
  if(!file) return;
  e.target.value='';
  const reader = new FileReader();
  reader.onerror=()=>toast('Could not read the file');
  reader.onload = ()=>{
    try{
      const incoming = JSON.parse(reader.result);
      if(!incoming || !Array.isArray(incoming.channels) || !incoming.videos || Array.isArray(incoming.videos) || typeof incoming.videos!=='object' || !incoming.settings || !incoming.notes || !Array.isArray(incoming.history)) throw new Error('Invalid backup');
      const obj=x=>!!x && typeof x==='object' && !Array.isArray(x);
      const next=defaultDB();
      for(const key of Object.keys(next)){
        if(!(key in incoming)) continue;
        if(!(Array.isArray(next[key]) ? Array.isArray(incoming[key]) : obj(incoming[key]))) throw new Error('Invalid section');
        next[key]=incoming[key];
      }
      if(!Object.values(next.notes).every(list=>Array.isArray(list) && list.every(obj)) ||
         !Object.values(next.videos).every(obj) || !next.channels.every(obj) ||
         !Object.values(next.courses).every(c=>obj(c) && Array.isArray(c.vids)) ||
         !Object.values(next.categories).every(Array.isArray) || !Object.values(next.checkpoints).every(Array.isArray)) throw new Error('Invalid records');
      if(!Object.values(next.reviewDays).every(keys=>Array.isArray(keys)&&keys.every(k=>typeof k==='string'))) throw new Error('Invalid review history');
      const count=Object.values(next.notes).reduce((n,list)=>n+list.length,0);
      if(syncBusy){ toast('Wait for sync to finish before importing'); return; }
      if(!confirm('Restore '+Object.keys(next.videos).length+' video'+(Object.keys(next.videos).length===1?'':'s')+' and '+count+' note'+(count===1?'':'s')+'? This replaces your current library and settings.' + (SYNC.key ? ' Changes may sync to your other devices.' : ''))) return;
      const inImgs = incoming._images;
      if(!persistLibrary(next)){ toast('Import stopped. Your current library is unchanged.'); return; }
      resetPlayback();
      if(inImgs && typeof inImgs === 'object') for(const id in inImgs) if(IMG_ID_RE.test(id) && typeof inImgs[id] === 'string' && IMG_URL_RE.test(inImgs[id])){ IMG[id] = inImgs[id]; imgPut(id, inImgs[id]); }
      DB = next;
      for(const [key,r] of Object.entries(DB.reviews)) if(r?.last) recordReview(key,r.last);
      saveNow(); updateProgress(true); applyTheme(); renderAll(); initToolSettings(); renderSyncCard();
      toast('Backup imported');
    }catch(err){ toast('Invalid backup file'); }
  };
  reader.readAsText(file);
});
document.getElementById('wipeAllBtn').addEventListener('click', ()=>{
  if(syncBusy){ toast('Wait for sync to finish before resetting'); return; }
  if(!confirm('Reset this device? Your notes, channel list, progress and preferences will be cleared. Media files and exported backups will remain.')) return;
  if(!confirm('Are you absolutely sure? This cannot be undone.')) return;
  resetPlayback();
  clearTimeout(syncTimer); syncTimer=null; syncDue=0;
  localStorage.removeItem(DB_KEY);
  localStorage.removeItem(SYNC_STORE);
  SYNC = loadSync(); retryCount=0; renderSyncCard();
  DB = loadDB();
  applyTheme(); initToolSettings(); renderAll();
  toast('Library and settings reset');
});

document.getElementById('customProxyInput').addEventListener('change', (e)=>{
  if(syncBusy){e.target.value=DB.settings.customProxy||''; toast('Wait for sync to finish first'); return;}
  DB.settings.customProxy = normalizeRelay(e.target.value); e.target.value = DB.settings.customProxy; saveNow(); toast(DB.settings.customProxy ? 'Relay saved' : 'Relay cleared');
});
document.getElementById('testRelayBtn').addEventListener('click', async ()=>{
  const el = document.getElementById('relayTestResult');
  el.innerHTML = '<span class="spinner" style="display:inline-block;vertical-align:middle;margin-right:6px;"></span>Testing…';
  byId('testRelayBtn').disabled=true;
  const lines = await testRelays();
  byId('testRelayBtn').disabled=false;
  el.innerHTML = lines.map(escapeHtml).join('<br>');
});

/* ============================================================
   GLOBAL CHECK BUTTONS
============================================================ */
document.getElementById('checkNowBtn').addEventListener('click', checkAllChannels);
document.getElementById('checkNowBtn2').addEventListener('click', ()=>{
  const ch=selectedChannel();
  if(!ch)return checkAllChannels();
  refreshChannelGroup([ch],true);renderVideoList();
});

/* ============================================================
   SET UP ANOTHER DEVICE — QR / link transfer (relay + channels)
============================================================ */
const WEB_APP_URL = "https://mikemalachi.github.io/studytube/";
let currentSetupLink = "";

function b64uEncode(bytes){
  let bin = ""; for(let i=0;i<bytes.length;i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function b64uDecode(str){
  str = str.replace(/-/g,"+").replace(/_/g,"/"); while(str.length % 4) str += "=";
  const bin = atob(str); const out = new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) out[i] = bin.charCodeAt(i);
  return out;
}
async function streamBytes(stream, bytes){
  const w = stream.writable.getWriter(); w.write(bytes); w.close();
  return new Uint8Array(await new Response(stream.readable).arrayBuffer());
}
function shortHandle(h){ const m = (h||"").match(/@[\w.-]{2,60}/); return m ? m[0] : ""; }

async function buildSetupCode(){
  const payload = {
    v:1,
    r: customRelayUrl(),
    s: SYNC.key || undefined,
    u: sheetsUrl() || undefined,
    c: DB.channels.map(ch => [ch.channelId, (ch.title||"").slice(0,80), shortHandle(ch.handle)])
  };
  const raw = new TextEncoder().encode(JSON.stringify(payload));
  if(typeof CompressionStream !== "undefined"){
    try{
      const z = await streamBytes(new CompressionStream("deflate-raw"), raw);
      if(z.length < raw.length) return "z." + b64uEncode(z);
    }catch(e){ /* fall through to uncompressed */ }
  }
  return "j." + b64uEncode(raw);
}
async function parseSetupCode(input){
  const m = String(input||"").match(/setup=([A-Za-z0-9_.\-]+)/);
  const code = m ? m[1] : String(input||"").trim();
  const kind = code.slice(0,2), body = code.slice(2);
  if(kind !== "z." && kind !== "j.") throw new Error("not a setup code");
  let bytes = b64uDecode(body);
  if(kind === "z.") bytes = await streamBytes(new DecompressionStream("deflate-raw"), bytes);
  const p = JSON.parse(new TextDecoder().decode(bytes));
  if(!p || p.v !== 1) throw new Error("unsupported version");
  const channels = [];
  for(const row of (Array.isArray(p.c) ? p.c : [])){
    if(Array.isArray(row) && /^UC[\w-]{22}$/.test(row[0])){
      channels.push({channelId:row[0], title:String(row[1]||"").slice(0,120), handle:shortHandle(String(row[2]||""))});
    }
  }
  const relay = (typeof p.r === "string" && p.r.length < 300 && /^https:\/\/[^\s]+\{url\}/.test(p.r)) ? p.r : "";
  const sync = (typeof p.s === "string" && /^[A-Za-z0-9_-]{20,64}$/.test(p.s)) ? p.s : "";
  const syncUrl = (typeof p.u === "string" && SHEETS_URL_RE.test(p.u)) ? p.u : "";
  if(!channels.length && !relay && !sync && !syncUrl) throw new Error("empty setup");
  return {channels, relay, sync, syncUrl};
}
function setupBaseUrl(){
  const web = /^https?:$/.test(location.protocol) && !IS_NATIVE && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  return web ? location.origin + location.pathname : WEB_APP_URL;
}

async function importSetup(input){
  if(syncBusy){ toast("Wait for sync to finish first"); return false; }
  let setup;
  try{ setup = await parseSetupCode(input); }
  catch(e){ toast("That is not a valid setup code"); return false; }
  const fresh = setup.channels.filter(c => !DB.channels.some(x => x.channelId === c.channelId));
  const newRelay = setup.relay && setup.relay !== customRelayUrl();
  const parts = [];
  if(fresh.length) parts.push(fresh.length + " new channel" + (fresh.length===1?"":"s"));
  let host = "";
  if(newRelay){ try{ host = new URL(setup.relay.replace("{url}","x")).host; }catch(e){ host = "unknown"; } parts.push("the relay at " + host); }
  const newSyncUrl = setup.syncUrl && setup.syncUrl !== sheetsUrl();
  if(newSyncUrl) parts.push("the Google Sheets sync address");
  const newSync = setup.sync && setup.sync !== SYNC.key;
  if(newSync) parts.push("sync (notes, favorites and history will be merged with your other devices)");
  if(!parts.length){ toast("Nothing new. This device already has it."); return true; }
  if(!confirm("Add " + parts.join(" and ") + " to this device?" + (newSync && SYNC.key ? "\n\nThis device is already syncing with a different key. It will switch to the new one." : ""))) return false;
  if(newRelay){
    DB.settings.customProxy = setup.relay;
    const ci = document.getElementById("customProxyInput"); if(ci) ci.value = setup.relay;
  }
  if(newSyncUrl || (newSync && setup.relay)) DB.settings.syncUrl = setup.syncUrl;
  fresh.forEach(c => DB.channels.push({id:uid(), channelId:c.channelId, title:c.title||"Unnamed channel", handle:c.handle||"", addedAt:new Date().toISOString(), lastChecked:null, lastError:null}));
  saveNow(); renderChannels(); renderHome();
  toast("Imported " + parts.join(" and "));
  if(newSync){ startSync(setup.sync); }
  if(fresh.length) checkAllChannels();
  return true;
}
function handleSetupHash(){
  const m = location.hash.match(/^#setup=(.+)$/);
  if(!m) return;
  try{ history.replaceState(null, "", location.pathname + location.search); }catch(e){}
  goToPage("page-settings");
  importSetup(m[1]);
}

function drawQr(canvas, text){
  for(const level of ["M","L"]){
    try{
      const qr = qrcode(0, level); qr.addData(text); qr.make();
      const count = qr.getModuleCount(), margin = 4;
      const scale = Math.max(3, Math.floor(300/(count + margin*2)));
      const size = (count + margin*2) * scale;
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff"; ctx.fillRect(0,0,size,size); ctx.fillStyle = "#000";
      for(let r=0;r<count;r++) for(let c=0;c<count;c++) if(qr.isDark(r,c)) ctx.fillRect((c+margin)*scale,(r+margin)*scale,scale,scale);
      return true;
    }catch(e){ /* too big for this level, try the next */ }
  }
  return false;
}
async function showSetupQr(){
  if(DB.channels.length === 0 && !customRelayUrl() && !SYNC.key && !sheetsUrl()){ toast("Add a channel, a relay or turn on sync first"); return; }
  const code = await buildSetupCode();
  currentSetupLink = setupBaseUrl() + "#setup=" + code;
  const canvas = document.getElementById("qrCanvas");
  const n = DB.channels.length;
  const ok = drawQr(canvas, currentSetupLink);
  canvas.style.display = ok ? "block" : "none";
  document.getElementById("qrInfo").textContent = ok
    ? "Contains " + (customRelayUrl() ? "your relay and " : "") + (SYNC.key ? "your sync key and " : "") + n + " channel" + (n===1?"":"s") + ". On the other device open Settings, then Set up another device, then Scan QR."
    : "Too many channels for one QR code. Use Copy link instead, or Export Backup.";
  openSheet("sheetShareQR");
}
document.getElementById("showQrBtn").addEventListener("click", showSetupQr);
document.getElementById("closeQrBtn").addEventListener("click", ()=>closeSheet("sheetShareQR"));
document.getElementById("copySetupBtn").addEventListener("click", async ()=>{
  try{ await navigator.clipboard.writeText(currentSetupLink); toast("Link copied"); }
  catch(e){ prompt("Copy this setup link:", currentSetupLink); }
});

let scanStream = null, scanTimer = null;
function stopScan(){
  clearTimeout(scanTimer); scanTimer = null;
  if(scanStream){ scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
  const v = document.getElementById("scanVideo"); if(v){ try{ v.pause(); }catch(e){} v.srcObject = null; }
  document.getElementById("scanBox").style.display = "none";
}
async function startScan(){
  const video = document.getElementById("scanVideo");
  const box = document.getElementById("scanBox");
  const status = document.getElementById("scanStatus");
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
    status.textContent = "Camera is not available here. Paste a setup link below instead."; return;
  }
  status.textContent = "Starting camera…";
  try{
    scanStream = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}}, audio:false});
  }catch(e){
    status.textContent = "Camera blocked or not found. Allow camera access, or paste a setup link below."; return;
  }
  box.style.display = "block";
  video.srcObject = scanStream;
  try{ await video.play(); }catch(e){}
  status.textContent = "Point the camera at the QR code";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", {willReadFrequently:true});
  const tick = async ()=>{
    if(!scanStream) return;
    if(video.readyState >= 2 && video.videoWidth){
      const k = Math.min(1, 640/video.videoWidth);
      canvas.width = Math.round(video.videoWidth*k); canvas.height = Math.round(video.videoHeight*k);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const hit = jsQR(img.data, img.width, img.height, {inversionAttempts:"dontInvert"});
      if(hit && hit.data && /setup=|^[zj]\./.test(hit.data)){
        stopScan(); closeSheet("sheetScanQR");
        await importSetup(hit.data);
        return;
      }
    }
    scanTimer = setTimeout(tick, 150);
  };
  tick();
}
document.getElementById("scanQrBtn").addEventListener("click", ()=>{ openSheet("sheetScanQR"); startScan(); });
document.getElementById("pasteSetupBtn").addEventListener("click", ()=>{
  openSheet("sheetScanQR");
  setTimeout(()=>document.getElementById("setupPasteInput").focus(), 50);
});
document.getElementById("setupImportBtn").addEventListener("click", async ()=>{
  const input = document.getElementById("setupPasteInput");
  const val = input.value.trim();
  if(!val){ toast("Paste a setup link first"); return; }
  stopScan();
  const done = await importSetup(val);
  if(done){ input.value = ""; closeSheet("sheetScanQR"); }
});

/* ============================================================
   SYNC — encrypted, merge-based, offline-first.
   Every synced fact is one entry: key -> {v:value, t:ms} or a tombstone {d:1, t:ms}.
   The newest entry per key wins, so devices converge even after offline edits.
   The whole map is AES-GCM encrypted on this device before upload.
============================================================ */
const VID_RE = /^[\w-]{11}$/;
const TOMB_TTL = 90*24*3600*1000;
class SyncErr extends Error { constructor(message,retry=false){super(message); this.retry=retry;} }

let syncStorageError=false;
function saveSync(){
  if(!SYNC.key) return;
  try{
    // Image bytes live in IndexedDB. Keep only their edit stamps in localStorage.
    const disk=JSON.stringify(SYNC,(k,v)=>k.startsWith('i|')&&v?.v?.d ? {t:v.t,storedImage:true}:v);
    localStorage.setItem(SYNC_STORE,disk);
    syncStorageError=false;
  }catch{
    syncStorageError=true;
    byId('saveWarning').hidden=false;
  }
}

/* ---- flatten the local library into key/value facts ---- */
function syncFlatten(){
  const f = {}, hint = {}, refs = new Set(), now = Date.now();
  let stamped = false;
  DB.history.forEach((vid,i)=>{
    if(typeof DB.historyAt[vid] !== "number"){ DB.historyAt[vid] = now - i*1000; stamped = true; }
  });
  if(stamped) persistLibrary();
  const add = (k,v,vid,idx)=>{ f[k] = v; if(vid) refs.add(vid); if(idx !== undefined) hint[k] = idx; };
  for(const channel of DB.channels){
    if(/^UC[\w-]{22}$/.test(channel.channelId)){
      add('K|'+channel.channelId,{title:channel.title||'',handle:channel.handle||'',addedAt:channel.addedAt||''});
    }
  }
  if(DB.goals.updatedAt) add('P|goal',DB.goals);
  for(const [day,keys] of Object.entries(DB.reviewDays)){
    for(const key of keys) add('R|'+day+'|'+key,1);
  }
  for(const [id,day] of Object.entries(DB.awards)) add('B|'+id,day);
  for(const day of Object.keys(DB.goalDays)) add('D|'+day,1);
  const imgRef = new Set();
  for(const [vid,arr] of Object.entries(DB.notes)){
    if(!VID_RE.test(vid) || !Array.isArray(arr)) continue;
    for(const n of arr) if(n && typeof n.id === "string") { const ids = Array.isArray(n.imgs) ? n.imgs.filter(i=>typeof i === "string" && IMG_ID_RE.test(i)).slice(0,IMG_PER_NOTE) : []; ids.forEach(i=>imgRef.add(i));
      add("n|"+vid+"|"+n.id, {text:n.text, ts:n.ts, pinned:!!n.pinned, createdAt:n.createdAt, ink:n.ink || undefined, imgs:ids.length ? ids : undefined}, vid); }
  }
  for(const [vid,arr] of Object.entries(DB.checkpoints)){
    if(!VID_RE.test(vid) || !Array.isArray(arr)) continue;
    for(const c of arr) if(c && typeof c.id === "string") add("c|"+vid+"|"+c.id, {label:c.label, seconds:c.seconds, ...(c.pause ? {pause:1} : {})}, vid);
  }
  [["f",DB.favorites],["w",DB.watchLater],["d",DB.completed]].forEach(([p,list])=>{
    list.forEach((vid,i)=>{ if(VID_RE.test(vid)) add(p+"|"+vid, 1, vid, p==="d" ? undefined : i); });
  });
  DB.history.forEach(vid=>{ if(VID_RE.test(vid)) add("h|"+vid, DB.historyAt[vid], vid); });
  for(const [vid,r] of Object.entries(DB.resume)){
    if(VID_RE.test(vid) && r && typeof r.seconds === "number") add("r|"+vid, {seconds:Math.round(r.seconds*10)/10, updatedAt:r.updatedAt, ...(r.dur > 0 ? {dur:Math.round(r.dur)} : {})}, vid);
  }
  for(const k in DB.reviews){
    const p = k.split("|"), s = DB.reviews[k];
    if(p.length !== 3 || !VID_RE.test(p[0]) || !s || !(DB.notes[p[0]] || []).some(n=>n.id === p[1])) continue;
    add("q|"+k, {due:Math.round(s.due), ivl:s.ivl, ease:Math.round(s.ease*100)/100, reps:s.reps, lapses:s.lapses, last:Math.round(s.last || 0)});
  }
  // One permanent entry per victory keeps two devices from undoing each other's wins.
  for(const [id,game] of Object.entries(DB.isles)){
    if(!game || (id!=='free' && !DB.courses[id]) || !/^[a-z0-9-]{1,40}$/i.test(id)) continue;
    for(let n=0;n<=Math.min(10,game.stage||0);n++) add('J|'+id+'|'+n,1);
  }
  for(const [id,c] of Object.entries(DB.courses)){
    if(!/^[\w-]{1,40}$/.test(id) || !c) continue;
    add("u|"+id, {name:c.name, vids:(c.vids || []).filter(v=>VID_RE.test(v)), lock:!!c.lock, createdAt:c.createdAt,...(c.playlist?{playlist:c.playlist}:{})}, undefined);
    (c.vids || []).forEach(v=>{ if(VID_RE.test(v)) refs.add(v); });
  }
  for(const [vid,arr] of Object.entries(DB.sessions)){
    if(!VID_RE.test(vid) || !Array.isArray(arr)) continue;
    for(const s of arr) if(s && /^[\w-]{1,40}$/.test(s.id)) add("z|"+vid+"|"+s.id, {s:s.s, e:s.e, at:s.at}, vid);
  }
  for(const [day,o] of Object.entries(DB.activity)){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || !o) continue;
    for(const dv in o) if(/^[\w-]{1,16}$/.test(dv) && o[dv] > 0) add("a|"+day+"|"+dv, Math.round(o[dv]));
  }
  for(const [vid,q] of Object.entries(DB.matrix)) if(VID_RE.test(vid) && /^(do|plan|quick|drop)$/.test(q)) add("m|"+vid, q, vid);
  for(const [name,arr] of Object.entries(DB.categories)){
    const en = encodeURIComponent(name);
    add("G|"+en, 1);
    (arr||[]).forEach(vid=>{ if(VID_RE.test(vid)) add("g|"+en+"|"+vid, 1, vid); });
  }
  imgRef.forEach(id=>{
    const k = "i|"+id;
    if(IMG[id]) f[k] = {d:IMG[id]};
    else{ const cur = SYNC.map[k]; if(cur && !cur.d && cur.v) f[k] = cur.v; }   // not loaded on this device yet: keep what the cloud has, never delete it
  });
  refs.forEach(vid=>{
    const v = DB.videos[vid];
    if(v) f["v|"+vid] = {channelId:v.channelId||"", channelTitle:v.channelTitle||"", title:v.title||"", published:v.published||"", ...(v.local ? {local:1} : {}), ...(v.single ? {single:1} : {})};
  });
  return {f, hint};
}
function syncStamp(k, v, idx, now){
  const c = k[0];
  if(k==='P|goal' && v?.updatedAt) return v.updatedAt;
  if(c === "h" && typeof v === "number") return v;
  if(c === "r"){ const t = Date.parse(v.updatedAt); if(t) return t; }
  if((c === "f" || c === "w") && idx !== undefined) return now - idx;
  return now;
}
/* ---- fold local edits into the map (new/changed -> stamped now, missing -> tombstone) ---- */
function syncRefreshLocal(){
  const {f,hint} = syncFlatten(), now = Date.now(), m = SYNC.map;
  for(const k in f){
    const cur = m[k];
    if(cur?.storedImage){ m[k]={v:f[k],t:cur.t}; continue; }
    if(!cur || cur.d || JSON.stringify(cur.v) !== JSON.stringify(f[k])) m[k] = {v:f[k], t:syncStamp(k, f[k], hint[k], now)};
  }
  for(const k in m){
    if(m[k].storedImage){ delete m[k]; continue; }
    if(!(k in f) && !m[k].d && k[0] !== "v") m[k] = {d:1, t:now};
  }
}
function syncMerge(local, remote){
  const out = {}, cutoff = Date.now() - TOMB_TTL;
  const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
  for(const k of keys){
    const a = local[k], b = remote[k];
    let w;
    if(!a) w = b; else if(!b) w = a;
    else if(k.startsWith('B|') && !a.d && !b.d && a.v!==b.v) w=a.v<b.v?a:b;
    else if(a.t !== b.t) w = a.t > b.t ? a : b;
    else if(!!a.d !== !!b.d) w = a.d ? a : b;
    else w = JSON.stringify(a.v) >= JSON.stringify(b.v) ? a : b;
    if(w.d && w.t < cutoff) continue;
    out[k] = w;
  }
  return out;
}
function syncSame(a, b){
  const ka = Object.keys(a);
  if(ka.length !== Object.keys(b).length) return false;
  for(const k of ka){
    const x = a[k], y = b[k];
    if(!y || x.t !== y.t || !!x.d !== !!y.d || (!x.d && JSON.stringify(x.v) !== JSON.stringify(y.v))) return false;
  }
  return true;
}
/* ---- rebuild the library from the merged map (validates everything that came from the cloud) ---- */
function clampStr(x, n){ return typeof x === "string" ? x.slice(0,n) : ""; }
function syncApply(map){
  const snap = ()=>JSON.stringify([DB.notes,DB.checkpoints,DB.favorites,DB.watchLater,DB.completed,DB.history,DB.resume,DB.categories,Object.keys(DB.videos).length,DB.reviews,DB.courses,DB.sessions,DB.activity,DB.matrix,Object.keys(IMG).length,DB.channels,DB.goals,DB.reviewDays,DB.awards,DB.goalDays,DB.isles]);
  const before = snap();
  const dayPattern=/^\d{4}-\d{2}-\d{2}$/;
  const subscriptions=[], days={}, badges={}, goalDays={}, islands={};
  const byChannel=new Map(DB.channels.map(ch=>[ch.channelId,ch]));
  let goal={};
  const notes = {}, cps = {}, favs = [], laters = [], dones = [], hist = [], resume = {}, cats = {}, meta = {};
  const reviews = {}, courses = {}, sessions = {}, activity = {}, matrix = {}, imgsIn = {};
  for(const k in map){
    const e = map[k];
    if(!e || e.d || typeof k !== "string" || k.length > 400) continue;
    const parts = k.split("|"), c = parts[0], v = e.v;
    if(c==='J' && parts.length===3 && /^[a-z0-9-]{1,40}$/i.test(parts[1]) && /^(?:[0-9]|10)$/.test(parts[2])){
      const id=parts[1], step=Number(parts[2]);
      if(!Object.hasOwn(islands,id) || islands[id].stage<step) islands[id]={stage:step};
    }else if(c==='K' && parts.length===2 && /^UC[\w-]{22}$/.test(parts[1]) && v && typeof v==='object'){
      const id=parts[1], existing=byChannel.get(id);
      const channel=existing||{id:uid(),channelId:id,lastChecked:null,lastError:null};
      Object.assign(channel,{handle:clampStr(v.handle,300),title:clampStr(v.title,250)||id,addedAt:clampStr(v.addedAt,40)});
      subscriptions.push(channel);
    }else if(k==='P|goal' && Number.isInteger(v?.minutes) && Number.isInteger(v?.cards) && Number.isFinite(v?.updatedAt)){
      goal={minutes:v.minutes,cards:v.cards,updatedAt:v.updatedAt};
    }else if(c==='R' && dayPattern.test(parts[1]) && parts.length===5 && VID_RE.test(parts[2])){
      (days[parts[1]] ||= []).push(parts.slice(2).join('|'));
    }else if(c==='B' && parts.length===2 && milestones.some(m=>m[0]===parts[1]) && dayPattern.test(v)){
      badges[parts[1]]=v;
    }else if(c==='D' && parts.length===2 && dayPattern.test(parts[1])){
      goalDays[parts[1]]=true;
    }else if(c === "n" && parts.length === 3 && VID_RE.test(parts[1]) && /^[\w-]{1,40}$/.test(parts[2]) && v && typeof v === "object"){
      (notes[parts[1]] = notes[parts[1]] || []).push({id:parts[2], text:clampStr(v.text,500000), ts:Number.isFinite(v.ts)?v.ts:0, pinned:!!v.pinned, createdAt:clampStr(v.createdAt,40), ...(sanitizeInk(v.ink) ? {ink:sanitizeInk(v.ink)} : {}), ...(Array.isArray(v.imgs) && v.imgs.some(i=>typeof i === "string" && IMG_ID_RE.test(i)) ? {imgs:v.imgs.filter(i=>typeof i === "string" && IMG_ID_RE.test(i)).slice(0,IMG_PER_NOTE)} : {})});
    }else if(c === "c" && parts.length === 3 && VID_RE.test(parts[1]) && /^[\w-]{1,40}$/.test(parts[2]) && v && Number.isFinite(v.seconds)){
      (cps[parts[1]] = cps[parts[1]] || []).push({id:parts[2], label:clampStr(v.label,60), seconds:Math.max(0,v.seconds), ...(v.pause ? {pause:true} : {})});
    }else if((c === "f" || c === "w" || c === "d") && parts.length === 2 && VID_RE.test(parts[1])){
      (c==="f"?favs:c==="w"?laters:dones).push({vid:parts[1], t:e.t});
    }else if(c === "h" && parts.length === 2 && VID_RE.test(parts[1]) && Number.isFinite(v)){
      hist.push({vid:parts[1], t:v});
    }else if(c === "r" && parts.length === 2 && VID_RE.test(parts[1]) && v && Number.isFinite(v.seconds)){
      resume[parts[1]] = {seconds:Math.max(0,v.seconds), updatedAt:clampStr(v.updatedAt,40), ...(Number.isFinite(v.dur) && v.dur > 0 ? {dur:Math.round(v.dur)} : {})};
    }else if(c === "G" && parts.length === 2){
      try{ const n = decodeURIComponent(parts[1]).slice(0,80); if(n) cats[n] = cats[n] || []; }catch(err){}
    }else if(c === "g" && parts.length === 3 && VID_RE.test(parts[2])){
      try{ const n = decodeURIComponent(parts[1]).slice(0,80); if(n) (cats[n] = cats[n] || []).push({vid:parts[2], t:e.t}); }catch(err){}
    }else if(c === "v" && parts.length === 2 && VID_RE.test(parts[1]) && v && typeof v === "object"){
      meta[parts[1]] = v;
    }else if(c === "q" && parts.length === 4 && VID_RE.test(parts[1]) && /^[\w-]{1,40}$/.test(parts[2]) && /^(\d{1,2}|q\d{1,2})$/.test(parts[3]) && v && Number.isFinite(v.due) && Number.isFinite(v.ease)){
      reviews[parts[1]+"|"+parts[2]+"|"+parts[3]] = {due:v.due, ivl:Math.max(0,+v.ivl||0), ease:Math.min(4,Math.max(1.3,v.ease)), reps:Math.max(0,v.reps|0), lapses:Math.max(0,v.lapses|0), last:Math.max(0,+v.last||0)};
    }else if(c === "u" && parts.length === 2 && /^[\w-]{1,40}$/.test(parts[1]) && v && typeof v === "object" && Array.isArray(v.vids)){
      courses[parts[1]] = {id:parts[1], name:clampStr(v.name,80) || "Course", vids:v.vids.filter(x=>typeof x === "string" && VID_RE.test(x)), lock:!!v.lock, createdAt:clampStr(v.createdAt,40),
        ...(typeof v.playlist==='string' && /^[\w-]{10,100}$/.test(v.playlist)?{playlist:v.playlist}:{})};
    }else if(c === "z" && parts.length === 3 && VID_RE.test(parts[1]) && /^[\w-]{1,40}$/.test(parts[2]) && v && Number.isFinite(v.s) && Number.isFinite(v.e)){
      (sessions[parts[1]] = sessions[parts[1]] || []).push({id:parts[2], s:Math.max(0,v.s), e:Math.max(0,v.e), at:Number.isFinite(v.at) ? v.at : 0});
    }else if(c === "a" && parts.length === 3 && /^\d{4}-\d{2}-\d{2}$/.test(parts[1]) && /^[\w-]{1,16}$/.test(parts[2]) && Number.isFinite(v) && v > 0){
      (activity[parts[1]] = activity[parts[1]] || {})[parts[2]] = Math.min(86400, v);
    }else if(c === "m" && parts.length === 2 && VID_RE.test(parts[1]) && /^(do|plan|quick|drop)$/.test(v)){
      matrix[parts[1]] = v;
    }else if(c === "i" && parts.length === 2 && IMG_ID_RE.test(parts[1]) && v && typeof v.d === "string" && v.d.length < 900000 && IMG_URL_RE.test(v.d)){
      imgsIn[parts[1]] = v.d;
    }
  }
  for(const vid in notes) notes[vid].sort((a,b)=> a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : (a.id < b.id ? -1 : 1));
  for(const vid in cps) cps[vid].sort((a,b)=> a.seconds - b.seconds || (a.id < b.id ? -1 : 1));
  const byNewest = (a,b)=> b.t - a.t || (a.vid < b.vid ? -1 : 1);
  const byOldest = (a,b)=> a.t - b.t || (a.vid < b.vid ? -1 : 1);
  hist.sort(byNewest);
  const keepHist = hist.slice(0,300);
  DB.channels=subscriptions;
  DB.goals=goal; DB.reviewDays=days; DB.goalDays=goalDays; DB.awards=badges;
  for(const [key,r] of Object.entries(reviews)) if(r.last) recordReview(key,r.last);
  DB.notes = notes;
  DB.checkpoints = cps;
  DB.favorites = favs.sort(byNewest).map(x=>x.vid);
  DB.watchLater = laters.sort(byNewest).map(x=>x.vid);
  DB.completed = dones.sort(byOldest).map(x=>x.vid);
  DB.history = keepHist.map(x=>x.vid);
  DB.historyAt = {}; keepHist.forEach(x=>{ DB.historyAt[x.vid] = x.t; });
  DB.resume = resume;
  for(const vid in sessions) sessions[vid].sort((a,b)=>a.at - b.at || (a.id < b.id ? -1 : 1));
  for(const [id,game] of Object.entries(islands)){
    if(id!=='free' && !courses[id]) delete islands[id];
    else if(DB.isles[id]?.stage===game.stage) islands[id]=DB.isles[id];
  }
  DB.isles=islands;
  DB.reviews = reviews; DB.courses = courses; DB.sessions = sessions; DB.activity = activity; DB.matrix = matrix;
  for(const id in imgsIn) if(IMG[id] !== imgsIn[id]){ IMG[id] = imgsIn[id]; delete IMGEL[id]; imgPut(id, imgsIn[id]); }
  imgGc();
  const outCats = {};
  for(const n in cats) outCats[n] = Array.isArray(cats[n]) ? cats[n].sort(byOldest).map(x=>x.vid) : [];
  DB.categories = outCats;
  for(const vid in meta){
    if(DB.videos[vid]) continue;
    const m = meta[vid];
    DB.videos[vid] = {videoId:vid, channelId:/^UC[\w-]{22}$/.test(m.channelId) ? m.channelId : "", channelTitle:clampStr(m.channelTitle,200),
      title:clampStr(m.title,300) || "Untitled", published:clampStr(m.published,40) || new Date().toISOString(),
      url:"https://www.youtube.com/watch?v="+vid, thumb:"https://i.ytimg.com/vi/"+vid+"/hqdefault.jpg", seen:true, ...(m.single ? {single:true} : {})};
    if(m.local){ DB.videos[vid].local = true; DB.videos[vid].single = true; DB.videos[vid].thumb = ""; DB.videos[vid].url = ""; DB.videos[vid].channelTitle = "Local file"; }
  }
  keepHist.forEach(x=>{ if(DB.videos[x.vid]) DB.videos[x.vid].seen = true; });
  persistLibrary();
  return snap() !== before;
}

/* ---- crypto ---- */
async function syncKeys(key){
  const enc = new TextEncoder();
  const h = async s => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  const id = Array.from(await h("studytube-id:"+key)).map(b=>b.toString(16).padStart(2,"0")).join("").slice(0,32);
  const ek = await crypto.subtle.importKey("raw", await h("studytube-enc:"+key), "AES-GCM", false, ["encrypt","decrypt"]);
  return {id, ek};
}
async function syncSeal(ek, obj){
  let raw = new TextEncoder().encode(JSON.stringify(obj)), flag = 0;
  if(typeof CompressionStream !== "undefined"){
    try{ const z = await streamBytes(new CompressionStream("deflate-raw"), raw); if(z.length < raw.length){ raw = z; flag = 1; } }catch(e){}
  }
  const body = new Uint8Array(raw.length + 1); body[0] = flag; body.set(raw, 1);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM", iv}, ek, body));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
  return b64uEncode(out);
}
async function syncOpen(ek, data){
  let plain;
  try{
    const bin = b64uDecode(data);
    plain = new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM", iv:bin.slice(0,12)}, ek, bin.slice(12)));
  }catch(e){ throw new SyncErr("The sync key does not match the data in the cloud."); }
  let bytes = plain.slice(1);
  if(plain[0] === 1) bytes = await streamBytes(new DecompressionStream("deflate-raw"), bytes);
  const obj = JSON.parse(new TextDecoder().decode(bytes));
  if(!obj || obj.v !== 1 || !obj.map || typeof obj.map !== "object") throw new SyncErr("The cloud copy is in an unknown format.");
  const clean = {};
  for(const k of Object.keys(obj.map)){
    const e = obj.map[k];
    if(k.length <= 400 && e && typeof e === "object" && Number.isFinite(e.t)) clean[k] = e.d ? {d:1, t:e.t} : {v:e.v, t:e.t};
  }
  return clean;
}

/* ---- network (same Worker as the relay) ---- */
const SHEETS_URL_RE = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+\/|macros\/)s\/[\w-]+\/exec$/;
function sheetsUrl(){ const u = DB.settings.syncUrl; return (typeof u === "string" && SHEETS_URL_RE.test(u)) ? u : ""; }
function syncBase(){
  if(sheetsUrl()) return sheetsUrl();
  const r = customRelayUrl(); if(!r) return "";
  try{ return new URL(r.replace("{url}","x")).origin; }catch(e){ return ""; }
}
async function syncReq(method, id, body){
  const base = syncBase();
  if(!base) throw new SyncErr("Add your relay or Google Sheets address first (Settings).");
  const sheets = !!sheetsUrl();
  let res,j;
  const ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
  try{
    let url, opts;
    if(sheets){
      // Apps Script can't answer CORS preflights, so use simple requests: GET with a query, POST as text/plain.
      if(method === "GET"){ url = base + "?id=" + id; opts = {cache:"no-store"}; }
      else{
        url = base;
        opts = {method:"POST", headers:{"Content-Type":"text/plain;charset=utf-8"}, cache:"no-store",
                body: JSON.stringify(method === "DELETE" ? {action:"delete", id} : {action:"put", id, rev:body.rev, data:body.data})};
      }
    }else{
      url = base + "/sync/" + id;
      opts = {method, headers: body ? {"Content-Type":"application/json"} : undefined, body: body ? JSON.stringify(body) : undefined, cache:"no-store"};
    }
    opts.signal = ctl && ctl.signal;
    await withTimeout((async()=>{
      res=await fetch(url,opts);
      try{ j=await res.json(); }catch{ j=null; }
    })(),25000,ctl);
  }catch(e){ ctl?.abort(); throw new SyncErr(sheets?"Could not reach Google Sheets.":"Could not reach your relay.",true); }
  if(res.status===413) throw new SyncErr('Library exceeds the server limit. Remove large attachments or export a backup.');
  if(res.status===429 || (res.status>=500 && res.status!==501)) throw new SyncErr('Service busy ('+res.status+').',true);
  if(sheets){
    if(!j || typeof j !== "object") throw new SyncErr("Google didn't return sync data. In Deploy settings, 'Who has access' must be Anyone.");
    if(j.error === "conflict") return {status:409, j};
    if(j.error === "too-big") return {status:413, j};
    if(j.error) throw new SyncErr("Google Sheets sync error: " + String(j.error).slice(0,40));
    return {status:200, j};
  }
  if(res.status === 501 && j && j.error === "no-storage") throw new SyncErr("Add the LIBRARIES binding to your Worker or choose Google Sheets.");
  if(!j || typeof j !== "object") throw new SyncErr("The relay did not return sync data. Check your Worker URL.");
  return {status:res.status, j};
}

/* ---- the sync run ---- */
let syncBusy=false, syncAgain=false, syncTimer=null, syncDue=0, retryCount=0;
function cancelSyncTimer(){
  clearTimeout(syncTimer); syncTimer=null; syncDue=0;
}
function scheduleSync(ms){
  if(!SYNC.key || !navigator.onLine) return;
  const due=Date.now()+ms;
  if(syncTimer && syncDue<=due) return;
  cancelSyncTimer(); syncDue=due;
  syncTimer=setTimeout(()=>{cancelSyncTimer();runSync(false);},ms);
}
function markDirty(slow){
  if(!SYNC.key) return;
  SYNC.pending=true;
  if(imgLoaded){
    syncRefreshLocal();
    saveSync();
  }
  if(syncBusy) syncAgain=true;
  else if(!retryCount) scheduleSync(slow?60000:10000);
  renderSyncCard();
}
function checkedRevision(result){
  const data=result.j?.data, rev=result.j?.rev;
  if(![200,409].includes(result.status)||!Number.isSafeInteger(rev)||rev<0 ||
     (rev!==0 && (typeof data!=='string'||!data)) || (rev===0 && data!==null)){
    throw new SyncErr('Invalid library response. Check the sync address.');
  }
  return rev;
}
async function runSync(manual){
  if(!SYNC.key) return false;
  if(syncBusy){syncAgain=true;return false;}
  cancelSyncTimer();
  if(!navigator.onLine){ renderSyncCard(); if(manual) toast('Offline. Sync will resume when connected.');return false; }
  if(!imgLoaded) await imageStartup;
  if(!SYNC.key||syncBusy) return false;
  syncBusy=true; syncAgain=false; renderSyncCard();
  let ok=false, changed=false, retry=false;
  try{
    if(!window.crypto?.subtle) throw new SyncErr('Sync requires HTTPS or localhost.');
    const {id,ek}=await syncKeys(SYNC.key);
    let response=await syncReq('GET',id);
    for(let pass=0;pass<4;pass++){
      const rev=checkedRevision(response);
      const remote=response.j.data ? await syncOpen(ek,response.j.data) : {};
      syncRefreshLocal();
      const merged=syncMerge(SYNC.map,remote);
      SYNC.map=merged;
      if(syncApply(merged)) changed=true;
      if(syncSame(merged,remote)){SYNC.rev=rev;ok=true;break;}
      const payload=await syncSeal(ek,{v:1,map:merged});
      const saved=await syncReq('PUT',id,{rev,data:payload});
      if(saved.status===200 && saved.j?.rev===rev+1){
        SYNC.rev=saved.j.rev;ok=true;break;
      }
      if(saved.status===413) throw new SyncErr('Your library exceeds the storage limit.');
      if(saved.status!==409) throw new SyncErr('The server did not confirm the new revision.',true);
      response=(saved.j?.data || saved.j?.rev===0)?saved:await syncReq('GET',id);
    }
    if(!ok) throw new SyncErr('Another device is still updating this library.',true);
    SYNC.lastSync=Date.now(); SYNC.lastErr=''; retryCount=0; SYNC.pending=syncAgain;
  }catch(error){
    SYNC.lastErr=error instanceof SyncErr?error.message:'The sync request was interrupted.';
    retry=!(error instanceof SyncErr)||error.retry;
  }finally{
    syncBusy=false;
    if(retry){
      const delay=Math.min(300000,5000*2**Math.min(retryCount++,6));
      scheduleSync(delay);
    }else if(syncAgain){scheduleSync(2000);}
    else retryCount=0;
    syncAgain=false;
    saveSync(); renderSyncCard();
  }
  if(changed){
    updateProgress(true); renderHome(); renderLibrary(); renderVideoList(); renderChannels();
    if(currentVideoId){renderCheckpoints();if(!editDraft)renderNotes();updatePlayerToggleStates();}
    if(byId('sheetStorage').classList.contains('open')) refreshStorage();
    adventures?.sync();
    if(byId('sheetCourse').classList.contains('open')) renderCourseSheet();
    staleFeeds();
  }
  if(manual) toast(ok?(changed?'Updated from your other devices':'Library synced'):SYNC.lastErr);
  return ok;
}

function renderSyncCard(busyText){
  const on=!!SYNC.key;
  byId('syncOff').style.display=on?'none':'block'; byId('syncOn').style.display=on?'block':'none';
  byId('syncWhere').textContent=sheetsUrl()?'Storage uses your Google Sheet.':'';
  for(const id of ['syncNowBtn','syncOffBtn','syncEnableBtn','syncJoinBtn','syncSheetsBtn','customProxyInput']) byId(id).disabled=syncBusy;
  if(!on) return;
  const target=byId('syncStatus'), offline=navigator.onLine===false;
  const state=syncBusy?'busy':offline?'offline':syncStorageError||SYNC.lastErr?'failed':SYNC.pending?'pending':'ok';
  target.dataset.state=state;
  const status=busyText || (syncBusy?'Syncing…':offline?'Offline · waiting for connection':
    syncStorageError?'Save a backup. This device could not store the sync state.':
    SYNC.lastErr || (SYNC.pending?'Changes queued':'Library up to date'));
  const previous=SYNC.lastSync?'Last synced '+timeAgo(new Date(SYNC.lastSync).toISOString()):'Waiting for first sync';
  const provider=sheetsUrl()?'Google Sheets':'Cloudflare relay';
  const next=SYNC.lastErr&&syncDue&&!offline?' · Retry at '+new Date(syncDue).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'}):'';
  const glyph={ok:'circle-check',busy:'refresh-cw',offline:'cloud-off',failed:'circle-alert',pending:'clock-3'}[state];
  target.innerHTML=icon(glyph)+'<span>'+escapeHtml(status)+'<small>'+escapeHtml(provider+' · '+previous+next)+'</small></span>';
}

function newSyncKey(){ return b64uEncode(crypto.getRandomValues(new Uint8Array(20))); }
function startSync(key){
  cancelSyncTimer(); retryCount=0; syncAgain=false;
  SYNC = {key, map:{}, rev:0, lastSync:0, lastErr:"", pending:true};
  saveSync(); renderSyncCard();
  return runSync(true);
}
document.getElementById("syncEnableBtn").addEventListener("click", ()=>{
  if(!syncBase()){ toast("Add your relay or a Google Sheets address first"); return; }
  if(!(window.crypto && crypto.subtle)){ toast("Sync needs a secure (https) page"); return; }
  if(!confirm("Turn on sync for notes, courses, progress, badges, goals and channel subscriptions? Your library will be encrypted on this device and sent to your configured storage. Local video and audio stay on this device.")) return;
  startSync(newSyncKey());
});
document.getElementById("syncJoinBtn").addEventListener("click", ()=>{
  if(!syncBase()){ toast("Add your relay or a Google Sheets address first"); return; }
  const k = (prompt("Paste the sync key from your other device (or just scan its QR instead):") || "").trim();
  if(!k) return;
  if(!/^[A-Za-z0-9_-]{20,64}$/.test(k)){ toast("That doesn't look like a sync key"); return; }
  startSync(k);
});
const SHEETS_SCRIPT = "// StudyTube sync storage. Deploy as a Web app (Execute as: Me, Access: Anyone).\nvar SHEET_NAME = \"StudyTubeSync\";\nvar CHUNK = 40000;               // a Sheets cell holds at most 50,000 characters\nvar MAX_CHARS = 2 * 1024 * 1024;\nvar ID_RE = /^[a-f0-9]{32}$/;\nvar DATA_RE = /^[\\w.\\-]+$/;\n\nfunction sheet_() {\n  var ss = SpreadsheetApp.getActiveSpreadsheet();\n  var sh = ss.getSheetByName(SHEET_NAME);\n  if (!sh) {\n    sh = ss.insertSheet(SHEET_NAME);\n    sh.getRange(1, 1, 1, 4).setValues([[\"id\", \"rev\", \"updated\", \"encrypted data (split across columns)\"]]);\n  }\n  return sh;\n}\nfunction findRow_(sh, id) {\n  var last = sh.getLastRow();\n  if (last < 2) return 0;\n  var ids = sh.getRange(2, 1, last - 1, 1).getValues();\n  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;\n  return 0;\n}\nfunction read_(sh, row) {\n  if (!row) return { rev: 0, data: null };\n  var vals = sh.getRange(row, 1, 1, sh.getLastColumn()).getValues()[0];\n  var data = vals.slice(3).join(\"\");\n  return { rev: Number(vals[1]) || 0, data: data || null, updated: Number(vals[2]) || 0 };\n}\nfunction json_(obj) {\n  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);\n}\n\nfunction doGet(e) {\n  var id = (e && e.parameter && e.parameter.id) || \"\";\n  if (!ID_RE.test(id)) return json_({ error: \"bad-id\" });\n  var sh = sheet_();\n  var cur = read_(sh, findRow_(sh, id));\n  cur.ok = true;\n  return json_(cur);\n}\n\nfunction doPost(e) {\n  var body;\n  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ error: \"bad-json\" }); }\n  if (!body || !ID_RE.test(body.id || \"\")) return json_({ error: \"bad-id\" });\n  var lock = LockService.getScriptLock();\n  lock.waitLock(15000);\n  try {\n    var sh = sheet_();\n    var row = findRow_(sh, body.id);\n    if (body.action === \"delete\") {\n      if (row) sh.deleteRow(row);\n      return json_({ ok: true });\n    }\n    if (body.action !== \"put\") return json_({ error: \"bad-action\" });\n    var data = body.data;\n    if (typeof data !== \"string\" || !DATA_RE.test(data)) return json_({ error: \"bad-data\" });\n    if (data.length > MAX_CHARS) return json_({ error: \"too-big\" });\n    var cur = read_(sh, row);\n    // Compare-and-swap: if another device wrote first, return its copy so the app can merge again.\n    if ((Number(body.rev) | 0) !== cur.rev) return json_({ error: \"conflict\", rev: cur.rev, data: cur.data });\n    var chunks = [];\n    for (var i = 0; i < data.length; i += CHUNK) chunks.push(data.substr(i, CHUNK));\n    var rev = cur.rev + 1;\n    if (!row) row = Math.max(sh.getLastRow(), 1) + 1;\n    var width = Math.max(sh.getLastColumn(), 3 + chunks.length);\n    if (width > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), width - sh.getMaxColumns());\n    while (chunks.length < width - 3) chunks.push(\"\");\n    var range = sh.getRange(row, 1, 1, width);\n    range.setNumberFormat(\"@\");               // keep everything as plain text so Sheets never turns it into numbers\n    range.setValues([[body.id, rev, Date.now()].concat(chunks)]);\n    return json_({ ok: true, rev: rev });\n  } finally {\n    try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }\n  }\n}\n";
document.getElementById("copySheetsScriptBtn").addEventListener("click", async ()=>{
  try{ await navigator.clipboard.writeText(SHEETS_SCRIPT); toast("Script copied. Paste it into Apps Script."); }
  catch(e){ prompt("Copy this script (select all, then copy):", SHEETS_SCRIPT); }
});
document.getElementById("syncSheetsBtn").addEventListener("click", ()=>{
  const cur = DB.settings.syncUrl || "";
  const u = (prompt("Paste your Google Sheets web app address (ends in /exec). Leave empty to go back to your relay.", cur) || "").trim();
  if(u === "" ){ if(cur && confirm("Stop using Google Sheets and use your relay instead?")){ DB.settings.syncUrl = ""; saveNow(); renderSyncCard(); } return; }
  if(!SHEETS_URL_RE.test(u)){ toast("That isn't a Google Apps Script web app address"); return; }
  DB.settings.syncUrl = u; saveNow(); renderSyncCard(); toast("Google Sheets address saved. Now turn on sync.");
});
document.getElementById("syncNowBtn").addEventListener("click", ()=>runSync(true));
document.getElementById("syncKeyBtn").addEventListener("click", ()=>{ prompt("Your sync key. Keep it private, anyone with it can read your synced data:", SYNC.key); });
document.getElementById("syncOffBtn").addEventListener("click", async ()=>{
  if(syncBusy) return;
  if(!confirm("Stop syncing on this device? Your data stays on this device.")) return;
  const del = confirm("Also delete the encrypted copy from the cloud?\n\nOK = delete it (other devices will stop syncing).\nCancel = keep it so other devices continue.");
  if(del){
    syncBusy=true; renderSyncCard("Removing cloud copy…");
    try{ const {id} = await syncKeys(SYNC.key); const result=await syncReq("DELETE",id); if(result.status!==200) throw new Error(); }
    catch(e){ toast("Could not remove the cloud copy. Sync is still enabled."); return; }
    finally{ syncBusy=false; renderSyncCard(); }
  }
  clearTimeout(syncTimer); syncTimer = null; syncDue = 0;
  try{ localStorage.removeItem(SYNC_STORE); }catch(e){}
  SYNC = loadSync(); renderSyncCard();
  toast("Sync turned off");
});
function initSync(){
  scheduleSync(1500);
  document.addEventListener("visibilitychange", ()=>{
    if(!SYNC.key) return;
    if(document.visibilityState === "hidden"){ if(syncTimer){ clearTimeout(syncTimer); syncTimer = null; syncDue = 0; runSync(false); } }
    else if(Date.now() - SYNC.lastSync > 20000) scheduleSync(500);
  });
  window.addEventListener("online", ()=>{retryCount=0; scheduleSync(350); renderSyncCard();});
  window.addEventListener("offline", ()=>{cancelSyncTimer();renderSyncCard();});
  setInterval(()=>{ if(SYNC.key && navigator.onLine && !syncTimer && !syncBusy && document.visibilityState === "visible" && Date.now() - SYNC.lastSync > 170000) runSync(false); }, 60000);
}

/* ============================================================
   PLAYER UI: one video element that is docked over the player page or floats as a mini player,
   focus mode (hides the StudyTube bars), tabs, and the note composer.
============================================================ */
let dockClosed = false, miniForced = false, lastNonPlayerPage = 'page-home', miniPos = null, pendingNoteTs = null, pausedByTyping = false;
try{ const mp = JSON.parse(localStorage.getItem('studytube_mini') || 'null'); if(mp && Number.isFinite(mp.x) && Number.isFinite(mp.y)) miniPos = {x:mp.x, y:mp.y}; }catch(e){}
const dockEl = document.getElementById('playerDock'), slotEl = document.getElementById('playerSlot');
const miniBarEl = document.getElementById('miniBar'), noteInputEl = document.getElementById('noteInput'), tsChipEl = document.getElementById('noteTsChip');

function onPlayerPage(){ return document.getElementById('page-player').classList.contains('active'); }
function miniEnabled(){ return DB.settings.miniPlayer !== false || miniForced || basicMode; }
function curTime(){ try{ return (ytPlayer && ytPlayer.getCurrentTime) ? (ytPlayer.getCurrentTime() || 0) : 0; }catch(e){ return 0; } }
function shown(sel){ const el = document.querySelector(sel); return !!el && getComputedStyle(el).display !== 'none'; }

function miniSize(){
  const w = Math.round(Math.min(window.innerWidth >= 900 ? 340 : 240, window.innerWidth * 0.62));
  return {w, h: Math.round(w * 9 / 16) + 34};
}
function miniBounds(s){
  const m = 8, W = window.innerWidth, H = window.innerHeight;
  let minX = m, minY = m, maxX = W - s.w - m, maxY = H - s.h - m;
  if(shown('.bottom-nav')){
    const r = document.querySelector('.bottom-nav').getBoundingClientRect();
    if(W >= 900) minX = Math.max(minX, r.right + m); else maxY = Math.min(maxY, r.top - s.h - m);
  }
  if(shown('.app-header')) minY = Math.max(minY, document.querySelector('.app-header').getBoundingClientRect().bottom + m);
  return {minX, minY, maxX:Math.max(minX, maxX), maxY:Math.max(minY, maxY)};
}
function clampMini(p, s){
  const b = miniBounds(s);
  return {x:Math.min(Math.max(b.minX, p.x), b.maxX), y:Math.min(Math.max(b.minY, p.y), b.maxY)};
}
function layoutDock(){
  if(!dockEl.classList.contains('show')) return;
  let x, y, w, h;
  if(dockEl.classList.contains('mini')){
    const s = miniSize(), b = miniBounds(s);
    const p = clampMini(miniPos || {x:b.maxX, y:b.maxY}, s);
    x = p.x; y = p.y; w = s.w; h = s.h;
  }else{
    const r = slotEl.getBoundingClientRect(); x = r.left; y = r.top; w = r.width; h = r.height;
  }
  const st = dockEl.style, v = (n)=>Math.round(n * 10) / 10 + 'px';
  if(st.left !== v(x)) st.left = v(x);
  if(st.top !== v(y)) st.top = v(y);
  if(st.width !== v(w)) st.width = v(w);
  if(st.height !== v(h)) st.height = v(h);
}
function updateDockMode(){
  if(!currentVideoId || dockClosed){ dockEl.classList.remove('show', 'mini'); document.body.classList.remove('mini-on'); return; }
  if(onPlayerPage()){ dockEl.classList.add('show'); dockEl.classList.toggle('mini', !!(inkSt && inkSt.full)); }
  else if(miniEnabled()){ dockEl.classList.add('show', 'mini'); }
  else dockEl.classList.remove('show', 'mini');
  document.getElementById('miniPlay').style.display = (basicMode || !ytPlayer) ? 'none' : '';
  document.body.classList.toggle('mini-on', dockEl.classList.contains('mini'));
  layoutDock();
}
function playerPageChanged(pageId, leaving){
  const onP = pageId === 'page-player';
  document.body.classList.toggle('on-player', onP);
  if(!onP){ phonePlayer.stop(); lastNonPlayerPage = pageId; if(inkSt) inkClose(true); }
  if(onP && dockClosed && currentVideoId){
    dockClosed = false;
    if(basicMode) loadVideoInPlayer(currentVideoId, ((DB.resume[currentVideoId] || {}).seconds) || 0);
  }
  if(leaving && !miniEnabled()){
    try{ if(ytPlayer && ytPlayer.pauseVideo) ytPlayer.pauseVideo(); }catch(e){}
    saveResumePosition();
  }
  updateDockMode();
  setTimeout(layoutDock, 230);   // after the page fade-in animation settles
}
window.addEventListener('resize', ()=>{ layoutDock(); });
if(typeof ResizeObserver !== 'undefined') new ResizeObserver(()=>layoutDock()).observe(slotEl);
setInterval(()=>{ if(dockEl.classList.contains('show') && !dockEl.classList.contains('mini')) layoutDock(); }, 500);

/* mini player controls */
function updateMiniPlayIcon(state){
  byId('miniPlay').innerHTML = icon(state===1?'pause':'play');
}
document.getElementById('miniPlay').addEventListener('click', ()=>{
  try{ if(ytPlayer.getPlayerState() === 1) ytPlayer.pauseVideo(); else ytPlayer.playVideo(); }catch(e){}
});
document.getElementById('miniExpand').addEventListener('click', ()=>goToPage('page-player'));
/* Pop out: a small separate window with the same video at the same moment (desktop browsers) */
function popOutVideo(){
  const vid = currentVideoId, p = pl(); if(!vid || DB.videos[vid] && DB.videos[vid].local){ toast('Local files cannot pop out'); return; }
  let t = 0; try{ t = Math.floor(p.getCurrentTime() || 0); p.pauseVideo(); }catch(e){}
  const w = window.open('https://www.youtube.com/embed/' + vid + '?start=' + t + '&autoplay=1&rel=0&playsinline=1', 'studytube_pop', 'popup=yes,width=480,height=300,left=' + Math.max(0, screen.width - 520) + ',top=' + Math.max(0, screen.height - 400));
  if(!w) toast('Allow pop-ups for this site, then try again');
}
document.getElementById('miniPop').addEventListener('click', popOutVideo);
if(IS_NATIVE) document.getElementById('miniPop').style.display = 'none';
document.getElementById('miniClose').addEventListener('click', ()=>{
  saveResumePosition();
  try{ if(ytPlayer && ytPlayer.pauseVideo) ytPlayer.pauseVideo(); }catch(e){}
  const m = document.getElementById('ytMount'); if(basicMode && m && m.tagName === 'IFRAME') m.src = 'about:blank';
  lessonFlow.cancel(); wantPlay=false;
  dockClosed = true; miniForced = false; updateDockMode(); pipReport(false); flushPendingSave();
});
let miniDrag = null;
miniBarEl.addEventListener('pointerdown', (e)=>{
  if(e.target.closest('button') || !dockEl.classList.contains('mini')) return;
  miniDrag = {dx:e.clientX - dockEl.offsetLeft, dy:e.clientY - dockEl.offsetTop, moved:false, sx:e.clientX, sy:e.clientY};
  try{ miniBarEl.setPointerCapture(e.pointerId); }catch(err){}
});
miniBarEl.addEventListener('pointermove', (e)=>{
  if(!miniDrag) return;
  if(Math.abs(e.clientX - miniDrag.sx) + Math.abs(e.clientY - miniDrag.sy) > 6) miniDrag.moved = true;
  if(!miniDrag.moved) return;
  miniPos = clampMini({x:e.clientX - miniDrag.dx, y:e.clientY - miniDrag.dy}, miniSize());
  layoutDock();
});
function endMiniDrag(tap){
  if(!miniDrag) return;
  const moved = miniDrag.moved; miniDrag = null;
  if(moved){ try{ localStorage.setItem('studytube_mini', JSON.stringify(miniPos)); }catch(e){} }
  else if(tap) goToPage('page-player');   // a tap on the bar opens the full player
}
miniBarEl.addEventListener('pointerup', ()=>endMiniDrag(true));
miniBarEl.addEventListener('pointercancel', ()=>endMiniDrag(false));

/* top bar of the player page */
document.getElementById('btnBack').addEventListener('click', ()=>goToPage(lastNonPlayerPage || 'page-home'));
document.getElementById('btnFloat').addEventListener('click', ()=>{
  if(!currentVideoId){ toast('Open a video first'); return; }
  miniForced = true;
  goToPage(lastNonPlayerPage || 'page-home');
});
function applyFocus(){
  document.body.classList.toggle('focus-player', !!DB.settings.focusPlayer);
  document.getElementById('btnFocus').classList.toggle('on', !!DB.settings.focusPlayer);
  phonePlayer.focusLabel();layoutDock(); setTimeout(layoutDock, 60);
}
document.getElementById('btnFocus').addEventListener('click', ()=>{
  DB.settings.focusPlayer = !DB.settings.focusPlayer; saveNow(); syncSettingControls(); applyFocus();
  toast(phonePlayer.wide.matches ? (DB.settings.focusPlayer?'Tap the notebook to write':'Notes and controls shown') :
    (DB.settings.focusPlayer?'Navigation hidden. Use the back arrow to leave.':'Navigation shown'));
});
document.getElementById('playerTitle').addEventListener('click', (e)=>e.currentTarget.classList.toggle('open'));

/* settings controls */
function syncSettingControls(){
  const set = (id, v)=>{ const el = document.getElementById(id); if(el) el.checked = v; };
  byId('lessonMode').value=lessonFlow.mode();
  set('setFocusChk', !!DB.settings.focusPlayer);
  set('setMiniChk', DB.settings.miniPlayer !== false);
  set('setPipChk', DB.settings.pip !== false);
  pipControls();
  { const pm = document.getElementById('setPlayerMode'); if(pm) pm.value = DB.settings.playerMode || 'auto'; }
  set('setPauseChk', !!DB.settings.pauseTyping);
  set('pauseTypingChk', !!DB.settings.pauseTyping);
  const ls = document.getElementById('limitSelect'); if(ls) ls.value = String(parseInt(DB.settings.perChannelLimit, 10) || 0);
  document.body.classList.toggle('focus-player', !!DB.settings.focusPlayer);
  const bf = document.getElementById('btnFocus'); if(bf) bf.classList.toggle('on', !!DB.settings.focusPlayer);
}
document.getElementById('setFocusChk').addEventListener('change', (e)=>{ DB.settings.focusPlayer = e.target.checked; saveNow(); applyFocus(); });
document.getElementById('setPipChk').addEventListener('change', (e)=>{ DB.settings.pip = e.target.checked; saveNow(); pipReport(pl()?.getPlayerState?.()===1); });
document.getElementById('setPlayerMode').addEventListener('change', (e)=>{
  DB.settings.playerMode = e.target.value; modeNow = null; autoProxy = false; saveNow();
  if(currentVideoId && !(ytPlayer && ytPlayer.__local)){ const t = (pl() && pl().getCurrentTime && pl().getCurrentTime()) || 0; hidePlayerFallback(); loadVideoInPlayer(currentVideoId, t); }
});
document.getElementById('setMiniChk').addEventListener('change', (e)=>{ DB.settings.miniPlayer = e.target.checked; saveNow(); });
['setPauseChk','pauseTypingChk'].forEach(id=>document.getElementById(id).addEventListener('change', (e)=>{ DB.settings.pauseTyping = e.target.checked; saveNow(); syncSettingControls(); }));
document.getElementById('limitSelect').addEventListener('change', (e)=>{
  DB.settings.perChannelLimit = parseInt(e.target.value, 10) || 0; saveNow(); renderHome(); renderVideoList();
  toast(DB.settings.perChannelLimit ? 'Showing the newest ' + DB.settings.perChannelLimit + ' per channel' : 'Showing all videos');
});

/* notes / checkpoints tabs */
document.querySelectorAll('.pl-tab[data-ptab]').forEach(t=>t.addEventListener('click', ()=>{
  document.querySelectorAll('.pl-tab[data-ptab]').forEach(x=>x.classList.toggle('active', x === t));
  document.getElementById('ptab-notes').hidden = t.dataset.ptab !== 'notes';
  document.getElementById('ptab-cps').hidden = t.dataset.ptab !== 'cps';
  if(t.dataset.ptab === 'notes') paintInkThumbs(document.getElementById('noteList'));
}));
function updatePlayerCounts(){
  const n = ((currentVideoId && DB.notes[currentVideoId]) || []).length, c = ((currentVideoId && DB.checkpoints[currentVideoId]) || []).length;
  document.getElementById('cntNotes').textContent = n ? '(' + n + ')' : '';
  document.getElementById('cntCps').textContent = c ? '(' + c + ')' : '';
}

/* Set the existing player and composer inside the visible part of a phone.
   VisualViewport can move without window.resize (notably on iOS). */
const phonePlayer=(()=>{
  const body=document.body, page=byId('page-player'), host=byId('playerHost');
  const view=window.visualViewport, keyboard=navigator.virtualKeyboard;
  const mobile=matchMedia('(max-width:899px), (max-width:1100px) and (pointer:coarse)');
  const wide=matchMedia('(min-width:600px) and (max-width:899px) and (orientation:landscape), (min-width:900px) and (max-width:1100px) and (max-height:540px) and (pointer:coarse)');
  let field=null, frame=0, blurTimer=0, lastWidth=0, baseline=0, keyboardSeen=false;
  function focusLabel(){
    const active=body.classList.contains('focus-player'), b=byId('btnFocus');
    const label=wide.matches?(active?'Show notes and controls':'Enlarge video'):(active?'Show navigation':'Hide navigation');
    b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(active));
  }
  function stop(){
    clearTimeout(blurTimer);
    field=null;keyboardSeen=false;
    body.classList.remove('writing-player','write-beside','keyboard-up','editing-player');
    for(const key of ['x','y','w','h'])body.style.removeProperty('--write-'+key);
    layoutDock();
  }
  function box(){
    const top=Math.max(0,view?.offsetTop||0),left=Math.max(0,view?.offsetLeft||0);
    let h=view?.height||innerHeight;
    const w=view?.width||innerWidth, rect=keyboard?.boundingRect;
    // A floating or split keyboard need not cover the entire bottom edge.
    if(rect?.height>0 && rect.width>=w*.8 && rect.y>top)h=Math.min(h,rect.y-top);
    return {x:left,y:top,w,h};
  }
  function fit(){
    frame=0;
    const {x,y,w,h}=box();
    if(Math.abs(innerWidth-lastWidth)>45){
      lastWidth=innerWidth;baseline=h;keyboardSeen=false;
    }
    if(!field){baseline=h;return;}
    if(!field.isConnected || !onPlayerPage() || !mobile.matches || !currentVideoId){stop();return;}
    const keyboardUp=baseline-h>95 || innerHeight-h>95;
    if(keyboardUp)keyboardSeen=true;
    // The Android Back key can close the keyboard without blurring the editor.
    if(keyboardSeen && !keyboardUp && h>=baseline-35 && document.activeElement===field){
      field.blur();stop();return;
    }
    for(const [name,n] of Object.entries({x,y,w,h})){
      const value=Math.round(n*10)/10+'px';
      if(body.style.getPropertyValue('--write-'+name)!==value)body.style.setProperty('--write-'+name,value);
    }
    body.classList.toggle('write-beside',w>=550&&h<w*.96);
    body.classList.toggle('keyboard-up',keyboardUp);
    body.classList.toggle('editing-player',field.id==='noteEditTa');
    body.classList.add('writing-player');
    page.scrollTop=host.scrollTop=0;
    if(field===noteInputEl && field.value){
      const previous=field.scrollTop, atEnd=field.selectionEnd===field.value.length;
      field.style.height='auto';field.style.height=Math.min(field.scrollHeight,110)+'px';
      field.scrollTop=atEnd?field.scrollHeight:previous;
    }
    layoutDock();
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(fit);}
  function start(el){
    if(!mobile.matches || !onPlayerPage() || !currentVideoId)return;
    clearTimeout(blurTimer);field=el;
    fit();schedule();
  }
  page.addEventListener('focusin',e=>{
    if(e.target.matches('#noteInput,#noteEditTa'))start(e.target);
  });
  page.addEventListener('focusout',e=>{
    if(field===e.target)blurTimer=setTimeout(()=>{if(field!==document.activeElement)stop();},120);
  });
  page.addEventListener('keydown',e=>{
    if(e.key==='Escape' && field===noteInputEl)field.blur();
  });
  byId('hideNoteKeyboard').onclick=()=>{noteInputEl.blur();stop();};
  byId('focusWrite').onclick=()=>{
    document.querySelector('[data-ptab="notes"]').click();
    start(noteInputEl);noteInputEl.focus({preventScroll:true});
  };
  view?.addEventListener('resize',schedule);
  view?.addEventListener('scroll',schedule,{passive:true});
  keyboard?.addEventListener('geometrychange',schedule);
  window.addEventListener('resize',schedule);
  window.addEventListener('orientationchange',schedule);
  wide.addEventListener?.('change',()=>{focusLabel();schedule();});
  if(typeof MutationObserver!=='undefined')new MutationObserver(()=>{
    if(field && !field.isConnected)stop();
  }).observe(byId('noteList'),{childList:true,subtree:true});
  fit();focusLabel();
  return {stop,focusLabel,wide};
})();

/* note composer: timestamp is captured when you start typing; optional pause while typing */
function refreshTsChip(){ tsChipEl.textContent = fmtSecs(pendingNoteTs !== null ? pendingNoteTs : curTime()); }
setInterval(()=>{ if(onPlayerPage()) refreshTsChip(); }, 1000);
noteInputEl.addEventListener('input', ()=>{
  noteInputEl.style.height = 'auto'; noteInputEl.style.height = Math.min(noteInputEl.scrollHeight, 110) + 'px';
  if(!noteInputEl.value.trim()) pendingNoteTs = null;
  else if(pendingNoteTs === null) pendingNoteTs = curTime();
  refreshTsChip();
});
tsChipEl.addEventListener('click', ()=>{ pendingNoteTs = noteInputEl.value.trim() ? curTime() : null; refreshTsChip(); });
noteInputEl.addEventListener('focus', ()=>{
  if(DB.settings.pauseTyping){
    try{ if(ytPlayer && playerReady && ytPlayer.getPlayerState && ytPlayer.getPlayerState() === 1){ ytPlayer.pauseVideo(); pausedByTyping = true; } }catch(e){}
  }
});
noteInputEl.addEventListener('blur', ()=>{
  if(pausedByTyping){ pausedByTyping = false; try{ ytPlayer.playVideo(); }catch(e){} }
});
// keep the keyboard open when tapping Add, so you can keep writing
document.getElementById('noteAddBtn').addEventListener('mousedown', (e)=>e.preventDefault());

function initPlayerUi(){ syncSettingControls(); applyFocus(); refreshTsChip(); updatePlayerCounts(); }

/* ============================================================
   HANDWRITING (Apple Pencil / finger / mouse). Notes keep vector strokes, so they stay sharp,
   sync as small JSON and export crisply. Coordinates live in a fixed 1000-unit-wide page.
============================================================ */
const INK_W = 1000;
const INK_PRESETS = ['#1a1a1a', '#1d4ed8', '#dc2626', '#15803d', '#7c3aed', '#ea580c', '#facc15', '#4ade80', '#38bdf8', '#f472b6'];
const INK_PEN_SIZES = [1.5, 2.5, 3.5, 5, 8], INK_HL_SIZES = [3, 5, 8, 12];
let inkPrefs = {color:'#1a1a1a', size:3.5, hsize:5};
const INK_BGS = ['lined', 'grid', 'plain'];
let inkSt = null;
const inkEl = document.getElementById('inkEditor'), inkWrap = document.getElementById('inkWrap'), inkCanvas = document.getElementById('inkCanvas');
const inkTouches = new Map();

function newInk(){ return {w:INK_W, h:1100, bg:'lined', strokes:[]}; }

/* Validate ink that came from the cloud or a backup. Returns a clean copy (same key order as the editor) or null. */
function sanitizeInk(ink){
  if(!ink || typeof ink !== 'object' || !Array.isArray(ink.strokes)) return null;
  const h = Math.min(12000, Math.max(300, Math.round(Number(ink.h)) || 1100));
  const bg = INK_BGS.includes(ink.bg) ? ink.bg : 'lined';
  const strokes = []; let total = 0;
  for(const st of ink.strokes.slice(0, 4000)){
    if(!st || !Array.isArray(st.p) || st.p.length < 2 || st.p.length % 2) continue;
    if(st.p.length > 8000 || (total += st.p.length) > 400000) break;
    const p = [];
    for(let i = 0; i < st.p.length; i++){
      const n = Number(st.p[i]);
      if(!Number.isFinite(n)) { p.length = 0; break; }
      p.push(Math.min(h + 100, Math.max(-50, n)));
    }
    if(!p.length) continue;
    strokes.push({k: st.k === 'h' ? 'h' : 'p', c: /^#[0-9a-fA-F]{6}$/.test(st.c) ? st.c : '#1a1a1a', s: Math.min(40, Math.max(0.5, Number(st.s) || 3)), p});
  }
  return {w:INK_W, h, bg, strokes};
}

/* ---- drawing ---- */
function drawStroke(ctx, st, scale, yOff){
  const p = st.p; if(p.length < 2) return;
  ctx.save();
  ctx.lineCap = st.k === 'h' ? 'butt' : 'round'; ctx.lineJoin = 'round';
  if(st.k === 'h'){ ctx.globalAlpha = 0.38; ctx.globalCompositeOperation = 'multiply'; }
  ctx.strokeStyle = st.c; ctx.lineWidth = st.s * (st.k === 'h' ? 4 : 1) * scale;
  ctx.beginPath(); ctx.moveTo(p[0] * scale, (p[1] - yOff) * scale);
  if(p.length === 2){ ctx.lineTo(p[0] * scale + 0.01, (p[1] - yOff) * scale); }
  else{
    for(let i = 2; i < p.length - 2; i += 2){
      const mx = (p[i] + p[i+2]) / 2, my = (p[i+1] + p[i+3]) / 2;
      ctx.quadraticCurveTo(p[i] * scale, (p[i+1] - yOff) * scale, mx * scale, (my - yOff) * scale);
    }
    ctx.lineTo(p[p.length-2] * scale, (p[p.length-1] - yOff) * scale);
  }
  ctx.stroke(); ctx.restore();
}
function renderInk(ctx, ink, scale, y0, y1){
  y0 = y0 || 0; if(y1 === undefined) y1 = ink.h;
  ctx.fillStyle = '#fffef9'; ctx.fillRect(0, 0, ink.w * scale, (y1 - y0) * scale);
  if(ink.bg !== 'plain'){
    ctx.strokeStyle = ink.bg === 'grid' ? '#dfe7f2' : '#d6e0ee'; ctx.lineWidth = Math.max(1, scale * 1.2);
    const step = ink.bg === 'grid' ? 40 : 56;
    ctx.beginPath();
    for(let y = Math.ceil(y0 / step) * step; y < y1; y += step){ ctx.moveTo(0, (y - y0) * scale); ctx.lineTo(ink.w * scale, (y - y0) * scale); }
    if(ink.bg === 'grid') for(let x = step; x < ink.w; x += step){ ctx.moveTo(x * scale, 0); ctx.lineTo(x * scale, (y1 - y0) * scale); }
    ctx.stroke();
  }
  ink.strokes.forEach(st=>drawStroke(ctx, st, scale, y0));
}
function inkBounds(ink){
  let y0 = Infinity, y1 = -Infinity;
  ink.strokes.forEach(st=>{ const r = st.s * (st.k === 'h' ? 2 : 1) + 4; for(let i = 1; i < st.p.length; i += 2){ y0 = Math.min(y0, st.p[i] - r); y1 = Math.max(y1, st.p[i] + r); } });
  if(!Number.isFinite(y0)) return {y0:0, y1:200};
  return {y0:Math.max(0, Math.floor(y0 - 30)), y1:Math.min(ink.h, Math.ceil(y1 + 30))};
}
function inkToCanvas(ink, widthPx, crop){
  const b = crop === false ? {y0:0, y1:ink.h} : inkBounds(ink), scale = widthPx / ink.w;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(widthPx)); c.height = Math.max(1, Math.round((b.y1 - b.y0) * scale));
  renderInk(c.getContext('2d'), ink, scale, b.y0, b.y1);
  return c;
}

/* ---- note thumbnails (in the note list and the library) ---- */
function noteBodyHtml(vid, n){
  let h = '';
  if(n.ink) h += '<canvas class="ink-thumb" data-ink="' + vid + '|' + n.id + '"></canvas>';
  if(n.text) h += '<div class="n-text">' + stampify(clozeHtml(n.text), vid) + '</div>';
  h += imgsHtml(n);
  return h || '<div class="n-text">(empty)</div>';
}
function paintInkThumbs(root){
  if(!root) return;
  root.querySelectorAll('canvas.ink-thumb').forEach(cv=>{
    const [vid, nid] = (cv.dataset.ink || '').split('|');
    const n = ((DB.notes[vid]) || []).find(x=>x.id === nid);
    const w = cv.clientWidth;
    if(!n || !n.ink || !w) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), src = inkToCanvas(n.ink, Math.round(w * dpr));
    cv.width = src.width; cv.height = src.height; cv.style.height = (src.height / dpr) + 'px';
    cv.getContext('2d').drawImage(src, 0, 0);
  });
}

/* ---- the editor ---- */
function layoutInk(){
  if(!inkSt) return;
  const W = window.innerWidth, H = window.innerHeight, s = inkEl.style;
  let x, y, w, h;
  if(inkSt.full){ x = 0; y = 0; w = W; h = H; }
  else if(window.matchMedia('(min-width:900px), (orientation:landscape) and (min-width:640px)').matches){
    const r = document.querySelector('#page-player .player-side').getBoundingClientRect();
    x = r.left; y = r.top; w = r.width; h = r.height;
  }else{
    const d = dockEl.getBoundingClientRect();
    x = 12; y = d.bottom + 8; w = W - 24;
    let bottom = H - 8;
    if(shown('.bottom-nav')) bottom = Math.min(bottom, document.querySelector('.bottom-nav').getBoundingClientRect().top - 6);
    h = bottom - y;
  }
  h = Math.max(h, 220);
  const set = (k, v)=>{ const t = Math.round(v) + 'px'; if(s[k] !== t) s[k] = t; };
  set('left', x); set('top', y); set('width', w); set('height', h);
  inkEl.classList.toggle('full', !!inkSt.full);
  if(inkSt.lastW !== Math.round(inkWrap.clientWidth)) inkResize();
}
function inkResize(){
  if(!inkSt) return;
  const cssW = Math.max(200, Math.min(1100, inkWrap.clientWidth - 16));
  inkSt.lastW = Math.round(inkWrap.clientWidth);
  inkSt.scale = cssW / INK_W;
  const cssH = inkSt.ink.h * inkSt.scale;
  let dpr = Math.min(2, window.devicePixelRatio || 1);
  while(cssW * dpr * cssH * dpr > 12e6 && dpr > 1) dpr -= 0.25;
  inkSt.dpr = dpr;
  inkCanvas.style.width = cssW + 'px'; inkCanvas.style.height = cssH + 'px';
  inkCanvas.width = Math.round(cssW * dpr); inkCanvas.height = Math.round(cssH * dpr);
  inkRedraw();
}
function inkRedraw(live){
  if(!inkSt) return;
  const ctx = inkCanvas.getContext('2d'), sc = inkSt.scale * inkSt.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  renderInk(ctx, inkSt.ink, sc, 0, inkSt.ink.h);
  if(live) drawStroke(ctx, live, sc, 0);
}
function updateInkUi(){
  if(!inkSt) return;
  inkEl.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('on', b.dataset.tool === inkSt.tool));
  inkEl.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('has-pop', b.dataset.tool === 'pen' || b.dataset.tool === 'hl'));
  document.getElementById('inkSwatch').style.background = inkSt.color;
  document.getElementById('inkUndo').disabled = !inkSt.undo.length;
  document.getElementById('inkRedo').disabled = !inkSt.redo.length;
  document.getElementById('inkFinger').classList.toggle('on', inkSt.finger);
  document.getElementById('inkFinger').title = inkSt.finger ? 'Finger drawing is on (tap to use Pencil only)' : 'Pencil only (tap to let fingers draw)';
  document.getElementById('inkFull').classList.toggle('on', !!inkSt.full);
  inkCanvas.style.touchAction = inkSt.tool === 'hand' ? 'auto' : 'none';
  document.getElementById('inkTsLabel').textContent = '' + fmtSecs(inkSt.ts);
}
function openInk(noteId){
  if(!currentVideoId){ toast('Open a video first'); return; }
  let ink = null, ts = pendingNoteTs !== null ? pendingNoteTs : curTime();
  if(noteId){
    const n = (DB.notes[currentVideoId] || []).find(x=>x.id === noteId);
    if(!n || !n.ink) return;
    ink = JSON.parse(JSON.stringify(n.ink)); ts = n.ts;
  }else ink = newInk();
  const hasPen = inkSt ? inkSt.penSeen : false;
  inkSt = {videoId:currentVideoId, noteId:noteId || null, ink, ts, tool:'pen', color:inkPrefs.color, size:inkPrefs.size, hsize:inkPrefs.hsize, undo:[], redo:[], full:false, cur:null, penSeen:hasPen, finger:!hasPen, scale:1, dpr:1, lastW:0, dirty:false};
  if(!noteId) inkSt.ink.h = 1100;
  inkEl.classList.add('open'); document.body.classList.add('ink-open');
  if(DB.settings.pauseTyping){ try{ if(ytPlayer && playerReady && ytPlayer.getPlayerState && ytPlayer.getPlayerState() === 1){ ytPlayer.pauseVideo(); pausedByTyping = true; } }catch(e){} }
  try{ if(document.activeElement && document.activeElement.blur) document.activeElement.blur(); }catch(e){}
  updateDockMode(); layoutInk(); inkResize(); updateInkUi();
  setTimeout(layoutInk, 120); setTimeout(layoutInk, 320);
  inkWrap.scrollTop = 0;
}
function inkClose(autosave){
  if(!inkSt) return;
  if(autosave && inkSt.ink.strokes.length) inkSave(true);
  inkSt = null; inkTouches.clear(); closeInkPop();
  inkEl.classList.remove('open', 'full'); document.body.classList.remove('ink-open');
  if(pausedByTyping){ pausedByTyping = false; try{ ytPlayer.playVideo(); }catch(e){} }
  updateDockMode();
}
function inkSave(quiet){
  if(!inkSt) return;
  const ink = inkSt.ink;
  if(!ink.strokes.length){ if(!quiet) toast('Nothing drawn yet'); return; }
  const b = inkBounds(ink);
  ink.h = Math.min(ink.h, Math.max(400, Math.ceil(b.y1 + 160)));
  const vid = inkSt.videoId;
  if(!DB.notes[vid]) DB.notes[vid] = [];
  if(inkSt.noteId){
    const n = DB.notes[vid].find(x=>x.id === inkSt.noteId);
    if(n) n.ink = sanitizeInk(ink);
  }else{
    const ta = document.getElementById('noteInput'), caption = ta.value.trim();
    DB.notes[vid].push({id:uid(), text:caption, ts:inkSt.ts, pinned:false, createdAt:new Date().toISOString(), ink:sanitizeInk(ink)});
    if(caption){ ta.value = ''; ta.style.height = ''; }
    pendingNoteTs = null; refreshTsChip();
  }
  saveNow();
  if(currentVideoId === vid) renderNotes();
  if(!quiet){ toast('Handwritten note saved'); inkClose(false); }
}

/* pointer handling */
function inkPt(e){
  const r = inkCanvas.getBoundingClientRect();
  return [Math.round((e.clientX - r.left) / inkSt.scale * 2) / 2, Math.round((e.clientY - r.top) / inkSt.scale * 2) / 2];
}
function distSeg(px, py, ax, ay, bx, by){
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}
function eraseAt(x, y){
  const r = 16, before = inkSt.ink.strokes.length;
  inkSt.ink.strokes = inkSt.ink.strokes.filter(st=>{
    const p = st.p, reach = r + (st.k === 'h' ? st.s * 2 : st.s / 2);
    if(p.length === 2) return Math.hypot(p[0] - x, p[1] - y) > reach;
    for(let i = 0; i < p.length - 2; i += 2) if(distSeg(x, y, p[i], p[i+1], p[i+2], p[i+3]) <= reach) return false;
    return true;
  });
  return inkSt.ink.strokes.length !== before;
}
function inkPushUndo(){ inkSt.undo.push(inkSt.ink.strokes.slice()); if(inkSt.undo.length > 60) inkSt.undo.shift(); inkSt.redo = []; }
inkCanvas.addEventListener('pointerdown', (e)=>{
  if(!inkSt) return;
  if(!inkSizePop.hidden || !inkColorPop.hidden) closeInkPop();
  if(e.pointerType === 'pen' && !inkSt.penSeen){ inkSt.penSeen = true; inkSt.finger = false; updateInkUi(); }
  if(e.pointerType === 'touch'){
    inkTouches.set(e.pointerId, {y:e.clientY});
    if(inkSt.tool === 'hand') return;
    if(!inkSt.finger || inkTouches.size > 1){ if(inkSt.cur){ inkSt.cur = null; inkRedraw(); } e.preventDefault(); return; }
  }
  if(inkSt.tool === 'hand') return;
  if(inkSt.cur){
    if(e.pointerType === 'touch') return;                 // palm while the pen is down: ignore
    inkFinishStroke();                                     // stale stroke (the pen-up never arrived): keep it and start fresh
  }
  e.preventDefault();
  try{ inkCanvas.setPointerCapture(e.pointerId); }catch(err){}
  const [x, y] = inkPt(e);
  inkSt.pid = e.pointerId;
  if(inkSt.tool === 'eraser'){
    inkPushUndo(); inkSt.cur = {k:'e', p:[x, y]};
    if(eraseAt(x, y)){ inkSt.dirty = true; inkRedraw(); }
    updateInkUi(); return;
  }
  const hl = inkSt.tool === 'hl';
  inkSt.cur = {k:hl ? 'h' : 'p', c:inkSt.color, s:hl ? inkSt.hsize : inkSt.size, p:[x, y]};
});
inkCanvas.addEventListener('pointermove', (e)=>{
  if(!inkSt) return;
  if(e.pointerType === 'touch'){
    const t = inkTouches.get(e.pointerId);
    if(t){
      const dy = e.clientY - t.y; t.y = e.clientY;
      if(inkTouches.size > 1 && inkSt.tool !== 'hand') inkWrap.scrollTop -= dy / inkTouches.size;
    }
  }
  const cur = inkSt.cur;
  if(!cur || e.pointerId !== inkSt.pid) return;
  e.preventDefault();
  const evs = (e.getCoalescedEvents && e.getCoalescedEvents().length) ? e.getCoalescedEvents() : [e];
  const ctx = inkCanvas.getContext('2d'), sc = inkSt.scale * inkSt.dpr;
  for(const ev of evs){
    const [x, y] = inkPt(ev);
    if(cur.k === 'e'){ if(eraseAt(x, y)){ inkSt.dirty = true; inkRedraw(); } continue; }
    const n = cur.p.length, lx = cur.p[n-2], ly = cur.p[n-1];
    if(Math.hypot(x - lx, y - ly) < 1.2) continue;
    cur.p.push(x, y);
    if(cur.k === 'p'){   // draw the new piece straight onto the canvas
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = cur.c; ctx.lineWidth = cur.s * sc;
      ctx.beginPath(); ctx.moveTo(lx * sc, ly * sc); ctx.lineTo(x * sc, y * sc); ctx.stroke(); ctx.restore();
    }
  }
  if(cur.k === 'h') inkRedraw(cur);
});
function inkPointerEnd(e){
  if(!inkSt) return;
  if(e.pointerType === 'touch') inkTouches.delete(e.pointerId);
  if(!inkSt.cur || e.pointerId !== inkSt.pid) return;
  inkFinishStroke();
}
function inkFinishStroke(){
  if(!inkSt) return;
  const cur = inkSt.cur;
  if(!cur) return;
  inkSt.cur = null;
  if(cur.k === 'e'){ updateInkUi(); return; }
  if(cur.p.length >= 2){
    inkPushUndo(); inkSt.ink.strokes.push(cur); inkSt.dirty = true;
    // let long writing grow the page automatically
    const maxY = Math.max.apply(null, cur.p.filter((_, i)=>i % 2));
    if(maxY > inkSt.ink.h - 160 && inkSt.ink.h < 8000){ inkSt.ink.h += 600; inkResize(); } else inkRedraw();
  }
  updateInkUi();
}
inkCanvas.addEventListener('pointerup', inkPointerEnd);
inkCanvas.addEventListener('lostpointercapture', (e)=>{ if(inkSt && inkSt.cur && e.pointerId === inkSt.pid) inkFinishStroke(); });
window.addEventListener('pointerup', (e)=>{ if(inkSt && inkSt.cur && e.pointerId === inkSt.pid) inkFinishStroke(); }, true);
window.addEventListener('pointercancel', (e)=>{ if(inkSt && inkSt.cur && e.pointerId === inkSt.pid) inkFinishStroke(); }, true);
window.addEventListener('blur', ()=>{ if(inkSt && inkSt.cur) inkFinishStroke(); });
inkCanvas.addEventListener('pointercancel', (e)=>{ if(inkSt && inkSt.cur && e.pointerId === inkSt.pid) inkFinishStroke(); if(e.pointerType === 'touch') inkTouches.delete(e.pointerId); });
/* iPad: stop the long-press / right-click menu, text selection and the magnifier while writing */
['contextmenu','selectstart','dragstart','gesturestart'].forEach(t=>inkEl.addEventListener(t, (e)=>e.preventDefault(), true));
document.addEventListener('contextmenu', (e)=>{ if(inkSt) e.preventDefault(); }, true);
['touchstart','touchmove'].forEach(t=>inkCanvas.addEventListener(t, (e)=>{ if(inkSt && inkSt.tool !== 'hand' && e.cancelable) e.preventDefault(); }, {passive:false}));
inkCanvas.addEventListener('mousedown', (e)=>{ if(inkSt) e.preventDefault(); });
inkCanvas.addEventListener('auxclick', (e)=>e.preventDefault());

/* toolbar */
/* dropdowns: size (pen / highlighter) and color (hue + saturation/brightness box) */
const inkSizePop = document.getElementById('inkSizePop'), inkColorPop = document.getElementById('inkColorPop'), inkSV = document.getElementById('inkSV'), inkHue = document.getElementById('inkHue');
function closeInkPop(){ inkSizePop.hidden = true; inkColorPop.hidden = true; }
function placePop(pop, btn){
  const er = inkEl.getBoundingClientRect(), br = btn.getBoundingClientRect();
  pop.hidden = false;
  const w = pop.offsetWidth; let left = br.left - er.left + br.width / 2 - w / 2;
  left = Math.max(6, Math.min(er.width - w - 6, left));
  pop.style.left = left + 'px'; pop.style.top = (br.bottom - er.top + 6) + 'px';
}
function openSizePop(btn){
  const hl = inkSt.tool === 'hl', sizes = hl ? INK_HL_SIZES : INK_PEN_SIZES, cur = hl ? inkSt.hsize : inkSt.size;
  inkSizePop.innerHTML = '<div class="ink-sizes">' + sizes.map(s=>'<button data-sz="' + s + '" class="' + (s === cur ? 'on' : '') + '" aria-label="Size ' + s + '"><i style="--d:' + Math.round((hl ? 5 + s * 1.3 : 2 + s * 1.6)) + 'px"></i></button>').join('') + '</div>';
  inkColorPop.hidden = true; placePop(inkSizePop, btn);
  inkSizePop.querySelectorAll('[data-sz]').forEach(b=>b.addEventListener('click', ()=>{
    const v = parseFloat(b.dataset.sz);
    if(hl){ inkSt.hsize = inkPrefs.hsize = v; } else { inkSt.size = inkPrefs.size = v; }
    closeInkPop();
  }));
}
inkEl.querySelectorAll('[data-tool]').forEach(b=>b.addEventListener('click', ()=>{
  if(!inkSt) return;
  const t = b.dataset.tool;
  if(inkSt.tool === t && (t === 'pen' || t === 'hl')){ if(inkSizePop.hidden) openSizePop(b); else closeInkPop(); return; }
  inkSt.tool = t; closeInkPop(); updateInkUi();
}));
/* colour maths */
function hsv2hex(h, s, v){
  const f = (n)=>{ const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return '#' + [f(5), f(3), f(1)].map(x=>Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
function hex2hsv(hex){
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let hh = 0;
  if(d){ if(mx === r) hh = ((g - b) / d + 6) % 6; else if(mx === g) hh = (b - r) / d + 2; else hh = (r - g) / d + 4; hh *= 60; }
  return [hh, mx ? d / mx : 0, mx];
}
let inkHsv = [0, 0, 0.1];
function paintSV(){
  const c = inkSV.getContext('2d'), w = inkSV.width, hgt = inkSV.height;
  c.clearRect(0, 0, w, hgt);
  let g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, hsv2hex(inkHsv[0], 1, 1)); c.fillStyle = g; c.fillRect(0, 0, w, hgt);
  g = c.createLinearGradient(0, 0, 0, hgt); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(0, 0, w, hgt);
  const x = inkHsv[1] * w, y = (1 - inkHsv[2]) * hgt;
  c.beginPath(); c.arc(x, y, 8, 0, 7); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke(); c.lineWidth = 1; c.strokeStyle = '#000'; c.beginPath(); c.arc(x, y, 10, 0, 7); c.stroke();
}
function setInkColor(hex, fromHsv){
  if(!inkSt) return;
  inkSt.color = inkPrefs.color = hex;
  if(!fromHsv) inkHsv = hex2hsv(hex);
  document.getElementById('inkHex').textContent = hex; document.getElementById('inkSwatch').style.background = hex;
  inkHue.value = Math.round(inkHsv[0]); paintSV();
  if(inkSt.tool === 'eraser' || inkSt.tool === 'hand'){ inkSt.tool = 'pen'; updateInkUi(); }
}
function svFromEvent(e){
  const r = inkSV.getBoundingClientRect();
  inkHsv[1] = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); inkHsv[2] = 1 - Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
  setInkColor(hsv2hex(inkHsv[0], inkHsv[1], inkHsv[2]), true);
}
let svDrag = false;
inkSV.addEventListener('pointerdown', (e)=>{ svDrag = true; try{ inkSV.setPointerCapture(e.pointerId); }catch(err){} svFromEvent(e); e.preventDefault(); });
inkSV.addEventListener('pointermove', (e)=>{ if(svDrag) svFromEvent(e); });
['pointerup', 'pointercancel'].forEach(t=>inkSV.addEventListener(t, ()=>{ svDrag = false; }));
inkHue.addEventListener('input', ()=>{ inkHsv[0] = parseFloat(inkHue.value); setInkColor(hsv2hex(inkHsv[0], inkHsv[1], inkHsv[2]), true); });
document.getElementById('inkPresets').innerHTML = INK_PRESETS.map(c=>'<button data-pc="' + c + '" style="--c:' + c + '" aria-label="' + c + '"></button>').join('');
document.querySelectorAll('#inkPresets [data-pc]').forEach(b=>b.addEventListener('click', ()=>setInkColor(b.dataset.pc, false)));
document.getElementById('inkColorBtn').addEventListener('click', (e)=>{
  if(!inkSt) return;
  if(!inkColorPop.hidden){ closeInkPop(); return; }
  inkSizePop.hidden = true; inkHsv = hex2hsv(inkSt.color);
  placePop(inkColorPop, e.currentTarget);
  document.getElementById('inkHex').textContent = inkSt.color; inkHue.value = Math.round(inkHsv[0]); paintSV();
});
document.getElementById('inkUndo').addEventListener('click', ()=>{ if(inkSt && inkSt.undo.length){ inkSt.redo.push(inkSt.ink.strokes); inkSt.ink.strokes = inkSt.undo.pop(); inkRedraw(); updateInkUi(); } });
document.getElementById('inkRedo').addEventListener('click', ()=>{ if(inkSt && inkSt.redo.length){ inkSt.undo.push(inkSt.ink.strokes); inkSt.ink.strokes = inkSt.redo.pop(); inkRedraw(); updateInkUi(); } });
document.getElementById('inkPaper').addEventListener('click', ()=>{ if(inkSt){ inkSt.ink.bg = INK_BGS[(INK_BGS.indexOf(inkSt.ink.bg) + 1) % INK_BGS.length]; inkRedraw(); toast('Paper: ' + inkSt.ink.bg); } });
document.getElementById('inkAddPage').addEventListener('click', ()=>{ if(inkSt && inkSt.ink.h < 8000){ inkSt.ink.h += 800; inkResize(); inkWrap.scrollTop = inkWrap.scrollHeight; } });
document.getElementById('inkClear').addEventListener('click', ()=>{ if(inkSt && inkSt.ink.strokes.length && confirm('Clear everything on this page?')){ inkPushUndo(); inkSt.ink.strokes = []; inkRedraw(); updateInkUi(); } });
document.getElementById('inkFull').addEventListener('click', ()=>{ if(inkSt){ inkSt.full = !inkSt.full; layoutInk(); updateInkUi(); updateDockMode(); } });
document.getElementById('inkFinger').addEventListener('click', ()=>{ if(inkSt){ inkSt.finger = !inkSt.finger; updateInkUi(); toast(inkSt.finger ? 'Fingers can draw' : 'Pencil only. Two fingers scroll.'); } });
document.getElementById('inkSave').addEventListener('click', ()=>inkSave(false));
document.getElementById('inkCancel').addEventListener('click', ()=>{
  if(!inkSt) return;
  if(inkSt.dirty && inkSt.ink.strokes.length && !confirm('Discard this drawing?')) return;
  inkClose(false);
});
document.getElementById('btnInk').addEventListener('click', ()=>openInk(null));
window.addEventListener('resize', ()=>{ if(inkSt) layoutInk(); });
setInterval(()=>{ if(inkSt && !inkSt.full) layoutInk(); }, 500);
window.addEventListener('keydown', (e)=>{
  if(!inkSt) return;
  if((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'){ e.preventDefault(); document.getElementById(e.shiftKey ? 'inkRedo' : 'inkUndo').click(); }
});

/* ============================================================
   EXPORT: PDF, image (PNG), Markdown, HTML, JSON. Timestamps are links that open the video at that moment.
   Pages are drawn on a canvas, so any script (Amharic, Arabic...) and handwriting come out exactly as you see them.
============================================================ */
const EXPORT_FONT = '-apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Ethiopic", "Noto Sans Arabic", "Nyala", "Kefa", sans-serif';
function ytLink(vid, secs){ return 'https://youtu.be/' + vid + '?t=' + Math.max(0, Math.floor(secs || 0)); }
function videoLink(vid){ return 'https://www.youtube.com/watch?v=' + vid; }
function shortLink(url){ return url.replace(/^https?:\/\//, ''); }

function collectExport(scope){
  const ids = new Set([...Object.keys(DB.notes), ...Object.keys(DB.checkpoints)]);
  const out = [];
  ids.forEach(vid=>{
    if(!DB.videos[vid] || (scope && scope !== 'all' && scope !== vid)) return;
    const notes = (DB.notes[vid] || []).slice().sort((a,b)=>(a.ts || 0) - (b.ts || 0));
    const cps = (DB.checkpoints[vid] || []).slice().sort((a,b)=>a.seconds - b.seconds);
    if(notes.length || cps.length) out.push({video:DB.videos[vid], notes, checkpoints:cps});
  });
  return out;
}
function inkPngDataUrl(ink, w){ return inkToCanvas(ink, w || 900).toDataURL('image/png'); }

function exportMarkdown(data){
  let md = '# StudyTube Notes\n\n_Timestamps are links: tap one to open the video at that moment._\n\n';
  data.forEach(d=>{
    md += '## [' + d.video.title.replace(/[\[\]]/g, '') + '](' + videoLink(d.video.videoId) + ')\n' + (d.video.channelTitle ? d.video.channelTitle + '\n' : '') + '\n';
    if(d.checkpoints.length){ md += '**Checkpoints:** ' + d.checkpoints.map(c=>'[' + fmtSecs(c.seconds) + '](' + ytLink(d.video.videoId, c.seconds) + ')').join(' · ') + '\n\n'; }
    d.notes.forEach(n=>{
      md += '- ' + (n.pinned ? '★ ' : '') + '**[' + fmtSecs(n.ts) + '](' + ytLink(d.video.videoId, n.ts) + ')** ' + (n.text || '').replace(STAMP_RE, (all, hh, mm, ss)=>'[' + all.slice(1, -1) + '](' + ytLink(d.video.videoId, stampSecs(hh, mm, ss)) + ')').replace(/\n/g, '\n  ') + '\n';
      if(n.ink) md += '\n  ![handwritten note](' + inkPngDataUrl(n.ink, 900) + ')\n';
      (n.imgs || []).forEach(i=>{ if(IMG[i]) md += '\n  ![screenshot](' + IMG[i] + ')\n'; });
    });
    md += '\n';
  });
  return md;
}
function exportHtml(data){
  let h = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>StudyTube Notes</title><style>' +
    'body{font-family:' + EXPORT_FONT.replace(/"/g, "'") + ';max-width:760px;margin:36px auto;padding:0 18px;color:#0f172a;line-height:1.5}h1{margin-bottom:4px}.sub{color:#64748b;font-size:13px;margin-bottom:26px}' +
    'h2{margin:34px 0 2px;font-size:20px}h2 a{color:#0f172a}.ch{color:#64748b;font-size:13px;margin-bottom:10px}.n{margin:12px 0;padding:10px 12px;border-left:3px solid #22d3ee;background:#f4f8fb;border-radius:0 8px 8px 0;white-space:pre-wrap;word-break:break-word}' +
    '.ts{color:#0369a1;font-weight:700;margin-right:8px;text-decoration:none}.ts:hover{text-decoration:underline}.cp{display:inline-block;margin:2px 6px 2px 0}img{max-width:100%;display:block;margin-top:8px;border:1px solid #e2e8f0;border-radius:6px}' +
    '@media print{body{margin:0}.n{break-inside:avoid}}</style></head><body><h1>StudyTube Notes</h1><div class="sub">Timestamps are links: click one to open the video at that moment.</div>';
  data.forEach(d=>{
    h += '<h2><a href="' + videoLink(d.video.videoId) + '">' + escapeHtml(d.video.title) + '</a></h2><div class="ch">' + escapeHtml(d.video.channelTitle || '') + '</div>';
    if(d.checkpoints.length) h += '<div>📍 ' + d.checkpoints.map(c=>'<a class="ts cp" href="' + ytLink(d.video.videoId, c.seconds) + '">' + fmtSecs(c.seconds) + '</a>').join('') + '</div>';
    d.notes.forEach(n=>{
      h += '<div class="n"><a class="ts" href="' + ytLink(d.video.videoId, n.ts) + '">' + (n.pinned ? '★ ' : '') + '[' + fmtSecs(n.ts) + ']</a>' + escapeHtml(n.text || '').replace(STAMP_RE, (all, hh, mm, ss)=>'<a class="ts" href="' + ytLink(d.video.videoId, stampSecs(hh, mm, ss)) + '">' + all + '</a>');
      if(n.ink) h += '<img alt="Handwritten note" src="' + inkPngDataUrl(n.ink, 900) + '">';
      (n.imgs || []).forEach(i=>{ if(IMG[i]) h += '<img alt="Screenshot" src="' + IMG[i] + '">'; });
      h += '</div>';
    });
  });
  return h + '</body></html>';
}

/* ---- page composer (canvas) ---- */
function wrapLines(ctx, text, maxW){
  const out = [];
  for(const par of String(text).split('\n')){
    if(!par.trim()){ out.push(''); continue; }
    let line = '';
    for(const tok of par.split(/(\s+)/)){
      if(!tok) continue;
      if(ctx.measureText(line + tok).width <= maxW){ line += tok; continue; }
      if(line.trim()){ out.push(line.trimEnd()); line = ''; }
      const t = tok.trimStart();
      if(ctx.measureText(t).width <= maxW){ line = t; continue; }
      let cur = '';
      for(const ch of Array.from(t)){ if(cur && ctx.measureText(cur + ch).width > maxW){ out.push(cur); cur = ch; } else cur += ch; }
      line = cur;
    }
    out.push(line.trimEnd());
  }
  return out;
}
function composeExportPages(data, o){
  const pageW = o.pageW, pageH = o.pageH, m = o.margin, k = pageW / 1240;   // everything scales from a 1240px-wide design
  const px = (n)=>Math.round(n * k), font = (n, w)=>(w || '400') + ' ' + px(n) + 'px ' + EXPORT_FONT;
  const contentW = pageW - 2 * m, pages = [];
  let cv, ctx, y;
  const newPage = ()=>{
    cv = document.createElement('canvas'); cv.width = pageW; cv.height = pageH;
    ctx = cv.getContext('2d'); ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, pageW, pageH); ctx.textBaseline = 'alphabetic';
    y = m; pages.push({canvas:cv, links:[], used:m});
  };
  const cur = ()=>pages[pages.length - 1];
  const ensure = (h)=>{ if(y + h > pageH - m && y > m + 5) newPage(); };
  const link = (x, yy, w, h, url)=>cur().links.push({x, y:yy, w, h, url});
  const mark = ()=>{ cur().used = Math.max(cur().used, y); };
  newPage();
  ctx.fillStyle = '#0f172a'; ctx.font = font(54, '800'); ctx.fillText('StudyTube Notes', m, y + px(46)); y += px(64);
  ctx.fillStyle = '#64748b'; ctx.font = font(24); ctx.fillText(new Date().toLocaleDateString(undefined, {year:'numeric', month:'long', day:'numeric'}) + '  ·  tap a timestamp to open the video there', m, y + px(22)); y += px(56); mark();

  data.forEach(d=>{
    const vid = d.video.videoId;
    ctx.font = font(38, '800');
    const tl = wrapLines(ctx, d.video.title, contentW), lh = px(48);
    ensure(tl.length * lh + px(120));
    ctx.fillStyle = '#0f172a'; ctx.font = font(38, '800');
    const ty0 = y;
    tl.forEach(l=>{ y += lh; ctx.fillText(l, m, y - px(12)); });
    link(m, ty0, contentW, tl.length * lh, videoLink(vid));
    ctx.fillStyle = '#64748b'; ctx.font = font(25);
    if(d.video.channelTitle){ y += px(34); ctx.fillText(d.video.channelTitle, m, y - px(8)); }
    y += px(22); mark();
    ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = px(3); ctx.beginPath(); ctx.moveTo(m, y); ctx.lineTo(m + px(120), y); ctx.stroke(); y += px(26);

    if(d.checkpoints.length){
      ctx.font = font(27, '700'); let x = m; ctx.fillStyle = '#475569';
      ensure(px(60)); ctx.fillText('Checkpoints', x, y + px(26)); x += ctx.measureText('Checkpoints').width + px(22);
      d.checkpoints.forEach(c=>{
        const label = fmtSecs(c.seconds); ctx.font = font(27, '700'); const w = ctx.measureText(label).width;
        if(x + w > pageW - m){ x = m; y += px(44); ensure(px(50)); }
        ctx.fillStyle = '#0369a1'; ctx.fillText(label, x, y + px(26));
        ctx.fillRect(x, y + px(32), w, px(2)); link(x, y, w, px(40), ytLink(vid, c.seconds));
        x += w + px(26);
      });
      y += px(62); mark();
    }
    d.notes.forEach(n=>{
      const tsLabel = (n.pinned ? '★ ' : '') + '[' + fmtSecs(n.ts) + ']', url = ytLink(vid, n.ts);
      ctx.font = font(30); const bodyLines = n.text ? wrapLines(ctx, n.text, contentW - px(20)) : [];
      let inkC = null, inkW = 0, inkH = 0;
      if(n.ink){
        inkC = inkToCanvas(n.ink, Math.min(contentW - px(20), pageW), true);
        inkW = inkC.width; inkH = inkC.height;
        const maxH = pageH - 2 * m - px(160);
        if(inkH > maxH){ inkW = Math.round(inkW * maxH / inkH); inkH = maxH; }
      }
      const picEls = (n.imgs || []).map(i=>IMGEL[i]).filter(Boolean).map(im=>{
        let w = Math.min(contentW - px(20), im.naturalWidth * k * 1.2), hh = w * im.naturalHeight / im.naturalWidth;
        const mh = pageH - 2 * m - px(160); if(hh > mh){ w = w * mh / hh; hh = mh; }
        return {im, w:Math.round(w), h:Math.round(hh)};
      });
      const blockH = px(50) + bodyLines.length * px(44) + (inkC ? inkH + px(20) : 0) + (picEls.length ? picEls[0].h + px(20) : 0) + px(22);
      ensure(Math.min(blockH, pageH - 2 * m));
      // accent bar + timestamp (link) + small readable url
      const top = y;
      ctx.font = font(30, '800'); const tw = ctx.measureText(tsLabel).width;
      ctx.fillStyle = '#0369a1'; ctx.fillText(tsLabel, m + px(18), y + px(34)); ctx.fillRect(m + px(18), y + px(40), tw, px(2));
      link(m + px(18), y + px(2), tw, px(44), url);
      ctx.fillStyle = '#94a3b8'; ctx.font = font(20); ctx.fillText(shortLink(url), m + px(18) + tw + px(18), y + px(32));
      y += px(52);
      ctx.fillStyle = '#111827'; ctx.font = font(30);
      bodyLines.forEach(l=>{ ctx.fillText(l, m + px(18), y + px(30)); y += px(44); });
      if(inkC){ y += px(6); ctx.drawImage(inkC, m + px(18), y, inkW, inkH); ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.strokeRect(m + px(18), y, inkW, inkH); y += inkH + px(14); }
      let barTop = top;
      picEls.forEach(pe=>{
        if(y + pe.h + px(14) > pageH - m && y > m + 5){
          ctx.fillStyle = '#22d3ee'; ctx.fillRect(m, barTop, px(5), Math.max(px(40), y - barTop - px(6)));
          newPage(); barTop = y;
        }
        y += px(6); ctx.drawImage(pe.im, m + px(18), y, pe.w, pe.h); ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1; ctx.strokeRect(m + px(18), y, pe.w, pe.h); y += pe.h + px(14); mark();
      });
      ctx.fillStyle = '#22d3ee'; ctx.fillRect(m, barTop, px(5), Math.max(px(40), y - barTop - px(6)));
      y += px(22); mark();
    });
    y += px(34);
  });
  return pages;
}
function jpegBytes(canvas, q){
  const b64 = canvas.toDataURL('image/jpeg', q || 0.88).split(',')[1], bin = atob(b64), out = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function buildPdf(pages, pageW, pageH){
  const A4W = 595.28, A4H = 841.89, kx = A4W / pageW, ky = A4H / pageH;
  const enc = new TextEncoder(), chunks = [], offsets = {};
  let off = 0;
  const put = (x)=>{ const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); off += b.length; };
  const obj = (id, body)=>{ offsets[id] = off; put(id + ' 0 obj\n'); put(body); put('\nendobj\n'); };
  let next = 3; const info = [];
  pages.forEach(pg=>{
    const rec = {page:next++, content:next++, image:next++, annots:pg.links.map(()=>next++)}; info.push(rec);
  });
  const infoId = next++;
  put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Count ' + pages.length + ' /Kids [' + info.map(r=>r.page + ' 0 R').join(' ') + '] >>');
  pages.forEach((pg, i)=>{
    const r = info[i], jpg = jpegBytes(pg.canvas);
    obj(r.page, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + A4W + ' ' + A4H + '] /Resources << /XObject << /Im0 ' + r.image + ' 0 R >> >> /Contents ' + r.content + ' 0 R' +
      (r.annots.length ? ' /Annots [' + r.annots.map(a=>a + ' 0 R').join(' ') + ']' : '') + ' >>');
    const cs = 'q ' + A4W + ' 0 0 ' + A4H + ' 0 0 cm /Im0 Do Q';
    obj(r.content, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream');
    offsets[r.image] = off; put(r.image + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pg.canvas.width + ' /Height ' + pg.canvas.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n'); put(jpg); put('\nendstream\nendobj\n');
    pg.links.forEach((l, j)=>{
      const x1 = (l.x * kx).toFixed(2), x2 = ((l.x + l.w) * kx).toFixed(2), y1 = (A4H - (l.y + l.h) * ky).toFixed(2), y2 = (A4H - l.y * ky).toFixed(2);
      const uri = l.url.replace(/[\\()]/g, '\\$&');
      obj(r.annots[j], '<< /Type /Annot /Subtype /Link /Rect [' + x1 + ' ' + y1 + ' ' + x2 + ' ' + y2 + '] /Border [0 0 0] /A << /S /URI /URI (' + uri + ') >> >>');
    });
  });
  obj(infoId, '<< /Title (StudyTube Notes) /Producer (StudyTube) >>');
  const xref = off, total = infoId + 1;
  put('xref\n0 ' + total + '\n0000000000 65535 f \n');
  for(let id = 1; id < total; id++) put(String(offsets[id]).padStart(10, '0') + ' 00000 n \n');
  put('trailer\n<< /Size ' + total + ' /Root 1 0 R /Info ' + infoId + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF');
  const all = new Uint8Array(off); let p = 0;
  chunks.forEach(c=>{ all.set(c, p); p += c.length; });
  return all;
}

/* ---- saving files (web download, iPad/iPhone share sheet, Android share) ---- */
async function saveBinary(filename, blob){
  const P = window.Capacitor && window.Capacitor.Plugins;
  if(IS_NATIVE && P && P.Filesystem && P.Share){
    try{
      const buf = new Uint8Array(await blob.arrayBuffer()); let bin = '';
      for(let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      const r = await P.Filesystem.writeFile({path:filename, data:btoa(bin), directory:'CACHE'});
      await P.Share.share({title:filename, url:r.uri, dialogTitle:'Save or share'});
    }catch(e){ if(!/cancel/i.test(String(e && e.message))) toast('Export failed'); }
    return;
  }
  const iosLike = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if(iosLike && typeof File !== 'undefined'){
    try{
      const f = new File([blob], filename, {type:blob.type});
      if(navigator.canShare && navigator.canShare({files:[f]})){ await navigator.share({files:[f], title:filename}); return; }
    }catch(e){ if(e && e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 8000);
}

async function exportNotes(format, scope){
  scope = scope || 'all';
  const data = collectExport(scope);
  if(!data.length){ toast('No notes to export'); return false; }
  const stamp = new Date().toISOString().slice(0, 10), name = 'studytube-notes-' + stamp;
  const status = document.getElementById('exportStatus');
  const busy = (t)=>{ if(status) status.textContent = t; };
  try{
    if(format === 'json'){
      await saveBinary(name + '.json', new Blob([JSON.stringify(data.map(d=>({video:d.video, notes:d.notes.map(n=>(n.imgs && n.imgs.length) ? Object.assign({}, n, {images:n.imgs.map(i=>IMG[i]).filter(Boolean)}) : n), checkpoints:d.checkpoints})), null, 2)], {type:'application/json'}));
    }else if(format === 'md'){
      await saveBinary(name + '.md', new Blob([exportMarkdown(data)], {type:'text/markdown'}));
    }else if(format === 'html'){
      await saveBinary(name + '.html', new Blob([exportHtml(data)], {type:'text/html'}));
    }else if(format === 'pdf'){
      busy('Building your PDF…'); await preloadExportImgs(data); await new Promise(r=>setTimeout(r, 30));
      const pageW = 1240, pageH = 1754;
      const pages = composeExportPages(data, {pageW, pageH, margin:90});
      pages.forEach((p, i)=>{
        const c = p.canvas.getContext('2d'); c.fillStyle = '#94a3b8'; c.font = '400 20px ' + EXPORT_FONT; c.textAlign = 'center';
        c.fillText('StudyTube  ·  page ' + (i + 1) + ' of ' + pages.length, pageW / 2, pageH - 40); c.textAlign = 'left';
      });
      await saveBinary(name + '.pdf', new Blob([buildPdf(pages, pageW, pageH)], {type:'application/pdf'}));
    }else if(format === 'png'){
      busy('Building your image…'); await preloadExportImgs(data); await new Promise(r=>setTimeout(r, 30));
      const pages = composeExportPages(data, {pageW:1100, pageH:9000, margin:60});
      for(let i = 0; i < pages.length; i++){
        const src = pages[i].canvas, h = Math.min(src.height, pages[i].used + 60);
        const c = document.createElement('canvas'); c.width = src.width; c.height = h; c.getContext('2d').drawImage(src, 0, 0);
        const blob = await new Promise(r=>c.toBlob(r, 'image/png'));
        await saveBinary(name + (pages.length > 1 ? '-' + (i + 1) : '') + '.png', blob);
      }
    }
    busy(''); toast('Exported');
    return true;
  }catch(e){
    console.warn('export failed', e); busy(''); toast('Export failed');
    return false;
  }
}

/* export sheet */
let exportScope = 'all';
function openExport(scope){
  const vidOk = !!(currentVideoId && DB.videos[currentVideoId]);
  const chip = document.getElementById('exportScopeVideo');
  chip.style.display = vidOk ? '' : 'none';
  exportScope = (scope && scope !== 'all' && vidOk) ? 'video' : 'all';
  document.querySelectorAll('#exportScope .tab-chip').forEach(c=>c.classList.toggle('active', c.dataset.scope === exportScope));
  document.getElementById('exportStatus').textContent = '';
  openSheet('sheetExport');
}
document.querySelectorAll('#exportScope .tab-chip').forEach(c=>c.addEventListener('click', ()=>{
  exportScope = c.dataset.scope;
  document.querySelectorAll('#exportScope .tab-chip').forEach(x=>x.classList.toggle('active', x === c));
}));
document.querySelectorAll('#sheetExport [data-fmt]').forEach(b=>b.addEventListener('click', async ()=>{
  const btns = document.querySelectorAll('#sheetExport [data-fmt]'); btns.forEach(x=>x.disabled = true);
  const ok = await exportNotes(b.dataset.fmt, exportScope === 'video' ? currentVideoId : 'all');
  btns.forEach(x=>x.disabled = false);
  if(ok) setTimeout(()=>closeSheet('sheetExport'), 400);
}));
document.getElementById('libExportBtn').addEventListener('click', ()=>openExport('all'));
document.getElementById('btnExportVideo').addEventListener('click', ()=>openExport(currentVideoId));
document.querySelectorAll('[data-exp]').forEach(b=>b.addEventListener('click', ()=>exportNotes(b.dataset.exp, 'all')));

/* ============================================================
   PLAYER TOOLS: speed, skip, A-B loop, reflection pauses, watch log + heat strip, activity tracking
============================================================ */
function pl(){ return (ytPlayer && playerReady) ? ytPlayer : null; }
const SPEEDS_FALLBACK = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
let lastTickAt = Date.now(), lastT = 0, seg = null, firedPause = null, activityFlushAt = 0;

function rate(){ return DB.settings.rate || 1; }
function applyRate(){
  const p = pl(), r = rate();
  try{ if(p && p.setPlaybackRate) p.setPlaybackRate(r); }catch(e){}
  const b = document.getElementById('ctlSpeed'); if(b) b.textContent = (Math.round(r * 100) / 100) + '×';
}
function availableRates(){
  try{ const p = pl(); const r = p && p.getAvailablePlaybackRates && p.getAvailablePlaybackRates(); if(r && r.length > 1) return r.filter(x=>x >= 0.25); }catch(e){}
  return SPEEDS_FALLBACK;
}
function skipBy(d){
  const p = pl(); if(!p) return;
  try{ p.seekTo(Math.max(0, (p.getCurrentTime() || 0) + d), true); }catch(e){}
}
function closeCtlPop(){ const o = document.getElementById('ctlPop'); if(o) o.remove(); }
function openCtlPop(btn, html, onPick){
  closeCtlPop();
  const pop = document.createElement('div'); pop.id = 'ctlPop'; pop.className = 'ctl-pop'; pop.innerHTML = html;
  document.body.appendChild(pop);
  const r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
  pop.style.top = (r.top - h - 6 > 6 ? r.top - h - 6 : r.bottom + 6) + 'px';
  pop.querySelectorAll('[data-v]').forEach(b=>b.addEventListener('click', ()=>{ onPick(b.dataset.v); closeCtlPop(); }));
  setTimeout(()=>document.addEventListener('pointerdown', function h(e){ if(!pop.contains(e.target)){ closeCtlPop(); document.removeEventListener('pointerdown', h, true); } }, true), 0);
}
document.getElementById('ctlSpeed').addEventListener('click', (e)=>{
  const cur = rate();
  openCtlPop(e.currentTarget, '<div class="ctl-list">' + availableRates().map(r=>'<button data-v="' + r + '" class="' + (r === cur ? 'on' : '') + '">' + r + '×</button>').join('') + '</div>',
    (v)=>{ DB.settings.rate = parseFloat(v); saveNow(); applyRate(); });
});
document.getElementById('ctlBack10').addEventListener('click', ()=>skipBy(-10));
document.getElementById('ctlBack5').addEventListener('click', ()=>skipBy(-5));
document.getElementById('ctlFwd5').addEventListener('click', ()=>skipBy(5));
document.getElementById('ctlFwd10').addEventListener('click', ()=>skipBy(10));
window.addEventListener('keydown', (e)=>{
  if(!onPlayerPage() || inkSt || document.querySelector('.sheet-backdrop.open')) return;
  const tg = e.target, tag = tg && tg.tagName;
  if(tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT' || (tg && tg.isContentEditable)) return;
  if(e.ctrlKey || e.metaKey || e.altKey) return;
  if(e.key === 'ArrowLeft'){ skipBy(e.shiftKey ? -10 : -5); e.preventDefault(); }
  else if(e.key === 'ArrowRight'){ skipBy(e.shiftKey ? 10 : 5); e.preventDefault(); }
  else if(e.key === '[' || e.key === ']'){
    const rs = availableRates(); let i = rs.indexOf(rate()); if(i < 0) i = rs.findIndex(x=>x >= rate());
    i = Math.max(0, Math.min(rs.length - 1, i + (e.key === ']' ? 1 : -1)));
    DB.settings.rate = rs[i]; saveNow(); applyRate(); toast('Speed ' + rs[i] + '×');
  }
});

/* ---- A-B loop ---- */
function updateLoopBtn(){
  const b = document.getElementById('ctlLoop'); if(!b) return;
  const lp = currentVideoId && DB.loops[currentVideoId];
  b.classList.toggle('on', !!(lp && lp.b != null));
  b.classList.toggle('half', !!(lp && lp.b == null));
  b.textContent = !lp ? 'A–B' : (lp.b == null ? 'A ▸' : '🔁 ✕');
  b.title = !lp ? 'Loop a section: tap at the start, then at the end' : (lp.b == null ? 'Now tap at the end of the section' : 'Looping ' + fmtSecs(lp.a) + ' to ' + fmtSecs(lp.b) + '. Tap to clear');
}
document.getElementById('ctlLoop').addEventListener('click', ()=>{
  const p = pl(); if(!p || !currentVideoId) return;
  let t = 0; try{ t = p.getCurrentTime() || 0; }catch(e){}
  const lp = DB.loops[currentVideoId];
  if(!lp){ DB.loops[currentVideoId] = {a:t, b:null}; toast('Loop starts at ' + fmtSecs(t) + '. Tap again where it should end.'); }
  else if(lp.b == null){
    if(t <= lp.a + 1){ toast('Play a little further, then tap again'); return; }
    lp.b = t; toast('Looping ' + fmtSecs(lp.a) + ' to ' + fmtSecs(lp.b));
    try{ p.seekTo(lp.a, true); }catch(e){}
  }else{ delete DB.loops[currentVideoId]; toast('Loop cleared'); }
  save(); updateLoopBtn(); drawStrip();
});

/* ---- reflection pause points (a checkpoint can pause the video when playback reaches it) ---- */
function reflectPrompt(c){
  toast('⏸ Pause point. What did you just learn?');
  pendingNoteTs = c.seconds; refreshTsChip();
  const ta = document.getElementById('noteInput'); if(ta && onPlayerPage()) ta.focus();
}

/* ---- watch log ---- */
function segClose(){
  if(!seg) return;
  const s = seg; seg = null;
  if(s.e - s.s < 5) return;
  const arr = DB.sessions[s.vid] || (DB.sessions[s.vid] = []);
  const last = arr[arr.length - 1];
  if(last && Math.abs(last.e - s.s) <= 3 && s.at - last.at < 10 * 60000){ last.e = Math.round(s.e); last.at = s.at; }
  else{ arr.push({id:uid(), s:Math.round(s.s), e:Math.round(s.e), at:s.at}); if(arr.length > 150) arr.splice(0, arr.length - 150); }
  save(true);
  if(currentVideoId === s.vid) renderWatchLog();
}
function dayName(ms){ return new Date(ms).toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'}); }
function renderWatchLog(){
  const el = document.getElementById('watchLog'); if(!el) return;
  const arr = ((currentVideoId && DB.sessions[currentVideoId]) || []).slice().sort((a,b)=>b.at - a.at).slice(0, 30);
  if(!arr.length){ el.innerHTML = ''; return; }
  el.innerHTML = '<div class="section-title" style="margin:14px 0 6px;">Watch log</div>' + arr.map(s=>
    '<div class="log-row"><span>' + fmtSecs(s.s) + ' – ' + fmtSecs(s.e) + '</span><span class="log-day">' + dayName(s.at) + '</span><button data-jump="' + s.s + '" class="mini-link">Jump</button></div>').join('');
  el.querySelectorAll('[data-jump]').forEach(b=>b.addEventListener('click', ()=>{ const p = pl(); if(p) p.seekTo(parseFloat(b.dataset.jump), true); }));
}

/* ---- timeline strip under the video: watched parts as a heat map, loop, checkpoints ---- */
function drawStrip(){
  const cv = document.getElementById('heatStrip'); if(!cv || !currentVideoId || !cv.offsetParent) return;
  const p = pl(); let dur = 0;
  try{ dur = (p && p.getDuration) ? (p.getDuration() || 0) : 0; }catch(e){}
  const r = DB.resume[currentVideoId]; if(!dur && r && r.dur) dur = r.dur;
  const W = Math.max(50, Math.round(cv.clientWidth)), H = 10;
  if(cv.width !== W) cv.width = W; if(cv.height !== H) cv.height = H;
  const c = cv.getContext('2d'); c.clearRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(0, 2, W, H - 4);
  if(!dur) return;
  const bins = Math.min(160, W), counts = new Array(bins).fill(0);
  const list = (DB.sessions[currentVideoId] || []).concat(seg && seg.vid === currentVideoId ? [{s:seg.s, e:seg.e}] : []);
  list.forEach(s=>{
    const b0 = Math.max(0, Math.floor(s.s / dur * bins)), b1 = Math.min(bins - 1, Math.floor(s.e / dur * bins));
    for(let i = b0; i <= b1; i++) counts[i]++;
  });
  const mx = Math.max(1, ...counts), accentRgb = getComputedStyle(document.documentElement).getPropertyValue('--cyan-rgb').trim() || '34,211,238';
  for(let i = 0; i < bins; i++) if(counts[i]){ c.fillStyle = 'rgba(' + accentRgb + ',' + (0.3 + 0.7 * counts[i] / mx).toFixed(2) + ')'; c.fillRect(i * W / bins, 2, W / bins + 0.8, H - 4); }
  const lp = DB.loops[currentVideoId];
  if(lp){
    c.fillStyle = 'rgba(250,204,21,.95)';
    if(lp.b != null) c.fillRect(lp.a / dur * W, H - 3, Math.max(2, (lp.b - lp.a) / dur * W), 3);
    else c.fillRect(lp.a / dur * W, 0, 2, H);
  }
  (DB.checkpoints[currentVideoId] || []).forEach(k=>{ c.fillStyle = k.pause ? '#fb923c' : '#ffffff'; c.fillRect(Math.max(0, k.seconds / dur * W - 1), 0, 2, H); });
  const now = (p && p.getCurrentTime) ? (p.getCurrentTime() || 0) : 0;
  c.fillStyle = '#fff'; c.fillRect(Math.min(W - 2, now / dur * W), 0, 2, H);
}
document.getElementById('heatStrip').addEventListener('pointerdown', (e)=>{
  const p = pl(), cv = e.currentTarget; if(!p) return;
  let dur = 0; try{ dur = p.getDuration() || 0; }catch(err){}
  if(!dur) return;
  const r = cv.getBoundingClientRect(); p.seekTo(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur, true);
});

/* ---- main tick: loop, pause points, watch log, daily activity ---- */
setInterval(()=>{
  const p = pl();
  if(!p || !currentVideoId || !p.getPlayerState){ if(seg) segClose(); return; }
  let st, t;
  try{ st = p.getPlayerState(); t = p.getCurrentTime() || 0; }catch(e){ return; }
  const now = Date.now(), dt = Math.max(0, Math.min(1, (now - lastTickAt) / 1000)); lastTickAt = now;
  const playing = st === 1;
  const lp = DB.loops[currentVideoId];
  if(playing && lp && lp.b != null && t >= lp.b){ try{ p.seekTo(lp.a, true); }catch(e){} t = lp.a; segClose(); }
  if(playing){
    const cps = DB.checkpoints[currentVideoId] || [];
    for(const k of cps){
      if(k.pause && lastT < k.seconds - 0.05 && t >= k.seconds && t - lastT < 2 && firedPause !== k.id){
        firedPause = k.id; try{ p.pauseVideo(); }catch(e){} reflectPrompt(k); break;
      }
    }
    if(firedPause && !cps.some(k=>k.id === firedPause && Math.abs(k.seconds - t) < 3)) firedPause = null;
  }
  lastT = t;
  if(playing){
    if(seg && (seg.vid !== currentVideoId || Math.abs(t - seg.e) > 3)) segClose();
    if(!seg) seg = {vid:currentVideoId, s:t, e:t, at:now};
    seg.e = t; seg.at = now;
    const day = dayKey(now), a = DB.activity[day] || (DB.activity[day] = {});
    a[DEV] = (a[DEV] || 0) + dt;
    if(Math.floor((a[DEV]-dt)/5)!==Math.floor(a[DEV]/5)) queueProgress();
    if(now - activityFlushAt > 15000){ activityFlushAt = now; save(true); }
  }else if(st !== 3 && seg) segClose();
}, 250);
setInterval(()=>{ if(onPlayerPage()) drawStrip(); }, 1000);

/* ---- feed filters ---- */
function hiddenKeywords(){
  return String(DB.settings.hideKeywords || '').split(/[,\n]/).map(s=>s.trim().toLowerCase()).filter(Boolean);
}
function hiddenByKeyword(v, kws){
  if(!kws.length) return false;
  const t = (v.title || '').toLowerCase();
  return kws.some(k=>t.includes(k));
}
function applyThumbMode(){
  const m = DB.settings.thumbMode || 'normal';
  document.body.classList.toggle('thumbs-blur', m === 'blur');
  document.body.classList.toggle('thumbs-off', m === 'text');
}
function initToolSettings(){
  const kw = document.getElementById('setKeywords'); if(kw) kw.value = DB.settings.hideKeywords || '';
  const tm = document.getElementById('setThumbMode'); if(tm) tm.value = DB.settings.thumbMode || 'normal';
  const rw = document.getElementById('setRewindChk'); if(rw) rw.checked = DB.settings.rewind !== false;
  applyThumbMode(); applyRate(); updateLoopBtn(); updateHiddenCount(); renderThemeControls();
}
function updateHiddenCount(){
  const el = document.getElementById('hiddenCount'); if(!el) return;
  const kws = hiddenKeywords();
  const n = kws.length ? Object.values(DB.videos).filter(v=>!v.single && hiddenByKeyword(v, kws)).length : 0;
  el.textContent = kws.length ? (n + ' video' + (n === 1 ? '' : 's') + ' currently hidden') : 'No filter set';
}
document.getElementById('setKeywords').addEventListener('change', (e)=>{ DB.settings.hideKeywords = e.target.value; saveNow(); updateHiddenCount(); renderHome(); renderVideoList(); });
document.getElementById('setThumbMode').addEventListener('change', (e)=>{ DB.settings.thumbMode = e.target.value; saveNow(); applyThumbMode(); });

/* appearance controls */
function renderThemeControls(){
  const cur = (DB.settings.accent || "#B49BFF").toUpperCase(), bgk = BG_THEMES[DB.settings.bgTheme] ? DB.settings.bgTheme : "dusk";
  document.getElementById('accentRow').innerHTML = ACCENTS.map(c=>'<button data-ac="' + c + '" style="--c:' + c + '" class="' + (c.toUpperCase() === cur ? 'on' : '') + '" aria-label="Accent ' + c + '"></button>').join('') +
    '<label class="tc" title="Pick any colour"><input type="color" id="accentCustom" value="' + cur.toLowerCase() + '"></label>';
  document.getElementById('bgRow').innerHTML = Object.entries(BG_THEMES).map(([k, t])=>'<button class="bgb ' + (k === bgk ? 'on' : '') + '" data-bg="' + k + '" style="--c:' + t.deep + ';--c2:' + t.b + '" aria-label="' + t.n + '" title="' + t.n + '"></button>').join('');
  document.querySelectorAll('#accentRow [data-ac]').forEach(b=>b.addEventListener('click', ()=>{ DB.settings.accent = b.dataset.ac; saveNow(); applyTheme(); renderThemeControls(); }));
  document.getElementById('accentCustom').addEventListener('input', (e)=>{ DB.settings.accent = e.target.value; applyTheme(); });
  document.getElementById('accentCustom').addEventListener('change', (e)=>{ DB.settings.accent = e.target.value; saveNow(); applyTheme(); renderThemeControls(); });
  document.querySelectorAll('#bgRow [data-bg]').forEach(b=>b.addEventListener('click', ()=>{ DB.settings.bgTheme = b.dataset.bg; saveNow(); applyTheme(); renderThemeControls(); }));
}
document.getElementById('themeReset').addEventListener('click', ()=>{ delete DB.settings.accent; delete DB.settings.bgTheme; saveNow(); applyTheme(); renderThemeControls(); toast('Colours reset'); });
document.getElementById('setRewindChk').addEventListener('change', (e)=>{ DB.settings.rewind = e.target.checked; saveNow(); });

/* ============================================================
   CLOZE NOTES + SPACED REPETITION (SM-2 style) + NOTE TEMPLATES
   Write {{c1::answer}} in a note (or "question :: answer" on its own line). Each becomes a flashcard.
============================================================ */
const CLOZE_RE = /\{\{c(\d{1,2})::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g;
const MIN = 60000, DAY = 86400000;

function clozeHtml(text){   // for note lists: highlight hidden terms
  return escapeHtml(text).replace(CLOZE_RE, (m, i, a)=>'<span class="cz-chip" title="Flashcard c' + i + '">' + a + '</span>');
}
function nl2br(s){ return s.replace(/\n/g, '<br>'); }
function cardsOfNote(vid, n){
  const text = n.text || '', out = [];
  const idxs = new Set();
  text.replace(CLOZE_RE, (m, i)=>{ idxs.add(parseInt(i, 10)); return m; });
  [...idxs].sort((a,b)=>a - b).forEach(idx=>{
    const render = (reveal)=>nl2br(escapeHtml(text).replace(CLOZE_RE, (m, i, ans, hint)=>{
      if(parseInt(i, 10) !== idx) return ans;
      return reveal ? '<span class="cz-ans">' + ans + '</span>' : '<span class="cz-blank">[' + (hint ? hint : '…') + ']</span>';
    }));
    out.push({key:vid + '|' + n.id + '|' + idx, vid, note:n, front:render(false), back:render(true)});
  });
  text.split('\n').forEach((line, li)=>{
    const m = line.match(/^(.{1,400}?)\s::\s(.{1,800})$/);
    if(m && li < 99 && !/\{\{c\d/.test(line)) out.push({key:vid + '|' + n.id + '|q' + li, vid, note:n, front:escapeHtml(m[1]), back:escapeHtml(m[1]) + '<hr class="card-hr">' + escapeHtml(m[2])});
  });
  return out;
}
function allCards(){
  const out = [];
  for(const vid in DB.notes) for(const n of DB.notes[vid]) if(n && n.text && n.text.includes('::')) out.push(...cardsOfNote(vid, n));
  return out;
}
function newToday(){ const r = DB.settings.revNew; return (r && r.day === dayKey(Date.now())) ? r.n : 0; }
function bumpNew(){ const d = dayKey(Date.now()); DB.settings.revNew = {day:d, n:(DB.settings.revNew && DB.settings.revNew.day === d ? DB.settings.revNew.n : 0) + 1}; }
const NEW_LIMIT = 20;
function reviewQueue(course=null){
  const lessons=course ? new Set(course.vids) : null;
  const now=Date.now(), cards=allCards().filter(c=>!lessons||lessons.has(c.vid)), due=[], fresh=[];
  cards.forEach(c=>{ const s = DB.reviews[c.key]; if(!s) fresh.push(c); else if(s.due <= now) due.push(c); });
  due.sort((a,b)=>DB.reviews[a.key].due - DB.reviews[b.key].due);
  const allowed = Math.max(0, NEW_LIMIT - newToday());
  return {cards,due, fresh, queue:due.concat(fresh.slice(0, allowed)), total:cards.length, fresh_all:fresh.length};
}
function fmtIvl(ms){
  if(ms < 60 * MIN) return Math.max(1, Math.round(ms / MIN)) + 'm';
  if(ms < DAY) return Math.round(ms / (60 * MIN)) + 'h';
  const d = ms / DAY; return d < 30 ? Math.round(d) + 'd' : d < 365 ? Math.round(d / 30) + 'mo' : (d / 365).toFixed(1) + 'y';
}
function schedule(s, grade){   // grade: 0 again, 1 hard, 2 good, 3 easy -> new state
  const st = s ? {...s} : {due:0, ivl:0, ease:2.5, reps:0, lapses:0};
  const now = Date.now();
  if(grade === 0){ st.reps = 0; st.lapses++; st.ease = Math.max(1.3, st.ease - 0.2); st.ivl = 0; st.due = now + 10 * MIN; }
  else{
    let days;
    if(grade === 1){ days = Math.max(1, (st.ivl || 1) * 1.2); st.ease = Math.max(1.3, st.ease - 0.15); }
    else if(grade === 2){ days = st.reps === 0 ? 1 : st.reps === 1 ? 3 : Math.max(st.ivl + 1, st.ivl * st.ease); }
    else{ days = st.reps === 0 ? 4 : Math.max(st.ivl + 2, st.ivl * st.ease * 1.3); st.ease += 0.15; }
    st.ivl = Math.round(days * 10) / 10; st.reps++; st.due = now + st.ivl * DAY;
  }
  st.last = now;
  return st;
}
let rv = null;   // review session
function reviewDueCount(){ try{ const q = reviewQueue(); return q.queue.length; }catch(e){ return 0; } }
function startReview(courseId=null){
  const course=typeof courseId==='string'?DB.courses[courseId]:null;
  if(typeof courseId==='string' && !course) return;
  const q=reviewQueue(course);
  if(!q.queue.length){ if(course) renderCourseSheet(); else gotoLibTab('review'); return; }
  if(course) closeSheet('sheetCourse');
  rv={queue:q.queue.slice(0,60),i:0,done:0,shown:false,courseId:course?.id};
  byId('rvTitle').textContent=course?.name || 'Flashcards';
  byId('reviewOverlay').classList.add('open'); document.body.classList.add('rv-open');
  renderReviewCard();
}
function closeReview(returnToCourse=true){
  const id=rv?.courseId;
  rv=null; byId('reviewOverlay').classList.remove('open'); document.body.classList.remove('rv-open');
  renderHome(); if(byId('page-library').classList.contains('active')) renderLibrary();
  if(returnToCourse && id && DB.courses[id]) openCourse(id);
}
function renderReviewCard(){
  const box = document.getElementById('rvBody'), bar = document.getElementById('rvCount');
  if(!rv) return;
  if(rv.i >= rv.queue.length){
    box.innerHTML = '<div class="rv-done"><div style="font-size:42px;">✓</div><div style="font-size:17px;font-weight:700;margin:8px 0;">Session done</div><div style="color:var(--text-2);font-size:13px;">You reviewed ' + rv.done + ' card' + (rv.done === 1 ? '' : 's') + '.</div><button class="btn primary" id="rvFinish" style="margin-top:16px;">Close</button></div>';
    bar.textContent = ''; byId('rvFinish').addEventListener('click', closeReview); byId('rvFinish').focus(); return;
  }
  const c = rv.queue[rv.i], s = DB.reviews[c.key], v = DB.videos[c.vid];
  bar.textContent = (rv.queue.length - rv.i) + ' left';
  const next = [0, 1, 2, 3].map(g=>{ const ns = schedule(s, g); return fmtIvl(ns.due - Date.now()); });
  box.innerHTML =
    '<div class="rv-src">' + (v ? escapeHtml(v.title) : '') + ' · <button class="mini-link" id="rvOpen">' + icon("circle-play") + fmtSecs(c.note.ts) + '</button>' + (s ? '' : ' · <b>new</b>') + '</div>' +
    '<div class="rv-card">' + (rv.shown ? c.back : c.front) + '</div>' +
    (rv.shown
      ? '<div class="rv-grades"><button data-g="0" class="g0">Again<small>' + next[0] + '</small></button><button data-g="1" class="g1">Hard<small>' + next[1] + '</small></button><button data-g="2" class="g2">Good<small>' + next[2] + '</small></button><button data-g="3" class="g3">Easy<small>' + next[3] + '</small></button></div>'
      : '<button class="btn primary block" id="rvShow" style="margin-top:14px;">Show answer</button>');
  document.getElementById('rvOpen').addEventListener('click', ()=>{ const vid = c.vid, ts = c.note.ts; closeReview(false); openVideoAt(vid, ts); });
  if(!rv.shown) document.getElementById('rvShow').addEventListener('click', ()=>{ rv.shown = true; renderReviewCard(); });
  else box.querySelectorAll('[data-g]').forEach(b=>b.addEventListener('click', ()=>gradeCard(parseInt(b.dataset.g, 10))));
  if(!rv.shown) byId('rvShow').focus({preventScroll:true});
}
function gradeCard(g){
  if(!rv) return;
  const c = rv.queue[rv.i], s = DB.reviews[c.key];
  if(!s) bumpNew();
  DB.reviews[c.key] = schedule(s, g);
  recordReview(c.key,DB.reviews[c.key].last);
  saveNow();
  if(g === 0 && rv.queue.length < 200) rv.queue.push(c);   // see it again in this session
  rv.i++; rv.done++; rv.shown = false; renderReviewCard();
}
document.getElementById('rvClose').addEventListener('click', closeReview);
window.addEventListener('keydown', (e)=>{
  if(!rv) return;
  if(e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return;
  if(e.key === 'Escape') closeReview();
  else if(e.key === ' ' || e.key === 'Enter'){ if(!rv.shown && rv.i < rv.queue.length){ rv.shown = true; renderReviewCard(); e.preventDefault(); } }
  else if(rv.shown && '1234'.includes(e.key)) gradeCard(parseInt(e.key, 10) - 1);
});

function renderReviewTab(el){
  if(!allCards().length){
    el.innerHTML=emptyState('layers','Make your first flashcard','Tap the stacked cards above the note box in the player. Add your question and answer, then come back here to review.','Open a video','one');
    return;
  }
  const q = reviewQueue();
  const learned = Object.values(DB.reviews).filter(s=>s.reps >= 3).length;
  const upcoming = Object.values(DB.reviews).filter(s=>s.due > Date.now() && s.due < Date.now() + 7 * DAY).length;
  el.innerHTML = '<div class="card" style="grid-column:1/-1;"><div class="rv-stats"><div><b>' + q.queue.length + '</b><span>due now</span></div><div><b>' + q.fresh_all + '</b><span>new</span></div><div><b>' + q.total + '</b><span>cards</span></div><div><b>' + learned + '</b><span>mature</span></div></div>' +
    '<button class="btn primary block" id="rvStart" style="margin-top:12px;">' + (q.queue.length ? 'Start review (' + q.queue.length + ')' : 'All caught up') + '</button>' +
    '<p style="font-size:12px;color:var(--text-2);line-height:1.6;margin-top:10px;">Cards come from your notes. Wrap a term like <b>{{c1::this}}</b> to hide it, or write <b>question :: answer</b> on a line. ' + upcoming + ' card' + (upcoming === 1 ? '' : 's') + ' coming up this week. Up to ' + NEW_LIMIT + ' new cards per day.</p></div>';
  if(!q.queue.length) byId('rvStart').textContent=nextReviewLabel(q);
  byId('rvStart').disabled=!q.queue.length; byId('rvStart').addEventListener('click', startReview);
}

/* ---- composer helpers: make a cloze from the selection, and note templates ---- */
// A two-field card uses the same note format as existing backups and exports.
let cardTarget=null;
byId('btnCloze').addEventListener('click',()=>{
  if(!currentVideoId) return;
  if(noteInputEl.selectionStart!==noteInputEl.selectionEnd){ insertCloze(); return; }
  cardTarget={id:currentVideoId,ts:pendingNoteTs ?? curTime()};
  byId('cardStamp').textContent=fmtSecs(cardTarget.ts);
  byId('cardForm').reset();
  openSheet('sheetCard');
});
byId('cardForm').addEventListener('submit',e=>{
  e.preventDefault();
  if(!cardTarget || cardTarget.id!==currentVideoId) return;
  const q=byId('cardQuestion').value.trim(), a=byId('cardAnswer').value.replace(/[\r\n]+/g,' ').trim();
  if(!q || !a){ byId(!q?'cardQuestion':'cardAnswer').focus(); return; }
  if(/\s::\s/.test(q) || /\{\{c\d/.test(q+a)){ toast('Use plain text here. Add special card syntax in a note.'); return; }
  const vid=cardTarget.id;
  DB.notes[vid] ||= [];
  DB.notes[vid].push({id:uid(), text:q+' :: '+a, ts:cardTarget.ts, pinned:false, createdAt:new Date().toISOString()});
  saveNow(); renderNotes(); closeSheet('sheetCard');
  document.querySelector('.pl-scroll').scrollTop=0;
  showCount('dueCount',reviewDueCount());
  toast('Flashcard saved');
});
byId('insertCloze').addEventListener('click',()=>{
  closeSheet('sheetCard'); insertCloze();
});
function insertCloze(){
  const ta = document.getElementById('noteInput');
  const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
  let max = 0; v.replace(CLOZE_RE, (m, i)=>{ max = Math.max(max, parseInt(i, 10)); return m; });
  const n = max + 1, sel = v.slice(a, b);
  ta.value = v.slice(0, a) + '{{c' + n + '::' + sel + '}}' + v.slice(b);
  const pos = sel ? a + ('{{c' + n + '::' + sel + '}}').length : a + ('{{c' + n + '::').length;
  ta.focus(); ta.setSelectionRange(pos, pos); ta.dispatchEvent(new Event('input'));
}
document.getElementById('btnCloze').addEventListener('mousedown', (e)=>e.preventDefault());
document.getElementById('btnStamp').addEventListener('mousedown', (e)=>e.preventDefault());
document.getElementById('btnStamp').addEventListener('click', ()=>{
  const ta = document.getElementById('noteInput'), s = '[' + fmtSecs(Math.max(0, Math.floor(curTime()))) + '] ';
  const a = ta.selectionStart == null ? ta.value.length : ta.selectionStart, b = ta.selectionEnd == null ? a : ta.selectionEnd;
  ta.value = ta.value.slice(0, a) + s + ta.value.slice(b);
  ta.focus(); ta.setSelectionRange(a + s.length, a + s.length); ta.dispatchEvent(new Event('input'));
});
const TEMPLATES = [
  {name:'🩺 Medical (SOAP)', body:'S: \nO: \nA: \nP: '},
  {name:'💻 Problem / Solution', body:'Problem: \nApproach: \nSolution: \nKey idea: '},
  {name:'🗣️ Language word', body:'Word :: meaning\nExample: \nUsage: '},
  {name:'📖 Definition card', body:'Term :: definition\nWhy it matters: \nExample: '},
  {name:'🎨 Art / animation', body:'Technique: \nWhat I noticed: \nTry this: '},
  {name:'🧠 Cloze starter', body:'Key fact: {{c1::}}'}
];
document.getElementById('tplList').innerHTML = TEMPLATES.map((t, i)=>'<button class="btn block" data-tpl="' + i + '" style="margin-bottom:8px;text-align:left;">' + t.name + '</button>').join('');
document.querySelectorAll('#tplList [data-tpl]').forEach(b=>b.addEventListener('click', ()=>{
  const t = TEMPLATES[parseInt(b.dataset.tpl, 10)], ta = document.getElementById('noteInput');
  ta.value = (ta.value ? ta.value + '\n' : '') + t.body; closeSheet('sheetTpl');
  ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.dispatchEvent(new Event('input'));
}));
document.getElementById('btnTpl').addEventListener('click', ()=>openSheet('sheetTpl'));

/* ============================================================
   OPEN A VIDEO AT A TIME, SINGLE-VIDEO MODE, DEEP LINKS
============================================================ */
function parseVideoId(s){
  s = String(s || '').trim();
  if(VID_RE.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/|\/v\/)([\w-]{11})/);
  return m ? m[1] : null;
}
function parseTimeParam(s){
  if(!s) return 0;
  const m = String(s).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if(!m) return 0;
  return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
}
function openVideoAt(vid, ts){
  if(!DB.videos[vid]) return false;
  openPlayer(vid, ts);
  return true;
}
async function openSingleVideo(input, t){
  if(playlists?.playlistOnly(input)){
    playlists.open(null,input.trim()); return true;
  }
  const id = parseVideoId(input);
  if(!id){ toast('That does not look like a YouTube video link'); return false; }
  let lookup;
  if(!DB.videos[id]){
    const url = 'https://www.youtube.com/watch?v=' + id;
    lookup = tryOembed(url);
    DB.videos[id] = {videoId:id, channelId:'', channelTitle:'', title:'YouTube video ' + id,
      thumb:'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg', published:new Date().toISOString(), url, seen:true, single:true};
    saveNow();
  }
  openPlayer(id, t || undefined);
  const originalRecord=DB.videos[id];
  // Metadata is optional. A slow relay must never block starting a lesson.
  if(lookup) lookup.then(info=>{
    const v=DB.videos[id];
    if(!info || !v || v!==originalRecord) return;
    v.title=info.title||v.title; v.channelTitle=info.authorName||v.channelTitle;
    if(info.thumb) v.thumb=info.thumb;
    saveNow();
    if(currentVideoId===id){
      byId('playerTitle').textContent=v.title; byId('miniTitle').textContent=v.title;
      byId('playerChannel').textContent=v.channelTitle;
    }
    if(byId('page-library').classList.contains('active')) renderLibrary();
    if(byId('page-home').classList.contains('active')) renderHome();
  });
  return true;
}
function deepLinkFor(vid, ts){ return setupBaseUrl() + '#v=' + vid + '&t=' + Math.max(0, Math.floor(ts || 0)); }
function handleDeepLink(){
  const m = location.hash.match(/^#v=([\w-]{11})(?:&t=(\d+))?$/);
  if(!m) return;
  try{ history.replaceState(null, '', location.pathname + location.search); }catch(e){}
  openSingleVideo(m[1], parseInt(m[2] || '0', 10));
}
window.addEventListener('hashchange', handleDeepLink);

document.getElementById('qaOne').addEventListener('click', ()=>{ document.getElementById('oneInput').value = ''; openSheet('sheetOne'); setTimeout(()=>document.getElementById('oneInput').focus(), 100); });
document.getElementById('oneGo').addEventListener('click', async ()=>{
  const b = document.getElementById('oneGo'); b.disabled = true; b.textContent = 'Opening…';
  const m = document.getElementById('oneInput').value.match(/[?&#]t=([\dhms]+)/);
  const ok = await openSingleVideo(document.getElementById('oneInput').value, m ? parseTimeParam(m[1]) : 0);
  b.disabled = false; b.textContent = 'Open'; if(ok) closeSheet('sheetOne');
});
document.getElementById('oneInput').addEventListener('keydown', (e)=>{ if(e.key === 'Enter') document.getElementById('oneGo').click(); });

/* ============================================================
   LOCAL VIDEO / AUDIO FILES (kept on this device; notes and resume work the same)
============================================================ */
function idb(){
  return new Promise((res, rej)=>{
    const r = indexedDB.open('studytube_files', 1);
    r.onupgradeneeded = ()=>r.result.createObjectStore('f');
    r.onsuccess = ()=>res(r.result); r.onerror = ()=>rej(r.error);
  });
}
async function fileTransaction(mode,action){
  const db=await idb();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('f',mode), request=action(tx.objectStore('f'));
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error||new Error('Media transaction interrupted'));
    });
  }finally{ db.close(); }
}
const idbGet=id=>fileTransaction('readonly',store=>store.get(id));
const idbPut=(id,blob)=>fileTransaction('readwrite',store=>store.put(blob,id));
function fileSize(bytes){
  const units=['B','KB','MB','GB','TB'];
  const ix=bytes>0?Math.min(4,Math.floor(Math.log(bytes)/Math.log(1024))):0;
  return (bytes/1024**ix).toLocaleString(undefined,{maximumFractionDigits:ix?1:0})+' '+units[ix];
}
function titleFromFile(name){ return name?.replace(/\.[^.]+$/,'') || 'Local recording'; }
function localMeta(id,file){
  return {videoId:id,channelId:'',channelTitle:'Local file',title:titleFromFile(file.name),
    published:new Date().toISOString(),url:'',thumb:'',single:true,local:true,seen:true,
    fileBytes:file.size,fileName:file.name||'',fileType:file.type||''};
}
let mediaRows=[], mediaRequest=0;
async function mediaIndex(){
  const rows=new Map();
  // Keep only metadata while stepping over Blob records, never read video bytes into JS.
  await fileTransaction('readonly',store=>{
    const req=store.openCursor();
    req.onsuccess=()=>{
      const cursor=req.result; if(!cursor) return;
      const file=cursor.value;
      const id=cursor.key, v=DB.videos[id];
      rows.set(id,{id,title:v?.title||titleFromFile(file.name),bytes:file.size,type:file.type,
        status:v?.local?'saved':'loose',fileName:file.name||''});
      cursor.continue();
    };
    return req;
  });
  for(const v of Object.values(DB.videos)){
    if(v.local && !rows.has(v.videoId)) rows.set(v.videoId,{id:v.videoId,title:v.title,type:v.fileType,status:'missing',bytes:0});
  }
  return Array.from(rows.values()).sort((a,b)=>b.bytes-a.bytes || a.title.localeCompare(b.title));
}
async function openStorage(){
  byId('storageSearch').value=''; byId('storageFilter').value='all';
  byId('storageList').replaceChildren(); byId('storageSummary').textContent='Checking this device…';
  openSheet('sheetStorage'); byId('sheetStorage').querySelector('.sheet').scrollTop=0;
  await refreshStorage();
}
async function refreshStorage(){
  const request=++mediaRequest;
  try{
    const [rows,estimate]=await Promise.all([mediaIndex(),navigator.storage?.estimate?.().catch(()=>null)]);
    if(request!==mediaRequest) return;
    mediaRows=rows;
    const total=rows.reduce((n,r)=>n+r.bytes,0);
    const missing=rows.filter(r=>r.status==='missing').length;
    // The reported origin usage can lag a just-committed media file.
    const pct=estimate?.quota?Math.min(100,100*total/estimate.quota):0;
    byId('storageSummary').innerHTML='<div class="storage-total"><span>'+icon('hard-drive')+'</span><div><strong>'+fileSize(total)+'</strong> saved media<small>'+
      (rows.length-missing)+' on device · '+missing+' missing</small></div></div>'+
      (estimate?.quota?'<div class="vprog"><i style="width:'+pct+'%"></i></div><small>Saved media · '+(pct>0&&pct<1?'&lt;1':Math.round(pct))+'% of estimated '+fileSize(estimate.quota)+' quota</small>':'');
    paintStorage();
  }catch{
    byId('storageSummary').textContent='Storage is unavailable here. Try the installed app or allow site storage.';
    byId('storageList').replaceChildren();
  }
}
function paintStorage(){
  const q=byId('storageSearch').value.trim().toLowerCase(), status=byId('storageFilter').value;
  const list=byId('storageList');
  list.innerHTML=mediaRows.map((row,index)=>{
    if((status!=='all'&&row.status!==status) || !(row.title+' '+(row.fileName||'')).toLowerCase().includes(q)) return '';
    const audio=row.type?.startsWith('audio'), missing=row.status==='missing', loose=row.status==='loose';
    const state=missing?'Missing from device':loose?'Unlinked · '+fileSize(row.bytes):fileSize(row.bytes);
    const count=DB.notes[row.id]?.length||0;
    return '<div class="storage-entry '+row.status+'" data-file="'+index+'">'+icon(missing?'unlink':audio?'file-audio':'file-video')+
      '<div><strong>'+escapeHtml(row.title)+'</strong><small>'+state+' · '+count+(count===1?' note':' notes')+'</small></div>'+
      '<button class="btn sm soft" data-media="'+(missing?'link':loose?'recover':'play')+'">'+(missing?'Relink':loose?'Recover':'Open')+'</button>'+
      (missing?'':'<button class="icon-btn" data-media="remove" title="Remove saved file" aria-label="Remove saved file '+escapeHtml(row.title)+'">'+icon('trash-2')+'</button>')+'</div>';
  }).join('') || '<p class="hint">'+(mediaRows.length?'No matching files.':'Open a local video or audio file to save it here.')+'</p>';
}
byId('storageSearch').oninput=paintStorage;
byId('storageFilter').onchange=paintStorage;
byId('storageAdd').onclick=()=>{ closeSheet('sheetStorage'); pickLocalFile(null); };
byId('storageList').onclick=async e=>{
  const btn=e.target.closest('[data-media]'); if(!btn) return;
  const row=mediaRows[+btn.closest('[data-file]').dataset.file]; if(!row) return;
  const id=row.id, action=btn.dataset.media;
  if(action==='link'){ pickLocalFile(id,true); return; }
  if(action==='play'){ closeSheet('sheetStorage'); openPlayer(id,undefined,null); return; }
  btn.disabled=true;
  try{
    if(action==='recover'){
      const blob=await idbGet(id); if(!blob) throw new Error();
      if(!DB.videos[id]) DB.videos[id]=localMeta(id,blob);
      saveNow(); renderAll(); toast('File returned to your library');
    }else if(action==='remove'){
      if(!confirm('Remove the saved copy of “'+row.title+'” from StudyTube? Your notes, progress and original file stay intact. You will need the original to play it again.')) return;
      if(currentVideoId===id){
        ytPlayer?.pauseVideo?.(); saveResumePosition(); segClose(); saveComposerDraft(); flushPendingSave();
      }
      await fileTransaction('readwrite',store=>store.delete(id));
      if(currentVideoId===id){
        pipReport(false); dockClosed=!onPlayerPage(); ++loadToken;
        await loadLocalVideo(id,0); updateDockMode();
      }
      toast('Saved copy removed');
    }
    await refreshStorage();
  }catch{ toast('Could not update this file. Try again.'); }
  finally{btn.disabled=false;}
};

let localUrl = null;
function teardownLocal(){
  if(ytPlayer && ytPlayer.__local){
    try{ ytPlayer.destroy(); }catch(e){}
    ytPlayer = null; playerReady = false;
  }
  if(localUrl){ try{ URL.revokeObjectURL(localUrl); }catch(e){} localUrl = null; }
  const m = document.getElementById('ytMount'); if(m && m.tagName === 'VIDEO') m.remove();
  ensureMount();
}
function makeLocalAdapter(el){
  return {__local:true,
    getCurrentTime:()=>el.currentTime || 0, getDuration:()=>isFinite(el.duration) ? el.duration : 0,
    seekTo:(s)=>{ el.currentTime = Math.max(0, s); }, playVideo:()=>el.play().catch(()=>{if(ytPlayer?.__local&&byId('ytMount')===el)playBlocked(loadToken);}), pauseVideo:()=>el.pause(),
    getPlayerState:()=>el.ended ? 0 : (el.paused ? 2 : 1), setPlaybackRate:(r)=>{ el.playbackRate = r; }, getPlaybackRate:()=>el.playbackRate,
    getAvailablePlaybackRates:()=>[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3],
    loadVideoById:()=>{}, destroy:()=>{ try{ el.pause(); el.removeAttribute('src'); el.load(); }catch(e){} el.remove(); }};
}
async function loadLocalVideo(vid, startAt){
  clearTimeout(apiWatchdog); hidePlayerFallback(); clearInterval(resumePollTimer);
  if(ytPlayer){ try{ ytPlayer.destroy(); }catch(e){} ytPlayer = null; }
  playerReady = false; pendingVideo = null; teardownLocal();
  const token=loadToken;
  const blob = await idbGet(vid).catch(()=>null);
  if(token!==loadToken || currentVideoId !== vid) return;
  if(!blob){
    const el = document.getElementById('playerFallback');
    el.innerHTML = '<div class="fb-title">This file is not on this device</div><div class="fb-sub">Choose the same file again to watch it here. Your notes are safe.</div><div class="mini-btns"><button id="fbPick">Choose file</button></div>';
    el.classList.add('show');
    document.getElementById('fbPick').onclick = ()=>pickLocalFile(vid);
    return;
  }
  const wrap = document.getElementById('playerWrap'), old = document.getElementById('ytMount'); if(old) old.remove();
  const el = document.createElement('video');
  el.id = 'ytMount'; el.controls = true; el.playsInline = true; el.setAttribute('playsinline', ''); el.preload = 'metadata';
  localUrl = URL.createObjectURL(blob); el.src = localUrl;
  wrap.insertBefore(el, wrap.firstChild);
  const ad = makeLocalAdapter(el);
  el.addEventListener('loadedmetadata', ()=>{
    if(token!==loadToken||ytPlayer!==ad)return;
    if(startAt>0)el.currentTime=startAt;
    applyRate();
    tryPlay(token);
  },{once:true});
  for(const [name,data] of [['play',1],['pause',2],['ended',0]]){
    el.addEventListener(name,()=>{if(token===loadToken)onPlayerStateChange({data,target:ad});});
  }
  ytPlayer = ad; playerReady = true; startResumePolling(); applyRate();
}
function pickLocalFile(existingId, fromStorage=false){
  const original=DB;
  const inp = document.getElementById('localFileInput');
  inp.onchange = async ()=>{
    const f = inp.files && inp.files[0]; inp.value = '';
    if(!f) return;
    const id = existingId || ('L' + Array.from(crypto.getRandomValues(new Uint8Array(10))).map(b=>'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'[b % 64]).join(''));
    if(DB!==original) return;
    const old=DB.videos[id];
    if(old && ((old.fileBytes && old.fileBytes!==f.size) || (old.fileName ? f.name!==old.fileName : old.title!==titleFromFile(f.name)))){
      if(!confirm('This file differs from “'+old.title+'”. Use it with the existing notes and timestamps?')) return;
    }
    try{ await idbPut(id, f); }catch(e){ toast('Could not save this file. Check available storage.'); return; }
    if(DB!==original) return;
    if(!old) DB.videos[id]=localMeta(id,f);
    else Object.assign(old,{fileBytes:f.size,fileName:f.name,fileType:f.type});
    saveNow();
    if(fromStorage){
      if(currentVideoId===id) loadVideoInPlayer(id,DB.resume[id]?.seconds||0);
      await refreshStorage(); toast('File reconnected');
    }else openPlayer(id);

  };
  inp.click();
}
document.getElementById('qaLocal').addEventListener('click', ()=>pickLocalFile(null));

/* ============================================================
   COURSES (ordered playlists across channels, progress, optional prerequisite locks)
============================================================ */
function courseProgress(c){
  const vids = c.vids.filter(v=>DB.videos[v]);
  const done = vids.filter(v=>DB.completed.includes(v)).length;
  return {done, total:vids.length, pct:vids.length ? Math.round(done / vids.length * 100) : 0};
}
function courseLocked(c, i){ return !!c.lock && i > 0 && !DB.completed.includes(c.vids[i - 1]); }
function importLessons({target,id,rows,name,story}){
  const old=target?DB.courses[target]:null;
  if(target&&!old) return 'This course has changed. Reopen it to import.';
  const cid=target||uid(), prev=new Set(old?.vids||[]);
  const add=rows.filter(row=>!prev.has(row.id));
  if(!add.length) return 'All of these lessons are already in the course.';
  const course=old?{...old,vids:[...old.vids]}:{id:cid,name,vids:[],lock:false,createdAt:new Date().toISOString()};
  if(id) course.playlist=id;
  const videos={...DB.videos};
  for(const row of add){
    const oldVideo=videos[row.id];
    if(!oldVideo){
      videos[row.id]={videoId:row.id,channelId:row.channelId,channelTitle:row.author,title:row.title,
        thumb:'https://i.ytimg.com/vi/'+row.id+'/hqdefault.jpg',url:'https://www.youtube.com/watch?v='+row.id,
        published:new Date().toISOString(),seen:true,single:true};
    }else if(oldVideo.title==='YouTube video '+row.id && !oldVideo.local){
      videos[row.id]={...oldVideo,title:row.title,channelTitle:oldVideo.channelTitle||row.author};
    }
    course.vids.push(row.id);
  }
  const courses={...DB.courses,[cid]:course};
  if(!persistLibrary({...DB,videos,courses})) return 'There is not enough space to save this course. Select fewer lessons or free up site storage.';
  DB.courses=courses; DB.videos=videos; markDirty(false); queueProgress();
  closeSheet('sheetPlaylist');gotoLibTab('courses');
  if(story) adventures.open(cid); else openCourse(cid);
  if(!story) toast(add.length+' lesson'+(add.length===1?'':'s')+' added');
  return '';
}
function renderCoursesTab(el){
  const list=Object.values(DB.courses).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
  el.innerHTML='<div class="course-tools"><button class="btn primary" id="coursePlaylist">'+icon('list-video')+' Add playlist</button>'+
    '<button class="btn" id="courseNew">'+icon('plus')+' New course</button></div>'+
    '<button class="isles-call rw-entry" id="robotList">'+icon('zap')+'<span>Robot Workshop<small>Customize your builds and visit the Robot Museum</small></span>'+icon('chevron-right')+'</button>'+
    '<button class="isles-call" id="courseWorld">'+icon('map-pin')+'<span>Story mode<small>Explore Lantern Isles</small></span>'+icon('chevron-right')+'</button>'+
    (list.length ? list.map(c=>{
      const p=courseProgress(c);
      return '<button class="card course-card" data-course="'+escapeHtml(c.id)+'"><span class="row-between"><strong>'+escapeHtml(c.name)+
        (c.lock?' '+icon('lock-keyhole'):'')+'</strong><span class="badge">'+p.done+' / '+p.total+'</span></span>'+
        '<span class="vprog big"><i style="width:'+p.pct+'%"></i></span><small>'+(p.total&&p.total===p.done?'All lessons complete':p.pct+'% complete')+
        (c.playlist?' · From playlist':'')+'</small></button>';
    }).join(''):'<div class="empty-state" style="grid-column:1/-1;"><div class="ei">'+icon('graduation-cap')+'</div><div class="et">No courses yet</div><div class="es">Import a YouTube playlist or build a course from your library.</div></div>');
  byId('courseNew').onclick=()=>newCourse();
  byId('coursePlaylist').onclick=()=>playlists.open();
  byId('robotList').onclick=()=>workshop.hub();
  byId('courseWorld').onclick=()=>adventures.open();
  el.querySelectorAll('[data-course]').forEach(c=>c.addEventListener('click',()=>openCourse(c.dataset.course)));
}

function newCourse(thenAddVid,existing=null){
  const field=byId('courseName'), form=byId('courseForm');
  field.value=existing?.name||'';
  byId('fromList').hidden=!!(existing||thenAddVid);
  byId('coursePrompt').textContent=existing?'Rename course':'New course';
  form.querySelector('[type=submit]').textContent=existing?'Save changes':'Create course';
  form.onsubmit=e=>{
    e.preventDefault();
    const name=field.value.trim().slice(0,80);
    if(!name){ field.focus(); return; }
    const id=existing?.id||uid();
    if(existing) existing.name=name;
    else DB.courses[id]={id,name,vids:thenAddVid?[thenAddVid]:[],lock:false,createdAt:new Date().toISOString()};
    saveNow(); closeSheet('sheetName');
    if(thenAddVid){ toast('Video added to course'); return; }
    gotoLibTab('courses'); openCourse(id);
  };
  openSheet('sheetName');
}
let openCourseId = null, coursePickQ = '';
let editOrder=false;
function openCourse(id){ openCourseId = id; coursePickQ = ''; editOrder=false; renderCourseSheet(); openSheet('sheetCourse'); byId('sheetCourse').querySelector('.sheet').scrollTop=0; }
function renderCourseSheet(){
  const c = DB.courses[openCourseId]; if(!c){ closeSheet('sheetCourse'); return; }
  const p = courseProgress(c), box = document.getElementById('courseBody'), queue=reviewQueue(c);
  const current=c.vids.findIndex((v,i)=>DB.videos[v]&&!DB.completed.includes(v)&&!courseLocked(c,i));
  box.innerHTML = '<div class="row-between"><div style="font-weight:800;font-size:16px;">' + escapeHtml(c.name) + '</div><span class="badge">' + p.done + '/' + p.total + '</span></div>' +
    '<div class="vprog big" style="margin:8px 0 10px;"><i style="width:' + p.pct + '%"></i></div>' +
    (current>=0?'<button class="course-start" id="courseContinue">'+icon('circle-play')+'<span><b>'+
      (p.done||DB.resume[c.vids[current]]?.seconds?'Continue course':'Start course')+'</b><small>Lesson '+(current+1)+' · '+
      escapeHtml(DB.videos[c.vids[current]].title)+'</small></span>'+icon('arrow-right')+'</button>':'')+
    (p.total>1?'<label class="flow-setting"><span>After each lesson · All courses</span><select id="courseMode" aria-label="After a lesson in any course">'+byId('lessonMode').innerHTML+'</select></label>':'')+
    '<div class="course-tools"><button class="btn sm soft" id="appendPlaylist">'+icon('list-video')+' Add playlist</button><button class="btn sm" id="courseAdd">'+icon('plus')+' Add videos</button></div>'+
    (c.playlist?'<button class="text-link" id="recheckPlaylist">'+icon('refresh-cw')+' Check playlist for new lessons</button>':'')+
    '<div id="coursePicker"></div>'+
    '<button id="courseRobot" class="isles-call rw-entry">'+icon('zap')+'<span>Robot Workshop<small>'+(DB.robots['course:'+c.id]?.graduated?'View your finished robot':workshop.complete(c)?'Reveal in 3D and add to your museum':'Earn 25 coins per lesson')+'</small></span>'+icon('chevron-right')+'</button>'+
    '<div class="course-study"><span class="tile-icon lavender">'+icon('layers')+'</span><div><strong>Course flashcards</strong><small>'+nextReviewLabel(queue)+'</small></div>'+
    (queue.queue.length?'<button id="courseReview" class="btn sm primary">Review</button>':'')+'</div>'+
    '<label class="set-row"><span>Lock each video until the one before it is completed</span><input type="checkbox" id="courseLock"' + (c.lock ? ' checked' : '') + '></label>' +
    '<div class="row-between course-index"><b>Lessons</b>'+(c.vids.length?'<button id="editOrder" class="text-link">'+(editOrder?'Done editing':'Edit order')+'</button>':'')+'</div>'+
    '<div id="courseVids">' + (c.vids.length ? c.vids.map((vid,i)=>{
      const v=DB.videos[vid], lk=courseLocked(c,i), dn=DB.completed.includes(vid);
      const action=(key,glyph,label,off=false)=>'<button class="icon-btn" aria-label="'+label+' lesson '+(i+1)+'" data-'+key+'="'+i+'" '+(off?'disabled':'')+'>'+icon(glyph)+'</button>';
      return '<div class="course-row'+(lk?' locked':'')+(dn?' cleared':'')+'"><button data-play="'+i+'" class="course-open"><span class="cr-n">'+(dn?icon('circle-check'):lk?icon('lock-keyhole'):i+1)+'</span><span class="cr-t">'+
        (v?escapeHtml(v.title):'Video unavailable')+'</span>'+(editOrder?'':icon('circle-play'))+'</button>'+
        (editOrder?'<div class="row-edit">'+action('up','arrow-up','Move up',!i)+action('down','arrow-down','Move down',i===c.vids.length-1)+action('rm','x','Remove')+'</div>':'')+'</div>';
    }).join(''):'<p class="hint">Add a playlist or pick videos from your library.</p>')+'</div>'+
    '<button class="isles-call" id="playCourseStory">'+icon('map-pin')+'<span>Story mode<small>'+ (DB.isles[c.id]?'Optional · '+Math.floor(DB.isles[c.id].stage/2)+' / 5 beacons':'Optional adventure and boss fights')+'</small></span>'+icon('chevron-right')+'</button>'+
    '<div class="course-footer"><button class="btn sm" id="courseShare">Share</button><button class="btn sm" id="courseRename">Rename</button><button class="btn sm danger" id="courseDel">Delete</button></div>';
  byId('editOrder')?.addEventListener('click',()=>{editOrder=!editOrder;renderCourseSheet();});
  if(byId('courseMode'))lessonFlow.configure(byId('courseMode'));
  byId('courseContinue')?.addEventListener('click',()=>box.querySelector('[data-play="'+current+'"]')?.click());
  byId('appendPlaylist').onclick=()=>playlists.open(c);
  byId('recheckPlaylist')?.addEventListener('click',()=>playlists.open(c,'https://www.youtube.com/playlist?list='+c.playlist));
  byId('courseRobot').onclick=()=>workshop.editor(c.id,{final:!!DB.robots['course:'+c.id]?.graduated,claim:true});
  byId('playCourseStory').onclick=()=>adventures.open(c.id);
  byId('courseReview')?.addEventListener('click',()=>startReview(c.id));
  document.getElementById('courseLock').addEventListener('change', (e)=>{ c.lock = e.target.checked; saveNow(); renderCourseSheet(); });
  box.querySelectorAll('[data-play]').forEach(b=>b.addEventListener('click', ()=>{
    const i = +b.dataset.play, vid = c.vids[i];
    if(!DB.videos[vid]){ toast('That video is not on this device yet'); return; }
    if(courseLocked(c, i)){ toast('Finish the previous video first'); return; }
    closeSheet('sheetCourse'); openPlayer(vid,undefined,c.id,true);
  }));
  const mv = (i, d)=>{ const j = i + d; if(j < 0 || j >= c.vids.length) return; [c.vids[i], c.vids[j]] = [c.vids[j], c.vids[i]]; saveNow(); renderCourseSheet(); };
  box.querySelectorAll('[data-up]').forEach(b=>b.addEventListener('click', ()=>mv(+b.dataset.up, -1)));
  box.querySelectorAll('[data-down]').forEach(b=>b.addEventListener('click', ()=>mv(+b.dataset.down, 1)));
  box.querySelectorAll('[data-rm]').forEach(b=>b.addEventListener('click', ()=>{ c.vids.splice(+b.dataset.rm, 1); saveNow(); renderCourseSheet(); }));
  document.getElementById('courseAdd').addEventListener('click', ()=>renderCoursePicker());
  document.getElementById('courseShare').addEventListener('click', ()=>shareCourse(c));
  byId('courseRename').onclick=()=>newCourse(null,c);
  document.getElementById('courseDel').addEventListener('click', ()=>{ if(confirm('Delete this course? Your videos and notes stay.')){ delete DB.courses[c.id]; delete DB.isles[c.id]; if(!DB.robots['course:'+c.id]?.graduated) delete DB.robots['course:'+c.id]; if(DB.settings.storyCourse===c.id) delete DB.settings.storyCourse; saveNow(); closeSheet('sheetCourse'); renderLibrary(); } });
}
function renderCoursePicker(){
  const c = DB.courses[openCourseId]; if(!c) return;
  const box = document.getElementById('coursePicker');
  box.innerHTML = '<input type="search" id="cpQ" placeholder="Search your videos…" value="' + escapeHtml(coursePickQ) + '" style="margin:12px 0 8px;"><div id="cpList"></div>';
  const draw = ()=>{
    const q = coursePickQ.toLowerCase();
    const list = Object.values(DB.videos).filter(v=>!c.vids.includes(v.videoId) && (!q || v.title.toLowerCase().includes(q) || (v.channelTitle || '').toLowerCase().includes(q)))
      .sort((a,b)=>new Date(b.published) - new Date(a.published)).slice(0, 25);
    document.getElementById('cpList').innerHTML = list.length ? list.map(v=>'<div class="course-row"><span class="cr-t">' + escapeHtml(v.title) + '<small>' + escapeHtml(v.channelTitle || '') + '</small></span><span class="mini-btns"><button data-add="' + v.videoId + '">＋</button></span></div>').join('') : '<p style="font-size:12px;color:var(--text-3);">No matching videos.</p>';
    document.querySelectorAll('#cpList [data-add]').forEach(b=>b.addEventListener('click', ()=>{ c.vids.push(b.dataset.add); saveNow(); renderCourseSheet(); renderCoursePicker(); }));
  };
  document.getElementById('cpQ').addEventListener('input', (e)=>{ coursePickQ = e.target.value; draw(); });
  draw();
}
async function shareCourse(c){
  const p = courseProgress(c);
  let h = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + escapeHtml(c.name) + '</title><style>body{font-family:' + EXPORT_FONT.replace(/"/g, "'") + ';max-width:720px;margin:32px auto;padding:0 18px;color:#0f172a;line-height:1.5}h1{margin-bottom:2px}.sub{color:#64748b;margin-bottom:18px}ol{padding-left:22px}li{margin:10px 0}a{color:#0369a1;text-decoration:none}small{color:#64748b;display:block}.bar{height:8px;background:#e2e8f0;border-radius:9px;overflow:hidden;margin:6px 0 18px}.bar i{display:block;height:100%;background:#22d3ee}</style></head><body><h1>' + escapeHtml(c.name) + '</h1><div class="sub">' + c.vids.length + ' videos · shared from StudyTube</div><div class="bar"><i style="width:' + p.pct + '%"></i></div><ol>';
  c.vids.forEach(vid=>{ const v = DB.videos[vid]; if(!v) return; h += '<li><a href="' + videoLink(vid) + '">' + escapeHtml(v.title) + '</a><small>' + escapeHtml(v.channelTitle || '') + '</small></li>'; });
  h += '</ol></body></html>';
  await saveBinary(c.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() + '-course.html', new Blob([h], {type:'text/html'}));
}
document.getElementById('btnCourseAdd').addEventListener('click', ()=>{
  if(!currentVideoId) return;
  const list = Object.values(DB.courses);
  const box = document.getElementById('coursePickBody');
  box.innerHTML = (list.length ? list.map(c=>'<button class="btn block" data-cp="' + c.id + '" style="margin-bottom:8px;text-align:left;">' + (c.vids.includes(currentVideoId) ? '✅ ' : '') + '' + escapeHtml(c.name) + '</button>').join('') : '<p style="font-size:12px;color:var(--text-3);">No courses yet.</p>') +
    '<button class="btn primary block" id="cpNew" style="margin-top:6px;">＋ New course with this video</button>';
  box.querySelectorAll('[data-cp]').forEach(b=>b.addEventListener('click', ()=>{
    const c = DB.courses[b.dataset.cp], i = c.vids.indexOf(currentVideoId);
    if(i >= 0){ c.vids.splice(i, 1); toast('Removed from ' + c.name); } else{ c.vids.push(currentVideoId); toast('Added to ' + c.name); }
    saveNow(); closeSheet('sheetCoursePick');
  }));
  document.getElementById('cpNew').addEventListener('click', ()=>{ closeSheet('sheetCoursePick'); newCourse(currentVideoId); });
  openSheet('sheetCoursePick');
});

/* ============================================================
   LIBRARY: unfinished list, priority matrix, stats + heat map
============================================================ */
function progressPct(vid){ const r = DB.resume[vid]; return (r && r.dur > 0) ? Math.min(100, Math.round(r.seconds / r.dur * 100)) : null; }
function renderProgressTab(el){
  const rows = Object.entries(DB.resume).filter(([vid, r])=>DB.videos[vid] && r.dur > 0 && r.seconds > 5 && !DB.completed.includes(vid))
    .map(([vid, r])=>({vid, pct:Math.min(100, r.seconds / r.dur * 100), at:Date.parse(r.updatedAt) || 0}))
    .filter(x=>x.pct < 95).sort((a,b)=>(b.pct - a.pct) || (b.at - a.at));
  if(!rows.length){ el.innerHTML = '<div class="empty-state"><div class="ei">'+icon('clock-3')+'</div><div class="et">Nothing half-finished</div><div class="es">Videos you start but do not finish appear here, closest to done first.</div></div>'; return; }
  el.innerHTML = rows.map(x=>videoCardHtml(DB.videos[x.vid], {progress:DB.resume[x.vid].seconds})).join('');
  attachVideoCardEvents(el);
}
const QUADS = {do:['🔥 Do first', 'Urgent and important'], plan:['📅 Schedule', 'Important, not urgent'], quick:['⚡ Quick wins', 'Urgent, not important'], drop:['🗑 Drop', 'Neither']};
function renderMatrixTab(el){
  const later = DB.watchLater.filter(v=>DB.videos[v]);
  const un = later.filter(v=>!DB.matrix[v]);
  const btns = (vid)=>'<span class="mini-btns">' + Object.keys(QUADS).map(k=>'<button data-mq="' + k + '" data-v="' + vid + '" title="' + QUADS[k][1] + '">' + QUADS[k][0].split(' ')[0] + '</button>').join('') + '</span>';
  const row = (vid, extra)=>'<div class="course-row"><span class="cr-t">' + escapeHtml(DB.videos[vid].title) + '</span>' + extra + '</div>';
  el.innerHTML = '<div class="card" style="grid-column:1/-1;"><div class="field-label">Sort your Watch Later list</div><p style="font-size:12px;color:var(--text-2);line-height:1.5;margin-bottom:6px;">Tap an icon to file a video: 🔥 urgent and important, 📅 important, ⚡ urgent, 🗑 neither.</p>' +
    (un.length ? un.map(v=>row(v, btns(v))).join('') : '<p style="font-size:12px;color:var(--text-3);">' + (later.length ? 'Everything is sorted.' : 'Your Watch Later list is empty.') + '</p>') + '</div>' +
    Object.keys(QUADS).map(k=>{
      const vs = later.filter(v=>DB.matrix[v] === k);
      return '<div class="card" style="margin-top:10px;grid-column:1/-1;"><div class="row-between"><div style="font-weight:700;">' + QUADS[k][0] + '</div><span class="badge">' + vs.length + '</span></div><div style="font-size:11px;color:var(--text-3);margin-bottom:4px;">' + QUADS[k][1] + '</div>' +
        vs.map(v=>row(v, '<span class="mini-btns"><button data-play="' + v + '">▶</button>' + (k === 'drop' ? '<button data-rmlater="' + v + '" title="Remove from Watch Later">✕</button>' : '') + '<button data-unq="' + v + '" title="Move back">↩</button></span>')).join('') + '</div>';
    }).join('');
  el.querySelectorAll('[data-mq]').forEach(b=>b.addEventListener('click', ()=>{ DB.matrix[b.dataset.v] = b.dataset.mq; saveNow(); renderLibrary(); }));
  el.querySelectorAll('[data-unq]').forEach(b=>b.addEventListener('click', ()=>{ delete DB.matrix[b.dataset.unq]; saveNow(); renderLibrary(); }));
  el.querySelectorAll('[data-play]').forEach(b=>b.addEventListener('click', ()=>openPlayer(b.dataset.play)));
  el.querySelectorAll('[data-rmlater]').forEach(b=>b.addEventListener('click', ()=>{ DB.watchLater = DB.watchLater.filter(v=>v !== b.dataset.rmlater); delete DB.matrix[b.dataset.rmlater]; saveNow(); renderLibrary(); }));
}

/* Daily study plan. Keys use each device's local calendar day. */
const goalLimits={minutes:1440,cards:500};
function targets(){
  const field=(key,fallback)=>Number.isInteger(DB.goals?.[key]) ?
    Math.max(0,Math.min(goalLimits[key],DB.goals[key])) : fallback;
  return {minutes:field('minutes',20),cards:field('cards',5)};
}
function recordReview(key,time){
  const day=dayKey(time);
  const list=DB.reviewDays[day] ||= [];
  if(!list.includes(key)){ list.push(key); return true; }
  return false;
}
function todayProgress(){
  const day=dayKey(Date.now()), goal=targets();
  const seconds=Object.values(DB.activity[day]||{}).reduce((sum,v)=>sum+(Number(v)||0),0);
  const minutes=Math.floor(seconds/60), cards=DB.reviewDays[day]?.length||0;
  const parts=[], lines=[];
  if(goal.minutes){ parts.push(Math.min(1,seconds/(goal.minutes*60))); lines.push(minutes+' / '+goal.minutes+' min'); }
  if(goal.cards){ parts.push(Math.min(1,cards/goal.cards)); lines.push(cards+' / '+goal.cards+(goal.cards===1?' card':' cards')); }
  const complete=parts.length>0 && parts.every(n=>n===1);
  const pct=parts.length ? Math.floor(parts.reduce((a,b)=>a+b,0)*100/parts.length) : 0;
  return {day,minutes,cards,goal,pct,complete,detail:lines.join(' · ')||'Choose a daily target'};
}
const milestones=[
  ['first','notebook-pen','First note','Save your first note','notes',1,'purple'],
  ['spark','goal','On target','Reach your daily goal','targets',1,'teal'],
  ['review','layers','Recall','Review 5 distinct cards','cards',5,'blue'],
  ['hour','clock-3','Study hour','Watch for 60 minutes','minutes',60,'gold'],
  ['streak','flame','On a roll','Study 3 days in a row','streak',3,'coral'],
  ['course','graduation-cap','Graduate','Finish an entire course','courses',1,'purple'],
  ['ten','circle-check','Finisher','Finish 10 videos','videos',10,'teal'],
  ['week','calendar-check-2','Steady week','Reach your goal on 7 days','targets',7,'blue'],
  ['master','crown','Memory keeper','Review 50 distinct cards','cards',50,'gold']
];
function progressTotals(){
  const days=activityByDay();
  let streak=0, longest=0, last=-1, minutes=0;
  for(const date of Object.keys(days).sort()){
    const d=Date.parse(date+'T00:00:00Z');
    minutes+=days[date].min;
    if(!days[date].score) continue;
    streak=d-last===86400000?streak+1:1;
    last=d; longest=Math.max(longest,streak);
  }
  return {notes:Object.values(DB.notes).reduce((n,arr)=>n+arr.length,0),
    minutes:Math.floor(minutes),videos:DB.completed.length,
    targets:Object.keys(DB.goalDays).length,streak:longest,
    cards:new Set(Object.values(DB.reviewDays).flat()).size,
    courses:Object.values(DB.courses).filter(c=>c.vids?.length && c.vids.every(v=>DB.completed.includes(v))).length};
}
function goalLine(p){
  return '<span class="daily-dial" style="--progress:'+p.pct+'%">'+icon(p.complete?'check':'goal')+
    '</span><span class="daily-copy"><strong>'+(p.complete?'Goal reached':'Daily goal')+
    '</strong><small>'+p.detail+'</small></span>';
}
function countAwards(){return milestones.filter(([id])=>DB.awards[id]).length;}
function paintToday(){
  const p=todayProgress(), count=countAwards();
  for(const el of document.querySelectorAll('.goal-overview')){
    el.classList.toggle('met',p.complete);
    el.innerHTML=goalLine(p);
    el.setAttribute('aria-label','Daily goal, '+p.detail+'. Edit targets');
  }
  byId('achievementOpen').innerHTML=icon('trophy')+'<span><strong>Badges</strong><small>'+count+' / '+milestones.length+'</small></span>';
  byId('achievementOpen').setAttribute('aria-label','Achievements, '+count+' of '+milestones.length+' unlocked');
  if(byId('statsEarned')) byId('statsEarned').textContent=count+' / '+milestones.length+' badges';
}
let awardTimer=null, studyDate='';
function updateProgress(silent=false){
  const p=todayProgress();
  let changed=false;
  if(p.complete && !DB.goalDays[p.day]){ DB.goalDays[p.day]=true; changed=true; }
  const totals=progressTotals(), unlocked=[];
  for(const [id,,name,,key,target] of milestones){
    if(!DB.awards[id] && totals[key]>=target){
      DB.awards[id]=p.day;
      unlocked.push(name); changed=true;
    }
  }
  if(changed){ persistLibrary(); markDirty(false); }
  paintToday();
  showCount('dueCount',reviewDueCount());
  if(!silent && unlocked.length){
    const banner=byId('awardAnnouncement');
    banner.innerHTML=icon('award')+'<span>Badge earned <b>'+unlocked.join(' · ')+'</b></span>'+icon('chevron-right');
    banner.hidden=false;
    clearTimeout(banner._timer); banner._timer=setTimeout(()=>banner.hidden=true,3800);
  }
  if(byId('sheetAwards').classList.contains('open')) renderAwards();
}
function queueProgress(){
  clearTimeout(awardTimer); awardTimer=setTimeout(()=>updateProgress(),180);
}
function setupProgress(){
  const banner=document.createElement('button');
  banner.id='awardAnnouncement'; banner.hidden=true; banner.setAttribute('aria-live','polite');
  banner.onclick=()=>{banner.hidden=true; if(!rv && !inkSt) openAwards();};
  document.body.appendChild(banner);
  studyDate=dayKey(Date.now());
  // Older releases kept the last grade only. Retain those known dates.
  let imported=false;
  for(const [key,r] of Object.entries(DB.reviews)) if(Number.isFinite(r?.last)&&r.last>0) imported=recordReview(key,r.last)||imported;
  if(imported) persistLibrary();
  updateProgress(true);
  const rollover=()=>{
    const key=dayKey(Date.now());
    if(key===studyDate) return;
    studyDate=key; updateProgress(); renderHome();
    if(byId('page-library').classList.contains('active')) renderLibrary();
    if(byId('sheetGoal').classList.contains('open')) byId('goalSummary').innerHTML=goalLine(todayProgress());
  };
  setInterval(rollover,15000); document.addEventListener('visibilitychange',rollover);
  byId('goalForm').onsubmit=e=>{
    e.preventDefault();
    const minutes=byId('goalMinutes').valueAsNumber,cards=byId('goalCards').valueAsNumber;
    if(!Number.isInteger(minutes)||!Number.isInteger(cards)||!e.currentTarget.reportValidity()) return;
    DB.goals={minutes,cards,updatedAt:Date.now()}; saveNow(); paintToday();
    closeSheet('sheetGoal'); toast(minutes||cards?'Daily goal saved':'Daily goal paused');
  };
}
function openGoal(){
  const p=todayProgress();
  byId('goalSummary').innerHTML=goalLine(p);
  byId('goalMinutes').value=p.goal.minutes; byId('goalCards').value=p.goal.cards;
  openSheet('sheetGoal');
}
function openAwards(){
  updateProgress(true); renderAwards(); openSheet('sheetAwards');
}
function renderAwards(){
  const totals=progressTotals();
  byId('awardContent').innerHTML='<div class="award-lead"><span>'+icon('trophy')+'</span><div><b>'+countAwards()+' of '+milestones.length+' earned</b><small>'+totals.targets+(totals.targets===1?' goal day':' goal days')+' · Best streak '+totals.streak+(totals.streak===1?' day':' days')+'</small></div></div>'+
    '<div class="medal-grid">'+milestones.map(([id,glyph,title,detail,key,target,color])=>{
      const earned=DB.awards[id], number=Math.min(target,totals[key]);
      const stamp=earned? new Date(earned+'T12:00:00').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'';
      return '<div class="medal '+(earned?'earned '+color:'')+'" data-award="'+id+'"><div class="insignia">'+icon(glyph)+'</div><strong>'+title+'</strong><small>'+detail+'</small>'+
        (earned?'<span class="when">'+icon('check')+escapeHtml(stamp)+'</span>':'<div class="medal-meter"><span class="vprog"><i style="width:'+(100*number/target)+'%"></i></span>'+number+' / '+target+'</div>')+'</div>';
    }).join('')+'</div>';
}
function nextReviewLabel(queue){
  if(!queue.total) return 'Add a flashcard in one of these lessons.';
  if(queue.queue.length) return queue.queue.length+' ready to review';
  const times=queue.cards.map(c=>DB.reviews[c.key]?.due).filter(Number.isFinite);
  if(queue.fresh_all){ const tomorrow=new Date(); tomorrow.setHours(24,0,0,0); times.push(+tomorrow); }
  if(!times.length) return 'All caught up';
  const next=new Date(Math.min(...times));
  return 'Next review '+next.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
}


function activityByDay(){
  const days = {};
  const slot = (d)=>days[d] || (days[d] = {min:0, notes:0, cards:0});
  for(const d in DB.activity){ let s = 0; for(const k in DB.activity[d]) s += DB.activity[d][k] || 0; slot(d).min += s / 60; }
  for(const vid in DB.notes) for(const n of DB.notes[vid]){ const t = Date.parse(n.createdAt); if(t) slot(dayKey(t)).notes++; }
  for(const [day,keys] of Object.entries(DB.reviewDays)) slot(day).cards=keys.length;
  for(const d in days) days[d].score = days[d].min + days[d].notes * 2 + days[d].cards * 0.5;
  return days;
}
function renderHeatmap(weeks){
  const days = activityByDay(), today = new Date(); today.setHours(12, 0, 0, 0);
  const dow = (today.getDay() + 6) % 7;                      // Monday = 0
  const start = new Date(today); start.setDate(start.getDate() - dow - (weeks - 1) * 7);
  const cells = []; let max = 0;
  for(let w = 0; w < weeks; w++) for(let d = 0; d < 7; d++){
    const dt = new Date(start); dt.setDate(start.getDate() + w * 7 + d);
    if(dt > today){ cells.push(null); continue; }
    const k = dayKey(dt.getTime()), a = days[k];
    if(a) max = Math.max(max, a.score);
    cells.push({k, dt, a});
  }
  const lvl = (a)=>{ if(!a || a.score <= 0) return 0; const r = a.score / Math.max(max, 1); return r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1; };
  const months = []; let lastM = -1;
  for(let w = 0; w < weeks; w++){ const c = cells[w * 7]; const m = c ? c.dt.getMonth() : -1; if(m !== lastM && c){ months.push({w, m:c.dt.toLocaleDateString(undefined, {month:'short'})}); lastM = m; } }
  return '<div class="heat-months" style="grid-template-columns:repeat(' + weeks + ',1fr);">' + months.map(m=>'<span style="grid-column:' + (m.w + 1) + '/span 3;">' + m.m + '</span>').join('') + '</div>' +
    '<div class="heatmap" style="grid-template-columns:repeat(' + weeks + ',1fr);">' + cells.map(c=>c ? '<i class="hm l' + lvl(c.a) + '" title="' + c.dt.toLocaleDateString(undefined, {weekday:'short', month:'short', day:'numeric'}) + (c.a ? ': ' + Math.round(c.a.min) + ' min watched, ' + c.a.notes + ' notes, ' + c.a.cards + ' cards' : ': no activity') + '"></i>' : '<i class="hm none"></i>').join('') + '</div>' +
    '<div class="heat-legend">Less <i class="hm l0"></i><i class="hm l1"></i><i class="hm l2"></i><i class="hm l3"></i><i class="hm l4"></i> More</div>';
}
function streakDays(days){
  let n = 0; const d = new Date();
  if(!(days[dayKey(d.getTime())] && days[dayKey(d.getTime())].score > 0)) d.setDate(d.getDate() - 1);
  while(days[dayKey(d.getTime())] && days[dayKey(d.getTime())].score > 0){ n++; d.setDate(d.getDate() - 1); }
  return n;
}
function renderStatsTab(el){
  const days = activityByDay(), now = Date.now();
  let weekMin = 0, total = 0, notesAll = 0;
  for(const k in days){ total += days[k].min; notesAll += days[k].notes; }
  for(let i = 0; i < 7; i++) weekMin += (days[dayKey(now - i * DAY)] || {min:0}).min;
  const weeks = window.innerWidth >= 900 ? 40 : 18;
  // channels
  const byCh = {};
  Object.values(DB.videos).forEach(v=>{
    if(v.single || v.local) return;
    const k = v.channelId || v.channelTitle || '?'; const o = byCh[k] || (byCh[k] = {name:v.channelTitle || 'Unknown', n:0, done:0, started:0, secs:0});
    o.n++; if(DB.completed.includes(v.videoId)) o.done++; if(DB.history.includes(v.videoId) || (DB.resume[v.videoId] && DB.resume[v.videoId].seconds > 5)) o.started++;
    (DB.sessions[v.videoId] || []).forEach(s=>{ o.secs += Math.max(0, s.e - s.s); });
  });
  const chs = Object.values(byCh).sort((a,b)=>(b.done / b.n) - (a.done / a.n) || b.secs - a.secs);
  el.innerHTML = '<div class="stats-rewards"><button data-action="goal" class="goal-overview">'+goalLine(todayProgress())+'</button><button data-action="awards" class="stats-awards">'+icon('trophy')+'<span id="statsEarned">'+countAwards()+' / '+milestones.length+' badges</span>'+icon('chevron-right')+'</button></div>'+
    '<div class="card" style="grid-column:1/-1;"><div class="field-label">Study activity</div>' +
    '<div class="rv-stats"><div><b>' + Math.round(weekMin) + '</b><span>min this week</span></div><div><b>' + streakDays(days) + '</b><span>day streak</span></div><div><b>' + Math.round(total / 60 * 10) / 10 + '</b><span>hours total</span></div><div><b>' + notesAll + '</b><span>notes</span></div></div>' +
    '<div style="margin-top:12px;">' + renderHeatmap(weeks) + '</div><p style="font-size:11px;color:var(--text-3);margin-top:8px;">Brighter days mean more watching, note-taking and flashcard review. Tap a square for details.</p></div>' +
    '<div class="card" style="margin-top:10px;grid-column:1/-1;"><div class="field-label">Channel health</div>' +
    (chs.length ? chs.map(c=>{
      const pct = c.n ? Math.round(c.done / c.n * 100) : 0, low = c.n >= 5 && c.done === 0;
      return '<div class="ch-row"><div class="row-between"><span class="cr-t">' + escapeHtml(c.name) + '</span><span class="badge">' + c.done + '/' + c.n + '</span></div><div class="vprog"><i style="width:' + pct + '%"></i></div><small>' + c.started + ' started · ' + Math.round(c.secs / 60) + ' min watched' + (low ? ' · <b style="color:#fb923c;">nothing completed yet, is this one worth keeping?</b>' : '') + '</small></div>';
    }).join('') : '<p style="font-size:12px;color:var(--text-3);">Add channels and watch a few videos to see this.</p>') + '</div>';
}


/* quick actions + library shortcuts */
function gotoLibTab(name){
  libTab = name; byId('page-library').scrollTop=0;
  document.querySelectorAll('#libTabs .tab-chip').forEach(c=>c.classList.toggle('active', c.dataset.lib === name));
  goToPage('page-library');
}



/* ============================================================
   SCREENSHOTS IN NOTES: paste, pick, or drop an image. It is shrunk, kept in IndexedDB (not the small
   localStorage), synced as its own encrypted entry (key "i|id"), and included in every export.
============================================================ */
const IMG = {};                 // id -> data URL (in-memory copy of what IndexedDB holds)
const IMGEL = {};               // id -> decoded <img> (only used while building PDF/PNG exports)
let imgLoaded = false, pendingImgs = [];
const IMG_ID_RE = /^[\w-]{6,40}$/, IMG_URL_RE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/;
const IMG_PER_NOTE = 6, IMG_BUDGET = 6 * 1024 * 1024;   // the whole synced blob is capped at 8 MB by the relay
let imgDbP = null;
function imgDb(){
  if(!imgDbP) imgDbP = new Promise((res, rej)=>{
    try{
      const r = indexedDB.open('studytube_img', 1);
      r.onupgradeneeded = ()=>r.result.createObjectStore('i');
      r.onsuccess = ()=>res(r.result); r.onerror = ()=>rej(r.error);
    }catch(e){ rej(e); }
  });
  return imgDbP;
}
function imgPut(id, url){ imgDb().then(db=>{ db.transaction('i', 'readwrite').objectStore('i').put(url, id); }).catch(()=>{}); }
function imgDel(id){ imgDb().then(db=>{ db.transaction('i', 'readwrite').objectStore('i').delete(id); }).catch(()=>{}); }
function imgLoadAll(){
  return imgDb().then(db=>new Promise(res=>{
    const out = {}, tx = db.transaction('i', 'readonly'), st = tx.objectStore('i'), rq = st.openCursor();
    rq.onsuccess = ()=>{ const c = rq.result; if(c){ out[c.key] = c.value; c.continue(); } };
    tx.oncomplete = ()=>res(out); tx.onerror = tx.onabort = ()=>res(out);
  })).catch(()=>({})).then(all=>{
    for(const id in all) if(IMG_ID_RE.test(id) && typeof all[id] === 'string' && IMG_URL_RE.test(all[id]) && !IMG[id]) IMG[id] = all[id];
    imgLoaded = true;
    if(typeof renderNotes === 'function') renderNotes();
    if(document.getElementById('page-library').classList.contains('active')) renderLibrary();
  });
}
function imgBytes(){ let n = 0; for(const id in IMG) n += IMG[id].length; return n; }
function imgRefs(){
  const s = new Set();
  for(const vid in DB.notes) for(const n of DB.notes[vid] || []) if(n && Array.isArray(n.imgs)) n.imgs.forEach(i=>s.add(i));
  pendingImgs.forEach(i=>s.add(i));
  for(const draft of drafts.values()) draft.imgs.forEach(i=>s.add(i));
  if(typeof editDraft !== 'undefined' && editDraft) editDraft.imgs.forEach(i=>s.add(i));
  return s;
}
function imgGc(){   // forget pictures no note uses any more
  if(!imgLoaded) return;
  const keep = imgRefs();
  for(const id of Object.keys(IMG)) if(!keep.has(id)){ delete IMG[id]; delete IMGEL[id]; imgDel(id); }
}
function imgNewId(){ return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

function loadBitmap(file){
  if(window.createImageBitmap) return createImageBitmap(file).catch(()=>loadViaImg(file));
  return loadViaImg(file);
}
function loadViaImg(file){
  return new Promise((res, rej)=>{
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = ()=>{ URL.revokeObjectURL(u); res(im); }; im.onerror = ()=>{ URL.revokeObjectURL(u); rej(new Error('bad image')); };
    im.src = u;
  });
}
async function shrinkImage(file){
  const bm = await loadBitmap(file), w0 = bm.width || bm.naturalWidth, h0 = bm.height || bm.naturalHeight;
  if(!w0 || !h0) throw new Error('empty image');
  for(const [maxSide, q] of [[1400, 0.8], [1100, 0.68], [800, 0.6]]){
    const s = Math.min(1, maxSide / Math.max(w0, h0));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * s)); c.height = Math.max(1, Math.round(h0 * s));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bm, 0, 0, c.width, c.height);
    const url = c.toDataURL('image/jpeg', q);
    if(url.length < 380000 || maxSide === 800) { if(bm.close) bm.close(); return url; }
  }
}
function renderPendingImgs(){
  const box = document.getElementById('imgPending');
  box.innerHTML = pendingImgs.map(id=>'<span class="img-pend"><img src="' + (IMG[id] || '') + '" alt=""><button data-rmimg="' + id + '" aria-label="Remove picture">✕</button></span>').join('');
  box.style.display = pendingImgs.length ? '' : 'none';
  box.querySelectorAll('[data-rmimg]').forEach(b=>b.addEventListener('click', ()=>{
    pendingImgs = pendingImgs.filter(i=>i !== b.dataset.rmimg); renderPendingImgs(); imgGc();
  }));
}
async function addImageFiles(files, list0){
  const list1 = list0 || pendingImgs;
  const list = Array.from(files || []).filter(f=>/^image\//.test(f.type));
  if(!list.length) return false;
  if(!currentVideoId){ toast('Open a video first'); return true; }
  for(const f of list){
    if(list1.length >= IMG_PER_NOTE){ toast('Up to ' + IMG_PER_NOTE + ' pictures per note'); break; }
    try{
      const url = await shrinkImage(f);
      if(imgBytes() + url.length > IMG_BUDGET){ toast('Picture storage is full. Delete some old picture notes first.'); break; }
      const id = imgNewId(); IMG[id] = url; imgPut(id, url); list1.push(id);
    }catch(e){ toast('Could not read that picture'); }
  }
  if(list1 === pendingImgs) renderPendingImgs();
  return true;
}
function imgsHtml(n){
  if(!n || !Array.isArray(n.imgs) || !n.imgs.length) return '';
  return '<div class="n-imgs">' + n.imgs.map(id=>IMG[id] ? '<img class="n-img" data-img="' + id + '" src="' + IMG[id] + '" alt="Screenshot">' : '<span class="n-img-miss">🖼️ picture loading…</span>').join('') + '</div>';
}

/* composer wiring */
(function(){
  const ta = document.getElementById('noteInput'), file = document.getElementById('imgFile');
  document.getElementById('btnImg').addEventListener('click', ()=>file.click());
  document.getElementById('btnImg').addEventListener('mousedown', (e)=>e.preventDefault());
  file.addEventListener('change', ()=>{ addImageFiles(file.files); file.value = ''; });
  const fromClip = (e)=>{
    const items = (e.clipboardData && e.clipboardData.items) || [], files = [];
    for(const it of items) if(it.kind === 'file' && /^image\//.test(it.type)){ const f = it.getAsFile(); if(f) files.push(f); }
    if(!files.length) return;
    e.preventDefault(); addImageFiles(files);
  };
  ta.addEventListener('paste', fromClip);
  document.addEventListener('paste', (e)=>{
    const t = e.target, tag = t && t.tagName;
    if(tag === 'INPUT' || tag === 'TEXTAREA' || (t && t.isContentEditable)) return;
    if(document.getElementById('page-player').classList.contains('active')) fromClip(e);
  });
  const zone = document.querySelector('#page-player .pl-compose');
  ['dragover', 'dragenter'].forEach(ev=>document.getElementById('page-player').addEventListener(ev, (e)=>{ if(e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) e.preventDefault(); }));
  document.getElementById('page-player').addEventListener('drop', (e)=>{
    if(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length){ e.preventDefault(); addImageFiles(e.dataTransfer.files); }
  });
  /* viewer */
  const box = document.getElementById('imgBox'), big = box.querySelector('img');
  const close = ()=>{ box.classList.remove('open'); big.removeAttribute('src'); };
  document.addEventListener('click', (e)=>{
    const im = e.target.closest && e.target.closest('img.n-img');
    if(im && IMG[im.dataset.img]){ big.src = IMG[im.dataset.img]; box.classList.add('open'); }
  });
  box.addEventListener('click', close);
  window.addEventListener('keydown', (e)=>{ if(e.key === 'Escape' && box.classList.contains('open')) close(); });
  renderPendingImgs();
})();

/* exports need decoded pictures */
async function preloadExportImgs(data){
  const ids = new Set();
  data.forEach(d=>d.notes.forEach(n=>(n.imgs || []).forEach(i=>ids.add(i))));
  await Promise.all([...ids].filter(i=>IMG[i] && !IMGEL[i]).map(i=>new Promise(res=>{
    const im = new Image(); im.onload = ()=>{ IMGEL[i] = im; res(); }; im.onerror = ()=>res(); im.src = IMG[i];
  })));
}

/* ============================================================
   EDIT SAVED NOTES (in place, with the video still visible) + [m:ss] time stamps inside note text
============================================================ */
let editDraft = null;     // {vid, id, text, ts, imgs:[...]} while a note is being edited
const STAMP_RE = /\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g;
const stampSecs = (h, m, s)=>(parseInt(h || '0', 10) * 3600) + parseInt(m, 10) * 60 + parseInt(s, 10);
function stampify(html, vid){   // turn [1:23] in already-escaped text into tappable chips
  return html.replace(STAMP_RE, (all, h, m, s)=>'<span class="n-tsl" data-vid="' + vid + '" data-sec="' + stampSecs(h, m, s) + '">' + all + '</span>');
}
function noteEditHtml(n){
  const d = editDraft;
  return '<div class="note-item editing" data-nid="' + n.id + '">' +
    '<div class="n-head"><span class="n-ts">' + fmtSecs(d.ts) + '</span><span style="font-size:10px;color:var(--text-3);">Editing</span></div>' +
    (n.ink ? '<div style="font-size:11px;color:var(--text-3);margin:2px 0 6px;">This note has handwriting. Use “Ink” on the note to change it.</div>' : '') +
    '<textarea class="n-edit" id="noteEditTa" rows="3" placeholder="Note text…">' + escapeHtml(d.text) + '</textarea>' +
    '<div class="n-edit-imgs">' + d.imgs.map(id=>'<span class="img-pend"><img src="' + (IMG[id] || '') + '" alt=""><button data-neimgrm="' + id + '" aria-label="Remove picture">✕</button></span>').join('') + '</div>' +
    '<div class="n-edit-bar">' +
      '<button class="btn sm" id="neStamp" title="Put the current video time into the text">Insert time</button>' +
      '<button class="btn sm" id="neSetTs" title="Move this note to the current video time">Use current time</button>' +
      '<button class="btn sm" id="neImg" title="Add a picture">Add picture</button>' +
      '<span style="flex:1 0 100%;height:0"></span><button class="btn sm" id="neCancel" style="margin-left:auto">Cancel</button><button class="btn primary sm" id="neSave">Save</button>' +
    '</div></div>';
}
function startEditNote(vid, id){
  const n = (DB.notes[vid] || []).find(x=>x.id === id); if(!n) return;
  if(editDraft) cancelEditNote(true);
  editDraft = {vid, id, text:n.text || '', ts:n.ts || 0, imgs:Array.isArray(n.imgs) ? n.imgs.slice() : []};
  renderNotes();
  const ta = document.getElementById('noteEditTa');
  if(ta){ ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.scrollIntoView({block:'nearest'}); }
}
function cancelEditNote(silent){
  editDraft = null; imgGc();
  if(!silent) renderNotes();
}
function saveEditNote(){
  const d = editDraft; if(!d) return;
  const n = (DB.notes[d.vid] || []).find(x=>x.id === d.id);
  const ta = document.getElementById('noteEditTa'); if(ta) d.text = ta.value;
  if(!n){ cancelEditNote(); return; }
  const text = d.text.trim();
  if(!text && !n.ink && !d.imgs.length){ toast('A note needs some text, a picture or handwriting'); return; }
  n.text = text; n.ts = d.ts;
  if(d.imgs.length) n.imgs = d.imgs.slice(); else delete n.imgs;
  editDraft = null; imgGc(); saveNow(); renderNotes(); toast('Note updated');
}
function wireNoteEdit(el){
  el.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click', ()=>startEditNote(currentVideoId, b.dataset.edit)));
  if(!editDraft) return;
  const d = editDraft, ta = document.getElementById('noteEditTa'); if(!ta) return;
  ta.addEventListener('input', ()=>{ d.text = ta.value; });
  ta.addEventListener('keydown', (e)=>{
    if(e.key === 'Escape'){ cancelEditNote(); }
    else if(e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); saveEditNote(); }
  });
  const keep = (id)=>document.getElementById(id).addEventListener('mousedown', (e)=>e.preventDefault());   // do not steal the caret
  ['neStamp', 'neSetTs', 'neImg'].forEach(keep);
  document.getElementById('neStamp').addEventListener('click', ()=>{
    const t = Math.max(0, Math.floor(curTime())), s = '[' + fmtSecs(t) + '] ';
    const a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
    ta.value = v.slice(0, a) + s + v.slice(b); d.text = ta.value;
    ta.focus(); ta.setSelectionRange(a + s.length, a + s.length);
  });
  document.getElementById('neSetTs').addEventListener('click', ()=>{ d.ts = Math.max(0, Math.floor(curTime())); toast('Note time set to ' + fmtSecs(d.ts)); el.querySelector('.note-item.editing .n-ts').textContent = '' + fmtSecs(d.ts); });
  document.getElementById('neCancel').addEventListener('click', ()=>cancelEditNote());
  document.getElementById('neSave').addEventListener('click', saveEditNote);
  document.getElementById('neImg').addEventListener('click', ()=>{
    const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.multiple = true;
    f.onchange = async ()=>{ d.text = ta.value; await addImageFiles(f.files, d.imgs); renderNotes(); const t2 = document.getElementById('noteEditTa'); if(t2) t2.focus(); };
    f.click();
  });
  el.querySelectorAll('[data-neimgrm]').forEach(b=>b.addEventListener('click', ()=>{ d.text = ta.value; d.imgs = d.imgs.filter(i=>i !== b.dataset.neimgrm); renderNotes(); }));
}
/* tap a [m:ss] in a note: jump there (or open that video at that time) */
document.addEventListener('click', (e)=>{
  const s = e.target.closest && e.target.closest('.n-tsl'); if(!s) return;
  const sec = parseInt(s.dataset.sec, 10), vid = s.dataset.vid;
  if(onPlayerPage() && vid === currentVideoId && pl() && pl().seekTo){ pl().seekTo(sec, true); }
  else openVideoAt(vid, sec);
});

/* ============================================================
   INIT
============================================================ */
function renderAll(){
  byId('autoFeeds').checked=DB.settings.autoFeeds!==false;
  renderHome();
  renderChannels();
  renderVideoList();
  renderLibrary();
  document.getElementById('customProxyInput').value = DB.settings.customProxy||'';
  syncSettingControls();
}
var workshop=window.RivetWorkshop.setup({
  $:byId,db:()=>DB,openSheet,closeSheet,icon,esc:escapeHtml,notify:toast,download:downloadBlob,
  save:()=>persistLibrary(),courseMenu:()=>gotoLibTab('courses'),locked:courseLocked,
  pause:()=>{try{pl()?.pauseVideo?.()}catch{}},
  start:(vid,cid)=>openPlayer(vid,undefined,cid,true)
});
var lessonFlow=window.LessonFlow.setup({workshop,
  $:byId,db:()=>DB,openSheet,closeSheet,save:saveNow,notify:toast,update:updatePlayerToggleStates,locked:courseLocked,
  start:(vid,cid)=>openPlayer(vid,undefined,cid,true),
  stopMedia:()=>{
    wantPlay=false;pausedByTyping=false;closeCtlPop();
    saveResumePosition();segClose();
    try{if(pl()?.getPlayerState?.()!==0)pl()?.pauseVideo?.();}catch{}
    const mount=byId('ytMount');
    if(basicMode&&!pl()&&mount?.tagName==='IFRAME'){
      // A basic embed cannot be paused through the adapter. Reload it cued
      // so Stay here still leaves the original video's Play control available.
      const url=new URL(mount.src);url.searchParams.delete('autoplay');mount.src=url.href;
    }
    if(document.fullscreenElement&&byId('playerDock').contains(document.fullscreenElement))document.exitFullscreen?.()?.catch(()=>{});
  },
  available:(during=false)=>onPlayerPage()&&!dockClosed&&!document.hidden&&!document.body.classList.contains('pip')
    &&!inkSt&&!editDraft&&!rv&&!document.fullscreenElement&&!byId('imgBox').classList.contains('open')
    &&(during||(!document.querySelector('.sheet-backdrop.open')&&document.activeElement!==noteInputEl))
});
var playlists=window.StudyPlaylists.setup({$:byId,db:()=>DB,openSheet,customRelay:customRelayUrl,native:IS_NATIVE,esc:escapeHtml,commit:importLessons});
var adventures=window.LanternIsles.setup({$:byId,db:()=>DB,openSheet,closeSheet,esc:escapeHtml,icon,save:saveNow,persist:persistLibrary,
  progress:courseProgress,openCourse,openPlayer,openImport:()=>playlists.open(),allCards,current:()=>currentVideoId,
  pause:()=>{try{pl()?.pauseVideo?.();}catch{} saveResumePosition();}});
setupInterface();
setupPip();
setupProgress();
initFeeds();
renderAll();
renderSyncCard();
handleSetupHash();
const imageStartup=imgLoadAll();
initSync();
initPlayerUi(); initToolSettings(); handleDeepLink();

document.getElementById('channelInput').addEventListener('keydown', e=>{ if(e.key==='Enter' && (e.ctrlKey||e.metaKey)) document.getElementById('channelSubmitBtn').click(); });
document.getElementById('noteInput').addEventListener('keydown', e=>{ if(e.key==='Enter' && (e.ctrlKey||e.metaKey)) document.getElementById('noteAddBtn').click(); });

let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e=>{
  e.preventDefault(); deferredInstall = e;
  document.getElementById('installBtn').style.display = 'flex';
});
document.getElementById('installBtn').addEventListener('click', async ()=>{
  if(!deferredInstall) return;
  deferredInstall.prompt(); await deferredInstall.userChoice;
  deferredInstall = null; document.getElementById('installBtn').style.display = 'none';
});
if('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !IS_NATIVE && !window.STUDYTUBE_STANDALONE){
  navigator.serviceWorker.register('sw.js').catch(()=>{});
}

})();
