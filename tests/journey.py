"""Playlist imports and a full playthrough with a fresh browser profile. No live accounts."""
import json
import os
from urllib.parse import unquote, parse_qs, urlparse
from features import (expect, sync_playwright, tap, db, open_page, home, lesson, ROOT,
                      ThreadingHTTPServer, Thread, partial, Handler)

PID='PLabcdefghijlmnopqrstuvwxyz123'
LINK='https://www.youtube.com/playlist?list='+PID
def vid(n):
    return f'lesson{n:05d}'

def youtube_page(entries,total):
    return 'var ytInitialData = '+json.dumps({
        'metadata':{'playlistMetadataRenderer':{'title':'Intro to <space>'}},
        'header':{'playlistHeaderRenderer':{'numVideosText':{'runs':[{'text':str(total)}]}}},
        'contents':{'twoColumnBrowseResultsRenderer':{'tabs':[{'tabRenderer':{'content':{
            'sectionListRenderer':{'contents':[{'itemSectionRenderer':{'contents':[{
                'playlistVideoListRenderer':{'contents':entries}}]}}]}}}}]}},
        'sidebar':{'recommendation':{'videoId':vid(44)}}
    })+';'

def row(n):
    return {'playlistVideoRenderer':{'videoId':vid(n),'isPlayable':True,
        'title':{'simpleText':f'Lesson {n} + & "stars" }}, '} }}

def press(page,act):
    tap(page,f'[data-quest="{act}"]')

def build(browser,address):
    total=[6]
    requests=[]
    def respond(r):
        url=unquote(r.request.url)
        hdr={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}
        if r.request.method=='OPTIONS':
            r.fulfill(status=204,headers=hdr)
        elif url.startswith('https://youtube.googleapis.com/'):
            assert r.request.headers['x-goog-api-key']=='fixture-key'
            query=parse_qs(urlparse(url).query)
            if '/playlistItems?' in url:
                page=query.get('pageToken',[''])[0]
                requests.append(page)
                ids=[9,7] if not page else [8]
                obj={'items':[{'snippet':{'resourceId':{'videoId':vid(n)},'position':n,'title':str(n)}} for n in ids]}
                if not page: obj['nextPageToken']='second'
            else:
                obj={'items':[{'snippet':{'title':'Planets'}}]}
            r.fulfill(json=obj,headers=hdr)
        elif LINK in url:
            assert 'fixture-key' not in url
            entries=[row(1),row(2),row(2),{'playlistVideoRenderer':{'isPlayable':False}},
                     {'lockupViewModel':{'contentType':'LOCKUP_CONTENT_TYPE_VIDEO','contentId':vid(3),
                      'metadata':{'lockupMetadataViewModel':{'title':{'content':'New layout'}}}}},row(4)]
            if total[0]==7: entries.append(row(5))
            r.fulfill(body=youtube_page(entries,total[0]),content_type='text/html',headers=hdr)
        else:r.abort()
    p=open_page(browser,address,respond)
    # Exercise the optional HTML relay. Public reader fixtures use their native formats in playlist_html.py.
    p.evaluate("""localStorage.studytube_v1=JSON.stringify({settings:{customProxy:'https://relay.example.test/?url={url}'}})""")
    p.reload()
    p.emulate_media(reduced_motion="reduce")
    p.fill('#homeLink',LINK)
    tap(p,'#homeOpen button')
    expect(p.locator('#playlistRows input')).to_have_count(4)
    assert p.input_value('#playlistName')=='Intro to <space>'
    expect(p.locator('#playlistStatus')).to_contain_text("1 repeated")
    expect(p.locator('#playlistStatus')).to_contain_text("1 unavailable")
    assert not db(p).get('courses')
    tap(p,'#playlistRows input[value="'+vid(3)+'"]')
    tap(p,'#playlistCommit')
    cid=next(iter(db(p)['courses']))
    assert db(p)['courses'][cid]['vids']==[vid(i) for i in (1,2,4)]
    assert vid(44) not in db(p)['videos']
    total[0]=7
    tap(p,'#recheckPlaylist')
    expect(p.locator('#playlistRows input')).to_have_count(2)
    tap(p,'#playlistCommit')
    assert db(p)['courses'][cid]['vids']==[vid(i) for i in (1,2,4,3,5)]
    tap(p,'#editOrder')
    tap(p,'[data-up="3"]')
    assert db(p)['courses'][cid]['vids']==[vid(i) for i in (1,2,3,4,5)]
    total[0]=16
    tap(p,'#sheetCourse .sheet-close')
    tap(p,'#coursePlaylist')
    p.fill('#playlistInput',LINK)
    tap(p,'#playlistFetch')
    expect(p.locator('#playlistPartial')).to_be_visible()
    expect(p.locator('#playlistCommit')).to_be_disabled()
    tap(p,'#playlistTryKey')
    p.fill('#playlistKey','fixture-key')
    tap(p,'#playlistFetch')
    expect(p.locator('#playlistName')).to_have_value('Planets')
    tap(p,'#playlistCommit')
    assert requests==['','second']
    assert 'fixture-key' not in p.evaluate("JSON.stringify(localStorage)")
    assert list(db(p)['courses'].values())[-1]['vids']==[vid(i) for i in (7,8,9)]
    tap(p,'#sheetCourse .sheet-close')
    tap(p,'#coursePlaylist')
    p.fill('#playlistInput','not a playlist')
    tap(p,'#playlistFetch')
    expect(p.locator('#playlistStatus')).to_contain_text("Paste a YouTube")
    p.context.set_offline(True)
    p.fill('#playlistInput','https://youtu.be/'+vid(1)+'\nhttps://youtube.com/watch?v='+vid(2)+'\n'+vid(3))
    tap(p,'#playlistFetch')
    expect(p.locator('#playlistRows input')).to_have_count(3)
    tap(p,'#playlistStory')
    tap(p,'#playlistCommit')
    expect(p.locator('#sheetStory')).to_be_visible()
    assert db(p)['settings']['storyCourse']==list(db(p)['courses'])[-1]
    assert not p.errors
    print("Passed mixed playlist formats, ordering, selection, update, pagination, missing videos, offline links and opt-in")
    p.context.close()

