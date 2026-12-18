"""Mobile player tests for resizing and overlay keyboard behavior in the local HTML."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import subprocess
import sys

from smoke import ROOT, fixture_audio, sync_playwright, expect


def mobile(browser, file):
    p = browser.new_page(viewport=dict(width=360, height=740), is_mobile=True, has_touch=True)
    p.set_default_timeout(5000)
    errors = []
    p.on('pageerror', lambda error: errors.append(error.stack))
    p.route('https://**/*', lambda route: route.abort())
    p.goto(file.as_uri())

    def resize(w, h):
        p.set_viewport_size(dict(width=w, height=h))
        p.wait_for_timeout(220)

    def tap(selector):
        p.locator(selector).first.tap()

    def box(selector):
        rect = p.locator(selector).first.bounding_box()
        assert rect, selector
        return rect

    def fit(w, bottom, beside=False):
        video = box('#playerDock')
        note = box('#noteInput')
        btn = box('#noteAddBtn')
        assert video['y'] >= -1
        assert video['height'] >= min(145, bottom - 2)
        for sel in ['#noteInput', '#noteAddBtn', '#hideNoteKeyboard', '#noteTsChip',
                    '#btnTpl', '#btnCloze', '#btnStamp', '#btnInk', '#btnImg']:
            r = box(sel)
            assert r['x'] >= 0 and r['x'] + r['width'] <= w + 1, (sel, r)
            assert r['y'] >= 0 and r['y'] + r['height'] <= bottom + 1, (sel, r)
        assert note['x'] + note['width'] < btn['x']
        if beside:
            assert note['x'] >= video['x'] + video['width'] - 1
        else:
            assert note['y'] > video['y'] + video['height'] - 1
            assert video['width'] >= w - 1
        assert p.evaluate('document.querySelector("video#ytMount") === window.testMedia')
        assert p.evaluate('document.activeElement.id') == 'noteInput'

    with p.expect_file_chooser() as chooser:
        tap('#qaLocal')
    chooser.value.set_files(fixture_audio())
    p.wait_for_function('document.querySelector("video#ytMount")?.duration===30')
    p.evaluate("""() => {
        window.testMedia=document.querySelector('video#ytMount');
        testMedia.currentTime=4;
        return testMedia.play();
    }""")
    assert box('#playerDock')['width'] >= 359
    tap('#noteInput')
    resize(360, 371)
    p.keyboard.insert_text('A short note')
    stamp = p.locator('#noteTsChip').inner_text()
    fit(360, 371)
    assert box('#playerDock')['height'] >= 201 and box('#noteInput')['width'] >= 282
    p.keyboard.insert_text(' and a line of text.\n' * 8)
    resize(360, 285)
    fit(360, 285)
    assert p.evaluate('!testMedia.paused && testMedia.currentTime>4.2')
    assert p.locator('#noteTsChip').inner_text() == stamp
    tap('#noteAddBtn')
    assert p.input_value('#noteInput') == ''
    resize(360, 740)
    expect(p.locator('#btnFocus')).to_be_visible()
    p.wait_for_function('Object.values(JSON.parse(localStorage.studytube_v1).notes)[0].length===1')
    tap('[data-edit]')
    resize(360, 360)
    assert box('#noteEditTa')['y'] >= box('#playerDock')['height'] - 1
    assert box('#neSave')['y'] + box('#neSave')['height'] <= 360
    p.fill('#noteEditTa', 'Updated')
    tap('#neSave')
    resize(360, 740)
    expect(p.locator('.n-text').first).to_contain_text('Updated')
    print('Passed portrait video, multiline notes, timestamp retention, editing and playback continuity')

    # Other browsers leave layout height stable while the visual viewport moves.
    tap('#noteInput')
    p.evaluate("""() => {
        Object.defineProperties(visualViewport, {
            height: {configurable:true, value:365},
            offsetTop: {configurable:true, value:28}
        });
        visualViewport.dispatchEvent(new Event('resize'));
        visualViewport.dispatchEvent(new Event('scroll'));
    }""")
    p.wait_for_timeout(180)
    fit(360, 393)
    assert abs(box('#playerDock')['y'] - 28) < 1
    p.keyboard.insert_text('Keep this draft')
    tap('#hideNoteKeyboard')
    p.evaluate("""() => {
        delete visualViewport.height;
        delete visualViewport.offsetTop;
        visualViewport.dispatchEvent(new Event('resize'));
    }""")
    assert p.input_value('#noteInput') == 'Keep this draft'
    resize(800, 360)
    assert box('#playerDock')['height'] >= 250
    tap('#btnFocus')
    assert box('#playerDock')['width'] >= 740 and box('#playerDock')['height'] >= 359
    tap('#focusWrite')
    resize(800, 164)
    fit(800, 164, True)
    assert p.input_value('#noteInput') == 'Keep this draft'
    resize(360, 370)
    fit(360, 370)
    tap('#hideNoteKeyboard')
    resize(360, 740)
    tap('#btnFocus')
    tap('#pauseTypingChk')
    p.evaluate('testMedia.play()')
    tap('#noteInput')
    p.wait_for_function('testMedia.paused')
    tap('#hideNoteKeyboard')
    p.wait_for_function('!testMedia.paused')
    assert not errors, errors
    print('Passed overlay keyboard, landscape focus, rotation with draft, pause-on-type and resume')
    p.context.close()


if __name__ == '__main__':
    with TemporaryDirectory() as temp, sync_playwright() as pw:
        html = Path(temp) / 'player.html'
        subprocess.run([sys.executable, ROOT / 'tools/preview.py', html], check=True)
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None,
                                     args=['--no-sandbox', '--disable-gpu'])
        mobile(browser, html)
        browser.close()
