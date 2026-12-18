"""StudyTube feature checks. Disposable profiles and synthetic media, with no live accounts."""
import os
from urllib.parse import unquote
from smoke import (sync_playwright, expect, Handler, ThreadingHTTPServer, partial,
                   ROOT, Thread, fixture_audio, CHANNEL, FEED)


def open_page(browser, address, respond=None, pip=False):
    p = browser.new_page(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True,
                         service_workers="block", timezone_id="Africa/Nairobi")
    p.set_default_timeout(6000)
    p.errors = []
    p.on("pageerror", lambda err: (p.errors.append(err.stack), print(err.stack)))
    p.on("dialog", lambda d: d.accept())
    if pip:
        p.add_init_script("""window.reports=[];
          window.Capacitor={isNativePlatform:()=>true,Plugins:{StudyTubePiP:{
            available:async()=>({supported:true}), report:async v=>reports.push(v.playing),
            enter:async()=>{ window.__stPip(true);return {entered:true}; }
          }}};""")

    def handle(route):
        if route.request.url.startswith((address, "blob:", "data:")):
            route.continue_()
        elif respond:
            respond(route)
        else:
            route.abort()
    p.route("**/*", handle)
    p.goto(address)
    return p


def db(p):
    return p.evaluate("JSON.parse(localStorage.studytube_v1||'{}')")


def tap(p, selector):
    p.locator(selector).first.tap()


def settings(p, section="data"):
    tap(p, "[data-nav=page-settings]")
    tap(p, f"[data-prefs={section}]")


def daily(p, minutes, cards):
    tap(p, "#dailyOpen")
    p.fill("#goalMinutes", str(minutes))
    p.fill("#goalCards", str(cards))
    tap(p, "#goalForm [type=submit]")


def lesson(p, name, question):
    audio = fixture_audio()
    audio["name"] = name + ".wav"
    with p.expect_file_chooser() as picker:
        tap(p, "#qaLocal")
    picker.value.set_files(audio)
    expect(p.locator("#playerTitle")).to_have_text(name)
    p.wait_for_function('document.querySelector("video#ytMount")?.duration===30')
    p.evaluate('document.querySelector("video#ytMount").currentTime=9')
    tap(p, "#btnCloze")
    p.fill("#cardQuestion", question)
    p.fill("#cardAnswer", "An example answer")
    tap(p, "#cardForm [type=submit]")
    return db(p)["history"][0]


def home(p):
    tap(p, "[data-page=page-home]")
    if p.locator("#miniClose").is_visible():
        tap(p, "#miniClose")


def progress_and_storage(browser, address):
    p = open_page(browser, address)
    daily(p, 0, 1)
    a = lesson(p, "Energy", "What is energy?")
    tap(p, "#btnCourseAdd")
    tap(p, "#cpNew")
    p.fill("#courseName", "Physics")
    tap(p, "#courseForm [type=submit]")
    tap(p, "#btnDone")
    expect(p.locator('#sheetWorkshop .trophy')).to_be_visible()
    tap(p,'#sheetWorkshop .sheet-close')
    home(p)
    b = lesson(p, "Music", "What is tempo?")
    home(p)
    tap(p, "#qaCourses")
    tap(p, "[data-course]")
    tap(p, "#courseReview")
    expect(p.locator("#rvTitle")).to_have_text("Physics")
    expect(p.locator("#rvBody")).to_contain_text("What is energy?")
    tap(p, "#rvShow")
    tap(p, ".g2")
    tap(p, "#rvFinish")
    expect(p.locator(".course-study")).to_contain_text("Next review")
    tap(p, "#sheetCourse .sheet-close")
    home(p)
    expect(p.locator("#dailyOpen")).to_contain_text("Goal reached")
    expect(p.locator("#qaReviewD")).to_have_text("1 due today")
    p.wait_for_function("JSON.parse(localStorage.studytube_v1).awards?.spark")
    before = db(p)
    assert len(before["reviews"]) == 1 and next(iter(before["reviews"])).startswith(a)
    assert {"first", "spark", "course"}.issubset(before["awards"])
    p.reload()
    tap(p, "#achievementOpen")
    expect(p.locator(".medal.earned")).to_have_count(3)
    tap(p, "#sheetAwards .sheet-close")
    tap(p, "#qaReview")
    expect(p.locator("#rvBody")).to_contain_text("What is tempo?")
    tap(p, "#rvClose")
    print("Passed course filter, global queue, daily goal, shared grading and earned badges")

    settings(p)
    tap(p, ".open-storage")
    expect(p.locator(".storage-entry.saved")).to_have_count(2)
    p.fill("#storageSearch", "Energy")
    expect(p.locator(".storage-entry")).to_have_count(1)
    tap(p, "[data-media=remove]")
    expect(p.locator(".storage-entry.missing")).to_have_count(1)
    assert db(p)["notes"] == before["notes"]
    assert db(p)["resume"][a] == before["resume"][a]
    p.reload()
    tap(p, "#openAdd")
    tap(p, "#sheetAdd [data-action=storage]")
    p.select_option("#storageFilter", "missing")
    expect(p.locator(".storage-entry.missing")).to_have_count(1)
    with p.expect_file_chooser() as picker:
        tap(p, "[data-media=link]")
    picker.value.set_files(dict(fixture_audio(), name="Energy.wav"))
    expect(p.locator("#storageSummary")).to_contain_text("0 missing")
    p.select_option("#storageFilter", "saved")
    p.fill("#storageSearch", "Energy")
    tap(p, "[data-media=play]")
    p.wait_for_function('document.querySelector("video#ytMount")?.currentTime===9')
    assert db(p)["notes"][a][0]["text"].startswith("What is energy?")
    home(p)
    settings(p)
    tap(p, "#wipeAllBtn")
    tap(p, ".open-storage")
    expect(p.locator(".storage-entry.loose")).to_have_count(2)
    tap(p, "[data-media=recover]")
    expect(p.locator(".storage-entry.saved")).to_have_count(1)
    assert not p.errors
    print("Passed saved file removal, reload, relink, preserved timestamp and recovery")
    p.context.close()


