// StudyTube feed relay and opaque, versioned sync storage.
// Web clients send an encrypted envelope. The Worker does not receive the sync key.
const maxChars = 8 * 1024 * 1024;
const json = (value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});

// Rebuild public YouTube URLs. Never fetch arbitrary hosts, ports, redirects or paths.
export function publicTarget(raw){
  let u;
  try{ u=new URL(raw); }catch{ return null; }
  if(u.protocol!=='https:' || u.username || u.password || u.port) return null;
  if(u.hostname==='youtu.be' && /^\/[\w-]{11}\/?$/.test(u.pathname))
    return 'https://www.youtube.com/watch?v='+u.pathname.slice(1,12);
  if(!['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)) return null;
  const path=u.pathname.replace(/\/$/,'');
  const base='https://www.youtube.com';
  if(path==='/feeds/videos.xml'){
    const id=u.searchParams.get('channel_id');
    return /^UC[\w-]{22}$/.test(id)?base+path+'?channel_id='+id:null;
  }
  if(path==='/playlist'){
    const id=u.searchParams.get('list');
    return /^[\w-]{10,100}$/.test(id) ? base+path+'?list='+id : null;
  }
  if(path==='/oembed'){
    const video=u.searchParams.get('url')||'';
    if(!/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|live\/)|youtu\.be\/)[\w-]{11}(?:[?&#].*)?$/.test(video)) return null;
    return base+path+'?url='+encodeURIComponent(video)+'&format=json';
  }
  const vid=u.searchParams.get('v');
  if(path==='/watch' && /^[\w-]{11}$/.test(vid)) return base+path+'?v='+vid;
  if(/^\/(?:shorts|live|embed)\/[\w-]{11}$/.test(path)) return base+path;
  if(/^\/channel\/UC[\w-]{22}(?:\/(?:videos|featured|shorts|about|streams))?$/.test(path))
    return base+path.split('/').slice(0,3).join('/');
  const name=path.match(/^\/(@|c\/|user\/)([^/]{1,256})(?:\/(?:videos|featured|shorts|about|streams))?$/);
  if(name){
    let handle;
    try{ handle=decodeURIComponent(name[2]); }catch{return null;}
    if(/^[\p{L}\p{M}\p{N}._-]{1,80}$/u.test(handle) && !/^\.+$/.test(handle)) return base+'/'+name[1]+encodeURIComponent(handle);
  }
  return null;
}

async function handle(request,env){
  const url=new URL(request.url);
  const match=url.pathname.match(/^\/sync\/([a-f0-9]{32})$/);
  if(match){
    if(!env.LIBRARIES) return json({error:'no-storage'},501);
    if(!['GET','PUT','DELETE'].includes(request.method)) return json({error:'method'},405);
    if(Number(request.headers.get('content-length'))>maxChars+128) return json({error:'too-big'},413);
    const id=env.LIBRARIES.idFromName(match[1]);
    return env.LIBRARIES.get(id).fetch(request);
  }
  if(url.pathname!=='/' || request.method!=='GET') return json({error:'not-found'},404);
  const target=publicTarget(url.searchParams.get('url'));
  if(!target) return json({error:'unsupported-url'},400);
  const res=await fetch(target,{redirect:'manual',signal:AbortSignal.timeout(7500),
    headers:{Accept:'application/atom+xml,application/json,text/html;q=0.8'},
    cf:{cacheEverything:true,cacheTtlByStatus:{'200-299':180,'300-599':0}}});
  if(!res.ok) return json({error:'source-unavailable'},res.status===429?429:502);
  return new Response(res.body,{headers:{'Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff',
    'Cache-Control':'public, max-age=90','Content-Security-Policy':"default-src 'none'; sandbox"}});
}
export default {
  async fetch(request,env){
    const origin=request.headers.get('Origin');
    const allowed=(env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);
    // A downloaded HTML file has the opaque Origin 'null'. Only permit
    // public read-only YouTube lookups from it, never the sync API.
    const localRead=env.ALLOW_LOCAL_FEEDS==='true' && request.method==='GET' && new URL(request.url).pathname==='/';
    if(origin && !(origin==='null'?localRead:allowed.includes(origin))) return json({error:'origin'},403);
    let res;
    try{ res=request.method==='OPTIONS'?new Response(null,{status:204}):await handle(request,env); }
    catch{ res=json({error:'unavailable'},503); }
    const out=new Response(res.body,res);
    if(origin) out.headers.set('Access-Control-Allow-Origin',origin);
    out.headers.set('Vary','Origin');
    out.headers.set('Access-Control-Allow-Methods','GET, PUT, DELETE, OPTIONS');
    out.headers.set('Access-Control-Allow-Headers','Content-Type');
    return out;
  }
};

// One Durable Object per library. Keep every row below SQLite's per-row limit.
export class Library {
  constructor(state){
    this.storage=state.storage;
    this.sql=state.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS payload (part INTEGER PRIMARY KEY, rev INTEGER NOT NULL, chunk TEXT NOT NULL)');
  }
  read(){
    let rev=0, chunks=[];
    for(const row of this.sql.exec('SELECT rev, chunk FROM payload ORDER BY part')){
      rev=row.rev; chunks.push(row.chunk);
    }
    return {rev,data:chunks.length?chunks.join(''):null};
  }
  async fetch(request){
    if(request.method==='GET') return json(this.read());
    if(request.method==='DELETE'){
      this.sql.exec('DELETE FROM payload');
      return json({ok:true});
    }
    if(request.method!=='PUT') return json({error:'method'},405);
    const raw=await request.text();
    if(raw.length>maxChars+128) return json({error:'too-big'},413);
    let body;
    try{ body=JSON.parse(raw); }catch{ return json({error:'bad-json'},400); }
    if(!Number.isSafeInteger(body?.rev)||body.rev<0 || typeof body.data!=='string' || !/^[\w-]+$/.test(body.data))
      return json({error:'bad-data'},400);
    if(body.data.length>maxChars) return json({error:'too-big'},413);
    return this.storage.transactionSync(()=>{
      const current=this.read();
      if(body.rev!==current.rev) return json({...current,error:'conflict'},409);
      const rev=current.rev+1, length=256*1024;
      this.sql.exec('DELETE FROM payload');
      for(let i=0;i<body.data.length;i+=length)
        this.sql.exec('INSERT INTO payload(part, rev, chunk) VALUES (?, ?, ?)',i/length,rev,body.data.slice(i,i+length));
      return json({ok:true,rev});
    });
  }
}
