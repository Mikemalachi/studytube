"""Bundle a single-file preview without modifying the deployable site."""
from base64 import b64encode
from pathlib import Path
import json
import re
import sys

root = Path(__file__).resolve().parents[1] / "www"
output = Path(sys.argv[1] if len(sys.argv) > 1 else "StudyTube-Preview.html")


def uri(name, mime):
    return f"data:{mime};base64," + b64encode((root / name).read_bytes()).decode("ascii")


def script(content):
    # An HTML parser can interpret a closing tag even in a JavaScript string.
    return re.sub(r"</script", lambda m: r"<\/script", content, flags=re.I)


html = (root / "index.html").read_text(encoding="utf-8")
html = re.sub(r'<link rel="(?:manifest|apple-touch-icon|preload)"[^>]+>\n', "", html)
html = html.replace('href="icons/icon-192.png"', 'href="' + uri("icons/icon-192.png", "image/png") + '"')
for path in ("study-tools.css", "interface.css", "quests.css", "workshop.css"):
    css = (root / path).read_text(encoding="utf-8")
    for name, mime in (("fonts/pixelify-sans.woff2","font/woff2"), ("fonts/dm-sans.woff2", "font/woff2"), ("art/twilight.svg", "image/svg+xml")):
        css = css.replace(f'url("{name}")', f'url("{uri(name, mime)}")')
    html = html.replace(f'<link rel="stylesheet" href="{path}">', f"<style>\n{css}\n</style>")
# Optional channel and playlist metadata for offline previews. Escape "<" in
# user-supplied titles so they cannot end the script tag.
lists = [json.loads(Path(name).read_text(encoding="utf-8")) for name in sys.argv[2:]]
formats = {"StudyTubeChannel1": "SAVED_FEEDS", "StudyTubePlaylist1": "SAVED_PLAYLISTS"}
if any(not isinstance(d, dict) or d.get("format") not in formats for d in lists):
    raise ValueError("Provide StudyTube channel or playlist lists")
settings = ["window.STUDYTUBE_STANDALONE=true;"]
for kind, key in formats.items():
    entries = [d for d in lists if d["format"] == kind]
    packed = json.dumps(entries, ensure_ascii=True, separators=(",", ":")).replace("<", r"\u003c")
    settings.append(f"window.STUDYTUBE_{key}={packed};")
html = html.replace("</head>", "<script>" + "".join(settings) + "</script>\n</head>")
for path in ("vendor/qr.js", "playlists.js", "isles.js", "adventure.js", "lesson-flow.js", "feeds.js", "robot.js", "workshop.js", "app.js"):
    js = script((root / path).read_text(encoding="utf-8"))
    html = html.replace(f'<script src="{path}"></script>', f"<script>\n{js}\n</script>")
licenses = [root / "fonts/OFL.txt", root / "fonts/Pixelify-OFL.txt", *sorted((root / "vendor").glob("*LICENSE*.txt"))]
notices = "\n\n".join(p.name + "\n" + p.read_text(encoding="utf-8") for p in licenses)
footer = '<script type="text/plain" id="notices">\n' + script(notices) + '\n</script>\n'
end = html.rindex("</body>")
output.write_text(html[:end] + footer + html[end:], encoding="utf-8")
print(f"Created {output} ({output.stat().st_size:,} bytes)")