def pip_bridge(browser, address):
    p = open_page(browser, address, pip=True)
    lesson(p, "Physics", "Question")
    p.evaluate("document.querySelector('#ytMount').play()")
    p.wait_for_function("window.reports.at(-1)===true")
    tap(p, "#btnPip")
    p.wait_for_function("document.body.classList.contains('pip')")
    assert p.evaluate("document.querySelector('#playerDock').offsetWidth===innerWidth")
    p.evaluate("window.__stPip(false);document.querySelector('#ytMount').pause()")
    p.wait_for_function("window.reports.at(-1)===false")
    home(p)
    settings(p, "study")
    tap(p, "#setPipChk")
    tap(p, "[data-page=page-player]")
    expect(p.locator("#btnPip")).to_be_hidden()
    p.evaluate("document.querySelector('#ytMount').play()")
    p.wait_for_timeout(260)
    assert p.evaluate("window.reports.at(-1)===false") and not p.errors
    print("Passed simulated native callbacks, full-dock layout, pause and preference")
    p.context.close()


def feeds(browser, address):
    other = "UC" + "b" * 22
    state = {"down": True, "attempts": 0}
    def respond(route):
        path = unquote(route.request.url)
        headers = {"Access-Control-Allow-Origin": "*"}
        if "feeds/videos.xml" in path:
            if other in path:
                state["attempts"] += 1
                if state["down"]:
                    route.fulfill(body="<html>no feed here</html>", headers=headers)
                    return
                text = FEED.replace("abcdefg1234", "abcdefg5678").replace("mechanics", "music")
            else:
                text = FEED
            route.fulfill(body=text, headers=headers)
        elif "/channel/" in path:
            route.fulfill(body="<title>Class - YouTube</title>", headers=headers)
        else:
            route.abort()
    p = open_page(browser, address, respond)
    p.evaluate("""localStorage.studytube_v1=JSON.stringify({settings:{customProxy:'https://relay.example.test/?url={url}'}})""")
    p.reload()
    tap(p, "#qaAdd")
    p.fill("#channelInput", CHANNEL + "\n" + other)
    tap(p, "#channelSubmitBtn")
    expect(p.locator("#sheetAddChannel")).to_be_hidden()
    tap(p, "[data-page=page-channels]")
    expect(p.locator(".feed-error")).to_have_count(1)
    assert len(db(p)["videos"]) == 1
    state["down"] = False
    tap(p, ".channel-card:has(.feed-error) [data-retry]")
    expect(p.locator(".feed-error")).to_have_count(0)
    p.wait_for_function("Object.keys(JSON.parse(localStorage.studytube_v1).videos).length===2")
    state["down"] = True
    tap(p, "#refreshAll")
    expect(p.locator(".feed-error")).to_have_count(1)
    assert len(db(p)["videos"]) == 2
    assert p.locator(".channel-card:has(.feed-error)").inner_text().find("updated") >= 0
    state["down"] = False
    p.context.set_offline(True)
    tap(p, "#refreshAll")
    expect(p.locator("#feedMessage")).to_contain_text("Offline")
    p.context.set_offline(False)
    expect(p.locator(".feed-error")).to_have_count(0)
    assert len(db(p)["videos"]) == 2 and not p.errors
    print("Passed two-channel refresh, malformed relay fallback, retry, offline recovery and deduplication")
    p.context.close()


