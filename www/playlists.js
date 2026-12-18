/* Ordered YouTube imports. Keep the preview separate from the library until confirmed. */
window.StudyPlaylists = (() => {
  'use strict';
  const videoRE=/^[\w-]{11}$/, listRE=/^[\w-]{10,100}$/;
  const hostRE=/^(?:(?:www|m|music)\.)?(?:youtube\.com|youtu\.be)$/i;
  const youtubeURL=value=>{
    try{
      const u=new URL(value.includes('://') ? value : 'https://'+value);
      return /^https?:$/.test(u.protocol) && !u.username && !u.password && !u.port && hostRE.test(u.hostname) ? u : null;
    }catch{ return null; }
  };
  function listId(s){
    s=String(s||'').trim().replace(/&amp;/gi,'&');
    const urls=s.match(/https?:\/\/[^\s<>"']+/gi);
    if(urls?.length===1)s=urls[0].replace(/[.,;:!?)\]]+$/,'');
    const u=youtubeURL(s);
    const id=u?.searchParams.get('list') || (/^(?:PL|OLAK|UU|FL|RD|LL|TL|UL|PU|LP)/.test(s)?s:'');
    return listRE.test(id)?id:'';
  }
  function playlistOnly(s){
    const u=youtubeURL(s.trim());
    return !!listId(s) && (!u || /^\/(?:playlist|embed\/videoseries)\/?$/.test(u.pathname));
  }
  function text(o){
    return (typeof o==='string'?o:o?.simpleText || o?.content || o?.runs?.map(r=>r.text).join('') || '').trim();
  }
  function unpack(html){
    const m=/(?:\bytInitialData|window\s*\[\s*["']ytInitialData["']\s*\])\s*=\s*(?=\{)/.exec(html);
    if(!m) throw new Error('No playlist data');
    const start=m.index+m[0].length;
    let depth=0, str=false;
    for(let i=start;i<html.length;i++){
      const c=html[i];
      if(str && c==='\\'){ i++; continue; }
      if(c==='"') str=!str;
      if(str) continue;
      if(c==='{') depth++;
      if(c==='}' && --depth===0) return JSON.parse(html.slice(start,i+1));
    }
    throw new Error('Incomplete page');
  }
  function collect(items,name,partial=false,total=0){
    const seen=new Set(), rows=[];
    let duplicates=0, unavailable=0;
    for(const item of items){
      if(!item || typeof item.id!=='string' || !videoRE.test(item.id) || /^(?:\[?(?:private|deleted|unavailable) video\]?)$/i.test(item.title)){
        unavailable++;continue;
      }
      if(seen.has(item.id)){duplicates++;continue;}
      seen.add(item.id);
      rows.push({id:item.id,title:(item.title||'YouTube video '+item.id).slice(0,300),
        author:(item.author||'').slice(0,200),channelId:item.channelId||''});
    }
    if(!rows.length) throw new Error('No available videos');
    return {name:(name||'YouTube course').slice(0,80),rows,duplicates,unavailable,partial,total};
  }
  function parsePage(html,id,requireIdentity=false){
    const data=unpack(html);
    const declared=data.header?.playlistHeaderRenderer?.playlistId;
    if(declared && declared!==id)throw new Error('Incorrect playlist');
    if(requireIdentity){
      const canonical=data.microformat?.microformatDataRenderer?.urlCanonical||'';
      if((canonical && listId(canonical)!==id)||(!canonical&&declared!==id))throw new Error('Cannot verify this uploads list');
    }
    const sidebar=data.sidebar?.playlistSidebarRenderer?.items?.[0]?.playlistSidebarPrimaryInfoRenderer;
    const title=text(data.metadata?.playlistMetadataRenderer?.title)||text(sidebar?.title)||text(data.header?.playlistHeaderRenderer?.title);
    const total=Number(text(sidebar?.stats?.[0]||data.header?.playlistHeaderRenderer?.numVideosText).replace(/\D/g,''))||0;
    const root=data.contents?.twoColumnBrowseResultsRenderer || data.contents?.singleColumnBrowseResultsRenderer;
    const tabs=root?.tabs?.map(t=>t.tabRenderer).filter(Boolean)||[];
    const list=(tabs.find(t=>t.selected)||tabs[0])?.content?.sectionListRenderer?.contents || [];
    const rows=[];
    let more=false;
    // Read playlist rows only. Sidebars, recommendations and menu actions contain other IDs.
    for(const section of list){
      if(section.continuationItemRenderer||section.continuationItemViewModel){ more=true;continue; }
      const group=section.itemSectionRenderer?.contents||[section];
      for(const entry of group){
        for(const el of entry.playlistVideoListRenderer?.contents||[entry]){
          if(el.continuationItemRenderer||el.continuationItemViewModel){more=true;continue;}
          const v=el.playlistVideoRenderer, card=el.lockupViewModel;
          if(v){
            if(v.navigationEndpoint?.watchEndpoint?.playlistId && v.navigationEndpoint.watchEndpoint.playlistId!==id) continue;
            rows.push(v.isPlayable===false?null:{id:v.videoId,title:text(v.title),author:text(v.shortBylineText),
              channelId:v.shortBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId});
          }else if(card?.contentType==='LOCKUP_CONTENT_TYPE_VIDEO'){
            const watch=card.rendererContext?.commandContext?.onTap?.innertubeCommand?.watchEndpoint;
            if(watch?.playlistId && watch.playlistId!==id) continue;
            const meta=card.metadata?.lockupMetadataViewModel;
            const author=meta?.metadata?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]?.text;
            rows.push({id:card.contentId,title:text(meta?.title),author:author?.commandRuns?.length?text(author):''});
          }
        }
      }
      if(rows.length) break;
    }
    return collect(rows,title,more || (total?total>rows.length:rows.length>=100),total);
  }
  function fromLines(input){
    const lines=input.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    const items=lines.map(line=>{
      const token=line.split(/[\s,]+/)[0], u=youtubeURL(token);
      const id=u?u.searchParams.get('v')||u.pathname.match(/^\/(?:shorts\/|embed\/|live\/|v\/)?([\w-]{11})\/?$/)?.[1]:token;
      return videoRE.test(id)?{id,title:line.slice(token.length).replace(/^[,\s–-]+/,'').trim()}:null;
    });
    return collect(items,'My course');
  }
  const playlistURL=id=>'https://www.youtube.com/playlist?list='+id;
  const feedURL=id=>'https://www.youtube.com/feeds/videos.xml?playlist_id='+id;
  const fail=()=>{throw new Error('Invalid playlist response');};
  const plain=s=>typeof s==='string'?s.trim():'';

  function parseFeed(d,id){
    const source=youtubeURL(plain(d?.feed?.url));
    if(d?.status!=='ok'||!Array.isArray(d.items)||source?.pathname!=='/feeds/videos.xml'||
       source.searchParams.get('playlist_id')!==id)fail();
    const rows=d.items.map(item=>{
      const href=youtubeURL(plain(item?.link));
      const clip=href?.pathname==='/watch'?href.searchParams.get('v'):'';
      if(!clip || (item.guid && item.guid!=='yt:video:'+clip && item.guid!==item.link))return null;
      return {id:clip,title:plain(item.title),author:plain(item.author)};
    });
    // RSS2JSON's public feed can end at ten, even for a much longer playlist.
    return {...collect(rows,plain(d.feed.title),rows.length>=10),source:'Public feed'};
  }

  function parseReader(body,id){
    // Only indexed YouTube watch links in the requested list are lessons.
    // Ignore the hero, Play all links, descriptions and recommendations.
    if(listId(body.match(/^URL Source:\s*(\S+)/m)?.[1]||'')!==id)fail();
    const name=plain(body.match(/^Title:[ \t]*(.+)$/m)?.[1]).replace(/ - YouTube$/i,'');
    const total=Number((body.match(/(?:^|[• \t])([\d,]+)\s+videos?\b/im)?.[1]||'').replace(/,/g,''))||0;
    const lines=body.split(/\r?\n/), positions=new Map();
    for(let i=0;i<lines.length;i++){
      const line=lines[i].trim();
      if(line.length>5000 || !line.startsWith('#'))continue;
      const match=line.match(/^#{1,6}\s+\[(.+)\]\((https?:\/\/[^\s)]+)\)\s*$/i);
      if(!match)continue;
      const link=youtubeURL(match[2].replace(/&amp;/gi,'&'));
      if(link?.pathname!=='/watch'||link.searchParams.get('list')!==id)continue;
      const pos=Number(link.searchParams.get('index'));
      if(!Number.isSafeInteger(pos)||pos<1||pos>50000)continue;
      const vid=link.searchParams.get('v');
      if(!videoRE.test(vid||''))continue;
      if(positions.has(pos)&&positions.get(pos).id!==vid)fail();
      const author=lines.slice(i+1,i+4).find(s=>/^\[.+\]\(https:\/\/(?:www\.)?youtube\.com\/(?:@|channel\/|user\/)/.test(s));
      positions.set(pos,{id:vid,title:match[1].replace(/\\([\[\]*_])/g,'$1'),
        author:author?.match(/^\[([^\]]+)\]/)?.[1]||''});
    }
    const ordered=[...positions].sort((a,b)=>a[0]-b[0]);
    const gaps=ordered.some(([pos],i)=>pos!==i+1);
    const partial=gaps || (total?ordered.length<total:ordered.length>=100);
    return {...collect(ordered.map(([,row])=>row),name,partial,total),source:'Playlist page'};
  }

  async function read(url,signal,timeout,parse){
    if(signal.aborted)throw new Error('Cancelled');
    const ctl=new AbortController();
    const stop=()=>ctl.abort();
    const timer=setTimeout(stop,timeout);
    signal.addEventListener('abort',stop,{once:true});
    try{
      const response=await fetch(url,{signal:ctl.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
      if(!response.ok)throw new Error('Playlist unavailable');
      const body=await response.text();
      if(ctl.signal.aborted||!body||body.length>8000000)fail();
      return parse(body);
    }finally{clearTimeout(timer);signal.removeEventListener('abort',stop);}
  }

  async function publicList(id,signal,notify,native,relay){
    const url=playlistURL(id);
    let best=null;
    const keep=result=>{
      if(!best || result.rows.length>best.rows.length)best=result;
      return !result.partial;
    };
    for(const direct of [native?url:'',relay?relay.replace('{url}',encodeURIComponent(url)):'']){
      if(!direct)continue;
      try{
        const result=await read(direct,signal,7200,body=>parsePage(body,id));
        if(keep(result))return result;
      }catch{}
      if(signal.aborted)throw new Error('Cancelled');
    }
    // These readers accept browser requests from file://. A result capped at
    // ten entries must never win a race against a longer indexed playlist.
    const ctl=new AbortController(), stop=()=>ctl.abort();
    signal.addEventListener('abort',stop,{once:true});
    try{
      const inspect=async promise=>{
        const result=await promise;
        if(keep(result)&&result.rows.length>=best.rows.length)return result;
        notify('Found '+best.rows.length+' lessons. Checking for more…');
        throw new Error('Partial list');
      };
      return await Promise.any([
        inspect(read('https://r.jina.ai/'+url,ctl.signal,15500,t=>parseReader(t,id))),
        inspect(read('https://api.rss2json.com/v1/api.json?rss_url='+encodeURIComponent(feedURL(id)),
                     ctl.signal,11500,t=>parseFeed(JSON.parse(t),id)))
      ]);
    }catch{
      if(best)return best;
      throw new Error('No playlist');
    }finally{stop();signal.removeEventListener('abort',stop);}
  }

  function bundledLists(){
    const lists=[];
    for(const entry of Array.isArray(window.STUDYTUBE_SAVED_PLAYLISTS)?window.STUDYTUBE_SAVED_PLAYLISTS:[]){
      try{
        if(entry?.format!=='StudyTubePlaylist1'||!listRE.test(entry.id)||!Array.isArray(entry.rows))continue;
        const rows=entry.rows.map(row=>({id:plain(row.id),title:plain(row.title),author:plain(row.author)}));
        const result=collect(rows,plain(entry.name),false,rows.length);
        if(!result.unavailable)lists.push({...result,id:entry.id,asOf:plain(entry.asOf),source:'Saved playlist'});
      }catch{}
    }
    return lists;
  }


  async function viaAPI(id,key,signal,notify){
    async function request(resource,params){
      const url=new URL('https://youtube.googleapis.com/youtube/v3/'+resource);
      url.search=new URLSearchParams(params);
      const res=await fetch(url,{signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',headers:{'X-Goog-Api-Key':key}});
      if(!res.ok) throw new Error('YouTube API '+res.status);
      return res.json();
    }
    const entries=[], tokens=new Set();
    let pageToken='', total=0;
    do{
      if(tokens.has(pageToken)) throw new Error('Repeated page');
      tokens.add(pageToken);
      const data=await request('playlistItems',{part:'snippet,status',playlistId:id,maxResults:'50',...(pageToken?{pageToken}:{})});
      if(!Array.isArray(data.items)||data.items.some(item=>item.snippet?.playlistId && item.snippet.playlistId!==id))
        throw new Error('Unexpected list');
      entries.push(...data.items);
      total=data.pageInfo?.totalResults || total;
      notify('Reading playlist · '+entries.length+(total?' of '+total:''));
      pageToken=data.nextPageToken;
    }while(pageToken);
    let name='';
    try{ name=(await request('playlists',{part:'snippet',id})).items?.[0]?.snippet?.title; }catch{}
    const items=entries.sort((a,b)=>a.snippet.position-b.snippet.position).map(({snippet:s,status})=>
      status?.privacyStatus==='private'?null:{id:s.resourceId?.videoId,title:s.title,author:s.videoOwnerChannelTitle,channelId:s.videoOwnerChannelId});
    return collect(items,name,total>entries.length,total);
  }
  function setup({$,db,openSheet,customRelay,native,esc,commit}){
    const saved=bundledLists();
    let target=null, pending, selection, task;
    const field=$('playlistInput'), msg=$('playlistStatus'), view=$('playlistPreview'), key=$('playlistKey');
    function abort(){
      if(task) task.abort();
      task=null;
    }
    function reset(){
      abort(); pending=null; $('playlistForm').hidden=false; $('playlistChange').hidden=true; view.hidden=true;
      $('playlistRows').replaceChildren();
      $('playlistFetch').disabled=false;
      $('playlistFetch').textContent='Preview lessons';
      msg.textContent=''; msg.classList.remove('issue');
      $('playlistNote').textContent='';
      $('playlistSaved').hidden=!saved.length||!!field.value.trim();
      $('playlistFetch').removeAttribute('aria-busy');
      $('playlistHeading').textContent=target?'Add lessons':'Add a playlist';
      $('playlistDestination').hidden=false;
    }
    function open(course=null,link=''){
      field.value=link;key.value='';target=course?.id || null;
      reset(); $('playlistOptions').open=false;
      $('playlistDestination').textContent=course?'Add new lessons to '+course.name+'.':'Turn a public YouTube playlist into a course.';
      $('playlistNameLabel').hidden=!!target;
      $('playlistStory').checked=false;
      $('playlistStoryLabel').hidden=!!target;
      openSheet('sheetPlaylist');
      $('sheetPlaylist').querySelector('.sheet').scrollTop=0;
      if(link) load();
    }
    function refresh(){
      const n=selection.size;
      $('playlistCommit').disabled=n===0 || (!target&&!$('playlistName').value.trim()) || (pending.partial&&!$('playlistAccept').checked);
      $('playlistCommit').textContent=(target?'Add '+n+' lesson'+(n===1?'':'s'):'Create course · '+n+' lesson'+(n===1?'':'s'));
      $('playlistAll').textContent=n && n===pending.available.length?'Clear all':'Select all';
    }
    function preview(result,id){
      pending={...result,id};
      const existing=new Set(db().courses[target]?.vids || []);
      pending.available=result.rows.filter(r=>!existing.has(r.id));
      selection=new Set(pending.available.map(v=>v.id));
      const count=selection.size, dup=result.duplicates+result.rows.length-count;
      const info=[count+' new lesson'+(count===1?'':'s')];
      if(dup) info.push(dup+' repeated');
      if(result.unavailable) info.push(result.unavailable+' unavailable or invalid');
      msg.textContent=info.join(' · ');
      $('playlistNote').textContent=result.source==='Saved playlist'?
        'Saved playlist'+(result.asOf?' · '+result.asOf:'')+'. Watch online.':
        result.source==='Public feed'?'From the public playlist feed.':'';
      if(!count){
        msg.textContent=result.partial?'These lessons are already in the course. Paste the missing video links in the box above.':
          result.source==='Saved playlist'?'All saved lessons are already in this course. Try the link again later to check for updates.':'All of these lessons are already in the course.';
        $('playlistOptions').open=!!result.partial;
        return;
      }
      $('playlistHeading').textContent='Review lessons';
      $('playlistDestination').hidden=!target;
      $('playlistAccept').checked=false;
      $('playlistPartial').hidden=!result.partial;
      const entries=result.rows.length+result.duplicates+result.unavailable;
      $('playlistWarning').textContent=(result.total?'The preview includes '+entries+' of '+result.total+' entries.':
        'YouTube may have more lessons than the '+entries+' shown here.')+
        ' You can add missing videos later or try your own YouTube API key.';

      $('playlistName').value=result.name;
      $('playlistRows').innerHTML=pending.available.map(({id,title,author},i)=>
        '<label><input type="checkbox" checked value="'+id+'"><b>'+String(i+1).padStart(2,'0')+'</b><span>'+esc(db().videos[id]?.title || title)+
        (author?'<small>'+esc(author)+'</small>':'')+'</span></label>').join('');
      $('playlistRows').scrollTop=0;
      $('playlistForm').hidden=true;
      $('playlistChange').hidden=false;
      $('playlistChange').textContent=id?'Change playlist':'Edit video links';
      field.blur(); key.blur();
      $('sheetPlaylist').querySelector('.sheet').scrollTop=0;
      view.hidden=false;
      refresh();
    }
    const shelf=$('playlistSaved');
    for(const entry of saved){
      const button=document.createElement('button');
      button.type='button';
      button.className='saved-playlist';
      const caption=[entry.rows[0]?.author,entry.rows.length+(entry.rows.length===1?' lesson':' lessons')].filter(Boolean).join(' · ');
      button.innerHTML='<span class="tile-icon lavender"><svg class="ico" aria-hidden="true"><use href="#i-list-video"/></svg></span>'+
        '<span><b>'+esc(entry.name)+'</b><small>'+esc(caption)+'</small></span>'+
        '<svg class="ico" aria-hidden="true"><use href="#i-chevron-right"/></svg>';
      button.onclick=()=>{
        field.value=playlistURL(entry.id);key.value='';reset();
        preview(entry,entry.id);
      };
      shelf.appendChild(button);
    }

    async function load(){
      const raw=field.value.trim(), apiKey=key.value.trim();
      const lines=raw.split(/\r?\n/).filter(s=>s.trim());
      const id=lines.length>1 ? '' : listId(raw);
      reset();key.value='';
      const controller=new AbortController(), signal=controller.signal;task=controller;
      const notify=s=>{if(task===controller)msg.textContent=s;};
      const timer=setTimeout(()=>controller.abort(),apiKey?90000:35000);
      $('playlistFetch').disabled=true;$('playlistFetch').textContent='Loading…';
      $('playlistFetch').setAttribute('aria-busy','true');
      field.blur();key.blur();
      try{
        let result;
        if(!id){
          if(apiKey)throw new Error('Missing playlist');
          result=fromLines(raw);
        }else if(navigator.onLine===false)throw new Error('Offline');
        else if(apiKey){
          notify('Reading every available page from YouTube…');
          result=await viaAPI(id,apiKey,signal,notify);
        }else{
          notify('Looking up the playlist…');
          result=await publicList(id,signal,notify,native,customRelay());
        }
        if(task!==controller)return;
        if(signal.aborted||!result)throw new Error();
        preview(result,id);
      }catch{
        if(task!==controller)return;
        const cached=saved.find(v=>v.id===id);
        if(cached&&!apiKey){
          preview(cached,id);
          $('playlistNote').textContent='Live updates unavailable. Showing the saved list'+
            (cached.asOf?' from '+cached.asOf:'')+'.';
          return;
        }
        msg.classList.add('issue');
        notify(!id?apiKey?'Paste a YouTube playlist link to use a key.':'Paste a YouTube playlist link, or put each video link on its own line.':
          !navigator.onLine?'You’re offline. Paste individual video links or reconnect and try again.':
          apiKey?'YouTube couldn’t load the playlist with that key. Check the key and quota, or preview again without a key.':
          'Couldn’t load this playlist. Check that it’s public and try again. You can also paste one video link per line.');
      }finally{
        clearTimeout(timer);
        if(task===controller){
          task=null;$('playlistFetch').disabled=false;$('playlistFetch').textContent='Preview lessons';
          $('playlistFetch').removeAttribute('aria-busy');
        }
      }
    }

    $('playlistChange').onclick=()=>{
      reset();$('playlistOptions').open=false;field.focus();field.select();
    };
    $('playlistTryKey').onclick=()=>{
      reset();$('playlistOptions').open=true;key.focus();
    };
    $('playlistOptions').ontoggle=()=>{if(!$('playlistOptions').open)key.value='';};
    field.oninput=reset;
    $('playlistForm').onsubmit=e=>{e.preventDefault();load();};
    $('playlistRows').onchange=e=>{const cb=e.target; if(cb.checked)selection.add(cb.value);else selection.delete(cb.value);refresh();};
    $('playlistAll').onclick=()=>{
      const all=selection.size===pending.available.length;
      selection.clear();
      $('playlistRows').querySelectorAll('input').forEach(cb=>{cb.checked=!all; if(!all) selection.add(cb.value);});
      refresh();
    };
    $('playlistName').oninput=()=>{if(pending)refresh();}; $('playlistAccept').onchange=refresh;
    $('playlistCommit').onclick=()=>{
      if(!pending || !selection.size || $('playlistCommit').disabled) return;
      const rows=pending.available.filter(r=>selection.has(r.id));
      const error=commit({target,id:pending.id,rows,name:$('playlistName').value.trim().slice(0,80),story:!target&&$('playlistStory').checked});
      if(error){msg.textContent=error;msg.classList.add('issue');msg.scrollIntoView({block:'center'});}
    };
    return {open,closed:()=>{reset();key.value='';field.value='';},playlistOnly};
  }
  return {setup,listId,parsePage,parseReader,parseFeed,fromLines,unpack};
})();
