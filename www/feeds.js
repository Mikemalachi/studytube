/* Channel lookup for local HTML, hosted and native builds. Public feed and
   channel responses are data only. Do not put external markup in the page. */
window.StudyTubeFeeds=(()=>{
  'use strict';
  const channelPattern=/^UC[\w-]{22}$/, videoPattern=/^[\w-]{11}$/;
  const base='https://www.youtube.com', enc=encodeURIComponent;
  const atom=id=>base+'/feeds/videos.xml?channel_id='+id;
  const valid=id=>typeof id==='string'&&channelPattern.test(id);
  const clip=(text,n=300)=>typeof text==='string'?text.trim().slice(0,n):'';
  const bad=()=>{throw new Error('Unrecognized YouTube feed');};
  function ytUrl(s){
    try{
      const u=new URL(s);
      if(!/^https?:$/.test(u.protocol)||u.username||u.password||u.port)return null;
      if(!/^(?:(?:www|m|music)\.)?(?:youtube\.com|youtu\.be)$/i.test(u.hostname))return null;
      return u;
    }catch{return null;}
  }
  function channelId(s){
    const url=ytUrl(String(s||'').replace(/^feed\//,''));
    if(!url)return '';
    const id=url.pathname.match(/^\/channel\/(UC[\w-]{22})(?:\/|$)/)?.[1]||
      (url.pathname==='/feeds/videos.xml'?url.searchParams.get('channel_id'):'');
    return valid(id)?id:'';
  }
  function videoId(s){
    if(typeof s!=='string')return '';
    const urn=s.match(/^yt:video:([\w-]{11})$/);
    if(urn)return urn[1];
    const u=ytUrl(s);
    if(!u)return '';
    const id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts\/|live\/|embed\/|v\/)?([\w-]{11})\/?$/)?.[1];
    return id && videoPattern.test(id)?id:'';
  }
  function input(raw){
    let s=String(raw||'').replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'').trim();
    const urls=s.match(/https?:\/\/[^\s<>"']+/gi);
    if(urls?.length===1)s=urls[0].replace(/[.,;:!?)\]]+$/,'').replace(/&amp;/gi,'&');
    if(valid(s))return {type:'id',id:s,url:base+'/channel/'+s};
    if(/^@?[\p{L}\p{M}\p{N}_.·-]{1,80}$/u.test(s))s=base+'/@'+s.replace(/^@/,'');
    const u=ytUrl(s.includes('://')?s:'https://'+s);
    if(!u)return null;
    const id=channelId(u.href);
    if(id)return {type:'id',id,url:base+'/channel/'+id};
    const uploads=u.searchParams.get('list')?.match(/^UU([\w-]{22})$/);
    if(u.pathname==='/playlist'&&uploads)return input('UC'+uploads[1]);
    const video=videoId(u.href);
    if(video)return {type:'video',url:base+'/watch?v='+video};
    let path;
    try{path=decodeURIComponent(u.pathname);}catch{return null;}
    const m=path.match(/^\/(@|user\/|c\/)([\p{L}\p{M}\p{N}_.·-]{1,80})(?:\/(?:videos|featured|shorts|about|live|streams|playlists|community|posts|podcasts|courses|releases|search|membership|join))?\/?$/u);
    if(!m||/^\.+$/.test(m[2]))return null;
    return {type:'page',url:base+'/'+m[1]+enc(m[2]),handle:m[1]==='@'?m[2]:''};
  }
  function item(id,title,date){
    if(typeof id!=='string'||!videoPattern.test(id))return null;
    const at=typeof date==='number'?date:Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(date)?date.replace(' ','T')+'Z':date);
    return {videoId:id,title:clip(title)||'YouTube video '+id,published:new Date(Number.isFinite(at)&&at>=0&&at<8640000000000000?at:0).toISOString(),
      url:base+'/watch?v='+id,thumb:'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg'};
  }
  function make(id,title,rows,source){
    if(!valid(id)||!clip(title)||!Array.isArray(rows)||!rows.length)bad();
    const unique=new Map();
    for(const row of rows)if(row&&!unique.has(row.videoId))unique.set(row.videoId,row);
    if(!unique.size)bad();
    return {channelId:id,channelTitle:clip(title,200),videos:[...unique.values()],source};
  }
  function rssData(d,expected='',sourceUrl=''){
    if(d?.status!=='ok'||!Array.isArray(d.items))bad();
    const id=channelId(d.feed?.link);
    if(!id || (expected && expected!==id))bad();
    if(sourceUrl&&d.feed.url){
      const got=input(d.feed.url);
      if(!got || (got.url.toLowerCase()!==sourceUrl.toLowerCase() && got.id!==id))bad();
    }
    return make(id,d.feed.title,d.items.slice(0,100).map(v=>item(videoId(v?.guid)||videoId(v?.link),v?.title,v?.pubDate)),'RSS2JSON');
  }
  function streamData(d,id){
    if(!Array.isArray(d?.items)||channelId(d.id)!==id)bad();
    const results=d.items.slice(0,100).map(v=>{
      const origin=channelId(v?.origin?.streamId);
      if(origin&&origin!==id)return null;
      return item(videoId(v?.originId)||videoId(v?.alternate?.[0]?.href)||videoId(v?.canonicalUrl),v?.title,v?.published||v?.crawled);
    });
    return make(id,d.title||d.items[0]?.origin?.title,results,'Feedly');
  }
  // Bound the whole request (including the response body) and cancel the slower route.
  async function request(url,parent,ms=10500,html=false){
    if(parent?.aborted) throw new Error('Canceled');
    const ctl=new AbortController(), abort=()=>ctl.abort();
    parent?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,ms);
    try{
      const response=await fetch(url,{signal:ctl.signal,headers:html?{'X-Return-Format':'html'}:undefined,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
      if(!response.ok)throw new Error('HTTP '+response.status);
      if(!html)return await response.json();
      if(Number(response.headers.get('content-length'))>8000000)bad();
      const text=await response.text();
      if(!text || text.length>8000000)bad();
      return text;
    }catch(err){ if(ctl.signal.aborted)throw new Error('Timed out');throw err; }
    finally{clearTimeout(timer);parent?.removeEventListener('abort',abort);}
  }
  // Parse only YouTube's own structured metadata and the selected Videos tab.
  // A channel home page can contain links to many unrelated creators.
  function channelPage(html,page){
    const data=window.StudyPlaylists.unpack(html);
    const meta=data.metadata?.channelMetadataRenderer;
    const id=meta?.externalId;
    if(!valid(id) || !clip(meta.title) || (page.id && page.id!==id))bad();
    if(meta.channelUrl && channelId(meta.channelUrl)!==id)bad();
    if(meta.rssUrl && channelId(meta.rssUrl)!==id)bad();
    const owners=[meta.vanityChannelUrl,...(Array.isArray(meta.ownerUrls)?meta.ownerUrls:[])];
    if(page.handle && !owners.some(u=>input(u)?.handle?.normalize().toLowerCase()===page.handle.normalize().toLowerCase()))bad();
    const top=data.contents?.twoColumnBrowseResultsRenderer||data.contents?.singleColumnBrowseResultsRenderer;
    const tab=top?.tabs?.find(v=>v?.tabRenderer?.selected)?.tabRenderer;
    const path=tab?.endpoint?.commandMetadata?.webCommandMetadata?.url||'';
    const rows=/\/videos\/?(?:\?|$)/.test(path)?tab?.content?.richGridRenderer?.contents:[];
    const videos=[];
    for(const entry of (Array.isArray(rows)?rows:[]).slice(0,100)){
      const content=entry?.richItemRenderer?.content;
      const card=content?.lockupViewModel;
      const v=content?.videoRenderer;
      if(v){
        const owner=v.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId;
        if(owner&&owner!==id)continue;
        const title=v.title?.simpleText||v.title?.runs?.map(r=>r.text).join('');
        videos.push(item(v.videoId,title));
      }else if(card?.contentType==='LOCKUP_CONTENT_TYPE_VIDEO'){
        const watch=card.rendererContext?.commandContext?.onTap?.innertubeCommand?.watchEndpoint;
        if(watch?.videoId&&watch.videoId!==card.contentId)continue;
        videos.push(item(card.contentId,card.metadata?.lockupMetadataViewModel?.title?.content));
      }
    }
    if(!videos.some(Boolean))return {channelId:id,channelTitle:clip(meta.title,200)};
    return {...make(id,meta.title,videos,'Channel page'),fromPage:true};
  }
  async function readPage(url,signal){
    return request('https://r.jina.ai/'+url,signal,15500,true);
  }
  async function publicPage(page,signal){
    return channelPage(await readPage(page.url+'/videos',signal),page);
  }
  async function archive(id,signal){
    const playlist='UU'+id.slice(2);
    const raw=await readPage(base+'/playlist?list='+playlist,signal);
    const data=window.StudyPlaylists.parsePage(raw,playlist,true);
    const title=data.name.replace(/^Uploads from /i,'');
    const videos=data.rows.map(row=>item(row.id,row.title));
    return make(id,title,videos,'Uploads playlist');
  }

  // Stagger independent routes. A fast failure starts the next one immediately.
  // Stop every outstanding request once a verified source has answered.
  function firstAvailable(...routes){
    const ctl=new AbortController();
    return new Promise((resolve,reject)=>{
      let next=0,failed=0,timer;
      const deadline=setTimeout(()=>finish(reject,new Error('Timed out')),20500);
      function finish(fn,result){
        if(ctl.signal.aborted)return;
        clearTimeout(deadline);clearTimeout(timer);ctl.abort();fn(result);
      }
      function run(){
        if(ctl.signal.aborted||next>=routes.length)return;
        clearTimeout(timer);
        const route=routes[next++];
        if(next<routes.length)timer=setTimeout(run,1700);
        Promise.resolve().then(()=>route(ctl.signal)).then(result=>finish(resolve,result),err=>{
          if(++failed===routes.length)finish(reject,err);
          else run();
        });
      }
      run();
    });
  }

  const rss=async (url,id,signal)=>rssData(await request('https://api.rss2json.com/v1/api.json?rss_url='+enc(url),signal),id,url);
  const stream=async (id,signal,count=15)=>streamData(await request('https://cloud.feedly.com/v3/streams/contents?streamId='+enc('feed/'+atom(id))+'&count='+count,signal),id);
  async function author(url,signal){
    const d=await request(base+'/oembed?url='+enc(url)+'&format=json',signal,6000);
    const channel=input(d?.author_url?.startsWith('/')?base+d.author_url:d?.author_url);
    if(!channel||channel.type==='video')bad();
    return channel;
  }
  async function directory(page,signal){
    if(!page.handle)bad();
    const d=await request('https://cloud.feedly.com/v3/search/feeds?query='+enc(page.handle),signal,6500);
    const choices=[...new Set((d?.results||[]).map(r=>channelId(r.feedId)||channelId(r.website)).filter(Boolean))];
    if(!choices.length)bad();
    // A display name can be shared. Verify the candidate's author using a real upload.
    const checked=await stream(choices[0],signal);
    const check=await author(checked.videos[0].url,signal);
    if(check.handle?.toLowerCase()!==page.handle.toLowerCase())bad();
    return checked;
  }
  async function resolve(page){
    if(page.type==='video')page=await author(page.url);
    if(page.id)return {channelId:page.id};
    const routes=[signal=>rss(page.url,'',signal)];
    if(page.handle)routes.push(signal=>directory(page,signal));
    routes.push(signal=>publicPage(page,signal));
    return firstAvailable(...routes);
  }
  async function uploads(id){
    if(!valid(id))bad();
    return firstAvailable(signal=>stream(id,signal),signal=>rss(atom(id),id,signal),signal=>archive(id,signal));
  }
  async function older(id){
    if(!valid(id))bad();
    return firstAvailable(signal=>stream(id,signal,50),signal=>archive(id,signal));
  }
  // Saved feeds contain public metadata only. Treat every imported field as untrusted.
  function parseFile(raw,parseAtom){
    const data=raw.trim();
    if(data.startsWith('<')){
      const xml=new DOMParser().parseFromString(data,'text/xml');
      const feed=xml.documentElement;
      if(feed.localName!=='feed')bad();
      const id=Array.from(feed.children).filter(c=>c.localName==='link').map(n=>channelId(n.getAttribute('href'))).find(Boolean)
        ||feed.getElementsByTagNameNS('*','channelId')[0]?.textContent.trim();
      const parsed=parseAtom(data);
      return make(id,parsed.channelTitle,parsed.videos.slice(0,200),'Imported feed');
    }
    const d=JSON.parse(data);
    if(d?.status==='ok')return rssData(d);
    if(d?.id?.startsWith?.('feed/'))return streamData(d,channelId(d.id));
    if(d?.format!=='StudyTubeChannel1'||!Array.isArray(d.videos))bad();
    return make(d.channelId,d.title,d.videos.slice(0,500).map(v=>item(typeof v?.id==='string'?v.id:'',v?.title,v?.published)),'Saved list');
  }
  return {input,channelId,valid,resolve,uploads,older,atom,parseFile,channelPage};
})();