def sync(browser, address):
    cloud = {"rev": 0, "data": None}
    stage = {"conflict": False, "temporary": False}
    def respond(route):
        req = route.request
        headers = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS",
                   "Access-Control-Allow-Headers": "Content-Type"}
        if "/sync/" not in req.url:
            route.abort()
        elif req.method == "OPTIONS":
            route.fulfill(status=204, headers=headers)
        elif req.method == "GET":
            if stage["temporary"]:
                stage["temporary"] = False
                route.fulfill(status=503, json={"error": "busy"}, headers=headers)
            else:
                route.fulfill(json=cloud, headers=headers)
        elif req.method == "PUT":
            body = req.post_data_json
            if stage["conflict"] or body["rev"] != cloud["rev"]:
                stage["conflict"] = False
                route.fulfill(status=409, json=cloud, headers=headers)
            else:
                cloud.update(rev=cloud["rev"]+1, data=body["data"])
                route.fulfill(json={"ok": True, "rev": cloud["rev"]}, headers=headers)
        else:
            route.abort()

    a = open_page(browser, address, respond)
    daily(a, 0, 1)
    vid = lesson(a, "Study", "Card to synchronize")
    home(a)
    # Include a playlist longer than the legacy 300-lesson limit and a local unfinished fight.
    restored=a.evaluate('''() => {
      const data=JSON.parse(localStorage.studytube_v1),vids=[];
      for(let i=0;i<305;i++){
        const id="study"+String(i).padStart(6,"0");
        vids.push(id);
        data.videos[id]={videoId:id,title:"Lesson "+i,single:true,channelTitle:"",published:new Date().toISOString()};
      }
      data.courses.math={id:'math',name:'Geometry',vids,playlist:'PLfixturegeometry',lock:false,createdAt:new Date().toISOString()};
      data.isles.math={stage:3,battle:{step:3,turn:1,hp:27,enemy:40,focus:1,log:'A local battle'}};
      return JSON.stringify(data);
    }''')
    a.set_input_files("#importFile",dict(name="long-course.json",mimeType="application/json",buffer=restored.encode()))
    expect(a.locator("#toast")).to_have_text("Backup imported")
    assert len(db(a)["courses"]["math"]["vids"])==305
    a.reload()
    assert "math" in db(a)["courses"]
    settings(a, "system")
    a.fill("#customProxyInput", "https://relay.example.test")
    a.locator("#customProxyInput").blur()
    tap(a, "[data-prefs=data]")
    tap(a, "#syncEnableBtn")
    expect(a.locator("#syncStatus")).to_have_attribute("data-state", "ok")
    assert cloud["rev"] == 1 and "Card to synchronize" not in cloud["data"]
    # Join an isolated test profile with only the newly generated fixture setup.
    key = a.evaluate("JSON.parse(localStorage.studytube_sync_v1).key")
    b = open_page(browser, address, respond)
    b.evaluate("""key=>{
      localStorage.studytube_v1=JSON.stringify({settings:{customProxy:'https://relay.example.test/?url={url}',autoFeeds:false}});
      localStorage.studytube_sync_v1=JSON.stringify({key,map:{}});
    }""", key)
    b.reload()
    settings(b)
    tap(b, "#syncNowBtn")
    expect(b.locator("#syncStatus")).to_have_attribute("data-state","ok")
    assert db(b)["notes"] == db(a)["notes"] and db(b)["goals"]["cards"] == 1
    assert db(b)["courses"]["math"] == db(a)["courses"]["math"]
    assert db(b)["isles"]["math"] == {"stage":3}
    assert db(a)["isles"]["math"]["battle"]["turn"] == 1
    print("Passed 305 ordered lessons, playlist ID and victory sync with device-local combat")
    b.context.set_offline(True)
    home(b)
    tap(b, "#qaReview")
    tap(b, "#rvShow")
    tap(b, ".g2")
    tap(b, "#rvFinish")
    b.wait_for_function("JSON.parse(localStorage.studytube_v1).awards.spark")
    settings(b)
    expect(b.locator("#syncStatus")).to_have_attribute("data-state", "offline")
    home(a)
    daily(a, 1, 1)
    settings(a)
    tap(a, "#syncNowBtn")
    expect(a.locator("#syncStatus")).to_have_attribute("data-state","ok")
    stage["conflict"] = True
    b.context.set_offline(False)
    b.wait_for_function("JSON.parse(localStorage.studytube_v1).goals.minutes===1")
    expect(b.locator("#syncStatus")).to_have_attribute("data-state", "ok")
    assert not stage["conflict"]
    stage["temporary"] = True
    tap(a, "#syncNowBtn")
    expect(a.locator("#syncStatus")).to_have_attribute("data-state","failed")
    expect(a.locator("#syncStatus")).to_have_attribute("data-state","ok",timeout=12000)
    assert db(a)["reviews"] == db(b)["reviews"] and db(a)["awards"] == db(b)["awards"]
    assert db(a)["reviewDays"] == db(b)["reviewDays"]
    assert db(a)["notes"][vid] == db(b)["notes"][vid]
    assert not a.errors and not b.errors
    print("Passed two-profile encrypted round trip, offline edits, revision retry, server failure and recovery")
    a.context.close()
    b.context.close()


if __name__ == "__main__":
    import sys
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "www"))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        address = f"http://127.0.0.1:{server.server_port}/"
        with sync_playwright() as pw:
            br = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                    args=["--disable-gpu", "--no-zygote", "--proxy-server=direct://"])
            try:
                for test in [progress_and_storage, pip_bridge, feeds, sync]:
                    if len(sys.argv) == 1 or test.__name__ in sys.argv:
                        test(br, address)
            finally:
                br.close()
                server.shutdown()