def win(p):
    for _ in range(16):
        turn=p.locator('.quest-turn')
        if not turn.is_visible():break
        if p.locator('.intent.heavy').is_visible(): act='guard'
        elif p.locator('[data-quest="flare"]').is_enabled(): act='flare'
        else: act='strike'
        press(p,act)
        p.wait_for_timeout(35)
    expect(p.locator('.quest-tag')).to_contain_text('XP')

def run_course(browser,address):
    p=open_page(browser,address)
    p.emulate_media(reduced_motion='reduce')
    v=lesson(p,'Local lesson','What causes the seasons?')
    tap(p,'#btnCourseAdd');tap(p,'#cpNew')
    p.fill('#courseName','Science')
    tap(p,'#courseForm [type=submit]')
    cid=next(iter(db(p)['courses']))
    home(p)
    tap(p,'#qaCourses');tap(p,'[data-course]');tap(p,'#playCourseStory')
    tap(p,'[data-isle="4"]')
    expect(p.locator('.quest-tag')).to_contain_text('Uncharted')
    press(p,'here')
    press(p,'fight');press(p,'strike')
    old=db(p)['isles'][cid]['battle']
    assert old['turn']==1 and old['hp']==28
    p.reload()
    tap(p,'#storyHome')
    expect(p.locator('[data-quest=fight]')).to_contain_text('Resume')
    press(p,'fight')
    assert db(p)['isles'][cid]['battle']==old
    win(p)
    expect(p.locator('[data-quest=lesson]')).to_be_visible()
    assert v not in db(p)['completed']
    press(p,'lesson')
    expect(p.locator('#playerTitle')).to_have_text('Local lesson')
    tap(p,'#btnDone')
    if p.locator('#sheetWorkshop.open').count(): tap(p,'#sheetWorkshop .sheet-close')
    tap(p,'#storyBack')
    press(p,'fight')
    press(p,'recall')
    expect(p.locator('.memory-card')).to_contain_text('What causes the seasons?')
    press(p,'show')
    expect(p.locator('.memory-card')).to_contain_text('An example answer')
    press(p,'remember')
    expect(p.locator('[data-quest=recall]')).to_be_disabled()
    assert not db(p)['reviews']
    win(p)
    assert db(p)['isles'][cid]['stage']==2
    press(p,'here')
    expect(p.locator('.quest-scene h2')).to_contain_text('Tidewatch')
    p.select_option('#islesCourse','free')
    assert db(p)['isles']['free']['stage']==0
    p.select_option('#islesCourse',cid)
    assert db(p)['isles'][cid]['stage']==2
    print("Passed course gating, launch lesson, progress, card practice, saved battle and independent worlds")
    assert not p.errors
    p.context.close()

def end_game(browser,address):
    p=open_page(browser,address)
    p.emulate_media(reduced_motion='reduce')
    p.set_viewport_size({'width':360,'height':760})
    tap(p,'#storyHome')
    for i in range(10):
        press(p,'fight')
        if i==1:
            for _ in range(4): press(p,'strike')
            expect(p.locator('.quest-tag')).to_contain_text('Battle lost')
            assert db(p)['isles']['free']['stage']==1
            press(p,'fight')
        win(p)
        assert db(p)['isles']['free']['stage']==i+1
        if i%2==1:press(p,'here')
    expect(p.locator('.quest-tag')).to_contain_text('Epilogue')
    expect(p.locator('.isle-dot.lit')).to_have_count(5)
    press(p,'journal')
    expect(p.locator('.chronicle article')).to_have_count(5)
    p.reload();tap(p,'#storyHome')
    expect(p.locator('.quest-tag')).to_contain_text('Epilogue')
    assert not p.errors
    print("Passed all ten encounters, defeat, retry, five relics, final chapter and reload")
    p.context.close()

if __name__=='__main__':
    import sys
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(ROOT/'www'))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        with sync_playwright() as pw:
            b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),args=['--disable-gpu','--no-zygote','--proxy-server=direct://'])
            try:
                for t in [build,run_course,end_game]:
                    if len(sys.argv)==1 or t.__name__ in sys.argv:
                        t(b,f'http://127.0.0.1:{server.server_port}/')
            finally:
                b.close()
                server.shutdown()
