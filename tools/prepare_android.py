"""Apply the StudyTube native files to a generated Capacitor 7 project. Safe to rerun."""
from pathlib import Path
import json
import re
import shutil
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[1]
app = root / "android/app"
main = app / "src/main"
manifest = main / "AndroidManifest.xml"
if not manifest.is_file():
    raise SystemExit("Generate the Android project with npx cap add android first.")
ns = "http://schemas.android.com/apk/res/android"
ET.register_namespace("android", ns)
a = "{" + ns + "}"
tree = ET.parse(manifest, parser=ET.XMLParser(target=ET.TreeBuilder(insert_comments=True)))
doc = tree.getroot()
activity = next(x for x in doc.findall("application/activity") if x.get(a+"name", "").endswith(".MainActivity"))
activity.set(a+"supportsPictureInPicture", "true")
activity.set(a+"resizeableActivity", "true")
values = activity.get(a+"configChanges", "").split("|")
for name in ("screenSize", "smallestScreenSize", "screenLayout", "orientation"):
    if name not in values:
        values.append(name)
activity.set(a+"configChanges", "|".join(filter(None, values)))
for name in ("android.software.picture_in_picture", "android.hardware.camera"):
    if not any(x.get(a+"name") == name for x in doc.findall("uses-feature")):
        doc.insert(0, ET.Element("uses-feature", {a+"name": name, a+"required": "false"}))
if not any(x.get(a+"name") == "android.permission.CAMERA" for x in doc.findall("uses-permission")):
    doc.insert(0, ET.Element("uses-permission", {a+"name": "android.permission.CAMERA"}))
ET.indent(tree, space="    ")
tree.write(manifest, encoding="utf-8", xml_declaration=True)
java = main / "java/com/studytube/app"
java.mkdir(parents=True, exist_ok=True)
for name in ("MainActivity.java", "StudyTubePiP.java"):
    shutil.copy2(root / "android-native" / name, java / name)

gradle = app / "build.gradle"
content = gradle.read_text()
version = json.loads((root / "package.json").read_text())["version"]
major, minor, patch = (int(v) for v in version.split("."))
code = major * 10000 + minor * 100 + patch
content = re.sub(r'(?m)^(\s*versionCode )\d+', lambda m: m[1]+str(code), content)
content = re.sub(r'(?m)^(\s*versionName )"[^"]*"', lambda m: m[1]+'"'+version+'"', content)
if "studyPreview" not in content:
    marker = 'applicationId "com.studytube.app"'
    if marker not in content:
        raise SystemExit("Expected the StudyTube application ID.")
    content = content.replace(marker, marker + """
        // Optional side-by-side build for testing without replacing an installed app.
        if (project.hasProperty("studyPreview")) {
            applicationIdSuffix ".workshop"
            versionNameSuffix "-workshop"
        }""", 1)
# Bring previously generated 1.2 debug projects forward without touching the production ID.
content = content.replace('applicationIdSuffix ".preview"', 'applicationIdSuffix ".workshop"')
content = content.replace('versionNameSuffix "-preview"', 'versionNameSuffix "-workshop"')
content = content.replace('applicationIdSuffix ".quest"', 'applicationIdSuffix ".workshop"')
content = content.replace('versionNameSuffix "-quest"', 'versionNameSuffix "-workshop"')
# Keep the optional preview recognizable when both apps are installed.
preview = app / "src/studyPreview/res/values"
preview.mkdir(parents=True, exist_ok=True)
(preview / "strings.xml").write_text("""<resources>
    <string name="app_name">StudyTube Workshop</string>
    <string name="title_activity_main">StudyTube Workshop</string>
</resources>
""")
if "src/studyPreview/res" not in content:
    content = content.replace("android {", """android {
    if (project.hasProperty("studyPreview")) {
        sourceSets.debug.res.srcDir("src/studyPreview/res")
    }""", 1)
gradle.write_text(content)
for old in (main/"res").glob("mipmap-*/ic_launcher*"):
    if old.suffix in {".png", ".webp", ".xml"}:
        old.unlink()
shutil.copytree(root / "android-icons/res", main/"res", dirs_exist_ok=True)
print("StudyTube", version, "prepared with native picture-in-picture, camera permission and icons.")
