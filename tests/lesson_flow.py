"""Exercise the downloaded file using real local media and controlled YouTube events."""
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic
import os
import subprocess
import sys
from smoke import ROOT, fixture_audio, sync_playwright, expect
from features import db, tap

def phone(browser, path):
    p = browser.new_page(viewport={'width':360, 'height':740}, is_mobile=True, has_touch=True, service_workers='block')
    p.errors = []
    p.set_default_timeout(6000)
    p.on('pageerror', lambda error: (p.errors.append(error.stack), print(error.stack)))
    p.route('https://**/*', lambda r: r.abort())
    p.goto(path.as_uri())
    return p

def course(p, cid='draw'):
    tap(p, '#qaCourses')
    tap(p, '[data-course="'+cid+'"]')

def playing(p, title):
    expect(p.locator('#playerTitle')).to_have_text(title, timeout=12500)
    p.wait_for_function("""() => { const v=document.querySelector('video#ytMount');return v&&v.currentTime>0&&!v.paused; }""")

def local(browser,path):
    p=phone(browser,path)
    ids=[]
    for name in ('Outlines','Depth','Light','Shadows'):
        audio=fixture_audio()
        audio['name']=name+'.wav'
        with p.expect_file_chooser() as picker:
            tap(p,'#qaLocal')
        picker.value.set_files(audio)
        expect(p.locator('#playerTitle')).to_have_text(name)
        p.wait_for_function('document.querySelector("video#ytMount")?.duration===30')
        ids.append(db(p)['history'][0])
        tap(p,'[data-page=page-home]')
        tap(p,'#miniClose')
    p.evaluate("""ids=>{
        let d=JSON.parse(localStorage.studytube_v1);
        d.courses.draw={id:'draw',name:'Drawing',vids:ids,lock:true};
        d.courses.two={id:'two',name:'Other order',vids:[ids[0],ids[3]]};
        localStorage.studytube_v1=JSON.stringify(d);
    }""",ids)
    p.reload()
    course(p)
    expect(p.locator('#courseMode')).to_have_value('robot')
    p.select_option('#courseMode','stars')
    expect(p.locator('#courseMode')).to_have_value('stars')
    tap(p,'#courseContinue')
    playing(p,'Outlines')
    assert not db(p)['completed']
    p.evaluate("""() => {window.old=document.querySelector('video#ytMount');old.currentTime=29.4}""")
    # End while writing. Don't dismiss the keyboard or lose the saved draft.
    p.fill('#noteInput','Keep this unfinished sentence')
    p.wait_for_function('old.ended')
    expect(p.locator('#sheetBreak')).to_be_hidden()
    p.locator('#noteInput').blur()
    expect(p.locator('#sheetBreak')).to_be_visible()
    start=monotonic()
    assert db(p)['completed']==ids[:1]
    expect(p.locator('#breakNext')).to_have_text('Depth')
    assert p.locator('.starfield button:visible').count()==3
    playing(p,'Depth')
    elapsed=monotonic()-start
    assert 7.35<elapsed<12.5,elapsed
    p.evaluate("old.dispatchEvent(new Event('ended'))")
    assert db(p)['completed']==ids[:1]
    expect(p.locator('#noteInput')).to_have_value('')
    print('Passed native end while typing, hands-free timed advance, stale media event and course order',round(elapsed,1))
    # Pause above the existing progress threshold. No game until Finish or ended.
    p.evaluate("() => {const v=document.querySelector('video#ytMount');v.currentTime=28.2;v.pause()}")
    p.wait_for_function('JSON.parse(localStorage.studytube_v1).completed.length===2')
    expect(p.locator('#sheetBreak')).to_be_hidden()
    tap(p,'#btnDone')
    expect(p.locator('#sheetBreak')).to_be_visible()
    assert db(p)['completed']==ids[:2]
    p.evaluate("document.querySelector('video#ytMount').dispatchEvent(new Event('ended'))")
    assert p.locator('#sheetBreak.open').count()==1
    for w,h in ((320,640),(740,360),(360,740)):
        p.set_viewport_size({'width':w,'height':h})
        for sel in ('#breakStay','#breakSkip','.starfield button'):
            for el in p.locator(sel).all():
                r=el.bounding_box()
                assert r and r['width']>=43 and r['height']>=43,r
                assert r['x']>=0 and r['y']>=0 and r['x']+r['width']<=w+1 and r['y']+r['height']<=h+1,r
    for _ in range(3):tap(p,'.starfield button:not([hidden])')
    expect(p.locator('#breakTitle')).to_contain_text('All three')
    playing(p,'Light')
    tap(p,'#btnDone')
    expect(p.locator('#breakNext')).to_have_text('Shadows')
    assert p.evaluate('document.querySelector("video#ytMount").paused')
    tap(p,'#breakSkip')
    playing(p,'Shadows')
    p.evaluate('document.querySelector("video#ytMount").currentTime=29.6')
    p.wait_for_function("JSON.parse(localStorage.studytube_v1).completed.length===4")
    expect(p.locator('#sheetBreak')).to_be_hidden()
    expect(p.locator('#playerTitle')).to_have_text('Shadows')
    assert db(p)['completed']==ids and not db(p)['isles']
    expect(p.locator('#sheetWorkshop .trophy')).to_be_visible()
    tap(p,'#sheetWorkshop .sheet-close')
    tap(p,'[data-page=page-home]')
    course(p)
    tap(p,'#courseVids [data-play="0"]')
    expect(p.locator('#noteInput')).to_have_value('Keep this unfinished sentence')
    print('Passed 92% pause, Finish, duplicate ended, all stars, Skip, last lesson and draft recovery')
    assert not p.errors,p.errors
    p.context.close()

