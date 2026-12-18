"""Offline end-to-end workshop tests. Supply a standalone HTML path to check a release."""
from pathlib import Path
import os,sys,struct,subprocess
from tempfile import TemporaryDirectory
from smoke import ROOT, fixture_audio, sync_playwright, expect
from features import db, tap
from lesson_flow import phone, course, playing

def test(browser,path):
    p=phone(browser,path)
    p.set_default_timeout(11000)
    p.on('dialog',lambda d:d.accept())
    press=lambda s:tap(p,s)
    part=lambda k,v:p.select_option(f'[data-part="{k}"]',str(v))
    tab=lambda name:press('.rw-tab:text-is("'+name+'")')
    close=lambda:press('#sheetWorkshop .sheet-close')
    robot=lambda:db(p)['robots']['course:draw']
    def shot(label):
        if os.getenv('RIVET_SNAP'):
            p.wait_for_timeout(180)
            p.screenshot(path=os.environ['RIVET_SNAP']+'/'+label+'.png')
    press('#workshopHome')
    expect(p.locator('#robotHub .rw-tile')).to_have_count(0)
    expect(p.locator('#robotHub .rw-empty')).to_contain_text('Start with a course')
    press('#robotHub .rw-courses')
    expect(p.locator('#courseNew')).to_be_visible()
    press('[data-page=page-home]')
    ids=[]
    for name in ('Draw','Color','Light'):
        audio=fixture_audio()
        audio['name']=name+'.wav'
        with p.expect_file_chooser() as picker:press('#qaLocal')
        picker.value.set_files(audio)
        expect(p.locator('#playerTitle')).to_have_text(name)
        p.wait_for_function('document.querySelector("video#ytMount")?.duration===30')
        ids.append(db(p)['history'][0])
        press('[data-page=page-home]');press('#miniClose')
    p.evaluate("""ids=>{
      const d=JSON.parse(localStorage.studytube_v1);
      d.courses.draw={id:'draw',name:'My course',vids:ids,lock:true};
      d.courses.test={id:'test',name:'Same subject',vids:ids.slice(1)};
      localStorage.studytube_v1=JSON.stringify(d)
    }""",ids)
    p.reload()
    press('#workshopHome')
    expect(p.locator('#robotHub .rw-tile')).to_have_count(2)
    close()
    course(p);press('#courseRobot');expect(p.locator('.rw-money')).to_have_text('0 coins')
    tab('Paint');press('[aria-label="Violet shell"]')
    for n in [1,2,3,4,5,0]:part('finish',n)
    tab('Body')
    for n in [1,2,3,4,0]:part('drive',n)
    for k,v in [('head',110),('shoulders',7),('arms',95),('legs',89)]:
        p.locator('[data-part="'+k+'"]').fill(str(v))
    tab('Arms')
    part('left',8)
    assert robot()['cfg']['left']==0 and not robot()['bought']
    for n in range(2,8):
        part('left',n);part('leftFit',1);part('leftFit',0)
    part('right',5);part('rightFit',1);part('left',1)
    shot('weapons')
    tab('Style');part('walk',1);part('victory',1);part('voice',1);part('eyes',2)
    press('button:text-is("Try walk")');p.wait_for_timeout(400)
    tab('Gear');part('hat',4);part('wings',1);part('buddy',1)
    press('button:text-is("Headphones")');press('button:text-is("Cape")');press('button:text-is("Backpack")')
    tab('Stickers');press('.rw-create')
    pad=p.locator('.rw-studio canvas');pad.scroll_into_view_if_needed();a=pad.bounding_box()
    x=a['x']+a['width']*.2;y=a['y']+a['height']*.2
    p.mouse.move(x,y);p.mouse.down()
    p.mouse.move(x+a['width']*.55,y+a['height']*.55,steps=10)
    p.mouse.move(x+a['width']*.55,y,steps=6);p.mouse.up()
    press('.rw-stamp')
    assert len(robot()['logos'][0][0])>6
    screen=p.locator('.rw-scene')
    frame=screen.bounding_box()
    screen.tap(position={'x':frame['width']*.49,'y':frame['height']*.25})
    p.locator('[aria-label="Sticker size"]').fill('33')
    p.locator('[aria-label="Sticker angle"]').fill('30')
    shot('stickers')
    state=robot();assert state['stickers'][-1]['i']==6 and state['stickers'][-1]['d']==33
    assert state['cfg']['right']==5 and state['cfg']['rightFit']==1 and state['cfg']['left']==1
    assert state['cfg']['head']==110 and state['cfg']['arms']==95
    assert state['cfg']['cape']==1 and state['cfg']['phones']==1 and state['cfg']['pack']==0
    assert state['cfg']['voice']==1 and state['cfg']['walk']==1
    press('.rw-preview');expect(p.locator('.rw-collection')).to_have_text('Preview only')
    assert not robot()['graduated'] and not db(p)['completed']
    press('.rw-edit');close();p.reload()
    assert robot()==state
    course(p);press('#courseContinue');playing(p,'Draw')
    press('#btnDone');expect(p.locator('#rwReward')).to_be_visible()
    expect(p.locator('#breakTitle')).to_have_text('+25 workshop coins')
    shot('earned')
    p.evaluate('document.querySelector("#ytMount").dispatchEvent(new Event("ended"))')
    assert robot()['earned']==ids[:1]
    press('#rwReward');p.wait_for_timeout(5200)
    assert db(p)['history'][0]==ids[0]
    tab('Arms');part('left',8)
    assert robot()['bought']==[1];expect(p.locator('.rw-money')).to_have_text('0 coins')
    part('left',1)
    press('.dockfoot .edit');playing(p,'Color')
    p.evaluate('document.querySelector("#ytMount").currentTime=29.75')
    expect(p.locator('#rwReward')).to_be_visible()
    playing(p,'Light')
    assert robot()['earned']==ids[:2]
    p.evaluate('document.querySelector("#ytMount").currentTime=29.7')
    expect(p.locator('.rw-collection')).to_have_text('In Robot Museum')
    assert robot()['earned']==ids and robot()['graduated'] and len(robot()['logos'])==1
    p.wait_for_timeout(5500);shot('reveal')
    p.fill('.rw-namer','Meteor');p.keyboard.press('Enter')
    assert robot()['name']=='Meteor'
    before=screen.evaluate('c=>c.toDataURL().slice(-8000)')
    a=screen.bounding_box();p.mouse.move(180,a['y']+87);p.mouse.down()
    p.mouse.move(288,a['y']+73,steps=5);p.mouse.up()
    assert screen.evaluate('c=>c.toDataURL().slice(-8000)')!=before
    with p.expect_download() as photo:press('.rw-photo')
    data=photo.value.path().read_bytes()
    assert data.startswith(b'\x89PNG') and struct.unpack('>II',data[16:24])[0]>=950
    if os.getenv('RIVET_SNAP'):photo.value.save_as(os.environ['RIVET_SNAP']+'/photo.png')
    press('.rw-final-actions .main');expect(p.locator('.rw-tile')).to_have_count(1)
    p.reload();press('#workshopHome');press('.rw-toggle button:last-child')
    expect(p.locator('.rw-tile strong')).to_have_text('Meteor')
    press('.rw-tile');press('.rw-edit');tab('Stickers');expect(p.locator('.sticker')).to_have_count(7)
    assert robot()['cfg']==state['cfg']
    close()
    course(p,'test');press('#courseVids [data-play="1"]')
    playing(p,'Light');press('#btnDone')
    expect(p.locator('.rw-collection')).to_have_text('In Robot Museum')
    press('.rw-final-actions .main');expect(p.locator('.rw-tile')).to_have_count(2)
    assert robot()['name']=='Meteor' and db(p)['robots']['course:test']['name']=='Rivet'
    shot('museum')
    close()
    press('[data-page=page-home]')
    if p.locator('#miniClose').is_visible():press('#miniClose')
    course(p);press('#courseDel')
    assert 'draw' not in db(p)['courses'] and robot()['name']=='Meteor'
    with p.expect_download() as backup:p.evaluate("document.getElementById('settingsExportBtn').click()")
    exported=backup.value.path().read_bytes()
    p.evaluate("localStorage.removeItem('studytube_v1')")
    p.reload()
    p.set_input_files('#importFile',{'name':'library.json','mimeType':'application/json','buffer':exported})
    p.wait_for_function("JSON.parse(localStorage.studytube_v1||'{}').robots?.['course:draw']?.name==='Meteor'")
    press('#workshopHome');press('.rw-toggle button:last-child')
    expect(p.locator('.rw-tile')).to_have_count(2)
    assert robot()['logos']==state['logos'] and robot()['stickers']==state['stickers']
    assert not p.errors,p.errors
    print('Passed workshop builds, independent arms, logo and backup state, 5s next, both finales, photo, two exhibits and course deletion')
    p.context.close()

if __name__=='__main__':
    with TemporaryDirectory() as temp, sync_playwright() as pw:
        path=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(temp)/'Robot.html'
        if len(sys.argv)==1:subprocess.run([sys.executable,ROOT/'tools/preview.py',path],check=True)
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,args=['--no-sandbox','--disable-gpu'])
        test(browser,path)
        browser.close()
