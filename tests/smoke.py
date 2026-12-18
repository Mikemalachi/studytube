"""Local browser checks for StudyTube. Remote requests are fulfilled by fixtures or blocked."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
import json
import os
from pathlib import Path
from threading import Thread
from urllib.parse import unquote
import wave

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
CHANNEL = "UC" + "a" * 22
FEED = """<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
<title>Introductory mechanics</title><entry><yt:videoId>abcdefg1234</yt:videoId>
<title>Newton's laws</title><published>2025-04-10T15:00:00Z</published></entry></feed>"""


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def fixture_audio():
    content = BytesIO()
    with wave.open(content, "wb") as out:
        out.setparams((1, 2, 8000, 0, "NONE", ""))
        out.writeframes(bytes(30 * 8000 * 2))
    return dict(name="Forces.wav", mimeType="audio/wav", buffer=content.getvalue())


def test_offline(browser, url):
    context = browser.new_context()
    page = context.new_page()
    page.goto(url)
    page.wait_for_function("navigator.serviceWorker.controller !== null", timeout=12000)
    context.set_offline(True)
    page.reload()
    expect(page.locator("#qaLocal")).to_be_visible()
    assert page.evaluate("""async () => {
      await document.fonts.load('500 15px "DM Sans"');
      const paths=['app.js','feeds.js','isles.js','lesson-flow.js','interface.css','art/twilight.svg','fonts/dm-sans.woff2','vendor/qr.js'];
      return (await Promise.all(paths.map(async p=>(await fetch(p)).ok))).every(Boolean)
          && !!document.querySelector('#homeDate').textContent;
    }""")
    context.close()
    print("Passed offline reload and cached resources")