def seed(p,mode):
    p.evaluate("""mode=>{
        const ids=['video000001','video000002','video000003'];
        let videos={};ids.forEach((videoId,i)=>videos[videoId]={videoId,title:'Drawing '+(i+1)});
        const courses={draw:{id:'draw',name:'Drawing',vids:ids,lock:false}};
        localStorage.studytube_v1=JSON.stringify({videos,courses,settings:{playerMode:mode}});
    }""",mode)
    p.reload()

def direct(browser,path):
    p=phone(browser,path)
    p.emulate_media(reduced_motion='reduce')
    p.add_init_script("""window.YT={Player:class{
      constructor(n,o){window.playerSim=this;this.events=o.events;this.id=o.videoId;setTimeout(()=>this.events.onReady({target:this}),1)}
      getDuration(){return 300}
      getCurrentTime(){return 5}
      getPlayerState(){return this.s}
      loadVideoById(opt){this.id=opt.videoId;this.s=-1;this.playVideo()}
      pauseVideo(){this.emit(2)}
      playVideo(){this.emit(1)}
      getVideoData(){return {video_id:this.id}}
      emit(n){this.s=n;this.events.onStateChange({target:this,data:n})}
    }}""")
    seed(p,'direct')
    course(p)
    tap(p,'#courseVids [data-play="0"]')
    p.wait_for_function('window.playerSim?.s===1')
    p.evaluate('playerSim.emit(0); playerSim.emit(0)')
    expect(p.locator('#breakNext')).to_have_text('Drawing 2')
    tap(p,'#breakStay')
    expect(p.locator('#sheetBreak')).to_be_hidden()
    p.wait_for_timeout(8320)
    expect(p.locator('#playerTitle')).to_have_text('Drawing 1')
    tap(p,'[data-page=page-home]')
    course(p)
    p.select_option('#courseMode','next')
    tap(p,'#courseContinue')
    expect(p.locator('#playerTitle')).to_have_text('Drawing 2')
    tap(p,'#btnDone')
    expect(p.locator('#sheetBreak')).to_be_hidden()
    expect(p.locator('#playerTitle')).to_have_text('Drawing 3')
    assert p.evaluate('playerSim.s===1')
    assert db(p)['settings']['lessonMode']=='next'
    p.reload()
    course(p)
    expect(p.locator('#courseMode')).to_have_value('next')
    p.select_option('#courseMode','stay')
    tap(p,'#courseVids [data-play="0"]')
    p.wait_for_function('window.playerSim?.s===1')
    p.evaluate('playerSim.emit(0)')
    expect(p.locator('#sheetBreak')).to_be_hidden()
    expect(p.locator('#playerTitle')).to_have_text('Drawing 1')
    print('Passed YouTube API fixture, stay cancels timer, immediate play, settings persistence and off')
    assert not p.errors,p.errors
    p.context.close()

def proxy(browser,path):
    p=phone(browser,path)
    # A separate-origin page speaks the same protocol as the supplied yt.html.
    html="""<script>
        let id=new URLSearchParams(location.search).get('v');
        const emit=(s)=>parent.postMessage({stp:1,ev:'state',s,id},'*');
        onmessage=e=>{
          let m=e.data;
          if(m.cmd==='load'){id=m.id;emit(1)}
          if(m.cmd==='pause')emit(2);
          if(m.cmd==='play')emit(1);
        };
        parent.postMessage({stp:1,ev:'ready'},'*');
        window.end=()=>emit(0)
        </script>"""
    p.route('https://mikemalachi.github.io/**',lambda r:r.fulfill(content_type='text/html',body=html))
    seed(p,'proxy')
    course(p)
    tap(p,'#courseContinue')
    p.wait_for_function("""document.querySelector('#miniPlay use')?.getAttribute('href')==='#i-pause'""")
    frame=p.locator('#ytMount').element_handle().content_frame()
    frame.evaluate('end()')
    expect(p.locator('#breakNext')).to_have_text('Drawing 2')
    tap(p,'#breakSkip')
    expect(p.locator('#playerTitle')).to_have_text('Drawing 2')
    p.wait_for_function("""document.querySelector('#miniPlay use')?.getAttribute('href')==='#i-pause'""")
    frame.evaluate('end()')
    expect(p.locator('#breakNext')).to_have_text('Drawing 3')
    p.keyboard.press('Escape')
    expect(p.locator('#sheetBreak')).to_be_hidden()
    print('Passed compatibility iframe end, load next, subsequent end and Escape')
    assert not p.errors,p.errors
    p.context.close()

if __name__=='__main__':
    with TemporaryDirectory() as temp, sync_playwright() as pw:
        path=Path(temp)/'Course.html'
        subprocess.run([sys.executable,ROOT/'tools/preview.py',path],check=True)
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-gpu'])
        for task in (local,direct,proxy):
            if len(sys.argv)<2 or task.__name__ in sys.argv:task(browser,path)
        browser.close()
