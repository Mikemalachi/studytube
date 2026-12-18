"""Exercise real file:// navigation, with controlled public feed and outage responses."""
import json
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.parse import unquote, urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
CHANNEL = "UC" + "a" * 22
OTHER = "UC" + "b" * 22
SAVED = "UC" + "c" * 22
VIDEO, SECOND, OLD, EXTRA = ["StudyTube0" + str(i) for i in range(4)]
YT = "https://www.youtube.com"
FEED = "feed/" + YT + "/feeds/videos.xml?channel_id="
TITLE = 'Physics <img src=x onerror="window.fault=1">'
SAMPLE = dict(format="StudyTubeChannel1", channelId=SAVED, handle="savedcourse",
              title="Saved </script><script>window.fault=1</script>", asOf="1 Oct 2026",
              videos=[dict(id=EXTRA, title="Saved lesson", published="2026-10-01")])


def check(browser, url):
    page = browser.new_page(viewport={"width": 360, "height": 740}, has_touch=True, is_mobile=True)
    page.set_default_timeout(6000)
    errors, requests = [], []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("dialog", lambda dialog: dialog.accept())
    down = False

    def respond(route):
        address = route.request.url
        parts = urlsplit(address)
        if parts.scheme in ("file", "data", "blob"):
            return route.continue_()
        if route.request.resource_type != "fetch":
            return route.abort()
        requests.append(address)
        if down:
            return route.abort()
        decoded = unquote(address)
        headers = {"Access-Control-Allow-Origin": "*"}
        if parts.hostname == "api.rss2json.com" and decoded.endswith("/@physics"):
            item = dict(guid="yt:video:" + VIDEO, title="Forces", pubDate="2026-01-01 00:00:00")
            return route.fulfill(headers=headers, json=dict(status="ok", items=[item, item],
                feed=dict(title=TITLE, link=YT + "/channel/" + CHANNEL, url=YT + "/@physics")))
        if parts.hostname == "cloud.feedly.com":
            if "/search/feeds" in parts.path:
                return route.fulfill(headers=headers, json={"results": [{"feedId": FEED + OTHER}]})
            key = OTHER if OTHER in decoded else CHANNEL
            ids = [SECOND] if key == OTHER else [VIDEO, OLD] if "count=50" in decoded else [VIDEO]
            items = [dict(originId="yt:video:" + vid, title="Forces" if vid == VIDEO else "Lesson",
                          published=1780000000000 - i * 1000000) for i, vid in enumerate(ids)]
            return route.fulfill(headers=headers, json=dict(id=FEED + key, title=TITLE, items=items))
        if parts.hostname == "www.youtube.com" and parts.path == "/oembed":
            return route.fulfill(headers=headers, json={"author_url": YT + "/@second"})
        return route.fulfill(status=503, headers=headers, body="unavailable")

    page.route("**/*", respond)
    page.goto(url)

    def tap(selector):
        page.locator(selector).first.tap()

    def db():
        return page.evaluate("JSON.parse(localStorage.studytube_v1)")

    def add(value):
        tap("[data-page=page-home]")
        tap("#qaAdd")
        page.fill("#channelInput", value)
        tap("#channelSubmitBtn")
        expect(page.locator("#channelSubmitBtn")).to_be_enabled()

    cards = page.locator("#videoList .video-card")
    add("https://m.youtube.com/@physics/videos?si=private-tag")
    expect(cards).to_have_count(1)
    expect(page.locator("#scopeName")).to_have_text(TITLE)
    assert db()["channels"][0]["source"] == "RSS2JSON"
    assert not any("private-tag" in unquote(s) for s in requests)
    tap("#videoList [data-act=later]")
    tap("#scopeMore")
    expect(cards).to_have_count(2)
    assert db()["watchLater"] == [VIDEO]
    with page.expect_download() as pending:
        tap("#scopeSave")
    data = pending.value.path().read_bytes()
    assert len(json.loads(data)["videos"]) == 2
    # Identical titles on two different channels must never combine their results.
    add("@second")
    expect(cards).to_have_count(1)
    assert cards.first.get_attribute("data-vid") == SECOND
    assert db()["channels"][1]["source"] == "Feedly"
    add("@not-this-author")
    expect(page.locator("#channelResolveStatus")).to_contain_text("verify")
    assert len(db()["channels"]) == 2
    assert page.input_value("#channelInput") == "@not-this-author"
    page.keyboard.press("Escape")
    page.reload()
    tap("[data-page=page-channels]")
    tap(".channel-main")
    expect(cards).to_have_count(2)
    down = True
    tap("#checkNowBtn2")
    expect(page.locator("#scopeMessage")).to_contain_text("unavailable")
    expect(cards).to_have_count(2)
    assert db()["watchLater"] == [VIDEO]
    down = False
    tap("#checkNowBtn2")
    expect(page.locator("#scopeMessage")).to_contain_text("Updated")
    expect(cards).to_have_count(2)
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    print("Passed local HTML import, verified handle fallback, channel filters, refresh and cache recovery")
    # Open an empty library in the same downloaded file and import the saved list.
    page.evaluate("localStorage.removeItem('studytube_v1')")
    page.reload()
    page.context.set_offline(True)
    tap("#qaAdd")
    page.set_input_files("#channelFile", dict(name="saved.json", mimeType="application/json", buffer=data))
    expect(cards).to_have_count(2)
    expect(page.locator("#scopeMessage")).to_contain_text("Saved list")
    add("@savedcourse")
    expect(cards).to_have_count(1)
    expect(page.locator("#scopeMessage")).to_contain_text("1 Oct 2026")
    assert db()["channels"][-1]["channelId"] == SAVED
    assert not page.evaluate("Boolean(window.fault)")
    assert not any(any(proxy in url for proxy in ("allorigins", "codetabs", "corsproxy")) for url in requests)
    assert not errors, errors
    page.context.close()
    print("Passed list export, offline import, labelled bundled fallback and escaping")


if __name__ == "__main__":
    with TemporaryDirectory() as temp, sync_playwright() as pw:
        output, saved = Path(temp) / "StudyTube.html", Path(temp) / "feed.json"
        saved.write_text(json.dumps(SAMPLE), encoding="utf-8")
        subprocess.run([sys.executable, ROOT / "tools/preview.py", output, saved], check=True)
        browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None,
                                     args=["--no-sandbox", "--disable-gpu"])
        check(browser, output.as_uri())
        browser.close()
