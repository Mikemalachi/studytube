/* Lantern Isles. Each course has ten encounters and five permanent beacons.
   A victory advances the story. Playing never marks a lesson complete. */
window.LanternIsles=(()=>{
  'use strict';
  const chapters=[
    {place:'Bellwood',foes:['Gloomling','Thorn Warden'],relic:'Copper bell',
     opening:'Veyr stole the names of five islands. Mica, the last keeper, hands you a lantern. “That purple thing just swallowed our map!”',
     hunt:'A scrap of map flutters out. The mill is drawn on it, but the village is blank. Break the Warden’s thorns to ring the bell.',
     end:'The mill turns. At the first peal, every door in Bellwood gets its number back. A ferry answers from the east.'},
    {place:'Tidewatch',foes:['Ink Wisp','The Undertow'],relic:'Tide lens',
     opening:'The ferryman has sailed this route for sixty years. Tonight he cannot remember where to dock. An ink stain swims beneath the boat.',
     hunt:'You catch the wisp in a bottle. Its ink spells a warning on the glass. “The water has teeth.” The lighthouse starts to sink.',
     end:'The lens flashes twice. Boats find the harbor again, and a red trail of sparks on the waves points north.'},
    {place:'Ember Forge',foes:['Cinder Imp','Iron Maw'],relic:'Sun hammer',
     opening:'The smiths are hammering cold anvils. A laughing imp carries the last flame up the slag heap, just beyond their reach.',
     hunt:'The ember wakes an iron giant. Mica reads the maker’s mark on its chest. “Veyr built this to protect us. What changed?”',
     end:'The smiths forge a key from the broken armor. On its handle is a tiny engraving of a boy holding a lantern.'},
    {place:'Frostglass',foes:['Rime Moth','Glass Oracle'],relic:'Mirror shard',
     opening:'A moth beats frost across the crystal archive. You wipe a window clean and see the boy from the key, trapped in a winter that never ends.',
     hunt:'The boy is Veyr, the first keeper. After a storm took his family, he tried to lock away every painful memory. The Oracle guards his last one.',
     end:'The mirror shows what the spell cost. To forget one name, Veyr had to erase all the others. Mica takes your hand. “Bring him home.”'},
    {place:'Hollow Keep',foes:['Night Herald','Veyr the Hollow'],relic:'Dawn crown',
     opening:'Your key fits the castle gate. The Herald demands a toll of one precious memory. You raise the lantern instead.',
     hunt:'Veyr stands by an empty throne. “If the lights come back, so will the storm.” Mica nods. “This time you won’t face it alone.”',
     end:'Your lantern splits the crown. Veyr speaks his family’s names, and five lights answer across the sea. By morning, six keepers are waiting at the ferry.'}
  ];
  const foes=chapters.flatMap(c=>c.foes);
  function setup({$,db,openSheet,closeSheet,esc,icon,save,persist,progress,openCourse,openPlayer,openImport,allCards,current,pause}){
    const root=$('storyRoot'), overlay=$('sheetStory'), sheet=overlay.querySelector('.sheet'), art=window.IslesArt;
    let id='free',selected=0,stop=null,screen='map',outcome='',memory=null,lockedUntil=0;
    const isOpen=()=>overlay.classList.contains('open');
    const valid=key=>key==='free'||(typeof key==='string'&&!!db().courses[key]?.vids);
    const active=()=>valid(db().settings.storyCourse)?db().settings.storyCourse:'free';
    const course=()=>id==='free'?null:db().courses[id];
    const state=()=>db().isles[id];
    const currentChapter=()=>Math.min(4,Math.floor(state().stage/2));
    const num=n=>String(n).padStart(2,'0');
    const nextLesson=c=>c?.vids.find(v=>db().videos[v]&&!db().completed.includes(v));
    const needed=(index,n)=>Math.ceil((index+1)*n/5);
    function route(){
      const c=course(), {stage}=state(), i=currentChapter(), p=c?progress(c):{done:0,total:0};
      const goal=needed(i,p.total);
      const ready=stage<10 && (!c || !(stage%2) || p.total>0 && p.done>=goal);
      return {i,c,p,goal,ready,stage};
    }
    function home(){
      const key=active(),g=db().isles[key],st=Number.isInteger(g?.stage)&&g.stage>=0&&g.stage<=10?g.stage:0;
      $('storyHome').hidden=db().settings.storyHome===false;
      $('storySetting').checked=!$('storyHome').hidden;
      $('storyStatus').textContent=!g?'Start your adventure':st===10?'All five beacons lit':(g.battle?'Resume battle':'Continue')+' · '+chapters[Math.floor(st/2)].place;
      player(current());
    }
    function player(vid){
      const key=active();
      $('storyBack').hidden=!(vid&&key!=='free'&&db().isles[key]&&db().courses[key]?.vids.includes(vid));
    }
    function open(key=active()){
      if(!valid(key)) key='free';
      pause();id=key;
      const games=db().isles, st=games[key];
      if(!st||!Number.isInteger(st.stage)||st.stage<0||st.stage>10) games[key]={stage:0};
      const f=games[key].battle;
      if(f && (f.step!==games[key].stage || f.step>=10 || !['turn','hp','enemy','focus'].every(k=>Number.isFinite(f[k])) || f.hp<=0 || f.enemy<=0)) delete games[key].battle;
      db().settings.storyCourse=id;
      selected=currentChapter();screen='map'; outcome=''; memory=null; lockedUntil=0;
      save();home();openSheet('sheetStory');render();
    }
    function closed(){
      if(stop)stop();stop=null;memory=null;root.replaceChildren();home();
    }
    function sync(){
      home(); if(!isOpen())return;
      if(!valid(id)||!state()){closeSheet('sheetStory');return;}
      if(['battle','recall','reveal'].includes(screen) && state().battle && route().ready)return;
      selected=currentChapter();screen='map';memory=null;outcome='';render();
    }
    function start(){
      const {stage,ready}=route();if(!ready)return;
      const g=state();
      if(!g.battle || g.battle.step!==stage){
        g.battle={step:stage,hp:maxHP(stage),enemy:maxEnemy(stage),turn:0,focus:0,used:false,
          log:'Watch the enemy’s next move. Guard a heavy hit to counter.'};
        persist();
      }
      memory=null;screen='battle';render();
    }
    function maxHP(s){return 32+4*Math.floor(s/2);}
    function maxEnemy(s){return (s%2?48:23)+Math.floor(s/2)*(s%2?10:5);}
    const intent=f=>{
      const plan=f.step%2?[6,17,6,7,19,7]:[4,13,5,6], n=plan[f.turn%plan.length];
      return {heavy:n>=13,damage:n+Math.floor(f.step/2)};
    };
    function stats(){
      const {stage,p}=route(),beacons=Math.floor(stage/2),xp=beacons*80+(stage%2)*20+p.done*10;
      return '<div class="story-stats"><span>'+icon('star')+'Lv. '+(1+Math.floor(xp/80))+'</span><span>'+xp+' XP</span><span>'+icon('flame')+beacons+' / 5 lit</span></div>';
    }
    function picker(){
      return '<div class="isles-switch">'+icon('graduation-cap')+'<select id="islesCourse" aria-label="Choose a course for story mode">'+
        '<option value="free">Free adventure</option>'+Object.values(db().courses).map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join('')+
        '<option value="__import">+ Import a playlist</option></select>'+icon('chevron-down')+'</div>';
    }
    function button(act,label,glyph='',cls='quest-main'){
      return '<button type="button" data-quest="'+act+'" class="'+cls+'">'+(glyph?icon(glyph):'')+label+'</button>';
    }
    const small=(act,label,glyph)=>button(act,label,glyph,'quest-text');
    function mapPanel(){
      const {stage,c,p,i,goal,ready}=route(), a=chapters[selected];
      const isLocked=selected>i, done=stage>selected*2+1, final=stage===10&&selected===4, inBattle=!!state().battle;
      let tag='Chapter '+num(selected+1)+' / 05', title=a.place, story=a.opening, actions='', detail='';
      if(isLocked){
        tag='Uncharted · '+num(selected+1);
        story='The route is hidden in fog. Light the beacon at '+chapters[selected-1].place+' to reach this island.';
        actions=button('here','Return to '+chapters[i].place,'corner-up-left');
      }else if(done){
        tag=final?'Epilogue · 5 / 5 beacons':'Beacon restored · '+a.relic;
        title=final?'The names return':a.place;
        story=a.end;
        actions=final?button('journal','See your treasures','crown'):button('here','Go to '+chapters[i].place,'arrow-right');
      }else{
        if(stage%2)story=a.hunt;
        if(c){
          const missing=Math.max(0,goal-p.done);
          const count=p.total?(Math.min(goal,p.done)+' / '+goal+' lesson'+(goal===1?'':'s')+' to face the boss'):'Add lessons to unlock the boss';
          detail='<div class="quest-requirement">'+icon(ready&&stage%2?'circle-check':'book-open')+'<div>'+count+
            '<div><i style="width:'+(goal?Math.min(100,p.done/goal*100):0)+'%"></i></div></div></div>';
          if(!ready) actions=button(nextLesson(c)?'lesson':'course',nextLesson(c)?'Study next lesson':'Add lessons','circle-play');
          else if(stage%2)tag='Boss fight · '+num(i+1);
          if(!ready&&missing>0)tag='Boss locked · '+missing+' more lesson'+(missing===1?'':'s');
        }else if(stage%2)tag='Boss fight · '+num(i+1);
        if(ready)actions=button('fight',inBattle?'Resume battle':(stage%2?'Face ':'Fight ')+foes[stage],'zap');
      }
      if(outcome==='win'){
        const boss=!(stage%2);
        title=boss?chapters[(stage/2)-1].relic+' found':foes[stage-1]+' defeated';
        story=boss?chapters[(stage/2)-1].end:a.hunt;
        tag=boss?'Beacon lit · +60 XP':'Victory · +20 XP';
        if(boss){detail='';actions=button('here',stage===10?'Read the ending':'Sail to '+chapters[i].place,'arrow-right');}
      }
      if(outcome==='lost'){
        title='Your lantern flickers';tag='Battle lost · Try again';
        story='The beacon will wait. Guard heavy hits to counter, then spend three sparks on a Flare. Your lessons and earlier victories are safe.';
        if(ready)actions=button('fight','Retry '+foes[stage],'rotate-cw');
      }
      return '<div class="quest-scene"><div class="quest-tag">'+esc(tag)+'</div><h2>'+esc(title)+'</h2><p>'+esc(story)+'</p>'+
        detail+actions+'<div class="quest-options">'+(c?small('course','Course list','list-video'):small('switch','Play with a course','graduation-cap'))+small('journal','Journal','book-open')+'</div></div>';
    }
    function map(){
      const {stage,i}=route();
      return '<div class="story-grid"><div class="atlas"><div class="atlas-sky"><canvas aria-label="Pixel map of five islands"></canvas>'+
        art.nodes.map(([x,y],k)=>{
          const status=k<i||stage===10?'lit':k===i?'live':'locked';
          return '<button data-isle="'+k+'" class="isle-dot '+status+'" style="left:'+x/3.2+'%;top:'+(y+5)/2.3+'%" aria-label="'+chapters[k].place+', '+status+'" aria-pressed="'+(selected===k)+'"><span>'+
          (status==='lit'?icon('check'):status==='locked'?icon('lock-keyhole'):k+1)+'</span></button>';
        }).join('')+'</div>'+stats()+'</div>'+mapPanel()+'</div>';
    }
    function journal(){
      const {stage,c}=route();
      return '<div class="chronicle"><div class="row-between"><h2>Keeper’s journal</h2>'+small('here','Map','map-pin')+'</div>'+stats()+
        '<p>Fight a creature, then face its boss to light a beacon. '+(c?'Finish the lesson targets to unlock each boss. Use the Done button in the player or watch past 92%.':'Choose a course above to unlock bosses by completing lessons.')+'</p>'+
        '<p>Strike builds a spark. Guard blocks damage and counters heavy hits. Three sparks power a Flare. Recall practices a completed lesson’s flashcard once per battle without changing its review date.</p>'+
        chapters.map((a,k)=>'<article><div class="quest-tag">'+num(k+1)+' · '+a.place+'</div><h4>'+icon(stage>2*k+1?'crown':stage>=k*2?'map-pin':'lock-keyhole')+
          (stage>k*2+1?a.relic:stage>=k*2?'In progress':'Uncharted')+'</h4>'+
          (stage>=k*2?'<p>'+esc(a.opening)+(stage>k*2?' '+esc(a.hunt):'')+(stage>k*2+1?' '+esc(a.end):'')+'</p>':'')+'</article>').join('')+
        button('here','Back to the map','map-pin')+'</div>';
    }
    function cards(){
      const c=course(),allowed=c?new Set(c.vids.filter(vid=>db().completed.includes(vid))):null;
      return allCards().filter(card=>!allowed||allowed.has(card.vid));
    }
    function recall(){
      const f=state().battle;if(!f||f.used)return;
      const pool=cards();if(!pool.length)return;
      memory=pool[(f.step+f.turn)%pool.length]; screen='recall';render();
    }
    function recallPanel(){
      const back=screen==='reveal';
      return '<div class="chronicle memory-challenge"><div class="quest-tag">Recall · Bonus turn</div><h2>Memory well</h2><p>Answer from memory. This practice leaves your review schedule unchanged.</p><div class="memory-card">'+
        (back?memory.back:memory.front)+'</div>'+(back?button('remember','Remembered · +3 sparks & heal','heart')+small('miss','Still learning · +1 spark','book-open'):
        button('show','Show answer','layers')+small('return','Back to fight','corner-up-left'))+'</div>';
    }
    function finishRecall(known){
      const f=state().battle;
      if(!f||f.used)return;
      f.used=true;
      f.focus=known?3:Math.min(3,f.focus+1);
      if(known) f.hp=Math.min(maxHP(f.step),f.hp+10);
      f.log=known?'Memory restored. Sparks full, up to 10 HP recovered.':'Practice pays off. You gained one spark.';
      memory=null;persist();screen='battle';render();
    }
    function act(move){
      if(performance.now()<lockedUntil||screen!=='battle')return;
      const game=state(), f=game.battle;
      if(!f||f.step!==game.stage||!route().ready)return;
      const {heavy,damage}=intent(f), zone=Math.floor(f.step/2);
      const guard=move==='guard', flare=move==='flare';
      if(flare&&f.focus<3) return;
      const hit=flare?27+zone*3:guard?(heavy?6+zone:0):9+zone;
      const received=guard?0:damage;
      f.focus=flare?0:Math.min(3,f.focus+(guard&&heavy?2:1));
      f.enemy=Math.max(0,f.enemy-hit);
      if(f.enemy>0) f.hp=Math.max(0,Math.min(maxHP(f.step),f.hp+(flare?4:0))-received);
      f.log=(guard?(heavy?'Counter! '+hit+' damage.':'Guarded. +1 spark.'):(flare?'Flare! ':'Strike! ')+hit+' damage.')+
        (f.enemy&&received?' You took '+received+'.':'');
      f.turn++;
      const finished=f.hp<=0||f.enemy<=0;
      const delay=matchMedia('(prefers-reduced-motion: reduce)').matches?0:finished?650:360;
      lockedUntil=performance.now()+delay;
      if(finished){
        const finalStep=game.stage, won=f.enemy===0;
        battleView(f,move);
        if(won) game.stage++;
        delete game.battle; save();home();
        outcome=won?'win':'lost'; selected=currentChapter();screen='map';
        const pending=id;
        setTimeout(()=>{if(isOpen()&&id===pending&&screen==='map'&&outcome&&game.stage===finalStep+(won?1:0))render();},delay);
      }else{persist();battleView(f,move);}
    }
    function health(name,hp,max,klass){
      return '<div class="isles-health '+klass+'"><strong>'+name+'</strong><div><i style="width:'+hp/max*100+'%"></i></div><small>'+hp+' / '+max+' HP</small></div>';
    }
    function battleView(f,effect){
      if(stop)stop();
      const i=Math.floor(f.step/2), next=intent(f), count=f.used?0:cards().length;
      const prev=document.activeElement?.dataset?.quest;
      root.innerHTML='<div class="isles-top"><strong>'+chapters[i].place+'</strong>'+small('here','Map','map-pin')+'</div>'+
        '<div class="fight-grid"><div class="arena"><div class="duel-hp">'+health('You',f.hp,maxHP(f.step),'keeper')+health(foes[f.step],f.enemy,maxEnemy(f.step),'evil')+
        '</div><canvas aria-label="The lantern keeper battling '+foes[f.step]+'"></canvas><div class="quest-turn"><b>'+(f.step%2?'Boss':'Encounter')+' · Turn '+(f.turn+1)+'</b><span> Sparks '+[0,1,2].map(n=>'<i class="'+(n<f.focus?'lit':'')+'"></i>').join('')+'</span></div></div>'+
        '<div class="battle-desk"><div class="intent '+(next.heavy?'heavy':'')+'">'+icon(next.heavy?'triangle-alert':'zap')+
        '<span>'+(f.hp&&f.enemy?'Next hit · '+(next.heavy?'Heavy ':'')+next.damage+' damage':f.enemy?'Lantern dimmed':'Enemy defeated')+'</span></div>'+
        '<p aria-live="polite">'+esc(String(f.log||''))+'</p><div class="rpg-controls">'+
        button('strike','<span>Strike<small>'+(9+i)+' damage · +1 spark</small></span>','zap','sword')+
        button('guard','<span>Guard<small>'+(next.heavy?'Counter · +2 sparks':'Block · +1 spark')+'</small></span>','shield-check','guard')+
        button('flare','<span>Flare<small>'+(f.focus===3?(27+i*3)+' damage · +4 HP':'Needs 3 sparks')+'</small></span>','flame','flare')+
        button('recall','<span>Recall<small>'+(f.used?'Used this battle':count?'Use a flashcard':'No eligible cards')+'</small></span>','layers','recall')+
        '</div><div class="duel-foot">'+small('here','Save & return','corner-up-left')+small('help','How to fight','book-open')+'</div></div></div>';
      root.querySelector('[data-quest="flare"]').disabled=f.focus<3;
      root.querySelector('[data-quest="recall"]').disabled=f.used||!count;
      if(!f.hp||!f.enemy) root.querySelectorAll('button').forEach(btn=>btn.disabled=true);
      stop=art.paint(root.querySelector('canvas'),{type:'battle',stage:f.step,index:i,effect});
      if(prev && ['strike','guard','flare','recall'].includes(prev)) root.querySelector('[data-quest="'+prev+'"]')?.focus({preventScroll:true});
    }
    function render(){
      if(stop)stop();stop=null;
      if(screen==='battle'&&state().battle){battleView(state().battle);sheet.scrollTop=0;return;}
      const headline='<div class="isles-top"><strong>Lantern Isles</strong>'+picker()+'</div>';
      root.innerHTML=headline+(screen==='map'?map():screen==='journal'?journal():recallPanel());
      const select=$('islesCourse');select.value=id;
      select.onchange=()=>{if(select.value==='__import')openImport();else open(select.value);};
      if(screen==='map') stop=art.paint(root.querySelector('canvas'),{type:'map',stage:state().stage});
      sheet.scrollTop=0;
    }
    function here(){ selected=currentChapter();screen='map';memory=null;outcome='';render(); }
    root.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||b.disabled)return;
      if(b.dataset.isle!=null){
        const n=+b.dataset.isle;selected=n;outcome='';screen='map';render();
        root.querySelector('[data-isle="'+n+'"]').focus({preventScroll:true});return;
      }
      if(!b.dataset.quest)return;
      const action=b.dataset.quest;
      outcome='';
      switch(action){
        case 'here': here();break;
        case 'journal':case 'help':screen='journal';render();break;
        case 'fight': start();break;
        case 'course': if(course()) openCourse(id);break;
        case 'lesson':{
          const vid=nextLesson(course());if(!vid)break;
          closeSheet('sheetStory');openPlayer(vid,undefined,id,true);player(vid);break;
        }
        case 'switch':{
          if(!Object.keys(db().courses).length){openImport();break;}
          screen='choose';
          root.innerHTML='<div class="isles-top"><strong>Choose a course</strong></div><div class="chronicle"><p>Each course has a separate adventure. Finish lessons to unlock boss fights.</p>'+
            Object.values(db().courses).map(c=>'<button class="quest-choice" data-route="'+esc(c.id)+'">'+icon('graduation-cap')+'<span>'+esc(c.name)+'</span>'+icon('chevron-right')+'</button>').join('')+
            button('import','Import a playlist','list-video')+small('here','Back to map','corner-up-left')+'</div>';
          if(stop)stop();sheet.scrollTop=0;
          root.querySelectorAll('[data-route]').forEach(btn=>btn.onclick=()=>open(btn.dataset.route));break;
        }
        case 'import':openImport();break;
        case 'strike':case 'guard':case 'flare':act(action);break;
        case 'recall':recall();break;
        case 'show':screen='reveal';render();break;
        case 'remember':finishRecall(true);break;
        case 'miss':finishRecall(false);break;
        case 'return':screen='battle';render();break;
      }
    });
    $('storySetting').onchange=e=>{db().settings.storyHome=e.target.checked;save();home();};
    $('storyHome').onclick=()=>open();
    $('storyBack').onclick=()=>open();
    art.splash($('storyHome').querySelector('canvas'));
    return {open,home,closed,player,sync};
  }
  return {setup};
})();