def test_flows(browser, url):
    context = browser.new_context(viewport={"width": 390, "height": 844},
                                  service_workers="block", has_touch=True, is_mobile=True)
    errors, prompts = [], []
    page = context.new_page()
    page.set_default_timeout(5000)
    page.on("pageerror", lambda err: errors.append(err.stack))

    def confirm(dialog):
        prompts.append(dialog.message)
        dialog.accept()

    def fixtures(route):
        resource = unquote(route.request.url)
        if resource.startswith(url) or resource.startswith("blob:"):
            route.continue_()
            return
        headers = {"Access-Control-Allow-Origin": "*"}
        if "feeds/videos.xml" in resource:
            route.fulfill(body=FEED, content_type="text/xml", headers=headers)
        elif CHANNEL in resource:
            route.fulfill(body='<title>Introductory mechanics - YouTube</title>', headers=headers)
        elif "/oembed" in resource:
            route.fulfill(json={"title": "A lesson", "author_name": "Fixture"}, headers=headers)
        else:
            route.abort()

    page.on("dialog", confirm)
    page.route("**/*", fixtures)
    page.add_init_script("""if (!localStorage.studytube_v1)
        localStorage.studytube_v1=JSON.stringify({settings:{customProxy:'https://relay.example.test/?url={url}'}})""")
    page.goto(url)

    def db():
        return page.evaluate("JSON.parse(localStorage.getItem('studytube_v1'))")

    def click(selector):
        page.locator(selector).first.click()

    def download(selector):
        with page.expect_download() as pending:
            click(selector)
        return pending.value.path().read_bytes()

    def restore(data):
        page.set_input_files("#importFile", dict(name="backup.json", mimeType="application/json",
                                                 buffer=json.dumps(data).encode()))

    try:
        for width, height in ((320, 640), (800, 390), (1360, 900), (390, 844)):
            page.set_viewport_size(dict(width=width, height=height))
            expect(page.locator("#homeLink")).to_be_visible()
            assert page.evaluate("""() => {
              const p=document.querySelector('.page.active');
              return p.scrollWidth<=p.clientWidth+1 && document.documentElement.scrollWidth<=innerWidth;
            }""")
        click("#openAdd")
        page.keyboard.press("Escape")
        expect(page.locator(".sheet-backdrop.open")).to_have_count(0)
        print("Passed home layout and keyboard dismissal")

        click("#qaAdd")
        page.fill("#channelInput", CHANNEL)
        click("#channelSubmitBtn")
        expect(page.locator("#videoList .video-card")).to_contain_text("Newton's laws")
        click("[data-page=page-home]")
        expect(page.locator("#homeRecent .video-card")).to_contain_text("Newton's laws")
        click("#homeRecent [data-act=later]")
        expect(page.locator("#homeRecent [data-act=later]")).to_have_attribute("aria-pressed", "true")
        assert db()["watchLater"] == ["abcdefg1234"]
        print("Passed fixture channel feed and Watch later")

        with page.expect_file_chooser() as picker:
            click("#qaLocal")
        picker.value.set_files(fixture_audio())
        page.wait_for_function("document.querySelector('video#ytMount')?.duration===30")
        page.evaluate("document.querySelector('video#ytMount').currentTime=12")
        page.fill("#noteInput", "Read chapter 3")
        click("#btnCloze")
        page.fill("#cardQuestion", "What is inertia?")
        page.fill("#cardAnswer", "Resistance to a change in motion.")
        click("#cardForm [type=submit]")
        expect(page.locator("#noteInput")).to_have_value("Read chapter 3")
        click("#noteAddBtn")
        page.locator("#noteInput").blur()
        click(".n-actions [data-pin]")
        click("#btnAddCheckpoint")
        vid = db()["history"][0]
        click("[data-page=page-library]")
        click("[data-lib=pinned]")
        click(".manage summary")
        click("#libClearTabBtn")
        notes = db()["notes"][vid]
        assert len(notes) == 2 and not any(n.get("pinned") for n in notes)
        assert "Unpin" in prompts[-1]
        click("[data-lib=notes]")
        click("#libraryContent .n-tsl")
        expect(page.locator("#page-player")).to_be_visible()
        page.wait_for_function("document.querySelector('video#ytMount')?.currentTime===12")
        click("[data-page=page-home]")
        click("#miniClose")
        page.reload()
        expect(page.locator("#resumeTitle")).to_have_text("Forces")
        click("#qaReview")
        click("#rvShow")
        click(".g2")
        click("#rvFinish")
        click("#searchOpen")
        page.fill("#globalSearch", "inertia")
        click("#searchResults button")
        page.wait_for_function("document.querySelector('video#ytMount')?.currentTime===12")
        assert db()["checkpoints"][vid][0]["seconds"] == 12
        assert db()["reviews"]
        print("Passed local playback, timestamps, unpin, reload, flashcards and note search")

        click("[data-page=page-home]")
        click("[data-nav=page-settings]")
        click("[data-prefs=data]")
        backup = json.loads(download("#settingsExportBtn"))
        assert len(backup["notes"][vid]) == 2
        assert download("[data-exp=pdf]").startswith(b"%PDF")
        assert b"inertia" in download("[data-exp=md]")
        assert download("[data-exp=png]").startswith(b"\x89PNG")
        assert b"inertia" in download("[data-exp=html]")
        assert json.loads(download("[data-exp=json]"))
        print("Passed backup and PDF, Markdown, PNG, HTML and JSON exports")

        restore({**backup, "notes": {vid: "bad record"}})
        expect(page.locator("#toast")).to_have_text("Invalid backup file")
        assert db()["notes"] == backup["notes"]
        restore({**backup, "resume": {}, "notes": {vid: notes[:1]}})
        expect(page.locator("#toast")).to_have_text("Backup imported")
        assert "1 note" in prompts[-1]
        expect(page.locator("#playerDock")).to_be_hidden()
        page.wait_for_timeout(4250)  # a previously active resume poll must not write back
        assert not db()["resume"] and len(db()["notes"][vid]) == 1
        restore(backup)
        expect(page.locator("#toast")).to_have_text("Backup imported")
        page.wait_for_function("JSON.parse(localStorage.studytube_v1).history.length > 0 && Object.values(JSON.parse(localStorage.studytube_v1).notes)[0].length===2")
        page.reload()
        assert db()["notes"] == backup["notes"] and db()["resume"] == backup["resume"]
        print("Passed invalid backup rejection, active playback reset and restore round trip")

        page.evaluate("""() => {
          const set=Storage.prototype.setItem;
          Storage.prototype.setItem=function(k,v){
            if(k==='studytube_v1') throw new DOMException('Full','QuotaExceededError');
            return set.call(this,k,v);
          };
        }""")
        click("#homeRecent [data-act=later]")
        expect(page.locator("#saveWarning")).to_be_visible()
        assert json.loads(download("#saveExport"))["notes"] == backup["notes"]
        assert not errors, errors
        print("Passed simulated quota failure and recovery export")
    finally:
        if errors:
            print("Page errors", errors)
        context.close()


def test_link(browser, url):
    context = browser.new_context(service_workers="block")
    page = context.new_page()
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) else route.abort())
    page.goto(url)
    page.fill("#homeLink", "https://youtu.be/abcdefghijk?t=23")
    page.press("#homeLink", "Enter")
    expect(page.locator("#page-player")).to_be_visible()
    expect(page.locator("#playerFallback")).to_be_visible()
    assert page.evaluate("JSON.parse(localStorage.studytube_v1).history[0]") == "abcdefghijk"
    print("Passed link entry and blocked YouTube fallback")
    context.close()


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "www"))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        address = f"http://127.0.0.1:{server.server_port}/"
        with sync_playwright() as playwright:
            chromium = playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"),
                                                  args=["--disable-gpu", "--no-zygote", "--proxy-server=direct://"])
            try:
                test_offline(chromium, address)
                test_link(chromium, address)
                test_flows(chromium, address)
            finally:
                chromium.close()
                server.shutdown()
