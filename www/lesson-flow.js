/* A course intermission is a transition, never a prerequisite. This module
   doesn't grade cards, alter combat saves or award credit for playing. */
window.LessonFlow=(()=>{
  'use strict';
  const duration=8000, rewardTime=1150;
  const islands=['Bellwood','Tidewatch','Ember Forge','Frostglass','Hollow Keep'];
  function setup({workshop,$,db,openSheet,closeSheet,start,available,stopMedia,notify,save,update,locked}){
    const panel=$('sheetBreak'), stage=panel.querySelector('.starfield');
    const buttons=[...stage.querySelectorAll('button')];
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let session=null, pending=null, game=null, frame=0, check=0;
    const mode=()=>['stars','next','stay'].includes(db().settings.lessonMode)?db().settings.lessonMode:'robot';
    const active=()=>!!game||!!pending;
    function course(){
      const c=db().courses[session?.courseId];
      return c?.vids?.includes(session?.vid)?c:null;
    }
    // A history shortcut can resume a unique course. Never guess when more
    // than one course owns a video and the opener didn't select a course.
    function begin(vid,courseId){
      clear();
      if(courseId===undefined){
        const candidates=Object.values(db().courses).filter(c=>c.vids?.includes(vid));
        if(candidates.length===1)courseId=candidates[0].id;
      }
      session={vid,courseId,handled:false};
    }
    function resolve(){
      if(session&&!session.courseId&&!session.handled){
        const candidates=Object.values(db().courses).filter(c=>c.vids?.includes(session.vid));
        if(candidates.length===1)session.courseId=candidates[0].id;
      }
    }
    function route(){
      const c=course();
      if(!c)return null;
      const i=c.vids.indexOf(session.vid);
      const next=c.vids.findIndex((id,j)=>j>i&&id!==session.vid&&db().videos[id]&&!locked(c,j));
      return {c,i,next,vid:c.vids[next]};
    }
    function enabled(){
      const c=course();
      if(!c||session.handled)return false;
      // A final Finish tap still counts if the player marked 92% in Stay mode.
      return mode()!=='stay'||(!db().robots['course:'+c.id]?.graduated&&c.vids.every(id=>id===session.vid||db().completed.includes(id)));
    }
    function configure(select){
      select.value=mode();
      select.onchange=()=>{
        db().settings.lessonMode=select.value;
        $('lessonMode').value=mode();
        if(mode()==='stay')cancel();
        save();update();
      };
    }
    function cancel(){
      clearTimeout(check);cancelAnimationFrame(frame);
      pending=null;game=null;
      if(panel.classList.contains('open'))closeSheet('sheetBreak');
    }
    function clear(){cancel();session=null}
    function finish(){
      resolve();
      if(!course()||session.handled||active())return;
      session.handled=true;
      const r=route(),reward=workshop.credit(r.c,session.vid);
      if(reward?.final){
        stopMedia();update();
        pending={session,final:true};
        present();return
      }
      if(mode()==='stay')return;
      stopMedia();
      update();
      if(!r.vid){
        if(r.c.vids.every(id=>db().completed.includes(id)))notify('Course complete! Every lesson is finished.');
        else notify(r.i===r.c.vids.length-1?'End of course · Earlier lessons remain':'Next lesson unavailable');
        return;
      }
      pending={session,vid:r.vid,reward};
      present();
    }
    // Wait for the user to finish composing a note, leave another modal or
    // return from PiP. A different playback session cancels this handoff.
    function present(){
      clearTimeout(check);
      if(!pending)return;
      const r=route();
      if(session!==pending.session||!r||(!pending.final&&(r.vid!==pending.vid||mode()==='stay'))){cancel();return}
      if(!available()){
        check=setTimeout(present,350);
        return;
      }
      if(pending.final){
        pending=null;
        if(workshop.complete(r.c))workshop.editor(r.c.id,{final:true,ceremony:true});
        return;
      }
      if(mode()==='next'){advance();return}
      const reward=pending.reward,robot=mode()==='robot';
      panel.classList.toggle('rw-reward',robot);
      if(robot){
        try{workshop.thumb($('rwReward').querySelector('canvas'),r.c)}
        catch{advance();return}
        $('rwReward').onclick=()=>{
          if(!game)return;
          cancel();workshop.editor(r.c.id,{next:r.vid})
        };
      }
      const island=Math.min(4,Math.floor(5*r.i/r.c.vids.length));
      const coords=[[84,63],[148,34],[210,67]];
      if(r.i%2)coords.forEach((p,j)=>{p[1]=j===1?72:38});
      const canvas=stage.querySelector('canvas');
      let draw;
      try{draw=robot?()=>{}:window.IslesArt.starTrail(canvas,island,coords);}
      catch{advance();return} // Browsers can deny access to canvas.
      pending=null;
      game={session,vid:r.vid,caught:[null,null,null],draw,elapsed:0,total:robot?5000:duration,limit:robot?5000:duration,at:performance.now(),shown:-1};
      buttons.forEach((button,i)=>{
        button.style.left=coords[i][0]/canvas.width*100+'%';
        button.style.top=coords[i][1]/canvas.height*100+'%';
        button.hidden=false;
      });
      $('breakTitle').textContent=robot?(reward.paid?'+25 workshop coins':'Lesson replayed'):'Tap the three stars';
      $('breakIsland').textContent=robot?reward.coins+' coins':islands[island];
      $('breakProgress').textContent='Lesson '+(r.i+1)+' of '+r.c.vids.length+' finished';
      $('breakNext').textContent=db().videos[r.vid].title;
      $('breakStatus').textContent='Up next · Lesson '+(r.next+1);
      $('breakClock').textContent=robot?'Starts in 5s':'Starts in 8s';
      panel.classList.remove('lit');
      openSheet('sheetBreak');
      draw(0,game.caught,reduced.matches);
      tick();
    }
    function advance(){
      const task=game||pending;
      if(!task)return;
      const r=route();
      cancel();
      if(task.session!==session||!r||r.vid!==task.vid||mode()==='stay'){
        notify('Course changed. Choose the next lesson from Courses.');
        return;
      }
      start(task.vid,r.c.id);
    }
    function tick(){
      const g=game;
      if(!g)return;
      const now=performance.now();
      if(!document.hidden&&available(true)){
        g.elapsed+=now-g.at;
        const left=g.limit-g.elapsed;
        if(left<=0){advance();return}
        const sec=Math.ceil(left/1000);
        if(g.shown!==sec){$('breakClock').textContent='Starts in '+sec+'s';g.shown=sec}
        if(g.last==null||g.elapsed-g.last>45){
          $('breakFill').style.transform='scaleX('+(left/g.total)+')';
          if(!reduced.matches)g.draw(g.elapsed,g.caught,false);
          g.last=g.elapsed;
        }
      }
      g.at=now;
      frame=requestAnimationFrame(tick);
    }
    document.addEventListener('visibilitychange',()=>{if(game)game.at=performance.now()});
    buttons.forEach((button,i)=>button.onclick=()=>{
      const g=game;
      if(!g||g.caught[i]!=null)return;
      g.caught[i]=g.elapsed;
      button.hidden=true;
      const left=g.caught.filter(v=>v==null).length;
      $('breakTitle').textContent=left===2?'Two more stars':left===1?'One more star!':'All three! Well done.';
      if(!left){
        g.limit=Math.min(g.limit,g.elapsed+rewardTime);
        panel.classList.add('lit');
      }
      g.draw(g.elapsed,g.caught,reduced.matches);
      if(button.matches(':focus')||document.activeElement===document.body)
        (buttons.find(btn=>!btn.hidden)||$('breakSkip')).focus({preventScroll:true});
    });
    $('breakSkip').onclick=advance;
    $('breakStay').onclick=()=>closeSheet('sheetBreak');
    configure($('lessonMode'));
    return {begin,finish,resolve,clear,cancel,active,enabled,configure,mode,course};
  }
  return {setup};
})();
