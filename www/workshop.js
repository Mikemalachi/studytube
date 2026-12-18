/* Rivet's Workshop. All library writes go through StudyTube's local DB.
   The course id identifies a build. No class name, topic or random roll
   selects any parts. Completion is recorded independently of the UI. */
window.RivetWorkshop=(()=>{
 'use strict';
 const defaults={paint:'#179fa5',trim:'#ff6238',finish:0,head:100,arms:100,shoulders:0,legs:65,drive:0,wings:0,
  left:0,leftFit:0,right:0,rightFit:0,eyes:0,hat:0,phones:0,cape:0,scarf:1,pack:1,buddy:0,voice:0,walk:0,victory:0};
 const labels={
  finish:['Metallic','Chrome','Rust','Glow','Camo','Transparent'],
  drive:['Boots','Wheels','Tank tracks','Spider legs','Hover engines'],
  wings:['No wings','Falcon wings','Jet wings','Dragonfly wings'],
  hat:['Beacon','Cat ears','Sprout','Bare','Crown'],
  buddy:['None','Bee drone','Pocket cat'],
  eyes:['Happy','Bright','Fierce','Love'],
  voice:['Silent','Chirpy','Deep','Arcade','Synth'],
  walk:['March','Bounce','Glide','Strut'],
  victory:['Fist pump','Both arms up','Twirl','Little bow'],
  weapons:['Hand','Mechanical claw','Plasma cannon','Gatling','Pulse laser','AK-47 style','Pistol','Twin shotgun','Star rifle'],
  fit:['Built in','Held']
 };
 const limits={head:[78,122],arms:[77,122],shoulders:[-6,13],legs:[46,96]};
 const initial=[
  {i:5,x:0,y:37,z:31,d:34,g:2,k:1},
  {i:1,x:-55,y:45,z:24,d:19,g:3,k:1},
  {i:0,x:30,y:14,z:40,d:14,g:4,k:0}
 ];
 const stickerNames=['Heart','Bolt','Star','Flower','Flag','07'];
 const clip=(v,a,b)=>Math.max(a,Math.min(b,Number.isFinite(v)?v:a));
 const list=x=>Array.isArray(x)?x:[];
 const hex=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
 const text=(v,len,fallback='')=>typeof v==='string'&&v.trim()?v.trim().slice(0,len):fallback;
 const awards=[['Pocket cat',25],['Star rifle',25],['Dragonfly wings',25],['Arcade voice',25]];
 const special=(key,n)=>key==='buddy'&&n===2?0:(key==='left'||key==='right')&&n===8?1:key==='wings'&&n===3?2:key==='voice'&&n===3?3:-1;
 function normalize(x,c){
  const r=x&&typeof x==='object'?x:{},cfg={...defaults};
  for(const k of Object.keys(cfg)){
   const value=r.cfg?.[k];if(value===undefined)continue;
   if(k==='paint'||k==='trim'){if(hex(value))cfg[k]=value;continue}
   const types=k==='left'||k==='right'?labels.weapons:labels[k];
   if(Number.isInteger(value))cfg[k]=clip(value,...(limits[k]||[0,types?types.length-1:1]))
  }
  const logos=list(r.logos).slice(0,12).map(logo=>list(logo).slice(0,72).filter(s=>Array.isArray(s)&&hex(s[0])&&s.length>=4)
   .map(s=>[s[0],clip(s[1],2,36),...s.slice(2,Math.min(602,s.length-(s.length%2))).map(n=>clip(n,0,128))]));
  const stickers=(Array.isArray(r.stickers)?r.stickers:initial).filter(s=>s&&Number.isInteger(s.i)&&s.i>=0&&s.i<6+logos.length&&[1,2,3,4,6,7,8,9].includes(s.g))
   .slice(-80).map(s=>({i:s.i,g:s.g,x:clip(s.x,-200,200),y:clip(s.y,-120,300),z:clip(s.z,-180,180),d:clip(s.d,10,54),rot:clip(s.rot||0,-180,180),k:clip(s.k,0,1)}));
  return {name:text(r.name,24,'Rivet'),course:text(c?.name,100,text(r.course,100,'Course robot')),cfg,logos,stickers,
    earned:[...new Set(list(r.earned).filter(id=>typeof id==='string'))],bought:[...new Set(list(r.bought).filter(n=>awards[n]))],
    graduated:Number.isFinite(r.graduated)?r.graduated:0};
 }
 const balance=r=>Math.max(0,25*r.earned.length-r.bought.length*25);
 const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 function setup({$,db,openSheet,closeSheet,save,icon,esc,notify,download,start,pause,courseMenu,locked}){
  const host=$('sheetWorkshop'),pane=host.querySelector('.sheet'),root=$('rivet-finale'),hub=$('robotHub');
  const q=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  const bank=()=>db().robots,student=id=>db().courses[id];
  const prefix=id=>'course:'+id;
  let id=null,r=null,key=null,model=null,ro=null,anim=0,drag=null,view={},currentTab=0,token=0,pen=null,showroom=false;
  let next=null,selected=0,placed=-1,undo=[],erasing=false,size=26,rotation=0,ink=[],drawing=null;
  let audio;
  const open=()=>host.classList.contains('open');
  function record(c){
   const k=prefix(c.id),build=normalize(bank()[k],c);
   bank()[k]=build;
   return build
  }
  const complete=c=>!!c?.vids?.length&&c.vids.every(v=>db().completed.includes(v));
  function credit(c,vid){
   if(!c||!vid||!c.vids.includes(vid))return null;
   const b=record(c),paid=!b.earned.includes(vid);
   if(paid)b.earned.push(vid);
   const final=complete(c)&&!b.graduated;
   if(final)seed(c,b);
   if(final)b.graduated=Date.now();
   save();return {paid,final,coins:balance(b)}
  }
  function seed(c,b){
   // Recognize existing libraries and imported completions without paying twice.
   const done=new Set(db().completed),ids=new Set(b.earned);
   for(const v of c.vids)if(done.has(v))ids.add(v);
   b.earned=[...ids];
  }
  function updated(){
   if(!r||!key)return;
   bank()[key]=r;
   if(!save())q('.rw-save').textContent='Storage full. Export a backup in Settings.';
   else q('.rw-save').textContent='Saved on this device';
   meter()
  }
  function meter(){
   if(!r)return;
   q('.rw-money').textContent=balance(r)+' coins';
   const c=student(id),n=c?.vids.length||0;
   q('.rw-progress').textContent=c?c.vids.filter(v=>db().completed.includes(v)).length+' / '+n+' lessons':'Museum collection';
   q('.rw-title').textContent=r.course;
   q('.rw-heading').textContent=r.name;
   q('.rw-namer').value=r.name;
  }
  function stop(){if(anim)cancelAnimationFrame(anim);anim=0}
  function dispose(){
   stop();token++;ro?.disconnect();ro=null;drag=null;model=null;pen=null;
   root.replaceChildren();hub.replaceChildren();r=null;key=null
  }
  function closed(){dispose();setTimeout(home,50);next=null;id=null}
  function begin(){
   pause();dispose();openSheet('sheetWorkshop');pane.scrollTop=0;
   pane.focus({preventScroll:true})
  }
  function picture(canvas,b,final){
   const bg=document.createElement('canvas'),front=document.createElement('canvas');
   const size=canvas.width,h=canvas.height;
   for(const el of [bg,front])el.getBoundingClientRect=()=>({width:size,height:h});
   const m=window.RivetModel(front,bg,b.cfg,b.stickers,b.logos);m.assemble();
   m.render({sky:true,final,yaw:final?.44:0,pitch:final?.115:0,pose:final?.55:0,scale:1});
   const ctx=canvas.getContext('2d');ctx.drawImage(bg,0,0,size,h);ctx.drawImage(front,0,0,size,h)
  }
  function thumb(canvas,c){picture(canvas,normalize(bank()[prefix(c.id)],c),false)}
  function listHub(museum=false){
   begin();root.hidden=true;hub.hidden=false;id=null;next=null;
   const courses=Object.values(db().courses).filter(c=>c?.id&&Array.isArray(c.vids));
   const exhibits=Object.entries(bank()).filter(([k,v])=>k.startsWith('course:')&&k.length>7&&v?.graduated).sort((a,b)=>b[1].graduated-a[1].graduated);
   hub.innerHTML='<h3>'+ (museum?'Robot Museum':'Robot Workshop')+'</h3>'+
    '<div class="rw-toggle"><button class="btn sm" aria-pressed="'+!museum+'">Workshop</button><button class="btn sm" aria-pressed="'+museum+'">Museum · '+exhibits.length+'</button></div>'+
    '<p class="rw-intro">'+(museum?'Your finished robots live here. Open one to spin it, take a photo or change its design.':'Earn 25 coins for each new lesson. Build your robot between videos or come back when the course ends.')+'</p>'+
    '<div class="rw-tiles"></div>';
   const [work,gallery]=hub.querySelectorAll('button');work.onclick=()=>listHub();gallery.onclick=()=>listHub(true);
   const items=hub.querySelector('.rw-tiles');
   const cards=museum?exhibits.map(([k,b])=>[k.slice(7),normalize(b),true]):courses.map(c=>[c.id,normalize(bank()[prefix(c.id)],c),false]);
   for(const [cid,b] of cards)if(student(cid))seed(student(cid),b);
   const cache=new Map(),tid=token;
   const observer=new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting){
     observer.unobserve(e.target);
     const data=cache.get(e.target);
     if(data&&tid===token)picture(e.target,...data)
    }
   },{root:pane,rootMargin:'80px'});ro=observer;
   for(const [cid,b,done] of cards){
    const btn=document.createElement('button'),cv=document.createElement('canvas'),title=document.createElement('strong'),sub=document.createElement('small');
    cv.width=292;cv.height=215;cv.setAttribute('aria-hidden','true');btn.className='rw-tile';
    title.textContent=done?b.name:b.course;
    sub.textContent=done?b.course:b.name+' · '+(b.graduated?'In museum':complete(student(cid))?'Ready for 3D':balance(b)+' coins');
    btn.append(cv,title,sub);items.append(btn);cache.set(cv,[b,done]);observer.observe(cv);
    btn.onclick=()=>editor(cid,{final:done})
   }
   if(!cards.length)items.innerHTML=museum?
    '<div class="rw-empty">'+icon('trophy')+'<b>Your first podium is waiting</b>Finish all the videos in a course to exhibit your robot.</div>':
    '<div class="rw-empty">'+icon('graduation-cap')+'<b>Start with a course</b>Create a course or add a playlist to start building your first robot.</div>';
   if(!museum){
    const link=document.createElement('button');link.className='btn rw-courses';link.textContent='Open Courses';link.onclick=()=>{closeSheet('sheetWorkshop');courseMenu()};hub.append(link)
   }
  }
  function setScene(delta={}){
   if(!model)return;
   view={...view,...delta};model.render(view);view.sky=false
  }
  function refresh(){
   stop();model.assemble();setScene({fast:false,yaw:0,pitch:0,pose:0,stride:0,lean:0,lift:0});updated()
  }
  function change(k,v){
   const index=special(k,v);
   if(index!==-1&&!r.bought.includes(index)){
    const [part,price]=awards[index];
    if(balance(r)<price){status('Finish another lesson to unlock '+part+' for '+price+' coins.');return false}
    if(!confirm('Spend '+price+' coins to unlock '+part+' for this build?'))return false;
    r.bought.push(index);
    all('option[data-item="'+index+'"]').forEach(o=>o.textContent=o.dataset.title)
   }
   if(k==='voice'&&v)voice(v);
   r.cfg[k]=v;refresh();status('');
   return true
  }
  function status(t){q('.rw-message').textContent=t}
  const action=(t,fn,cl='rw-key')=>{const b=document.createElement('button');b.type='button';b.className=cl;b.textContent=t;b.onclick=fn;return b};
  function label(parent,title,control){
   const line=document.createElement('label'),span=document.createElement('span');line.className='rw-line';span.textContent=title;
   control.setAttribute('aria-label',title);line.append(span,control);parent.append(line);return line
  }
  function pick(parent,title,k,opts=labels[k]){
   const el=document.createElement('select');el.dataset.part=k;
   opts.forEach((s,i)=>{
    const bonus=special(k,i),cost=bonus>=0&&!r.bought.includes(bonus);
    const opt=new Option(s+(cost?' · 25 coins':''),i);opt.dataset.item=bonus;opt.dataset.title=s;el.add(opt)
   });
   el.value=r.cfg[k];el.onchange=()=>{if(!change(k,+el.value))el.value=r.cfg[k];armLock()};
   label(parent,title,el)
  }
  function range(parent,title,k){
   const input=document.createElement('input');input.type='range';input.min=limits[k][0];input.max=limits[k][1];input.value=r.cfg[k];input.dataset.part=k;
   let raf=0;const words=()=>k==='legs'?(+input.value<60?'Short':+input.value>77?'Tall':'Mid'):k==='shoulders'?(+input.value>0?'+':'')+input.value:k==='legs'?input.value:input.value+'%';
   const line=label(parent,title,input);line.classList.add('rw-range');
   const val=document.createElement('output');line.append(val);val.textContent=words();
   input.oninput=()=>{val.textContent=words();r.cfg[k]=+input.value;stop();if(!raf)raf=requestAnimationFrame(()=>{raf=0;if(model){model.assemble();setScene({fast:true})}})};
   input.onchange=()=>{cancelAnimationFrame(raf);raf=0;refresh()}
  }
  function armLock(){
   for(const side of ['left','right'])q('[data-part="'+side+'Fit"]').disabled=r.cfg[side]<2
  }
  function palette(p,k,title,colors,names){
   const line=document.createElement('div');line.className='row';line.innerHTML='<span class="label">'+title+'</span><div class="pal"></div>';p.append(line);
   const opts=line.lastChild,custom=document.createElement('label'),dot=document.createElement('span'),input=document.createElement('input');
   function mark(){
    [...opts.querySelectorAll('button')].forEach((b,i)=>b.setAttribute('aria-pressed',r.cfg[k]===colors[i]));
    const special=!colors.includes(r.cfg[k]);custom.classList.toggle('chosen',special);dot.style.background=special?r.cfg[k]:'';input.value=r.cfg[k]
   }
   colors.forEach((color,i)=>{
    const b=action('',()=>{change(k,color);mark()},'sw');b.setAttribute('aria-label',names[i]+' '+title.toLowerCase());
    b.innerHTML='<span class="dot" style="background:'+color+'"></span>';opts.append(b)
   });
   custom.className='picker';dot.className='dot';input.type='color';input.setAttribute('aria-label','Custom '+title.toLowerCase());
   input.oninput=()=>{change(k,input.value);mark()};custom.append(dot,input);opts.append(custom);mark()
  }
  function choices(){
   const [colors,form,arms,extras,signs,style]=all('.rw-panel');
   palette(colors,'paint','Shell',['#179fa5','#6759d8','#ec5b8d','#ffb638','#ebefee','#393653'],['Teal','Violet','Rose','Amber','Pearl','Midnight']);
   palette(colors,'trim','Trim',['#ff6238','#ffce44','#6bd365','#4da7fa','#e566ce','#524b77'],['Orange','Yellow','Green','Blue','Pink','Graphite']);
   pick(colors,'Finish','finish');
   range(form,'Head size','head');range(form,'Arm length','arms');range(form,'Shoulders','shoulders');range(form,'Leg height','legs');
   pick(form,'Movement','drive');
   arms.innerHTML='<small>Choose sides from the robot’s point of view.</small><div class="rw-arm"></div><div class="rw-arm"></div>';
   for(const [i,s] of ['right','left'].entries()){
    const line=arms.children[i+1],t=i?'Left':'Right';pick(line,t+' arm',s,labels.weapons);pick(line,t+' mount',s+'Fit',labels.fit)
   }
   armLock();
   pick(extras,'Wings','wings');pick(extras,'Headwear','hat');pick(extras,'Companion','buddy');
   const tools=document.createElement('div');tools.className='rw-checks';extras.append(tools);
   for(const k of ['cape','scarf','phones','pack']){
    const b=action(({cape:'Cape',scarf:'Scarf',phones:'Headphones',pack:'Backpack'})[k],()=>{change(k,r.cfg[k]?0:1);b.setAttribute('aria-pressed',!!r.cfg[k])});
    b.setAttribute('aria-pressed',!!r.cfg[k]);tools.append(b)
   }
   pick(style,'Expression','eyes');pick(style,'Voice','voice');pick(style,'Walk','walk');pick(style,'Victory','victory');
   const preview=document.createElement('div');preview.className='rw-actions';style.append(preview);
   preview.append(action('Hear voice',()=>{if(!r.cfg.voice)status('Choose a voice to hear it.');else voice(r.cfg.voice)}),action('Try walk',()=>animate('walk')),action('Try pose',()=>animate('pose')));
   stickerPanel(signs)
  }
  function stickerPanel(p){
   p.innerHTML='<div class="stickers"></div><div class="rw-sliders"><label>Size<input aria-label="Sticker size" type="range" min="10" max="54" value="26"></label><label>Angle<input aria-label="Sticker angle" type="range" min="-180" max="180" step="5" value="0"></label></div>'+
    '<div class="rw-actions"><button class="rw-key rw-create">Draw logo</button><button class="rw-key rw-erase">Erase</button><button class="rw-key rw-undo">Undo</button></div>'+
    '<div class="rw-sticker-tools" hidden><button class="rw-key">Use my last logo</button></div>'+
    '<small class="rw-tip">Select a sticker, then tap your robot.</small>'+
    '<div class="rw-studio" hidden><canvas width="256" height="256" aria-label="Draw your sticker"></canvas><div><label>Ink <input aria-label="Logo color" type="color" value="#ffb433"></label>'+
    '<label>Brush <input aria-label="Brush size" type="range" value="12" min="3" max="30"></label><button class="rw-key rw-stroke">Undo line</button><button class="rw-key rw-stamp">Use logo</button></div></div>';
   const s=q('.rw-studio'),c=s.querySelector('canvas'),brush=s.querySelector('input[type=range]'),color=s.querySelector('input[type=color]');
   pen=c.getContext('2d');
   const redraw=()=>{
    pen.clearRect(0,0,256,256);pen.lineJoin=pen.lineCap='round';
    for(const [h,w,...pts] of ink){
     pen.strokeStyle=h;pen.lineWidth=w*2;pen.beginPath();pen.moveTo(pts[0]*2,pts[1]*2);
     for(let j=2;j<pts.length;j+=2)pen.lineTo(pts[j]*2,pts[j+1]*2);
     if(pts.length===2)pen.lineTo(pts[0]*2+.1,pts[1]*2);pen.stroke()
    }
   };
   function add(e){
    if(drawing!==e.pointerId||!ink.length)return;
    const rect=c.getBoundingClientRect(),coord=v=>Math.round(clip(v,0,128));
    const x=coord((e.clientX-rect.left)*128/rect.width),y=coord((e.clientY-rect.top)*128/rect.height),stroke=ink.at(-1);
    if(stroke.length<602&&(stroke.length<=2||Math.hypot(x-stroke.at(-2),y-stroke.at(-1))>=1.5)){stroke.push(x,y);redraw()}
   }
   c.onpointerdown=e=>{if(ink.length===72||drawing!==null)return;drawing=e.pointerId;c.setPointerCapture(drawing);ink.push([color.value,+brush.value]);add(e)};
   c.onpointermove=add;c.onlostpointercapture=c.onpointercancel=c.onpointerup=()=>{drawing=null};
   q('.rw-create').onclick=()=>{s.hidden=!s.hidden;q('.rw-create').textContent=s.hidden?'Draw logo':'Close pad';if(!s.hidden)s.scrollIntoView({block:'nearest'})};
   q('.rw-stroke').onclick=()=>{ink.pop();redraw()};
   const reuse=q('.rw-sticker-tools'),last=normalize({logos:bank().logoBook}).logos[0];
   reuse.hidden=!last?.length||r.logos.some(x=>JSON.stringify(x)===JSON.stringify(last))||r.logos.length>=12;
   reuse.firstChild.onclick=()=>{
    if(!last?.length||r.logos.length>=12)return;
    r.logos.push(last);model.addLogo();selected=model.sheet.length-1;placed=-1;erasing=false;
    reuse.hidden=true;syncStickers();updated();status('Tap your robot to place your logo.');pane.scrollTop=0
   };
   q('.rw-stamp').onclick=()=>{
    if(!ink.length){status('Draw something first.');return}
    if(r.logos.length>=12){status('The 12 custom logo slots are full.');return}
    r.logos.push(ink);bank().logoBook=[ink];reuse.hidden=true;ink=[];redraw();model.addLogo();selected=model.sheet.length-1;placed=-1;erasing=false;
    s.hidden=true;q('.rw-create').textContent='Draw logo';syncStickers();updated();status('Logo saved. Tap your robot to place it.');pane.scrollTop=0
   };
   const sliders=all('.rw-sliders input');
   for(const [i,input] of sliders.entries()){
    input.onpointerdown=()=>{if(placed>=0)remember()};
    input.oninput=()=>{
     if(i)rotation=+input.value;else size=+input.value;
     if(placed>=0){Object.assign(r.stickers[placed],{d:size,rot:rotation});setScene()}
    };
    input.onchange=()=>{updated();syncStickers()}
   }
   q('.rw-erase').onclick=()=>{erasing=!erasing;placed=-1;syncStickers()};
   q('.rw-undo').onclick=()=>{if(undo.length){r.stickers.splice(0,r.stickers.length,...undo.pop());placed=-1;syncStickers();setScene();updated()}};
   syncStickers()
  }
  function remember(){undo.push(r.stickers.map(t=>({...t})));if(undo.length>28)undo.shift()}
  function syncStickers(){
   const tray=q('.stickers');
   while(tray.children.length<model.sheet.length){
    const j=tray.children.length,b=action('',()=>{selected=j;placed=-1;erasing=false;status('');syncStickers()},'sticker');
    b.setAttribute('aria-label',stickerNames[j]||('Logo '+(j-5)));b.append(model.sheet[j].c);tray.append(b)
   }
   [...tray.children].forEach((b,j)=>b.setAttribute('aria-pressed',!erasing&&j===selected));
   q('.rw-undo').disabled=!undo.length;q('.rw-erase').setAttribute('aria-pressed',erasing);
   q('.rw-tip').textContent=erasing?'Tap a sticker to remove it.':placed>=0?'Adjust size or angle. Tap again to place another.':'Select a sticker, then tap your robot.';
  }
  function place(x,y){
   const pt=model.point(x,y);if(!pt){status('Tap a spot on the robot.');return}
   const nearest=r.stickers.map((t,j)=>[j,t.g===pt.g?Math.hypot(pt.x-t.x,pt.y-t.y+(pt.k-t.k)*r.cfg.legs):Infinity])
    .filter(([j,d])=>d<Math.max(8,r.stickers[j].d*(erasing?.61:.29))).sort((a,b)=>a[1]-b[1])[0];
   if(erasing&&!nearest){status('Tap directly on the sticker.');return}
   if(nearest&&!erasing&&r.stickers[nearest[0]].i===selected){
    placed=nearest[0];const t=r.stickers[placed];
    size=t.d;rotation=t.rot||0;
    const sliders=all('.rw-sliders input');sliders[0].value=size;sliders[1].value=rotation;
    syncStickers();status('Sticker selected.');return
   }
   if(!erasing&&!nearest&&r.stickers.length>=80){status('Erase a sticker to make room.');return}
   status('');remember();if(nearest)r.stickers.splice(nearest[0],1);
   placed=erasing?-1:r.stickers.push({...pt,i:selected,d:size,rot:rotation})-1;
   setScene();syncStickers();updated()
  }
  function voice(type){
   if(!type)return;
   try{
    audio??=new (window.AudioContext||window.webkitAudioContext)();
    audio.resume().catch(()=>{});
    const tunes=[[],[680,830,1120],[132,100,161],[494,659,784,988],[320,480,430,640]];
    tunes[type].forEach((freq,i)=>{
     const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+.11*i;
     o.type=['','sine','triangle','square','sine'][type];o.frequency.setValueAtTime(freq,t);o.frequency.exponentialRampToValueAtTime(freq*(type===2?.78:1.15),t+.105);
     g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(type===3?.027:.095,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+.15);
     o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.16)
    })
   }catch{status('Audio unavailable on this device.')}
  }
  const tau=Math.PI*2;
  function animate(kind){
   stop();status('');const start=performance.now(),launch=kind==='reveal',full=launch||kind==='spin',walk=kind==='walk';
   const origin=kind==='spin'?view.yaw:0,victory=r.cfg.victory;
   if(kind==='pose'||launch)voice(r.cfg.voice);
   if(reduce()){
    if(full)setScene({final:true,sky:true,yaw:launch?.49:origin+Math.PI/2,pitch:.14,pose:1,fast:false});
    else setScene({pose:walk?0:1,lift:walk?4:0,stride:walk?.72:0});
    return
   }
   const duration=launch?5130:full?3650:2000;
   function tick(now){
    const f=clip((now-start)/duration,0,1),t=clip((f-(launch?.114:0))/(launch?.86:1),0,1);
    let yaw=0,lean=0,lift=0,stride=0,pose=0,pitch=0;
    if(launch&&f<.114){anim=requestAnimationFrame(tick);return}
    const curve=u=>u+Math.sin(Math.PI*u)/tau-Math.sin(tau*u)/(2*tau);
    if(full){
     const turn=curve(Math.min(1,t/(launch?.82:1)));
     yaw=origin+turn*(tau+(launch?.49:0));pitch=.14+.075*Math.sin(turn*Math.PI);
    }
    if(walk){
     const pace=r.cfg.walk,cycle=tau*t*[3,4,2,2][pace],step=Math.sin(cycle);
     stride=step*[1,.82,.15,1.25][pace];lift=Math.abs(step)*[3,12,5,4][pace];
     lean=step*[.03,.085,.018,.14][pace];yaw=step*[.08,.15,.18,.21][pace]
    }else{
     const u=launch?clip((t-.76)/.24,0,1):kind==='spin'?1:Math.sin(t*Math.PI);
     const bounce=Math.sin(Math.PI*u);
     pose=u+(.12*bounce);
     if(victory===1)lift=11*bounce;
     if(victory===2)yaw+=tau*curve(u);
     if(victory===3)pitch+=.37*bounce;
     lean=(victory===0?-.11:.045)*pose
    }
    const separate=launch?Math.pow(1-Math.min(1,t/.20),2):0;
    setScene({final:full,yaw,pitch,lean,lift,pose,stride,separate,fast:f<1});
    if(f<1)anim=requestAnimationFrame(tick);else anim=0
   }
   anim=requestAnimationFrame(tick)
  }
  function display(final,ceremony=false){
   stop();drag=null;showroom=final;
   const front=q('.rw-scene');
   q('.build').hidden=final;q('.trophy').hidden=!final;
   q('.bay').classList.toggle('done',final);q('.rw-mark').textContent=final?(r.graduated?'Course complete':'3D preview'):'Workshop';
   q('.rw-collection').textContent=r.graduated?'In Robot Museum':'Preview only';
   q('.rw-preview').textContent=r.graduated?'Replay reveal':'Preview in 3D';
   front.setAttribute('aria-label',r.name+(final?' • Drag to rotate':' • Front view'));
   meter();pane.scrollTop=0;
   const preview=final&&!r.graduated;
   if(preview)ceremony=false;
   setScene({final:final&&!ceremony,preview,separate:0,yaw:final&&!ceremony?.49:0,pitch:final&&!ceremony?.14:0,pose:final&&!ceremony&&!preview?1:0,sky:true,fast:false,lift:0,lean:0,stride:0});
   if(final&&ceremony){
    if(!reduce())q('.cover').animate?.([{opacity:0},{opacity:.97,offset:.43},{opacity:.96,offset:.5},{opacity:0}],{duration:1160,fill:'none'});
    animate('reveal')
   }
  }
  function photo(){
   stop();setScene({final:true,separate:0,fast:false,scale:Math.min(4,1550/q('.rw-scene').clientWidth)});
   const fg=q('.rw-scene'),out=document.createElement('canvas'),g=out.getContext('2d'),h=Math.round(fg.width*.123);
   out.width=fg.width;out.height=fg.height+h;
   g.drawImage(q('.sky'),0,0,fg.width,fg.height);g.drawImage(fg,0,0);g.fillStyle='#17162c';g.fillRect(0,fg.height,out.width,h);
   g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffe898';g.font='bold '+Math.round(h*.38)+'px sans-serif';
   g.fillText(r.name,out.width/2,fg.height+h*.34,out.width*.9);
   g.fillStyle='#e2ddff';g.font=Math.round(h*.24)+'px sans-serif';g.fillText(r.course,out.width/2,fg.height+h*.76,out.width*.91);
   const file=(r.name.replace(/[^a-z0-9_-]/gi,'').slice(0,22)||'Rivet')+'-'+Date.now()+'.png';
   out.toBlob(blob=>{if(blob)download(file,blob,'image/png');else notify('Photo unavailable')},'image/png');
   setScene({scale:0})
  }
  function editor(cid,opts={}){
   if(!cid){listHub();return}
   const c=student(cid),k=prefix(cid);
   // A completed robot can still be viewed after its course is removed.
   if(!c&&!bank()[k]?.graduated){notify('This course is no longer available');return}
   begin();id=cid;key=k;r=normalize(bank()[key],c);
   if(c)seed(c,r);
   const claim=!!(c&&!r.graduated&&complete(c)&&opts.claim);
   if(claim)r.graduated=Date.now();
   next=opts.next||null;root.hidden=false;hub.hidden=true;
   currentTab=0;selected=0;placed=-1;undo=[];erasing=false;size=26;rotation=0;ink=[];drawing=null;view={};
   root.innerHTML='<div class="bay"><header class="rw-bar"><button class="rw-hub" aria-label="Workshop and Museum">'+icon('layout-grid')+'</button>'+
    '<div><b class="rw-title"></b><small class="rw-progress"></small></div><b class="rw-money"></b></header>'+
    '<div class="stage"><canvas class="sky" aria-hidden="true"></canvas><canvas class="rw-scene" role="img"></canvas><div class="cover"></div>'+
    '<span class="mark rw-mark">Workshop</span><button class="namebtn"><span class="rw-heading"></span>'+icon('pencil')+'</button>'+
    '<input class="namefield" aria-label="Robot name" maxlength="24" hidden></div>'+
    '<div class="build"><div class="modes" role="group" aria-label="Robot parts"></div><div class="dock">'+
    '<div class="rw-panels"></div><small class="rw-message" role="status"></small>'+
    '<div class="dockfoot"><button class="main rw-preview">'+icon('sparkles')+'Preview in 3D</button></div>'+
    '<div class="rw-bottom"><small class="rw-save"></small><button class="rw-museum">Robot Museum</button></div></div></div>'+
    '<div class="trophy" hidden><div class="title"><b class="rw-collection"></b><span class="detail">Drag to rotate</span></div>'+
    '<label class="rw-name">Name<input type="text" class="rw-namer" aria-label="Name your robot" maxlength="24"></label>'+
    '<div class="rw-actions"><button class="rw-key rw-edit">Edit build</button><button class="rw-key rw-spin">'+icon('rotate-cw')+'Spin</button>'+
    '<button class="rw-key rw-photo">'+icon('image')+'Photo</button></div><div class="rw-final-actions"></div></div></div>';
   const fg=q('.rw-scene');
   model=window.RivetModel(fg,q('.sky'),r.cfg,r.stickers,r.logos);model.assemble();
   function tab(i){
    currentTab=i;all('.modes button').forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
    all('.rw-panel').forEach((b,j)=>b.hidden=i!==j);fg.classList.toggle('place',i===4);status('');
    stop();setScene({fast:false,yaw:0,pitch:0,lift:0,pose:0,stride:0,lean:0});pane.scrollTop=0
   }
   for(const [j,t] of ['Paint','Body','Arms','Gear','Stickers','Style'].entries()){
    const b=action(t,()=>tab(j),'rw-tab');q('.modes').append(b);
    const group=document.createElement('div');group.className='rw-panel'+(j===0?' palette':'');q('.rw-panels').append(group)
   }
   choices();tab(0);
   q('.rw-hub').onclick=()=>listHub(false);
   q('.rw-museum').onclick=()=>listHub(true);
   q('.rw-preview').onclick=()=>display(true,true);
   q('.rw-edit').onclick=()=>display(false);
   q('.rw-spin').onclick=()=>animate('spin');
   q('.rw-photo').onclick=photo;
   const end=q('.rw-final-actions');
   if(!r.graduated&&c&&complete(c)){
    const collect=()=>{r.graduated=Date.now();updated();editor(id,{final:true,ceremony:true})};
    end.append(action('Add to Museum',collect,'main'));q('.dockfoot').append(action('Finish build',collect,'edit'))
   }else if(r.graduated)end.append(action('Robot Museum',()=>listHub(true),'main'));
   if(c){
    const upcoming=next&&c.vids.includes(next)?next:c.vids.find((v,i)=>db().videos[v]&&!db().completed.includes(v)&&!locked(c,i));
    if(upcoming){
     const continueStudy=()=>{
      const live=student(id),at=live?.vids.indexOf(upcoming),cid=id;
      if(!live||at<0||locked(live,at)||!db().videos[upcoming]){notify('Choose an available lesson in Courses');return}
      closeSheet('sheetWorkshop');start(upcoming,cid)
     };
     q('.dockfoot').append(action(next?'Play next':'Study',continueStudy,'edit'));
     end.append(action(next?'Play next':'Study',continueStudy,'edit'))
    }
   }
   const nf=q('.namefield'),nb=q('.namebtn'),fn=q('.rw-namer');
   function rename(value){r.name=text(value,24,r.name);updated()}
   nb.onclick=()=>{nf.value=r.name;nb.hidden=true;nf.hidden=false;nf.focus();nf.select()};
   nf.onblur=()=>{if(!r)return;rename(nf.value);nf.hidden=true;nb.hidden=false};
   fn.onchange=()=>{if(r)rename(fn.value)};
   fn.oninput=()=>{if(r){r.name=text(fn.value,24,r.name);q('.rw-heading').textContent=r.name;bank()[key]=r;save()}};
   for(const field of [nf,fn])field.onkeydown=e=>{if(e.key==='Enter')field.blur()};
   fg.onpointerdown=e=>{
    if(!showroom||e.button>0)return;
    stop();fg.setPointerCapture(e.pointerId);setScene({final:true,separate:0,fast:true});drag={x:e.clientX,y:e.clientY,a:view.yaw,b:view.pitch,id:e.pointerId}
   };
   fg.onpointermove=e=>{if(drag&&drag.id===e.pointerId)setScene({yaw:drag.a+(e.clientX-drag.x)*6/fg.clientWidth,pitch:clip(drag.b+(e.clientY-drag.y)*.005,-.26,.42),fast:true})};
   fg.onpointerup=fg.onpointercancel=fg.onlostpointercapture=e=>{if(drag&&drag.id===e.pointerId){drag=null;setScene({fast:false})}};
   fg.onclick=e=>{if(!showroom&&currentTab===4)place(e.clientX,e.clientY)};
   updated();display(!!opts.final||claim,!!opts.ceremony||claim);
   ro=new ResizeObserver(()=>{if(model&&open())setScene({sky:true})});ro.observe(q('.stage'))
  }
  function home(){
   const latest=Object.entries(bank()).filter(([k,v])=>k.startsWith('course:')&&v?.cfg)
    .map(([,v])=>v).sort((a,b)=>(b.graduated||0)-(a.graduated||0))[0];
   try{picture($('workshopHome').querySelector('canvas'),normalize(latest),!!latest?.graduated)}catch{}
  }
  $('workshopHome').onclick=()=>listHub();
  setTimeout(home,50);
  return {closed,credit,thumb,editor,hub:listHub,complete};
 }
 return {setup}
})();
