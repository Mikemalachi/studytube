"""Local file tests with synthetic public playlist responses and no external accounts."""
from pathlib import Path
import json
import os
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit, unquote

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
PID = 'PLab-1234_567'
LINK = 'https://youtube.com/playlist?list=' + PID + '&si=discard-this'
BASE = 'https://www.youtube.com/'
SAVED = json.loads((ROOT / 'examples/proko.json').read_text(encoding='utf-8'))


def clip(i):
    return f'lesson{i:05d}'


def reader(pid, count):
    body = [f'Title: Test <b>course</b>', f'URL Source: {BASE}playlist?list={pid}',
            f'Playlist•{count} videos•50 views',
            f'### [Other]({BASE}watch?v={clip(55)}&list=PLother000000&index=1)',
            f'### [Side panel]({BASE}watch?v={clip(44)}&list={pid})']
    for n in range(count, 0, -1):
        body += [f'### [Lesson {n}]({BASE}watch?v={clip(n)}&list={pid}&index={n})',
                 '', '[Sample](https://www.youtube.com/@sample)']
    return '\n'.join(body)


def rss(pid, count):
    return {'status': 'ok', 'feed': {'url': BASE + 'feeds/videos.xml?playlist_id=' + pid, 'title': 'Sample'},
            'items': [{'guid': 'yt:video:' + clip(n), 'link': BASE + 'watch?v=' + clip(n),
                       'title': f'Lesson {n}', 'author': 'Sample'} for n in range(1, count + 1)]}


def check(browser, html):
    p = browser.new_page(viewport={'width': 360, 'height': 740}, has_touch=True, is_mobile=True)
    errors, calls = [], []
    p.on('pageerror', lambda error: errors.append(error.stack))
    p.set_default_timeout(6000)
    mode = 'reader'

    def handle(route):
        url = route.request.url
        u = urlsplit(url)
        if u.scheme in ('file', 'blob', 'data'):
            return route.continue_()
        if route.request.resource_type != 'fetch':
            return route.abort()
        calls.append(unquote(url))
        h = {'Access-Control-Allow-Origin': '*'}
        pid = 'PLother000000' if mode == 'wrong' else PID
        if mode == 'down':
            return route.abort()
        if u.hostname == 'r.jina.ai':
            if mode in ('reader', 'wrong'):
                return route.fulfill(headers=h, body=reader(pid, 12), content_type='text/plain')
            return route.fulfill(headers=h, status=503, body='offline')
        if u.hostname == 'api.rss2json.com':
            return route.fulfill(headers=h, json=rss(pid, 9 if mode == 'feed' else 10))
        return route.abort()

    def tap(selector):
        p.locator(selector).first.tap()

    def load(value):
        p.fill('#playlistInput', value)
        tap('#playlistFetch')
        expect(p.locator('#playlistFetch')).to_be_enabled()

    def db():
        return p.evaluate("JSON.parse(localStorage.studytube_v1||'{}')")

    p.route('**/*', handle)
    p.goto(html.as_uri())
    tap('#qaCourses')
    tap('#coursePlaylist')
    rows = p.locator('#playlistRows input')
    expect(p.locator('#playlistKey')).to_be_hidden()
    load(LINK)
    expect(rows).to_have_count(12)
    assert rows.evaluate_all('ns=>ns.map(n=>n.value)') == [clip(n) for n in range(1, 13)]
    expect(p.locator('#playlistName')).to_have_value('Test <b>course</b>')
    expect(p.locator('#playlistPartial')).to_be_hidden()
    expect(p.locator('#playlistCommit')).to_be_enabled()
    assert not db().get('courses')
    assert calls and all('discard-this' not in call for call in calls)
    assert all(urlsplit(call).hostname in ('api.rss2json.com', 'r.jina.ai') for call in calls)
    tap('#playlistChange')
    mode = 'wrong'
    load(LINK)
    expect(p.locator('#playlistStatus')).to_contain_text('Couldn’t load')
    expect(rows).to_have_count(0)
    mode = 'feed'
    load('https://youtu.be/' + clip(1) + '?list=' + PID + '&index=4')
    expect(rows).to_have_count(9)
    expect(p.locator('#playlistNote')).to_contain_text('public playlist feed')
    tap('#playlistChange')
    mode = 'partial'
    load(PID)
    expect(rows).to_have_count(10)
    expect(p.locator('#playlistPartial')).to_be_visible()
    expect(p.locator('#playlistCommit')).to_be_disabled()
    tap('#playlistAccept')
    expect(p.locator('#playlistCommit')).to_be_enabled()
    tap('#playlistChange')
    assert not db().get('courses')
    print('Passed playlist order, cap detection, ID validation, partial consent and fallback feed')

    mode = 'down'
    load(BASE + 'playlist?list=' + SAVED['id'] + '&si=discard-this')
    expect(rows).to_have_count(len(SAVED['rows']))
    expect(p.locator('#playlistNote')).to_contain_text('Live updates unavailable')
    tap('#sheetPlaylist .sheet-close')
    p.context.set_offline(True)
    tap('#coursePlaylist')
    before = len(calls)
    tap('.saved-playlist')
    assert p.locator('#playlistCommit').bounding_box()['y'] < 700
    tap('#playlistCommit')
    course = next(iter(db()['courses'].values()))
    assert course['playlist'] == SAVED['id']
    assert course['vids'] == [row['id'] for row in SAVED['rows']]
    assert len(calls) == before
    assert not errors, errors
    print('Passed labelled outage fallback, offline shortcut, ordered course and mobile layout')
    p.context.close()


if __name__ == '__main__':
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        html = Path(folder) / 'StudyTube.html'
        subprocess.run([sys.executable, ROOT / 'tools/preview.py', html,
                        ROOT / 'examples/veritasium.json', ROOT / 'examples/proko.json'], check=True)
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None,
                                     args=['--no-sandbox', '--disable-gpu'])
        check(browser, html)
        browser.close()
